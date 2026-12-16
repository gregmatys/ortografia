import { normalizePlayerName } from "./quiz-rules.js";


const NAME_KEY = "ortografia-player";

function readSession(key) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeSession(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Gra pozostaje dostępna również wtedy, gdy przeglądarka blokuje zapis sesji.
  }
}

export function getPlayerName() {
  return normalizePlayerName(readSession(NAME_KEY));
}

export function rememberPlayerName(name) {
  writeSession(NAME_KEY, name);
}

