import { platform } from "./platform.js";
import { appStorage } from "./storage.js";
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

export function readCompletedRounds() {
  return [...readEntries(prefix).values()].map(readRound)
    .filter(round => round && round.finishedAt !== null)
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
  return storeEntry(prefix + id, { ...result, id, schemaVersion: 1, updatedAt: Date.now() });
}

export function claimGuestProgress(name) {
  for (const [key, value] of readEntries(prefix)) {
    const round = readRound(value);
    if (round?.anonymous === true && !round.playerName && round.finishedAt !== null) {
      storeEntry(key, { ...round, playerName: name });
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
