import { icon as I } from "./icons.js";
import { stories } from "./stories.js";
import { targets, words } from "./catalog.js";

function listen(story, paper, part, audio) {
  const play = url => {
    audio.pause();
    window.speechSynthesis?.cancel();
    if (audio.src !== url || audio.error) audio.src = url;
    else audio.currentTime = 0;
    void audio.play().catch(() => {});
  };
  const full = part("button", "Posłuchaj całości", "tagbutton");
  full.onclick = () => play(story.audio);
  const selected = part("button", "Powtórz zdanie", "tagbutton");
  full.insertAdjacentHTML("afterbegin", I("headphones"));
  selected.insertAdjacentHTML("afterbegin", I("volume-2"));
  const sentences = [...paper.children];
  const index = sentences.findIndex(line => line.querySelector("mark"));
  selected.onclick = () => play(story.sentences[index].audio);
  for (const [i, line] of sentences.entries()) {
    line.tabIndex = 0;
    line.setAttribute("role", "button");
    line.title = "Posłuchaj zdania";
    line.onclick = () => play(story.sentences[i].audio);
    line.onkeydown = e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); line.click(); }
    };
  }
  const controls = part("div", "", "read-aloud");
  controls.append(full, selected);
  paper.after(controls);
}

export function renderStory(task, r, slot, choose, part, saveDraft, audio, defer) {
  const writing = r.mechanic === "writing";
  const heading = part("h2", writing ? "Wpisz całe słowo" : "Czytanie z lukami");
  heading.tabIndex = -1;
  heading.className = "sr-only";
  const later = part("button", "Na później", "tinybtn");
  later.insertAdjacentHTML("afterbegin",I("bookmark"));
  later.id = "defer-story";
  later.onclick = defer;
  const paper = part("p", "", "page rings booklet story-text");
  const story = stories.find(s => s.id === r.storyId);
  const { sentences } = story;
  let current;
  for (const line of sentences) {
    const index = r.slots.findIndex(s => s.targetId === line.targetId);
    const span = part("span", line.text, "fragment current");
    if (index >= r.attempts.length) {
      span.className = index === r.attempts.length ? "fragment focus" : "fragment";
      const q = targets.get(line.targetId).question;
      const word = part(index === r.attempts.length ? "mark" : "strong", writing ? "____" : q.before + "…" + q.after);
      word.setAttribute("aria-label", writing ? "brakujące słowo" : q.before + " luka " + q.after);
      span.replaceChildren(line.before, word, line.after);
      if (index === r.attempts.length) current = word;
    }
    paper.append(span, " ");
  }
  const q = targets.get(slot.targetId).question;
  const group = part("div", "", "choices");
  const buttons = writing ? [] : q.options.map((option, i) => {
    const button = part("button", option, "key answer " + (i ? "aqua" : "lilac"));
    button.dataset.answer = option;
    button.onclick = () => choose(button);
    group.append(button);
    return button;
  });
  if (writing) {
    const asset = words.get(targets.get(slot.targetId).wordId);
    group.className = "write-word writefield";
    const cue = part("button", "", "word-cue sayword");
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
    const check = part("button", "Sprawdź", "key primary");
    check.insertAdjacentHTML("beforeend", I("arrow-right"));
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
    group.append(cue, field);
    buttons.push(check);
  }
  task.append(heading, paper, group, later);
  listen(story, paper, part, audio);
  if (writing) {
    const note = part("p", "Przytrzymaj literę o lub a, żeby wybrać ó lub ą.", "typing-help");
    group.after(note,buttons[0]);
  }
  heading.setAttribute("aria-label", heading.textContent + ". " + current.parentNode.textContent.replace(writing ? "____" : "…", " luka "));
  heading.focus({ preventScroll: true });
  return { buttons, reveal() {
    window.speechSynthesis?.cancel();
    audio.pause();
    if (writing) {
      group.querySelector("input").value = q.word;
      group.querySelector("input").disabled = true;
      group.querySelector(".word-cue").disabled = true;
    }
    current.removeAttribute("aria-label");
    current.textContent = q.word;
    later.disabled = true;
  } };
}
