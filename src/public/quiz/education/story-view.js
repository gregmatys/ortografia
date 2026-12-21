import { icon as I } from "./icons.js";
import { stories } from "./stories.js";
import { targets, words } from "./catalog.js";
import { mark } from "./design.js";

function play(audio, url) {
  audio.pause();
  window.speechSynthesis?.cancel();
  if (audio.src !== url || audio.error) audio.src = url;
  else audio.currentTime = 0;
  void audio.play().catch(() => {});
}

// Ten sam tekst w czytaniu i w podglądzie dyktanda. Odsłaniamy tylko rozwiązane luki.
function storyPaper(story, r, part, audio) {
  const paper = part("div", "", "page rings booklet story-text");
  for (const line of story.sentences) {
    const index = r.slots.findIndex(s => s.targetId === line.targetId);
    const row = part("button", line.text, "fragment current");
    row.title = "Posłuchaj zdania";
    row.onclick = () => play(audio, line.audio);
    if (index >= r.attempts.length) {
      const current = index === r.attempts.length;
      const writing = r.mechanic === "writing";
      row.className = current ? "fragment focus" : "fragment";
      const q = targets.get(line.targetId).question;
      const word = part(current ? "mark" : "strong", writing ? "____" : q.before + "…" + q.after);
      word.setAttribute("aria-label", writing ? "brakujące słowo" : q.before + " luka " + q.after);
      row.replaceChildren(line.before, word, line.after);
    }
    paper.append(row);
  }
  return paper;
}

function dictation({ task, part, line, slot, r, choose, saveDraft, audio, paper, full, later }) {
  const target = targets.get(slot.targetId);
  const asset = words.get(target.wordId);
  const card = part("div", "", "page rings write-word");
  const sentence = part("button", "", "sentence-cue");
  const picture = new Image(120, 120);
  picture.src = new URL("../" + asset.illustration, import.meta.url);
  picture.alt = "";
  const listen = part("span", "Posłuchaj zdania");
  listen.insertAdjacentHTML("afterbegin", I("headphones"));
  sentence.append(picture, listen);
  sentence.onclick = () => play(audio, line.audio);

  const prompt = part("p", line.before, "sentence");
  prompt.id = "sentence-start";
  const reply = part("div", "", "writefield");
  const cue = part("button", "", "word-cue");
  cue.setAttribute("aria-label", "Posłuchaj brakującego słowa");
  cue.innerHTML = I("volume-2");
  cue.onclick = () => play(audio, asset.audio);
  const field = part("input", "");
  field.placeholder = "Wpisz słowo";
  field.setAttribute("aria-label", "Brakujące słowo");
  field.setAttribute("aria-describedby", prompt.id);
  field.autocomplete = "off";
  field.autocapitalize = "none";
  field.setAttribute("autocorrect", "off");
  field.spellcheck = false;
  field.maxLength = 24;
  field.enterKeyHint = "done";
  field.value = r.draft ?? "";
  reply.append(cue, field, part("span", line.after));
  card.append(sentence, prompt, reply);

  const check = part("button", "Sprawdź", "key primary");
  check.insertAdjacentHTML("beforeend", I("arrow-right"));
  check.disabled = !field.value;
  field.oninput = () => {
    saveDraft(slot.id, field.value);
    if (field.value !== r.draft) field.value = r.draft;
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

  const tools = part("div", "", "dictation-tools");
  const open = part("button", "Cała historyjka");
  open.insertAdjacentHTML("afterbegin", I("book-open"));
  open.setAttribute("aria-haspopup", "dialog");
  tools.append(open);
  const dialog = part("dialog", "", "story-dialog");
  dialog.setAttribute("aria-labelledby", "story-title");
  const panel = part("div", "", "story-panel");
  const title = part("h2", r.storyId[0].toUpperCase() + r.storyId.slice(1));
  title.id = "story-title";
  const close = part("button", "", "ic disc");
  close.setAttribute("aria-label", "Wróć do zdania");
  close.innerHTML = I("x");
  close.onclick = () => dialog.close();
  panel.append(close, title, paper, full);
  if (later) panel.append(later);
  dialog.append(panel);
  open.onclick = () => {
    audio.pause();
    dialog.showModal();
  };
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => audio.pause();
  task.append(card, check, tools, dialog);
  return { buttons: [check], field, tools, reveal() {
    field.disabled = true;
    sentence.replaceWith(picture);
    reply.hidden = true;
    prompt.innerHTML = line.before + mark(target.question) + line.after;
  } };
}

export function renderStory(task, r, slot, choose, part, saveDraft, audio, defer) {
  const writing = r.mechanic === "writing";
  const story = stories.find(s => s.id === r.storyId);
  const line = story.sentences.find(s => s.targetId === slot.targetId);
  const paper = storyPaper(story, r, part, audio);
  const current = paper.querySelector("mark");
  const heading = part("h2", writing ? "Wpisz brakujące słowo" : "Czytanie z lukami", "sr-only");
  heading.tabIndex = -1;
  const prompt = current.parentNode.textContent.replace(writing ? "____" : "…", writing ? "luka" : " luka ");
  heading.setAttribute("aria-label", heading.textContent + ". " + prompt);
  task.append(heading);
  const full = part("button", "Posłuchaj całości", "tagbutton");
  full.insertAdjacentHTML("afterbegin", I("headphones"));
  full.onclick = () => play(audio, story.audio);
  const later = defer && part("button", "Na później", "tinybtn");
  if (later) {
    later.insertAdjacentHTML("afterbegin", I("bookmark"));
    later.id = "defer-story";
    later.onclick = () => {
      later.closest("dialog")?.close();
      defer();
    };
  }
  const q = targets.get(slot.targetId).question;
  let exercise;
  if (writing) {
    exercise = dictation({ task, part, line, slot, r, choose, saveDraft, audio, paper, full, later });
  } else {
    const selected = part("button", "Powtórz zdanie", "tagbutton");
    selected.insertAdjacentHTML("afterbegin", I("volume-2"));
    selected.onclick = () => play(audio, line.audio);
    const controls = part("div", "", "read-aloud");
    controls.append(full, selected);
    const group = part("div", "", "choices");
    const buttons = q.options.map((option, i) => {
      const button = part("button", option, "key answer " + (i ? "aqua" : "lilac"));
      button.dataset.answer = option;
      button.onclick = () => choose(button);
      group.append(button);
      return button;
    });
    task.append(paper, controls, group);
    if (later) task.append(later);
    exercise = { buttons };
  }
  heading.focus({ preventScroll: true });
  return { ...exercise, reveal() {
    window.speechSynthesis?.cancel();
    audio.pause();
    heading.remove();
    exercise.reveal?.();
    current.removeAttribute("aria-label");
    current.textContent = q.word;
    if (later) later.disabled = true;
  } };
}
