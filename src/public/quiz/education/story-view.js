import { icon as I } from "./icons.js";
import { stories } from "./stories.js";
import { targets } from "./catalog.js";

export function playRecording(audio, url) {
  audio.pause();
  window.speechSynthesis?.cancel();
  if (audio.src !== url || audio.error) audio.src = url;
  else audio.currentTime = 0;
  void audio.play().catch(() => {});
}

export function deferButton(part, defer) {
  if (!defer) return null;
  const later = part("button", "Na później", "tinybtn");
  later.insertAdjacentHTML("afterbegin", I("bookmark"));
  later.id = "defer-story";
  later.onclick = () => {
    later.closest("dialog")?.close();
    defer();
  };
  return later;
}

// Czytanie z lukami pokazuje od początku całą historyjkę.
export function renderStory(task, r, slot, choose, part, audio, defer) {
  const story = stories.find(s => s.id === r.storyId);
  const line = story.sentences.find(s => s.targetId === slot.targetId);
  const paper = part("div", "", "page rings booklet story-text");
  for (const sentence of story.sentences) {
    const index = r.slots.findIndex(s => s.targetId === sentence.targetId);
    const row = part("button", sentence.text, "fragment current");
    row.title = "Posłuchaj zdania";
    row.onclick = () => playRecording(audio, sentence.audio);
    if (index >= r.attempts.length) {
      const current = index === r.attempts.length;
      row.className = current ? "fragment focus" : "fragment";
      const q = targets.get(sentence.targetId).question;
      const word = part(current ? "mark" : "strong", q.before + "…" + q.after);
      word.setAttribute("aria-label", q.before + " luka " + q.after);
      row.replaceChildren(sentence.before, word, sentence.after);
    }
    paper.append(row);
  }
  const current = paper.querySelector("mark");
  const heading = part("h2", "Czytanie z lukami", "sr-only");
  heading.tabIndex = -1;
  heading.setAttribute("aria-label", heading.textContent + ". " + current.parentNode.textContent.replace("…", " luka "));
  const full = part("button", "Posłuchaj całości", "tagbutton");
  full.insertAdjacentHTML("afterbegin", I("headphones"));
  full.onclick = () => playRecording(audio, story.audio);
  const selected = part("button", "Powtórz zdanie", "tagbutton");
  selected.insertAdjacentHTML("afterbegin", I("volume-2"));
  selected.onclick = () => playRecording(audio, line.audio);
  const controls = part("div", "", "read-aloud");
  controls.append(full, selected);
  const q = targets.get(slot.targetId).question;
  const group = part("div", "", "choices");
  const buttons = q.options.map((option, i) => {
    const button = part("button", option, "key answer " + (i ? "aqua" : "lilac"));
    button.dataset.answer = option;
    button.onclick = () => choose(button);
    group.append(button);
    return button;
  });
  const later = deferButton(part, defer);
  const excerpt = part("div", "", "reading-page");
  excerpt.append(paper, controls);
  task.append(heading, excerpt, group);
  if (later) task.append(later);
  heading.focus({ preventScroll: true });
  return { buttons, reveal() {
    window.speechSynthesis?.cancel();
    audio.pause();
    heading.remove();
    current.removeAttribute("aria-label");
    current.textContent = q.word;
    if (later) later.disabled = true;
  } };
}
