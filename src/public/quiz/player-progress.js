import { platform } from "./platform.js";
import { appStorage } from "./storage.js";
import { learningHistory, playerKey, playerHistory } from "./learning-history.js";

const prefix = "ortografia-runda-v1:";
const pendingPrefix = "ortografia-zapis-rundy-v1:";
const temporaryEntries = new Map();

function readRound(value) {
  try {
    const round = JSON.parse(value);
    if (round && typeof round.topicId === "string" && typeof round.review === "boolean" &&
        Number.isSafeInteger(round.total) && round.total > 0 &&
        Number.isSafeInteger(round.score) && round.score >= 0 && round.score <= round.total &&
        (round.finishedAt === null ||
          (typeof round.finishedAt === "number" && Number.isFinite(new Date(round.finishedAt).getTime())))) {
      return round;
    }
  } catch {
    // Pomiń uszkodzony wpis.
  }
  return null;
}

function readEntries(entryPrefix) {
  const entries = new Map();
  try {
    for (const key of appStorage.keys()) {
      if (key.startsWith(entryPrefix)) entries.set(key, appStorage.getItem(key));
    }
  } catch {
    // Dane pozostają dostępne do zamknięcia strony przy zablokowanej pamięci.
  }
  for (const [key, value] of temporaryEntries) {
    if (key.startsWith(entryPrefix)) entries.set(key, value);
  }
  return entries;
}

export function readRounds() {
  return [...readEntries(prefix).values()].map(readRound).filter(Boolean);
}

// Podsumowanie można odtworzyć z prób. Współbieżny zapis z innej karty,
// dopisanie imienia lub wznowienie zmieniają listę wersji źródłowych.
export function readLearning(name, profile) {
  const key = "ortolama-learning-v1:" + (profile || playerKey(name));
  const rounds = playerHistory(readRounds(), name, profile).filter(r => r.practice?.length);
  const revision = rounds.map(r => [r.id, r.updatedAt, r.practice.length].join("/")).sort().join(",");
  try {
    const saved = JSON.parse(appStorage.getItem(key));
    if (saved?.schemaVersion === 1 && saved.revision === revision && saved.items && saved.rules && saved.fixed) {
      return saved;
    }
  } catch { /* Odtwórz historię z dziennika. */ }
  const summary = learningHistory(rounds);
  try {
    if (rounds.length) appStorage.setItem(key, JSON.stringify({ ...summary, revision }));
    else appStorage.removeItem(key);
  } catch { /* Pamięć podręczna jest opcjonalna. */ }
  return summary;
}

export function readCompletedRounds() {
  return readRounds().filter(round => round.finishedAt !== null)
    .sort((first, second) => second.finishedAt - first.finishedAt);
}

export function isRoundStorageKey(key) {
  return key === null || key.startsWith(prefix);
}

export function readPlayerRounds() {
  return readCompletedRounds().filter(round => platform.native || round.anonymous !== true);
}

export function readCoinBalance() {
  return [...readEntries(prefix).values()].map(readRound).reduce((balance, round) => {
    if (!round) return balance;
    const coins = round.coins ?? round.score;
    return balance + (coins === round.score ? coins : 0);
  }, 0);
}

function storeEntry(key, value) {
  const entry = JSON.stringify(value);
  try {
    // Osobny wpis na rundę pozwala zapisywać wyniki w kilku kartach jednocześnie.
    appStorage.setItem(key, entry);
    temporaryEntries.delete(key);
    return true;
  } catch {
    temporaryEntries.set(key, entry);
    return false;
  }
}

export function storePlayerRound(id, result) {
  const key = prefix + id;
  // Stara karta lub wznowiony zapis nie cofnie już zakończonej rundy.
  try {
    const saved = readRound(temporaryEntries.get(key) ?? appStorage.getItem(key));
    if (saved?.finishedAt != null) return result.finishedAt !== null && !temporaryEntries.has(key);
    if (saved?.practice?.length > result.practice?.length) return false;
  } catch { /* storeEntry ma też zapis tymczasowy. */ }
  return storeEntry(key, { ...result, id, schemaVersion: 2, updatedAt: Date.now() });
}

export function claimGuestProgress(name) {
  try { appStorage.removeItem("ortolama-learning-v1:"); } catch { /* Brak pamięci podręcznej. */ }
  for (const [key, value] of readEntries(prefix)) {
    const round = readRound(value);
    if (round?.anonymous === true && !round.playerName && !round.profile) {
      storeEntry(key, { ...round, playerName: name, anonymous: false, updatedAt: Date.now() });
    }
  }
}

export function pendingRounds() {
  return [...readEntries(pendingPrefix).values()].flatMap(entry => {
    try {
      const round = JSON.parse(entry);
      return round && typeof round.id === "string" && Array.isArray(round.answers) ? [round] : [];
    } catch {
      return [];
    }
  });
}

export function queueRound(round) {
  // Każdy stan ma osobny klucz, więc odpowiedź na stary zapis nie usuwa nowszego.
  storeEntry(pendingKey(round), round);
}

export function clearPendingRound(round) {
  const key = pendingKey(round);
  temporaryEntries.delete(key);
  try {
    appStorage.removeItem(key);
  } catch {
    // Ponowienie tego samego zapisu jest bezpieczne.
  }
}

function pendingKey(round) {
  return `${pendingPrefix}${round.id}:${round.answers.length}:${round.completed}`;
}
