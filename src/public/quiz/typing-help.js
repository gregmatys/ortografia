import { platform as runtime } from "./platform.js";
import { appStorage } from "./storage.js";

// Na ekranie dotykowym obie odmiany z są pod jednym klawiszem.
const letters = [["a","ą"], ["c","ć"], ["e","ę"], ["l","ł"], ["n","ń"], ["o","ó"], ["s","ś"]];
const layouts = {
  touch: {
    title: "Telefon i tablet",
    text: "Chcesz napisać ó? Przytrzymaj literkę o, a potem przesuń palec na ó!",
    tip: "Przytrzymaj literkę o i przesuń palec na ó.",
    legend: "Przytrzymaj literę",
    keys: [...letters, ["z","ź, ż"]],
  },
  windows: {
    title: "Windows", modifier: "AltGr", label: "prawy Alt",
    text: "Przytrzymaj prawy Alt i naciśnij odpowiednią literkę.",
    tip: "Żeby wpisać ó, przytrzymaj prawy Alt i naciśnij O.",
    legend: "Polski (programisty) · AltGr to prawy Alt",
  },
  mac: {
    title: "Mac", modifier: "Option", label: "⌥ Option",
    text: "Przytrzymaj Option i naciśnij odpowiednią literkę.",
    tip: "Żeby wpisać ó, przytrzymaj Option i naciśnij O.",
    legend: "Układ Polski Pro",
  },
};
const computerKeys = [...letters, ["x","ź"], ["z","ż"]];

function detectLayout() {
  if (runtime.native) return "touch";
  const { userAgent, platform, maxTouchPoints } = window.navigator;
  if (/iPhone|iPad|iPod|Android/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) return "touch";
  if (/Mac/.test(platform || userAgent)) return "mac";
  if (/Win/.test(platform || userAgent)) return "windows";
  return window.matchMedia("(pointer: coarse)").matches ? "touch" : "windows";
}

const keyboard = `<svg aria-hidden="true" width="23" height="19" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
  <rect x="1.5" y="3" width="21" height="14" rx="3"/>
  <path d="M5 7h.3m4.2 0h.3m4.2 0h.3m4.2 0h.3M5 10.3h.3m4.2 0h.3m4.2 0h.3m4.2 0h.3M8 13.5h8"/>
</svg>`;
const hand = `<svg class="typing-hand" viewBox="0 0 62 78" fill="none" stroke="#573352" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round">
  <path fill="#ffc48e" d="M15 42V9a6 6 0 0 1 12 0v19c1-8 12-7 12 1 2-6 10-4 10 2 4-4 10 0 10 6v8c0 11-7 13-7 20H24c-1-6-10-9-13-15L3 37c-4-7 4-11 9-5l3 5"/>
  <path stroke="#fff1d2" stroke-width="3" d="M19 11v9"/>
  <path d="M27 27v7m12-6v7m10-4v5"/>
  <rect x="21" y="61" width="34" height="14" rx="5" fill="#81e9f1"/>
  <path stroke="white" d="M26 65h20"/>
</svg>`;
const llama = '<span class="kropka" data-pose="think" aria-hidden="true"></span>';

function demo(mode) {
  const layout = layouts[mode];
  const touch = mode === "touch";
  const keys = touch ? `<div class="letter-strip"><kbd>i</kbd><kbd class="press-o">o</kbd><kbd>p</kbd>
    <div class="variants"><span>ö</span><span>ô</span><b>ó</b></div>${hand}</div>`
    : `<div class="computer-keys"><kbd class="modifier">${layout.label}</kbd> + <kbd class="press-o">O</kbd></div>`;
  const pairs = (layout.keys ?? computerKeys).map(([base, result]) => {
    const source = touch ? base : layout.modifier + " + " + base.toUpperCase();
    return `<li><span>${source}</span> <span class="to">→</span> <b>${result}</b></li>`;
  });
  return `<div class="typing-example" aria-hidden="true">${keys}
      <span class="typing-arrow">→</span><span class="typing-output"><b>ó</b></span></div>
    <h3>${layout.legend}</h3>
    <ul class="letter-pairs" role="list">${pairs.join("")}</ul>`;
}

// Jedna instrukcja dla wszystkich pól. Nie pobiera słowa, pytania ani wyniku.
export function createTypingHelp({ pause, resume }) {
  let mode = detectLayout();
  let dialog, source;
  const seen = new Set();

  function select(value) {
    mode = value;
    if (source.tip) source.tip.textContent = layouts[mode].tip;
    dialog.dataset.mode = mode;
    for (const button of dialog.querySelectorAll("[data-platform]")) {
      button.setAttribute("aria-pressed", String(button.dataset.platform === mode));
    }
    dialog.querySelector(".kropka-bubble").textContent = layouts[mode].text;
    dialog.querySelector(".typing-demo").innerHTML = demo(mode);
  }

  function fit() {
    // Po schowaniu klawiatury rozmiar widocznej części strony zmienia się asynchronicznie.
    const viewport = window.visualViewport;
    if (!viewport) return;
    dialog.style.setProperty("--visible-height", viewport.height + "px");
    dialog.style.setProperty("--visible-top", viewport.offsetTop + "px");
  }

  function close() {
    if (!source) return;
    const { field, start, end, direction } = source;
    source = null;
    window.visualViewport?.removeEventListener("resize", fit);
    window.visualViewport?.removeEventListener("scroll", fit);
    document.documentElement.classList.remove("typing-open");
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
    resume();
    // iOS otwiera klawiaturę tylko w ramach gestu użytkownika.
    if (field.isConnected && !field.disabled) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(start, end, direction);
      field.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function createDialog() {
    const panel = document.createElement("dialog");
    panel.id = "typing-help";
    panel.setAttribute("aria-labelledby", "typing-title");
    panel.setAttribute("aria-modal", "true");
    panel.innerHTML = `<div class="typing-card">
      <div class="typing-head"><h2 id="typing-title">Polskie litery</h2>
        <button type="button" class="typing-close" aria-label="Zamknij pomoc">×</button></div>
      <div class="typing-tabs" role="group" aria-label="Rodzaj klawiatury">
        ${Object.entries(layouts).map(([key,l]) => `<button type="button" data-platform="${key}">${l.title}</button>`).join("")}
      </div>
      <div class="typing-speech">${llama}<p class="kropka-bubble" aria-live="polite"></p></div>
      <div class="typing-demo"></div>
      <button type="button" class="key path-primary typing-done">Rozumiem!</button>
    </div>`;
    panel.addEventListener("cancel", e => { e.preventDefault(); close(); });
    panel.addEventListener("click", e => {
      if (e.target === panel || e.target.closest(".typing-done, .typing-close")) close();
      else if (e.target.dataset.platform) select(e.target.dataset.platform);
    });
    panel.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    document.body.append(panel);
    return panel;
  }

  function open(field, selection, tip) {
    if (source || field.disabled) return;
    source = { field, ...selection, tip };
    pause();
    field.blur();
    dialog ??= createDialog();
    select(mode);
    document.documentElement.classList.add("typing-open");
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
    fit();
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    dialog.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    dialog.querySelector(".typing-card").scrollTop = 0;
  }

  function firstTip(profile) {
    const key = "ortolama-typing-tip-v1:" + profile;
    if (seen.has(key)) return false;
    seen.add(key);
    try {
      if (appStorage.getItem(key)) return false;
      appStorage.setItem(key, "1");
    } catch { /* Bez dostępu do pamięci wskazówka pojawi się raz na sesję. */ }
    return true;
  }

  function attach(field, { after = field, profile } = {}) {
    const box = document.createElement("div");
    box.className = "typing-tools";
    if (profile !== undefined && firstTip(profile)) {
      box.innerHTML = `<div class="typing-speech" role="status">${llama}<p class="kropka-bubble">${layouts[mode].tip}</p></div>`;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "typing-trigger";
    button.setAttribute("aria-haspopup", "dialog");
    button.innerHTML = keyboard + "Jak wpisać polskie litery?";
    const selection = () => ({ start: field.selectionStart, end: field.selectionEnd, direction: field.selectionDirection });
    // Klawiatura ekranowa może się schować już przy dotknięciu przycisku.
    let beforeBlur;
    button.addEventListener("pointerdown", () => { beforeBlur = selection(); });
    button.addEventListener("pointercancel", () => { beforeBlur = null; });
    button.addEventListener("mousedown", e => e.preventDefault());
    button.addEventListener("click", e => {
      open(field, (e.detail && beforeBlur) || selection(), box.querySelector(".kropka-bubble"));
      beforeBlur = null;
    });
    box.append(button);
    after.after(box);
  }
  return { attach, get open() { return !!source; } };
}
