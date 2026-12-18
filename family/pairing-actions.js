const errors = {
  400: "Wpisz sześć cyfr kodu połączenia.",
  401: "Zaloguj się ponownie w panelu rodzica.",
  403: "Kod wygasł lub został już użyty. Poproś o nowy kod połączenia.",
  404: "Ta prośba o połączenie już się zakończyła.",
  409: "To urządzenie jest już połączone lub kod jest używany. Sprawdź ekran rodzica.",
  429: "Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.",
  507: "Przeglądarka blokuje zapis potrzebny do połączenia.",
};

export function message(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

export function errorText(error, overrides = {}) {
  if (navigator.onLine === false) return "Połącz się z internetem i spróbuj ponownie.";
  return overrides[error.status] ?? errors[error.status] ?? "Chwilowo nie udało się połączyć. Spróbuj ponownie.";
}

export async function perform(button, reporting, operation, overrides) {
  button.disabled = true;
  reporting("");
  try { await operation(); }
  catch (error) { reporting(errorText(error, overrides)); }
  finally { button.disabled = false; }
}

export function watchPairing(check, failed) {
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
