import { appStorage } from "./storage.js";
import { normalizePlayerName } from "./quiz-rules.js?v=nowe-slowa";

const introductions = [
  { text: "Cześć! Jestem Kropka!" },
  { text: "Hej, tu Kropka! Zagramy?" },
  { text: "Jestem Kropka. Zagramy razem?" },
];

const welcomeBack = [
  { text: "Fajnie, że znów tu jesteś!" },
  { text: "Kogo ja widzę!" },
  { text: "Mam dla Ciebie nowe zagadki!" },
  { text: "Rozgrzewamy kopytka?", pose: "run" },
  { text: "Ojej! Znowu pogubiłam literki!", pose: "think" },
];

const nextRound = [
  { text: "Jeszcze jedna runda?" },
  { text: "Co teraz ćwiczymy?", pose: "think" },
  { text: "Gramy dalej?", pose: "run" },
  { text: "Mam jeszcze kilka zagadek!" },
];

const invitations = [
  { text: "W co dziś gramy?" },
  { text: "Mam cały plecak zagadek!" },
  { text: "Psst… Mam dla Ciebie wyzwanie!" },
  { text: "Co się kryje w plecaku?", pose: "think" },
];

// Rundy są uporządkowane od najnowszej. Liczymy lokalne dni kalendarzowe.
function progressGreeting(rounds, now) {
  const last = rounds[0];
  if (!last) return null;
  const day = offset => new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset).toDateString();
  const lastDay = new Date(last.finishedAt).toDateString();
  if (lastDay === day(0)) {
    const played = new Set(rounds.map(round => new Date(round.finishedAt).toDateString()));
    if (played.has(day(1)) && played.has(day(2)) && !played.has(day(3))) {
      return { text: "To już trzeci dzień z rzędu!", pose: "run" };
    }
  }
  if (last.review) return null;
  if (lastDay === day(1) && last.score >= last.total * .75) {
    return { text: "Wczoraj świetnie Ci poszło!" };
  }
  if (last.score === last.total) {
    return { text: "Ostatnio bez błędu! Brawo!", pose: "cup" };
  }
  return null;
}

const historyKey = "ortografia-powitania";
const historySize = 4;
let recent = [];
try {
  const saved = JSON.parse(appStorage.getItem(historyKey) ?? "[]");
  if (Array.isArray(saved)) recent = saved.filter(text => typeof text === "string").slice(-historySize);
} catch {
  // Brak dostępu lub uszkodzony wpis nie blokuje gry.
}

export function kropkaGreeting(rounds, playerName, afterRound = false, now = new Date(), step = null) {
  const player = normalizePlayerName(playerName).toLocaleLowerCase("pl");
  const ownRounds = rounds.filter(round => normalizePlayerName(round.playerName).toLocaleLowerCase("pl") === player);
  const guide = {
    review: [
      { text: "Pamiętasz jeszcze te słówka?", pose: "think" },
      { text: "Wróćmy do kilku słówek!" },
    ],
    new: [
      { text: "Odkryjmy nowe słowa!", pose: "run" },
      { text: "Mam dla Ciebie nowe słówka!" },
    ],
    challenge: [
      { text: "Mam dla Ciebie wyzwanie!", pose: "cup" },
      { text: "Spróbujemy trafić trzy z rzędu?", pose: "run" },
    ],
  }[step]?.find(option => !recent.includes(option.text));
  const progress = progressGreeting(ownRounds, now);
  const firstVisit = !afterRound && !recent.length && !rounds.length;
  const pool = firstVisit ? introductions : [...(afterRound ? nextRound : welcomeBack), ...invitations];
  const available = pool.filter(greeting => !recent.includes(greeting.text));
  const greeting = guide && (step === "challenge" || Math.random() < .55) ? guide :
    progress && !recent.includes(progress.text) && Math.random() < .5
    ? progress
    : available[Math.floor(Math.random() * available.length)];

  rememberGreeting(greeting.text);
  return greeting;
}

export function rememberGreeting(text) {
  recent = [...recent, text].slice(-historySize);
  try {
    appStorage.setItem(historyKey, JSON.stringify(recent));
  } catch {
    // Gra działa też bez dostępu do pamięci przeglądarki.
  }
}
