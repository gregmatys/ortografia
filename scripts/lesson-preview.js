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

export function previewFromUrl() {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) return;
  const index = Number(new URL(location.href).searchParams.get("lekcja")) - 1;
  if (lessons[index]) return previewCourse(index);
}
