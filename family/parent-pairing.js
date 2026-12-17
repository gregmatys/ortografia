import { familyRequest } from "./device-client.js";
import { errorText, message, perform, watchPairing } from "./pairing-actions.js";

const parentApi = "/api/rodzic.php";
const find = selector => document.querySelector(selector);
const ownerCard = find("#parent-pairing");
const createForm = find("#create-pairing");
const ownerCodes = find("#pairing-code");
const ownerApproval = find("#pairing-approval");
const ownerMessage = find("#pairing-status");
const ownerApprove = find("#approve-pairing");
const ownerCancel = find("#cancel-parent-pairing");
const qrImage = find("#pairing-qr");
const pairingPath = "/polacz.html";

export function forwardPairingLink() {
  const fragment = location.hash;
  if (!fragment.startsWith("#polaczenie=")) return false;
  const valid = /^#polaczenie=[a-f0-9]{64}$/.test(fragment);
  location.replace(pairingPath + (valid ? fragment : "#polaczenie="));
  return true;
}

export function bindParentPairing({ refreshDashboard, consentVersion, status }) {
  const report = text => { status.textContent = text; };
  const reportOwner = text => message(ownerMessage, text);
  let ownerRequest;
  let stopOwner = () => {};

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
        const url = new URL(pairingPath, location.origin);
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

  return { closeOwnerPairing };
}
