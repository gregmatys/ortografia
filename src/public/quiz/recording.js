import { normalizePlayerName } from "./quiz-rules.js";

const NAME_KEY = "ortografia-player";

export function getPlayerName() {
  try {
    return normalizePlayerName(localStorage.getItem(NAME_KEY) ?? sessionStorage.getItem(NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function rememberPlayerName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Gra pozostaje dostępna również wtedy, gdy przeglądarka blokuje zapis sesji.
  }
}
