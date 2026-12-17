import { checkDeviceStorage, deviceApi, familyRequest, linkedDevice, pairDevice, receivePairing } from "./device-client.js";
import { errorText, message, perform, watchPairing } from "./pairing-actions.js";

const find = selector => document.querySelector(selector);
const dialog = find("#link-player");
const openButton = find("#open-device-pairing");
const progressButton = find("#my-progress-button");
const progressScreen = find("#my-progress-screen");
const codeForm = find("#pair-device");
const codeInput = find("#device-code");
const requestButton = codeForm.querySelector('button[type="submit"]');
const waiting = find("#pending-device-pairing");
const instruction = find("#device-pairing-instruction");
const number = find("#device-pairing-number");
const connected = find("#device-linked");
const progressStatus = find("#progress-device-status");
const dialogStatus = find("#device-status");
const qrPrompt = find("#pair-qr-prompt");
const qrButton = find("#request-qr-pairing");
const pendingText = "Czekamy na potwierdzenie rodzica.";
let childRequest;
let restoring;
let actionPending = false;
let qrToken = "";
let stopWatching = () => {};

function report(text) {
  message(dialog.open ? dialogStatus : progressStatus, text);
}

function renderPairing() {
  codeForm.hidden = !!childRequest || !!qrToken || !connected.hidden;
  waiting.hidden = !childRequest;
  qrPrompt.hidden = !qrToken;
  number.textContent = childRequest?.numer ?? "";
}

function clearChildRequest() {
  stopWatching();
  childRequest = undefined;
  renderPairing();
}

async function refreshDevice({ focus = false } = {}) {
  const device = await linkedDevice();
  if (device) {
    qrToken = "";
    clearChildRequest();
    openButton.textContent = "Połączone urządzenie";
    message(connected, `To urządzenie jest połączone jako „${device.label}”.`);
    if (focus && dialog.open) connected.focus();
  } else {
    openButton.textContent = "Mam kod od rodzica";
    message(connected, "");
  }
  renderPairing();
  return device;
}

function waitForParent(request) {
  stopWatching();
  childRequest = request;
  qrToken = "";
  codeForm.reset();
  renderPairing();
  if (dialog.open) instruction.focus();
  else report(pendingText);
  stopWatching = watchPairing(async () => {
    if (actionPending) return false;
    if (!(await receivePairing(request.id))) return false;
    if (request === childRequest) {
      clearChildRequest();
      message(progressStatus, dialog.open ? "" : "Urządzenie połączone.");
      await refreshDevice({ focus: true });
    }
    return true;
  }, error => {
    clearChildRequest();
    report(errorText(error));
  });
}

function restorePairing({ focus = false } = {}) {
  if (restoring) return restoring;
  if (navigator.onLine === false) {
    if (dialog.open) report("Połącz się z internetem i spróbuj ponownie.");
    return;
  }
  restoring = (async () => {
    if (await refreshDevice({ focus }) || actionPending || childRequest) return;
    try {
      const request = await familyRequest(deviceApi, "oczekuje-na-polaczenie");
      if (!actionPending && !childRequest) waitForParent(request);
    } catch (error) {
      if (error.status !== 401 && error.status !== 404) throw error;
    }
  })().catch(error => {
    if (dialog.open) report(errorText(error));
  }).finally(() => { restoring = undefined; });
  return restoring;
}

async function askForPairing(code) {
  checkDeviceStorage();
  const request = await familyRequest(deviceApi, "zglos-polaczenie", { data: { code } });
  waitForParent(request);
}

async function performChild(button, operation) {
  if (actionPending) return;
  actionPending = true;
  try { await perform(button, report, operation); }
  finally { actionPending = false; }
}

codeForm.addEventListener("submit", event => {
  event.preventDefault();
  const code = codeInput.value.replace(/[-\s]/g, "");
  if (!/^(?:[0-9]{6}|[a-f0-9]{10})$/i.test(code)) {
    report("Wpisz sześć cyfr kodu połączenia.");
    codeInput.focus();
    return;
  }
  void performChild(event.submitter ?? requestButton, async () => {
    if (code.length === 6) {
      await askForPairing(code);
      return;
    }
    await pairDevice(code.toUpperCase());
    codeForm.reset();
    message(progressStatus, dialog.open ? "" : "Urządzenie połączone.");
    await refreshDevice({ focus: true });
  });
});

qrButton.addEventListener("click", () => {
  if (qrToken) void performChild(qrButton, () => askForPairing(qrToken));
});

find("#cancel-device-pairing").addEventListener("click", event => {
  const request = childRequest;
  if (!request) return;
  void performChild(event.currentTarget, async () => {
    await familyRequest(deviceApi, "anuluj-prosbe", { data: { id: request.id } });
    clearChildRequest();
    report("Prośba o połączenie anulowana.");
    if (dialog.open) codeInput.focus();
  });
});

function openPairing() {
  if (!dialog.open) dialog.showModal();
  if (childRequest) instruction.focus();
  else if (!connected.hidden) connected.focus();
  else if (qrToken) qrButton.focus();
}

openButton.addEventListener("click", () => {
  message(progressStatus, "");
  openPairing();
  if (!childRequest && !actionPending) void restorePairing({ focus: true });
});

progressButton.addEventListener("click", () => {
  if (!childRequest && !actionPending) void restorePairing();
});

dialog.addEventListener("close", () => {
  qrToken = "";
  renderPairing();
  message(dialogStatus, "");
  if (childRequest) message(progressStatus, pendingText);
  openButton.focus();
});

function showQrPairing() {
  const fragment = location.hash;
  if (!fragment.startsWith("#polaczenie=")) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  const code = /^#polaczenie=([a-f0-9]{64})$/.exec(fragment)?.[1];
  if (progressScreen.hidden) progressButton.click();
  if (!childRequest && connected.hidden) qrToken = code ?? "";
  renderPairing();
  openPairing();
  if (!code) report("Kod QR jest niepełny. Zeskanuj go ponownie lub wpisz sześć cyfr.");
  if (!childRequest && !actionPending) void restorePairing({ focus: true });
}

window.addEventListener("hashchange", showQrPairing);
showQrPairing();
if (location.pathname === "/polacz.html" && progressScreen.hidden) progressButton.click();
