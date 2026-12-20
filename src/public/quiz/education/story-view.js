import { stories } from "./stories.js";
import { targets, words } from "./catalog.js";

// Tylko głosy zainstalowane lokalnie. Brak głosu nie blokuje czytania.
function listen(lines, paper, part, audio, wait = true) {
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return;
  const voice = synth.getVoices().find(v => v.localService && /^pl(-|_|$)/i.test(v.lang));
  if (!voice) {
    if (wait && synth.addEventListener) {
      const ready = () => {
        if (paper.isConnected) listen(lines, paper, part, audio, false);
      };
      synth.addEventListener("voiceschanged", ready, { once: true });
      window.setTimeout(() => synth.removeEventListener("voiceschanged", ready), 10000);
    }
    return;
  }
  const speak = text => {
    audio.pause();
    synth.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = .82;
    synth.speak(speech);
  };
  const full = part("button", "Posłuchaj całości", "key key-blue");
  full.onclick = () => speak(lines.map(line => line.text).join(" "));
  const selected = part("button", "Powtórz zdanie", "key key-blue");
  const sentences = [...paper.children];
  const index = sentences.findIndex(line => line.querySelector("mark"));
  selected.onclick = () => speak(lines[index].text);
  for (const [i, line] of sentences.entries()) {
    line.tabIndex = 0;
    line.setAttribute("role", "button");
    line.title = "Posłuchaj zdania";
    line.onclick = () => speak(lines[i].text);
    line.onkeydown = e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); line.click(); }
    };
  }
  const controls = part("div", "", "read-aloud");
  controls.append(full, selected);
  paper.before(controls);
}

export function renderStory(task, r, slot, choose, part, saveDraft, audio, defer) {
  const writing = r.mechanic === "writing";
  const heading = part("h2", writing ? "Wpisz całe słowo" : "Czytanie z lukami");
  heading.tabIndex = -1;
  const later = part("button", "Na później", "soft-button");
  later.id = "defer-story";
  later.onclick = defer;
  const paper = part("p", "", "path-paper story-text");
  const { sentences } = stories.find(s => s.id === r.storyId);
  let current;
  for (const line of sentences) {
    const index = r.slots.findIndex(s => s.targetId === line.targetId);
    const span = part("span", line.text);
    if (index >= r.attempts.length) {
      const q = targets.get(line.targetId).question;
      const word = part(index === r.attempts.length ? "mark" : "strong", writing ? "____" : q.before + "…" + q.after);
      word.setAttribute("aria-label", writing ? "brakujące słowo" : q.before + " luka " + q.after);
      span.replaceChildren(line.before, word, line.after);
      if (index === r.attempts.length) current = word;
    }
    paper.append(span, " ");
  }
  const q = targets.get(slot.targetId).question;
  const group = part("div", "", "choice-row");
  const buttons = writing ? [] : q.options.map((option, i) => {
    const button = part("button", option, "key answer " + (i ? "key-blue" : "key-lavender"));
    button.dataset.answer = option;
    button.onclick = () => choose(button);
    group.append(button);
    return button;
  });
  if (writing) {
    const asset = words.get(targets.get(slot.targetId).wordId);
    group.className = "write-word";
    const cue = part("button", "", "word-cue");
    cue.setAttribute("aria-label", "Posłuchaj brakującego słowa");
    const picture = new Image(58, 58);
    picture.src = new URL("../" + asset.illustration, import.meta.url);
    picture.alt = "";
    const speaker = new Image(18, 18);
    speaker.src = "/quiz/replay-speaker.svg";
    speaker.alt = "";
    cue.append(picture, speaker);
    cue.onclick = () => {
      window.speechSynthesis?.cancel();
      audio.src = asset.audio;
      void audio.play().catch(() => {});
    };
    const field = part("input", "");
    field.placeholder = "Wpisz słowo";
    field.setAttribute("aria-label", "Brakujące słowo");
    field.autocomplete = "off";
    field.autocapitalize = "none";
    field.setAttribute("autocorrect", "off");
    field.spellcheck = false;
    field.maxLength = 24;
    field.enterKeyHint = "done";
    field.value = r.draft ?? "";
    const check = part("button", "Sprawdź", "key key-blue");
    check.disabled = !field.value;
    field.oninput = () => {
      saveDraft(slot.id, field.value);
      field.value = r.draft;
      check.disabled = !field.value;
    };
    check.onclick = () => {
      check.dataset.answer = field.value;
      choose(check);
      delete check.dataset.answer;
    };
    field.onkeydown = e => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); check.click(); }
    };
    group.append(cue, field, check);
    buttons.push(check);
  }
  task.append(heading, paper, group, later);
  listen(sentences, paper, part, audio);
  heading.setAttribute("aria-label", heading.textContent + ". " + current.parentNode.textContent.replace(writing ? "____" : "…", " luka "));
  heading.focus({ preventScroll: true });
  return { buttons, reveal() {
    window.speechSynthesis?.cancel();
    if (writing) {
      audio.pause();
      group.querySelector("input").value = q.word;
      group.querySelector("input").disabled = true;
      group.querySelector(".word-cue").disabled = true;
    }
    current.removeAttribute("aria-label");
    current.textContent = q.word;
    later.disabled = true;
  } };
}
