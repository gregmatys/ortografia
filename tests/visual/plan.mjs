import assert from "node:assert/strict";
import { lessons } from "../../src/public/quiz/education/catalog.js";
import { createCourse } from "../../src/public/quiz/education/progress.js";
import { stories, storySlots } from "../../src/public/quiz/education/stories.js";
import { chapters } from "../../src/public/quiz/education/design.js";

// Stabilne treści we wszystkich rozdzielczościach. Zapis czyta normalny kod gry.
export function seedRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function course(saved, seed = 42) {
  let value = JSON.stringify(saved ?? null);
  let id = saved?.rounds.length ?? 0;
  return createCourse({ getItem: () => value, setItem: (_, v) => { value = v; } },
    () => "demo-" + ++id, () => Date.UTC(2026, 11, 21, 12, 0, id), seedRandom(seed));
}

export function otherStories(snapshot) {
  // Dodatkowe warianty mają wszystkie luki, nawet gdy planer zna tylko cztery.
  return stories.flatMap(story => {
    const data = structuredClone(snapshot);
    for (const {targetId} of story.sentences) if (targetId) data.items[targetId] ??= { stage: 1 };
    const r = data.active;
    r.storyId = story.id;
    r.slots = storySlots(story.id, data.items).map((s, i) => ({...s, id: r.id + ":" + i}));
    assert.equal(course(data).data.active?.storyId, story.id);
    const variants = [];
    if (r.storyId !== snapshot.active.storyId || r.slots.length !== snapshot.active.slots.length) variants.push(data);
    // Przykład krótszej historii z jednym już wpisanym wyrazem.
    if (r.slots.length > 4 && (r.storyId !== snapshot.active.storyId || snapshot.active.slots.length !== 4)) {
      const shorter = structuredClone(data);
      delete shorter.items[r.slots[1].targetId];
      shorter.active.slots = storySlots(story.id, shorter.items).map((s, i) => ({...s, id:r.id+":"+i}));
      assert.equal(course(shorter).data.active?.slots.length, r.slots.length - 1);
      variants.push(shorter);
    }
    return variants;
  });
}

export function validateCatalog() {
  assert.ok(lessons.length);
  assert.equal(chapters.flatMap(c => c.labels).length, lessons.length, "Sprawdź mapę rozdziałów");
  for (const lesson of lessons) {
    assert.ok(["gap","proof","match","reading","writing"].includes(lesson.mechanic),
      "Brakuje scenariusza dla " + lesson.mechanic);
  }
}
