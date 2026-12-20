// Kopiowany tylko przez lokalny podgląd do /quiz/education/.
import { lessons } from "./catalog.js";
import { createCourse } from "./progress.js";
import { roundId } from "../platform.js";

// Planer otrzymuje zakres poznanych luk, także dla miksów. Wirtualne
// poprzednie lekcje i wszystkie próby znikają przy wyjściu z podglądu.
function previewCourse(index) {
  let snapshot = null;
  const session = createCourse({
    getItem: () => snapshot,
    setItem: (_, value) => { snapshot = value; },
  }, roundId);
  for (const lesson of lessons.slice(0, index)) {
    session.data.rounds.push({ lessonId: lesson.id, attempts: [] });
    for (const id of lesson.pool) session.data.items[id] = { stage: 1 };
  }
  return session;
}

export function installLessonPicker(elements, play) {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "lesson-picker";
  button.textContent = "Lekcje";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-controls", "lesson-list");
  elements.homeLink.after(button);

  const dialog = document.createElement("dialog");
  dialog.id = "lesson-list";
  dialog.setAttribute("aria-labelledby", "picker-title");
  dialog.innerHTML = `
    <div class="picker-heading">
      <h2 id="picker-title">Wybierz lekcję</h2>
      <button type="button" class="soft-button" aria-label="Zamknij listę lekcji">×</button>
    </div>
    <p>Podgląd bez zapisywania postępów i monet</p>
    <nav aria-label="Lekcje"></nav>`;
  dialog.querySelector("button").onclick = () => dialog.close();
  // Skróty klawiaturowe rundy nie powinny zatwierdzać odpowiedzi pod oknem.
  dialog.addEventListener("keydown", event => event.stopPropagation());
  document.body.append(dialog);

  function setNumber(number) {
    const url = new URL(location.href);
    if (number) url.searchParams.set("lekcja", number);
    else url.searchParams.delete("lekcja");
    history.replaceState(history.state, "", url);
    button.textContent = number ? "Lekcja " + number : "Lekcje";
  }
  function jump(index) {
    // Zwykłe zamknięcie zapisuje bieżącą grę i zatrzymuje głos oraz animacje.
    elements.homeLink.click();
    setNumber(index + 1);
    play(previewCourse(index));
  }
  const nav = dialog.querySelector("nav");
  lessons.forEach((lesson, index) => {
    const link = document.createElement("a");
    link.href = "?lekcja=" + (index + 1);
    const number = document.createElement("span");
    number.textContent = index + 1;
    link.append(number, " " + lesson.title);
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.close();
      jump(index);
    };
    nav.append(link);
  });
  const selected = () => Number(new URL(location.href).searchParams.get("lekcja")) - 1;
  button.onclick = () => {
    const current = selected();
    Array.from(nav.children).forEach((link, index) => {
      if (index === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    dialog.showModal();
    (nav.children[current] ?? nav.firstElementChild).focus();
  };
  if (lessons[selected()]) jump(selected());
  return { reset: () => setNumber(null) };
}
