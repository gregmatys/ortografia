import { playerKey } from "./learning-history.js";
import { readRounds } from "./player-progress.js?v=sciezka";
import { roundId } from "./platform.js";
import { normalizePlayerName } from "./quiz-rules.js?v=nowe-slowa";
import { appStorage } from "./storage.js";

const selectionKey = "ortolama-profile-v1";
const namePrefix = "ortolama-profile-name-v1:";

// Starsze wersje przypisywały rundy do stałych identyfikatorów.
// Pozwól nazwać wyłącznie istniejące zapisy, bez kopiowania wyników.
function previousGames(names) {
  const history = new Set(readRounds().map(round => round.profile ?? ""));
  const games = new Map();
  for (const [id, label] of [["", "Słońce"], ["moon", "Księżyc"], ["frog", "Żabka"], ["rainbow", "Tęcza"]]) {
    if (names.has(id)) continue;
    const key = "ortolama-active-round-v1" + (id ? ":" + id : "");
    if (history.has(id) || appStorage.getItem(key)) games.set(id, label);
  }
  return games;
}

export function setupLocalProfiles({ open, close }) {
  const names = new Map();
  for (const key of appStorage.keys()) {
    if (!key.startsWith(namePrefix)) continue;
    const id = key.slice(namePrefix.length);
    const name = normalizePlayerName(appStorage.getItem(key));
    if (name) names.set(id, name);
  }
  const previous = previousGames(names);
  const saved = appStorage.getItem(selectionKey) ?? "";
  let selected = names.has(saved) ? saved : names.keys().next().value;
  let restoring = null;

  const trigger = document.querySelector("#local-profile");
  const displayName = document.querySelector("#local-profile-name");
  const title = document.querySelector("#players-title");
  const intro = document.querySelector("#profile-intro");
  const heading = document.querySelector("#profile-heading");
  const picker = document.querySelector("#profile-picker");
  const list = document.querySelector("#profile-list");
  const add = document.querySelector("#add-profile");
  const form = document.querySelector("#new-profile");
  const input = document.querySelector("#new-profile-name");
  const error = document.querySelector("#new-profile-error");
  const submit = form.querySelector("button[type=submit]");
  const cancelButton = document.querySelector("#cancel-profile");
  const previousList = document.querySelector("#previous-games");
  const previousGame = document.querySelector("#previous-game");

  function finish(id) {
    const first = selected === undefined;
    const changed = selected !== id;
    if (changed) {
      appStorage.setItem(selectionKey, id);
      selected = id;
      displayName.textContent = names.get(id);
    }
    document.body.classList.remove("first-player");
    close(changed, first);
    if (!first) trigger.focus({ preventScroll: true });
  }

  function clearError() {
    input.removeAttribute("aria-invalid");
    error.hidden = true;
  }

  function showForm(create, previousId = null) {
    const first = selected === undefined;
    restoring = previousId;
    previousGame.hidden = restoring === null;
    previousGame.textContent = restoring === null ? "" : "Zachowasz postępy z profilu „" + previous.get(restoring) + "”.";
    intro.hidden = !first;
    heading.hidden = first;
    heading.textContent = create ? "Nowy gracz" : "Wybierz gracza";
    cancelButton.hidden = first;
    submit.textContent = first ? "Dalej" : "Dodaj";
    submit.classList.toggle("path-primary", first);
    submit.classList.toggle("key-mint", !first);
    picker.hidden = create;
    form.hidden = !create;
    input.value = "";
    clearError();
  }

  trigger.hidden = false;
  displayName.textContent = names.get(selected);
  function showPicker() {
    list.replaceChildren();
    for (const [id, name] of names) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      if (id === selected) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => finish(id));
      list.append(button);
    }
    previousList.hidden = !previous.size;
    previousList.open = false;
    const games = previousList.querySelector("div");
    games.replaceChildren();
    for (const [id, label] of previous) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "soft-button";
      button.textContent = label;
      button.addEventListener("click", () => {
        showForm(true, id);
        input.focus();
      });
      games.append(button);
    }
    showForm(false);
    open();
    title.focus({ preventScroll: true });
  }
  trigger.addEventListener("click", showPicker);
  document.querySelector("#players-back").addEventListener("click", () => finish(selected));
  add.addEventListener("click", () => {
    showForm(true);
    input.focus();
  });
  function cancel() {
    if (selected === undefined) return;
    if (form.hidden) return finish(selected);
    showForm(false);
    add.focus();
  }
  cancelButton.addEventListener("click", cancel);
  document.querySelector("#players-screen").addEventListener("keydown", event => {
    if (event.key === "Escape") cancel();
  });
  input.addEventListener("input", clearError);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = normalizePlayerName(input.value);
    if (!name || [...names.values()].some(other => playerKey(other) === playerKey(name))) {
      error.textContent = name ? "Ten gracz już jest na liście. Wybierz inne imię." :
        "Wpisz imię lub pseudonim bez cyfr i symboli.";
      error.hidden = false;
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    const id = restoring ?? roundId();
    appStorage.setItem(namePrefix + id, name);
    names.set(id, name);
    previous.delete(id);
    finish(id);
  });
  return {
    welcome() {
      document.body.classList.add("first-player");
      showForm(true, previous.has(saved) ? saved : null);
      open();
      title.focus({ preventScroll: true });
    },
    get id() { return selected; },
    get name() { return names.get(selected); },
  };
}
