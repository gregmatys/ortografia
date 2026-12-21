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

export function previewFromUrl(url) {
  if (!["test.ortolama.pl", "127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return;
  const number = url.searchParams.get("lekcja");
  if (!/^[1-9][0-9]*$/.test(number) || Number(number) > lessons.length) return;
  return previewCourse(Number(number) - 1);
}
