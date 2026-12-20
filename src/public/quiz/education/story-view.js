import { stories } from "./stories.js";
import { targets } from "./catalog.js";

// Tylko głosy zainstalowane lokalnie. Brak głosu nie blokuje czytania.
function listen(lines, paper, part) {
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return;
  const voice = synth.getVoices().find(v => v.localService && /^pl(-|_|$)/i.test(v.lang));
  if (!voice) return;
  const speak = text => {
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
  let index = sentences.findIndex(line => line.querySelector("mark"));
  selected.onclick = () => speak(lines[index].text);
  for (const [i, line] of sentences.entries()) {
    line.tabIndex = 0;
    line.setAttribute("role", "button");
    line.title = "Posłuchaj zdania";
    line.onclick = () => { index = i; speak(lines[i].text); };
    line.onkeydown = e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); line.click(); }
    };
  }
  const controls = part("div", "", "read-aloud");
  controls.append(full, selected);
  paper.before(controls);
}

export function renderStory(task, r, slot, choose, part, defer) {
  const heading = part("h2", "Czytanie z lukami");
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
      const word = part(index === r.attempts.length ? "mark" : "strong", q.before + "…" + q.after);
      span.replaceChildren(line.before, word, line.after);
      if (index === r.attempts.length) current = word;
    }
    paper.append(span, " ");
  }
  const q = targets.get(slot.targetId).question;
  const group = part("div", "", "choice-row");
  const buttons = q.options.map((option, i) => {
    const button = part("button", option, "key answer " + (i ? "key-blue" : "key-lavender"));
    button.dataset.answer = option;
    button.onclick = () => choose(button);
    group.append(button);
    return button;
  });
  task.append(heading, paper, group, later);
  listen(sentences, paper, part);
  heading.setAttribute("aria-label", heading.textContent + ". " + current.parentNode.textContent);
  heading.focus({ preventScroll: true });
  return { buttons, reveal() {
    window.speechSynthesis?.cancel();
    current.textContent = q.word;
    later.disabled = true;
  } };
}
