import { readCompletedRounds } from "/quiz/player-progress.js?v=sciezka";
import { currentLink, deviceApi, familyRequest, forgetLink, linkedDevice, syncPrefix } from "./device-client.js";

// Starszy panel może nadal korzystać z tych eksportów.
export { checkDeviceStorage, currentLink, familyRequest, linkedDevice, pairDevice, receivePairing } from "./device-client.js";

const historyAge = 90 * 86400 * 1000;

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
