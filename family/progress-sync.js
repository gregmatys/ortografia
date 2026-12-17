import { readCompletedRounds } from "/quiz/player-progress.js?v=sciezka";

const linkKey = "ortolama-family-device-v1";
const syncPrefix = "ortolama-family-sent-v1:";
const historyAge = 90 * 86400 * 1000;
const deviceApi = "/api/postepy-urzadzenia.php";

export async function familyRequest(endpoint, action, settings = {}) {
  const { data } = settings;
  const response = await fetch(`${endpoint}?akcja=${action}`, {
    method: data === undefined ? "GET" : "POST",
    credentials: "same-origin",
    mode: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout?.(8000),
    ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  if (!response.ok) throw Object.assign(new Error(), { status: response.status });
  return response.json();
}

export function currentLink() {
  try { return localStorage.getItem(linkKey); }
  catch { return null; }
}

function forgetLink() {
  try {
    localStorage.removeItem(linkKey);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(syncPrefix)) localStorage.removeItem(key);
    }
  } catch { /* Pamięć lokalna jest niedostępna. */ }
}

export async function linkedDevice() {
  try { return await familyRequest(deviceApi, "stan"); }
  catch (error) {
    if (error.status !== 401) throw error;
    forgetLink();
    return null;
  }
}

export function checkDeviceStorage() {
  try {
    const probe = linkKey + "-probe";
    localStorage.setItem(probe, "");
    localStorage.removeItem(probe);
  } catch { throw Object.assign(new Error(), { status: 507 }); }
}

function rememberDevice(id) {
  const previous = currentLink();
  try { localStorage.setItem(linkKey, id); }
  catch { throw Object.assign(new Error(), { status: 507 }); }
  if (previous && previous !== id) {
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(syncPrefix + previous + ":")) localStorage.removeItem(key);
      }
    } catch { /* Uporządkowanie starych potwierdzeń jest opcjonalne. */ }
  }
}

export async function pairDevice(code) {
  checkDeviceStorage();
  const { id } = await familyRequest(deviceApi, "polacz", { data: { code, timestamp: Date.now() } });
  rememberDevice(id);
}

export async function receivePairing(id) {
  checkDeviceStorage();
  const result = await familyRequest(deviceApi, "odbierz-polaczenie", { data: { id, timestamp: Date.now() } });
  if (result.ok) rememberDevice(result.id);
  return result.ok;
}

function pendingSummaries(link, since) {
  const earliest = Math.max(since, Date.now() - historyAge);
  return readCompletedRounds()
    .filter(round => round.id && round.finishedAt >= earliest && Array.isArray(round.mistakes) &&
      !localStorage.getItem(`${syncPrefix}${link}:${round.id}`))
    .map(({ id, topicId, mode, finishedAt, score, total, level, review, mistakes }) =>
      ({ id, topicId, mode, finishedAt, score, total, level, review, mistakes }));
}

let syncing = false;
let checkAgain = false;
async function syncProgress() {
  const link = currentLink();
  if (!link || navigator.onLine === false) return;
  if (syncing) {
    checkAgain = true;
    return;
  }
  syncing = true;
  try {
    const device = await linkedDevice();
    if (device?.id !== link) return;
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(syncPrefix) && (Number(localStorage.getItem(key)) || 0) < Date.now() - historyAge) {
        localStorage.removeItem(key);
      }
    }
    const rounds = pendingSummaries(link, device.since);
    for (let index = 0; index < rounds.length && currentLink() === link; index += 15) {
      const batch = rounds.slice(index, index + 15);
      const { saved } = await familyRequest(deviceApi, "zapisz", { data: { rounds: batch } });
      for (const round of batch) {
        if (saved.includes(round.id)) localStorage.setItem(`${syncPrefix}${link}:${round.id}`, String(round.finishedAt));
      }
    }
  } catch (error) {
    if (error.status === 401) forgetLink();
    // Kolejna ukończona runda lub powrót sieci ponowi wysyłkę.
  } finally {
    syncing = false;
    if (checkAgain) {
      checkAgain = false;
      void syncProgress();
    }
  }
}

const parentArea = document.querySelector("#parent-area");
if (parentArea) {
  window.addEventListener("ortolama:round-completed", syncProgress);
  window.addEventListener("online", syncProgress);
  void syncProgress();
}
