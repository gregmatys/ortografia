import { familyRequest, checkDeviceStorage, linkedDevice, pairDevice, receivePairing } from "./progress-sync.js?v=panel-rodzica-2";

const parentApi = "/api/rodzic.php";
const deviceApi = "/api/postepy-urzadzenia.php";
const find = selector => document.querySelector(selector);
const ownerCard = find("#parent-pairing");
const createForm = find("#create-pairing");
const ownerCodes = find("#pairing-code");
const ownerApproval = find("#pairing-approval");
const ownerMessage = find("#pairing-status");
const ownerApprove = find("#approve-pairing");
const ownerCancel = find("#cancel-parent-pairing");
const qrImage = find("#pairing-qr");
const childDialog = find("#link-player");
const codeForm = find("#pair-device");
const childWait = find("#pending-device-pairing");
const childConnected = find("#device-linked");
const childMessage = find("#device-status");
const qrPrompt = find("#pair-qr-prompt");

const errors = {
  400: "Wpisz sześć cyfr kodu połączenia.",
  401: "Zaloguj się ponownie w panelu rodzica.",
  403: "Kod wygasł lub został już użyty. Poproś o nowy kod połączenia.",
  404: "Ta prośba o połączenie już się zakończyła.",
  409: "To urządzenie jest już połączone lub kod jest używany. Sprawdź ekran rodzica.",
  429: "Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.",
  507: "Przeglądarka blokuje zapis potrzebny do połączenia.",
};

function message(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

function errorText(error, overrides = {}) {
  return overrides[error.status] ?? errors[error.status] ?? "Chwilowo nie udało się połączyć. Spróbuj ponownie.";
}

async function perform(button, reporting, operation, overrides) {
  button.disabled = true;
  reporting("");
  try { await operation(); }
  catch (error) { reporting(errorText(error, overrides)); }
  finally { button.disabled = false; }
}

function watchPairing(check, failed) {
  let stopped = false;
  let timer;
  let delay = 2500;
  let running = false;

  function stop() {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
  }
  function schedule() {
    clearTimeout(timer);
    if (!stopped && !document.hidden) timer = setTimeout(tick, delay);
  }
  async function tick() {
    if (stopped || running || document.hidden) return;
    running = true;
    try {
      if (await check()) stop();
      delay = 2500;
    } catch (error) {
      if (stopped) return;
      if ([401, 403, 404, 409, 507].includes(error.status)) {
        stop();
        failed(error);
      } else {
        delay = Math.min(delay * 2, 20000);
      }
    } finally {
      running = false;
      schedule();
    }
  }

  document.addEventListener("visibilitychange", schedule);
  schedule();
  return stop;
}

export function bindParentPairing({ refreshDashboard, consentVersion, status }) {
  const report = text => { status.textContent = text; };
  const reportOwner = text => message(ownerMessage, text);
  const reportChild = text => childDialog.open ? message(childMessage, text) : report(text);
  let ownerRequest;
  let childRequest;
  let childActionPending = false;
  let qrToken = "";
  let stopOwner = () => {};
  let stopChild = () => {};

  function closeOwnerPairing() {
    stopOwner();
    ownerRequest = undefined;
    ownerCard.hidden = true;
    createForm.hidden = false;
    find("#pairing-approval-number").textContent = "";
    qrImage.hidden = true;
    qrImage.removeAttribute("src");
    find("#pairing-value").textContent = "";
    reportOwner("");
  }

  function clearChildRequest() {
    stopChild();
    childRequest = undefined;
    childWait.hidden = true;
    find("#device-pairing-number").textContent = "";
    codeForm.hidden = !!qrToken || !childConnected.hidden;
  }

  async function refreshDevice() {
    const device = await linkedDevice();
    if (device) {
      qrToken = "";
      qrPrompt.hidden = true;
      clearChildRequest();
      codeForm.hidden = true;
      childConnected.hidden = false;
      childConnected.textContent = `To urządzenie jest połączone jako „${device.label}”.`;
      if (childDialog.open) childConnected.focus();
    } else {
      childConnected.hidden = true;
      codeForm.hidden = !!childRequest || !!qrToken;
    }
    return device;
  }

  async function checkOwner(request) {
    const state = await familyRequest(parentApi, "stan-polaczenia", { data: { id: request.id } });
    if (request !== ownerRequest) return true;
    if (state.stan === "polaczone") {
      closeOwnerPairing();
      report("Urządzenie połączone. Kolejna ukończona runda pojawi się na koncie.");
      await refreshDashboard();
      return true;
    }
    if (state.stan === "potwierdzone") {
      ownerCodes.hidden = true;
      ownerApproval.hidden = true;
      ownerApprove.hidden = true;
      reportOwner("Połączenie zatwierdzone. Czekamy na urządzenie dziecka.");
    }
    if (state.stan === "do-potwierdzenia") {
      request.number = state.numer;
      ownerCodes.hidden = true;
      ownerApproval.hidden = false;
      find("#pairing-approval-number").textContent = state.numer;
      ownerApprove.hidden = false;
    }
    return false;
  }

  createForm.addEventListener("submit", event => {
    event.preventDefault();
    void perform(event.submitter, report, async () => {
      const { id, code, qr } = await familyRequest(parentApi, "polacz", { data: {
        label: find("#device-label").value.trim(),
        guardian: find("#guardian").checked,
        consent: find("#consent").checked,
        consentVersion: consentVersion(),
      } });
      closeOwnerPairing();
      const request = { id };
      ownerRequest = request;
      find("#pairing-value").textContent = code;
      ownerCodes.hidden = false;
      ownerApproval.hidden = true;
      ownerApprove.hidden = true;
      ownerCard.hidden = false;
      createForm.hidden = true;
      stopOwner = watchPairing(() => checkOwner(request), error => {
        closeOwnerPairing();
        report(errorText(error));
      });

      try {
        const { default: createQr } = await import("./qrcode-generator.js");
        if (request !== ownerRequest) return;
        const url = new URL("/rodzic.html", location.origin);
        url.hash = "polaczenie=" + qr;
        const image = createQr(0, "M");
        image.addData(url.href);
        image.make();
        qrImage.src = image.createDataURL(5, 20);
        qrImage.hidden = false;
      } catch {
        if (request === ownerRequest) reportOwner("QR jest chwilowo niedostępny. Użyj sześciocyfrowego kodu.");
      }
    }, {
      400: "Podaj krótką nazwę urządzenia i zaznacz oba pola potwierdzenia.",
      409: "Odłącz jedno z urządzeń, aby dodać kolejne.",
      428: "Zaloguj się ponownie, aby połączyć urządzenie.",
    });
  });

  ownerApprove.addEventListener("click", event => {
    const request = ownerRequest;
    if (!request?.number) return;
    void perform(event.currentTarget, reportOwner, async () => {
      await familyRequest(parentApi, "potwierdz-polaczenie", { data: { id: request.id, numer: request.number } });
      ownerApprove.hidden = true;
      ownerApproval.hidden = true;
      reportOwner("Połączenie zatwierdzone. Czekamy na urządzenie dziecka.");
    });
  });

  ownerCancel.addEventListener("click", event => {
    const request = ownerRequest;
    if (!request) return;
    void perform(event.currentTarget, reportOwner, async () => {
      await familyRequest(parentApi, "odrzuc-polaczenie", { data: { id: request.id } });
      closeOwnerPairing();
      report("Połączenie anulowane.");
    });
  });

  async function finishChildRequest(request) {
    if (!(await receivePairing(request.id))) return false;
    if (request !== childRequest) return true;
    await refreshDevice();
    if (!childDialog.open) report("Urządzenie połączone. Możesz wrócić do gry.");
    await refreshDashboard();
    return true;
  }

  function waitForParent(request) {
    qrToken = "";
    qrPrompt.hidden = true;
    clearChildRequest();
    childRequest = request;
    find("#device-pairing-number").textContent = request.numer;
    codeForm.reset();
    codeForm.hidden = true;
    childWait.hidden = false;
    if (childDialog.open) find("#device-pairing-instruction").focus();
    else report("Urządzenie czeka na potwierdzenie rodzica.");
    stopChild = watchPairing(() => finishChildRequest(request), error => {
      clearChildRequest();
      reportChild(errorText(error));
    });
  }

  async function askForPairing(code) {
    checkDeviceStorage();
    const request = await familyRequest(deviceApi, "zglos-polaczenie", { data: { code } });
    waitForParent(request);
  }

  async function performChild(button, operation) {
    if (childActionPending) return;
    childActionPending = true;
    try { await perform(button, reportChild, operation); }
    finally { childActionPending = false; }
  }

  codeForm.addEventListener("submit", event => {
    event.preventDefault();
    const code = find("#device-code").value.trim().replace(/[-\s]/g, "");
    void performChild(event.submitter ?? codeForm.querySelector('button[type="submit"]'), async () => {
      if (/^[A-Fa-f0-9]{10}$/.test(code)) {
        await pairDevice(code.toUpperCase());
        codeForm.reset();
        await refreshDevice();
        await refreshDashboard();
        if (!childDialog.open) report("Urządzenie połączone. Możesz wrócić do gry.");
        return;
      }
      if (!/^[0-9]{6}$/.test(code)) {
        reportChild(errors[400]);
        return;
      }
      await askForPairing(code);
    });
  });

  find("#request-qr-pairing").addEventListener("click", event => {
    if (!qrToken) return;
    void performChild(event.currentTarget, () => askForPairing(qrToken));
  });
  find("#open-device-pairing").addEventListener("click", openChildPairing);
  childDialog.addEventListener("close", () => {
    qrToken = "";
    qrPrompt.hidden = true;
    codeForm.hidden = !!childRequest || !childConnected.hidden;
    message(childMessage, "");
  });

  find("#cancel-device-pairing").addEventListener("click", event => {
    const request = childRequest;
    if (!request) return;
    void performChild(event.currentTarget, async () => {
      await familyRequest(deviceApi, "anuluj-prosbe", { data: { id: request.id } });
      clearChildRequest();
      reportChild("Prośba o połączenie anulowana.");
      if (childDialog.open) find("#device-code").focus();
    });
  });

  function openChildPairing() {
    if (!childDialog.open) childDialog.showModal();
    if (childRequest) find("#device-pairing-instruction").focus();
  }

  function showQrPairing() {
    const hash = location.hash;
    if (!hash.startsWith("#polaczenie=")) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    const code = /^#polaczenie=([a-f0-9]{64})$/.exec(hash)?.[1];
    qrToken = !childRequest && childConnected.hidden ? code ?? "" : "";
    qrPrompt.hidden = !qrToken;
    codeForm.hidden = !!qrToken || !!childRequest || !childConnected.hidden;
    openChildPairing();
    reportChild(code ? "" : "Kod QR jest niepełny. Zeskanuj go ponownie lub wpisz sześć cyfr.");
  }

  async function initialize() {
    if (await refreshDevice()) return;
    try {
      const request = await familyRequest(deviceApi, "oczekuje-na-polaczenie");
      if (!childRequest) waitForParent(request);
    } catch (error) {
      if (error.status !== 401 && error.status !== 404) throw error;
    }
  }

  window.addEventListener("hashchange", showQrPairing);
  showQrPairing();
  return { initialize, refreshDevice, closeOwnerPairing };
}
