import { familyRequest } from "./progress-sync.js?v=panel-rodzica-2";
import { bindParentPairing } from "./parent-pairing.js?v=panel-rodzica-2";

const api = "/api/rodzic.php";
const find = selector => document.querySelector(selector);
const status = find("#parent-status");
const login = find("#parent-sign-in");
const emailForm = find("#request-code");
const emailInput = find("#parent-email");
const codeForm = find("#verify-code");
const waitingForLink = find("#wait-login-link");
const compareLoginNumber = find("#compare-login-number");
const loginHelp = find("#login-help");
const deviceEntry = find("#device-entry");
const loginButtons = login.querySelectorAll("button");
const loginApproval = find("#approve-parent-login");
const confirmLoginApproval = find("#confirm-parent-approval");
const loginApprovalStatus = find("#approve-login-status");
const dashboard = find("#parent-dashboard");
const removeDialog = find("#remove-device");
let challenge = "";
let checkLoginTimer;
let checkLoginInProgress = false;
let checkLoginStarted = 0;
let checkLoginDelay = 5000;
let loginActionPending = false;
let pendingApproval;
let consentVersion;
let pendingRemoval;
const pairing = bindParentPairing({ refreshDashboard, consentVersion: () => consentVersion, status });

const modes = { game: "Gra", learn: "Nauka", timed: "Na czas" };
const date = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });

function add(parent, tag, content) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  parent.append(node);
  return node;
}

async function act(button, action, errors = {}) {
  button.disabled = true;
  status.textContent = "";
  try { await action(); }
  catch (error) {
    if (error.status === 401) {
      dashboard.hidden = true;
      showSignIn();
    }
    status.textContent = errors[error.status] ?? (
      error.status === 429 ? "Za dużo prób. Odczekaj kilka minut i spróbuj ponownie." :
      error.status === 401 ? "Zaloguj się ponownie." :
      "Chwilowo nie udało się wykonać tej czynności. Spróbuj ponownie."
    );
  } finally { button.disabled = false; }
}

function renderDevices(devices) {
  const container = find("#linked-devices");
  container.replaceChildren();
  if (!devices.length) add(container, "p", "Na tym koncie nie ma jeszcze połączonych urządzeń.");
  for (const device of devices) {
    const card = add(container, "article");
    card.className = "connected-device";
    add(card, "h3", device.label);
    if (!device.rounds.length) {
      add(card, "p", "Wynik pojawi się po ukończeniu pierwszej rundy na połączonym urządzeniu.");
    } else {
      const rounds = add(card, "ul");
      for (const round of device.rounds) {
        const row = add(rounds, "li");
        add(row, "strong", `${round.topic} · ${round.score}/${round.total}`);
        add(row, "small", [
          date.format(round.finishedAt), modes[round.mode],
          round.level && `Poziom ${round.level}`,
          round.review ? "Powtórka błędów" : null,
          round.mode === "game" ? `Monety: ${round.coins}` : null,
        ].filter(Boolean).join(" · "));
        if (round.mistakes.length) add(row, "small", "Do powtórki · " + round.mistakes.join(", "));
      }
    }
    const remove = add(card, "button", "Odłącz urządzenie");
    remove.type = "button";
    remove.className = "parent-secondary";
    remove.addEventListener("click", () => {
      pendingRemoval = { device, button: remove };
      removeDialog.returnValue = "";
      removeDialog.showModal();
    });
  }
}

async function refreshDashboard() {
  try {
    const data = await familyRequest(api, "stan");
    consentVersion = data.consentVersion;
    renderDevices(data.devices);
    if (challenge) resetLoginForm();
    login.hidden = true;
    dashboard.hidden = false;
    deviceEntry.hidden = false;
  } catch (error) {
    if (error.status !== 401) throw error;
    dashboard.hidden = true;
    showSignIn();
  }
}

function showSignIn() {
  login.hidden = false;
  deviceEntry.hidden = emailForm.hidden;
}

function resetLoginForm() {
  clearTimeout(checkLoginTimer);
  challenge = "";
  waitingForLink.hidden = true;
  compareLoginNumber.hidden = true;
  compareLoginNumber.open = false;
  loginHelp.open = false;
  codeForm.hidden = true;
  codeForm.reset();
  emailForm.hidden = false;
  deviceEntry.hidden = login.hidden;
}

async function showParentDashboard() {
  await refreshDashboard();
  if (dashboard.hidden) return;
  status.textContent = "";
  if (!document.querySelector("dialog[open]")) {
    find("#parent-results-title").focus();
  }
}

function scheduleLoginCheck() {
  clearTimeout(checkLoginTimer);
  if (!challenge || compareLoginNumber.hidden || document.hidden) return;
  checkLoginTimer = setTimeout(pollParentLogin, checkLoginDelay);
}

async function pollParentLogin() {
  if (checkLoginInProgress || !challenge || document.hidden) return;
  if (Date.now() - checkLoginStarted >= 10 * 60 * 1000) {
    status.textContent = "Minęło 10 minut. Wyślij nowy e-mail do logowania.";
    return;
  }
  const pending = challenge;
  checkLoginInProgress = true;
  try {
    const data = await familyRequest(api, "sprawdz-logowanie", { data: { challenge: pending } });
    if (data.ok) {
      await showParentDashboard();
      return;
    }
    if (pending !== challenge) return;
    checkLoginDelay = 5000;
  } catch (error) {
    if (pending !== challenge) return;
    if (error.status === 403) {
      // Inna karta mogła zalogować się linkiem lub zakończyć tę próbę.
      compareLoginNumber.hidden = true;
      await refreshDashboard();
      if (pending === challenge) status.textContent = "Ta próba logowania już się zakończyła. Wyślij nowy e-mail.";
    } else {
      checkLoginDelay = Math.min(checkLoginDelay * 2, 30000);
    }
  } finally {
    checkLoginInProgress = false;
    scheduleLoginCheck();
  }
}

document.addEventListener("visibilitychange", scheduleLoginCheck);

async function actOnLogin(button, action, errors) {
  if (loginActionPending) return;
  loginActionPending = true;
  for (const control of loginButtons) control.disabled = true;
  emailInput.readOnly = true;
  try {
    await act(button, action, errors);
  } finally {
    for (const control of loginButtons) control.disabled = false;
    emailInput.readOnly = false;
    loginActionPending = false;
  }
}

function sendLoginMail(button, method) {
  const isCode = method === "kod";
  const previousChallenge = challenge;
  return actOnLogin(button, async () => {
    const data = await familyRequest(api, "wyslij-kod", { data: { email: emailInput.value.trim(), metoda: method } });
    if (login.hidden || challenge !== previousChallenge) return;
    challenge = data.challenge;
    checkLoginStarted = Date.now();
    checkLoginDelay = 5000;
    compareLoginNumber.hidden = !data.numer;
    compareLoginNumber.open = false;
    loginHelp.open = false;
    find("#parent-login-number").textContent = data.numer ?? "";
    emailForm.hidden = true;
    deviceEntry.hidden = true;
    waitingForLink.hidden = isCode;
    codeForm.hidden = !isCode;
    codeForm.reset();
    scheduleLoginCheck();
    if (isCode) {
      status.textContent = "Wysłaliśmy kod. Jest ważny przez 10 minut.";
      find("#mail-code").focus();
    } else {
      find("#check-mail-title").focus();
    }
  }, { 400: "Wpisz poprawny adres e-mail." });
}

emailForm.addEventListener("submit", event => {
  event.preventDefault();
  void sendLoginMail(find("#send-login-link"), "link");
});
find("#resend-login-link").addEventListener("click", event => void sendLoginMail(event.currentTarget, "link"));
find("#send-login-code").addEventListener("click", event => void sendLoginMail(event.currentTarget, "kod"));
find("#resend-login-code").addEventListener("click", event => void sendLoginMail(event.currentTarget, "kod"));

codeForm.addEventListener("submit", event => {
  event.preventDefault();
  const input = find("#mail-code");
  void actOnLogin(event.submitter ?? codeForm.querySelector('button[type="submit"]'), async () => {
    await familyRequest(api, "zaloguj", { data: { challenge, code: input.value.trim() } });
    await showParentDashboard();
  }, { 403: "Wpisano nieprawidłowy kod.", 429: "Kod wygasł lub wykorzystano próby. Wyślij nowy kod." });
});

async function signInFromEmail(fragment) {
  // Przeglądarka może przygotować stronę jeszcze przed otwarciem linku.
  if (document.prerendering) {
    await new Promise(resolve => document.addEventListener("prerenderingchange", resolve, { once: true }));
  }
  history.replaceState(history.state, "", location.pathname + location.search);

  const link = /^#logowanie=([a-f0-9]{48})\.([a-f0-9]{64})$/.exec(fragment);
  if (!link) {
    status.textContent = "Link jest niepełny. Wyślij nowy e-mail do logowania.";
    return;
  }
  status.textContent = "Logowanie…";
  try {
    const data = { challenge: link[1], token: link[2] };
    const result = await familyRequest(api, "zaloguj-linkiem", { data });
    if (result.numer) {
      pendingApproval = { ...data, numer: result.numer };
      find("#approve-login-number").textContent = result.numer;
      loginApprovalStatus.hidden = true;
      if (!loginApproval.open) loginApproval.showModal();
      status.textContent = "";
      return;
    }
  } catch (error) {
    status.textContent = error.status === 403
      ? "Link wygasł lub został już użyty. Wyślij nowy e-mail do logowania."
      : "Nie udało się otworzyć linku. Wyślij nowy link do logowania.";
    return;
  }
  await showParentDashboard();
}

confirmLoginApproval.addEventListener("click", async () => {
  if (!pendingApproval) return;
  confirmLoginApproval.disabled = true;
  loginApprovalStatus.hidden = true;
  try {
    await familyRequest(api, "potwierdz-link", { data: pendingApproval });
    pendingApproval = undefined;
    loginApproval.close();
    status.textContent = "Gotowe. Panel otworzy się na drugim urządzeniu.";
  } catch (error) {
    loginApprovalStatus.textContent = error.status === 403
      ? "Ta próba wygasła lub została już użyta. Zacznij logowanie ponownie na drugim urządzeniu."
      : "Nie udało się potwierdzić logowania. Spróbuj ponownie.";
    loginApprovalStatus.hidden = false;
  } finally {
    confirmLoginApproval.disabled = false;
  }
});

find("#cancel-parent-approval").addEventListener("click", () => loginApproval.close());
loginApproval.addEventListener("close", () => {
  if (pendingApproval) status.textContent = "Potwierdzenie anulowane.";
  pendingApproval = undefined;
});

function restartLogin() {
  if (loginActionPending) return;
  resetLoginForm();
  status.textContent = "";
  emailInput.focus();
}

find("#restart-login").addEventListener("click", restartLogin);
find("#restart-link-login").addEventListener("click", restartLogin);

removeDialog.addEventListener("close", () => {
  if (removeDialog.returnValue !== "remove" || !pendingRemoval) return;
  const { device, button } = pendingRemoval;
  pendingRemoval = null;
  void act(button, async () => {
    await familyRequest(api, "odlacz", { data: { id: device.id } });
    await refreshDashboard();
    await pairing.refreshDevice();
    status.textContent = "Urządzenie odłączone. Usunięto jego historię online.";
  });
});

find("#logout-parent").addEventListener("click", event => {
  void act(event.currentTarget, async () => {
    await familyRequest(api, "wyloguj", { data: {} });
    dashboard.hidden = true;
    pairing.closeOwnerPairing();
    resetLoginForm();
    emailForm.reset();
    showSignIn();
    status.textContent = "Wylogowano z panelu rodzica.";
  });
});

find("#refresh-parent").addEventListener("click", event => {
  void act(event.currentTarget, refreshDashboard);
});

function showSyncError() {
  status.textContent = "Synchronizacja jest chwilowo niedostępna. Możesz wrócić do gry lub odświeżyć tę stronę.";
}

function isSignInLink() {
  return location.hash.startsWith("#logowanie=");
}

window.addEventListener("hashchange", () => {
  if (!isSignInLink()) return;
  void openParentLogin().catch(showSyncError);
});

async function openParentLogin() {
  await signInFromEmail(location.hash);
  if (dashboard.hidden) await refreshDashboard();
}

const parentView = isSignInLink() ? openParentLogin() : refreshDashboard();
Promise.all([parentView, pairing.initialize()]).catch(showSyncError);
