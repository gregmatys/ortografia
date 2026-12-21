import { icon as I } from "./icons.js";
import { llama, mark, pic, spark } from "./design.js";
import { stories } from "./stories.js";
import { targets, words } from "./catalog.js";
import { deferButton, playRecording } from "./story-view.js";

function cover(id) {
  const prop = {
    piknik: '<i class="blanket"></i>' + pic("chleb", 13, "loaf") + pic("herbata", 15, "tea"),
    drzemka: pic("hamak", 32, "hammock"),
    koncert: pic("roza", 18, "rose") + '<i class="notes">♫</i>',
  }[id];
  return `<div class="story-cover ${id}" aria-hidden="true">
    <div class="story-sky"><i class="sun"></i>${pic("chmura", 21, "cloud")}
      <i class="ridge"></i><i class="meadow"></i></div>
    ${llama(id === "drzemka" ? "think" : "stand", 35)}${prop}
    ${spark(-4, 9, 4) + spark(60, 25, 3) + spark(56, 4, 2, "#fff")}
  </div><h2 class="story-name" id="story-title"><span class="sr-only">Dyktando. </span>${id[0].toUpperCase()+id.slice(1)}</h2>`;
}

function options({ part, head, audio, field, story, typingHelp, defer }) {
  const sound = head.querySelector(".audio-switch");
  const open = part("button", "", "ic story-more");
  open.innerHTML = I("ellipsis");
  open.setAttribute("aria-label", "Opcje dyktanda");
  open.setAttribute("aria-haspopup", "dialog");
  sound.replaceWith(open);
  const dialog = part("dialog", "", "story-dialog");
  dialog.setAttribute("aria-labelledby", "story-options-title");
  const panel = part("div", "", "story-panel");
  const title = part("h2", "Opcje dyktanda");
  title.id = "story-options-title";
  const close = part("button", "", "ic disc");
  close.setAttribute("aria-label", "Wróć do zdania");
  close.innerHTML = I("x");
  close.onclick = () => dialog.close();
  const full = part("button", "Posłuchaj całości");
  full.insertAdjacentHTML("afterbegin", I("headphones"));
  full.onclick = () => playRecording(audio, story.audio);
  const settings = part("div", "", "story-settings");
  settings.append(full);
  typingHelp.attach(field, settings);
  const help = settings.querySelector(".typing-trigger");
  help.addEventListener("click", () => dialog.close(), { capture: true });
  sound.className = "audio-switch";
  sound.append("Dźwięki gry");
  settings.append(sound);
  const later = deferButton(part, defer);
  if (later) settings.append(later);
  panel.append(close, title, settings);
  dialog.append(panel);
  open.onclick = () => {
    audio.pause();
    help.hidden = field.disabled;
    if (later) later.hidden = field.disabled;
    dialog.showModal();
  };
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => audio.pause();
  return { dialog, open };
}

// Pasek postępu i przycisk pozostają nad klawiaturą. Przewijamy wyłącznie opowieść.
function fitStory(scroll, field) {
  const viewport = window.visualViewport;
  const root = document.documentElement;
  root.classList.add("writing-story");
  // Zachowaj miejsce czytania, jeśli dziecko wróciło do wcześniejszych zdań.
  let atEnd = true;
  function rememberPosition() {
    atEnd = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 2;
  }
  scroll.addEventListener("scroll", rememberPosition, { passive: true });
  function resize() {
    if (!viewport || viewport.scale > 1) return;
    root.style.setProperty("--story-height", viewport.height + "px");
    root.style.setProperty("--story-top", viewport.offsetTop + "px");
    if (atEnd || document.activeElement === field) scroll.scrollTop = scroll.scrollHeight;
  }
  resize();
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", resize);
  return () => {
    scroll.removeEventListener("scroll", rememberPosition);
    viewport?.removeEventListener("resize", resize);
    viewport?.removeEventListener("scroll", resize);
    root.classList.remove("writing-story");
    root.style.removeProperty("--story-height");
    root.style.removeProperty("--story-top");
  };
}

export function createDictation({ task, head, part, round, choose, saveDraft, el, defer }) {
  const story = stories.find(s => s.id === round.storyId);
  const audio = el.wordAudio;
  const scroll = part("div", "", "story-scroll");
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-labelledby", "story-title");
  scroll.tabIndex = 0;
  const front = part("div", "", "story-front");
  front.innerHTML = cover(story.id);
  const text = part("div", "", "story-body");
  const lines = part("div", "", "story-lines");
  const entry = part("div", "", "write-word");
  const prompt = "Wpisz brakujące słowo";
  const heading = part("h3", prompt);
  heading.setAttribute("aria-live", "polite");
  heading.tabIndex = -1;
  const row = part("div", "", "story-entry");
  const picture = part("button", "", "word-cue");
  picture.title = "Posłuchaj brakującego słowa";
  picture.setAttribute("aria-label", picture.title);
  const image = new Image(76, 76);
  image.alt = "";
  picture.append(image);
  const bubble = part("div", "", "sentence-bubble");
  const listen = part("button", "", "sentence-cue");
  listen.innerHTML = I("volume-2");
  listen.setAttribute("aria-label", "Posłuchaj zdania");
  const label = part("label", "", "sentence");
  const before = part("span", "");
  before.id = "sentence-start";
  const blank = part("span", "", "writefield");
  const field = part("input", "");
  field.setAttribute("aria-label", "Brakujące słowo");
  field.setAttribute("aria-describedby", before.id);
  field.autocomplete = "off";
  field.autocapitalize = "none";
  field.setAttribute("autocorrect", "off");
  field.spellcheck = false;
  field.maxLength = 24;
  field.enterKeyHint = "done";
  const punctuation = part("span", "");
  blank.append(field);
  blank.insertAdjacentHTML("beforeend", I("pencil"));
  blank.append(punctuation);
  label.append(before, blank);
  bubble.append(listen, label);
  row.append(picture, bubble);
  entry.append(heading, row);
  text.append(lines, entry);
  scroll.append(front, text);

  const check = part("button", "Sprawdź", "key primary");
  const menu = options({ head, part, audio, field, story, typingHelp: el.typingHelp, defer });
  task.append(scroll, check, menu.dialog);
  const releaseViewport = fitStory(scroll, field);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let cursor = 0, pending;
  function follow(animate) {
    window.cancelAnimationFrame(pending);
    pending = window.requestAnimationFrame(() => {
      scroll.scrollTo({ top: scroll.scrollHeight, behavior: animate && !reduced.matches ? "smooth" : "instant" });
    });
  }

  // Kursor liczy zdania w nagraniu, także te bez luki. Numer zadania ich nie liczy.
  function appendThrough(end) {
    while (cursor < end) {
      const line = story.sentences[cursor++];
      const sentence = part("button", "", "story-line");
      const text = part("span", line.text);
      sentence.innerHTML = I("volume-2");
      sentence.append(text);
      sentence.title = "Posłuchaj zdania";
      sentence.onclick = () => playRecording(audio, line.audio);
      lines.append(sentence);
    }
  }

  function setPrompt(text) {
    heading.textContent = text;
    heading.setAttribute("aria-label", text + ". " + before.textContent + "luka" + punctuation.textContent);
  }
  function tryAgain() {
    updateField();
    field.focus({ preventScroll: true });
    field.select();
    follow(false);
    if (el.soundEffects.checked) picture.click();
  }
  function updateField() {
    // Podwójne stuknięcie lub kolejny Enter bez edycji nie są drugą próbą.
    const waiting = round.writingRetry === "waiting";
    check.disabled = !field.value || waiting;
    const message = waiting ? "To chyba inne słowo" : prompt;
    if (heading.textContent !== message) setPrompt(message);
    blank.classList.toggle("is-empty", !field.value);
  }
  check.onclick = () => {
    if (menu.dialog.open) return;
    check.dataset.answer = field.value;
    choose(check);
    delete check.dataset.answer;
  };
  field.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      check.click();
    }
  };
  field.onfocus = () => follow(false);

  function step(slot) {
    const target = targets.get(slot.targetId);
    const asset = words.get(target.wordId);
    const index = story.sentences.findIndex(s => s.targetId === slot.targetId);
    const line = story.sentences[index];
    const continuing = cursor > 0;
    lines.querySelector(".fresh")?.classList.remove("fresh");
    appendThrough(index);
    entry.hidden = check.hidden = field.disabled = false;
    delete check.dataset.state;
    before.textContent = line.before;
    punctuation.textContent = line.after;
    image.src = new URL("../" + asset.illustration, import.meta.url);
    picture.onclick = () => playRecording(audio, asset.audio);
    listen.onclick = () => playRecording(audio, line.audio);
    field.value = round.draft ?? "";
    field.oninput = () => {
      saveDraft(slot.id, field.value);
      if (field.value !== round.draft) field.value = round.draft;
      updateField();
    };
    setPrompt(prompt);
    updateField();
    heading.focus({ preventScroll: true });
    follow(continuing);
    if (el.soundEffects.checked) playRecording(audio, line.audio);
    return { buttons: [check], reveal() {
      audio.pause();
      field.disabled = check.hidden = entry.hidden = true;
      appendThrough(index + 1);
      const completed = lines.lastElementChild;
      completed.lastElementChild.innerHTML = line.before + mark(target.question) + line.after;
      completed.querySelector("mark").classList.add("fresh");
      if (round.attempts.length === round.slots.length) appendThrough(story.sentences.length);
      follow(true);
    } };
  }
  return { step, tryAgain, dispose() {
    window.cancelAnimationFrame(pending);
    releaseViewport();
    if (menu.dialog.open) menu.dialog.close();
    menu.open.remove();
    task.replaceChildren();
  } };
}
