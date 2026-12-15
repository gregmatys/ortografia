import { normalizePlayerName } from "./quiz-rules.js";

const CODE_KEY = "ortografia-recording";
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

function recordingCode() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (!fragment.has("zapis")) return readSession(CODE_KEY);

  const code = fragment.get("zapis") ?? "";
  history.replaceState(null, "", location.pathname + location.search);
  const valid = /^[a-f0-9]{64}$/.test(code) ? code : "";
  writeSession(CODE_KEY, valid);
  return valid;
}

const code = recordingCode();

export function getPlayerName() {
  return normalizePlayerName(readSession(NAME_KEY));
}

export function rememberPlayerName(name) {
  writeSession(NAME_KEY, name);
}

export async function saveRound(round) {
  const response = await fetch("/api/wyniki", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(code ? { "X-Quiz-Recording": code } : {}),
    },
    body: JSON.stringify(round),
    signal: AbortSignal.timeout(10000),
    keepalive: true,
  });
  return response.status;
}
