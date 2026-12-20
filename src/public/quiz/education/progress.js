import { lessons, targets, version } from "./catalog.js";
import { boards } from "./boards.js";
import { nextLesson, plan, retry } from "./planner.js";

export const storageKey = "ortolama-education-v1";
const intervals = [1, 3, 7, 14];
const byId = id => lessons.find(lesson => lesson.id === id);
const completed = p => p.rounds.filter(r => !r.extra).map(r => r.lessonId);

function tomorrow(at, days) {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

function schedule(previous, attempt) {
  const { at, correct, independent } = attempt;
  if (!correct || !independent) {
    return { stage: 0, needsWork: true, afterError: !correct || attempt.correction,
      dueAt: tomorrow(at, 1), lastAt: at };
  }
  if (previous?.dueAt > at) return { ...previous, lastAt: at };
  const stage = Math.min((previous?.stage ?? 0) + 1, intervals.length);
  return { stage, needsWork: false, dueAt: tomorrow(at, intervals[stage - 1]), lastAt: at };
}

// Jeden atomowy zapis obejmuje plan, odpowiedzi i terminy. Dane starych rund
// pozostają pod wcześniejszymi kluczami i wciąż obsługuje je player-progress.
export function createCourse(storage, id, clock = Date.now, random = Math.random) {
  let data;
  let writable = true;
  let persisted = true;
  let snapshot;
  try {
    snapshot = storage.getItem(storageKey) ?? null;
    const saved = JSON.parse(snapshot || "null");
    // Stabilne ID pozwalają dokończyć aktywną lekcję pilota w dawnej mechanice.
    if (saved?.schema === 1 && saved.version === "2026.12.1" && Array.isArray(saved.rounds)) {
      saved.version = version;
      for (const r of [...saved.rounds, saved.active]) {
        if (r) { r.mechanic = "gap"; r.goal = r.type; }
      }
    }
    if (saved && (saved.schema !== 1 || saved.version !== version || !saved.profile ||
        !Array.isArray(saved.rounds) || !saved.items ||
        saved.rounds.some(r => !byId(r.lessonId) || !Array.isArray(r.attempts)) ||
        (saved.active && (!byId(saved.active.lessonId) || !Array.isArray(saved.active.attempts) ||
          !Array.isArray(saved.active.slots) || saved.active.slots.length !== (saved.active.extra ? 5 : 10) ||
          saved.active.slots.some((s, i) => !targets.has(s.targetId) || s.id !== saved.active.id + ":" + i) ||
          saved.active.attempts.some((a, i) => a.questionId !== saved.active.slots[i]?.id ||
            a.targetId !== saved.active.slots[i]?.targetId))))) throw Error("Nieznany zapis");
    data = saved;
  } catch { writable = persisted = false; }
  data ??= { schema: 1, version, profile: id(), rounds: [], items: {}, active: null };

  function save() {
    if (!writable) return;
    try {
      // Starsza karta nie może cofnąć zatwierdzonych odpowiedzi nowszej karty.
      if ((storage.getItem(storageKey) ?? null) !== snapshot) {
        writable = persisted = false;
        return;
      }
      const next = JSON.stringify(data);
      storage.setItem(storageKey, next);
      snapshot = next;
      persisted = true;
    } catch { persisted = false; }
  }
  function reviewLesson() {
    const last = data.rounds.at(-1);
    return last && !last.extra && last.attempts.some(a => !a.correct || a.hintUsed && a.role !== "guided")
      ? byId(last.lessonId) : null;
  }
  function current() {
    return data.active ? byId(data.active.lessonId) : nextLesson(completed(data));
  }
  function begin(extra = false) {
    if (data.active) return data.active;
    const lesson = extra ? reviewLesson() : current();
    if (!lesson) return null;
    const now = clock();
    const planned = plan(lesson, data, { extra, now, random });
    if (!planned) return null;
    const mechanic = extra && lesson.mechanic !== "match" ? "gap" : lesson.mechanic;
    boards(planned, { ...lesson, mechanic }, random);
    const round = id();
    data.active = {
      id: round, lessonId: lesson.id, type: extra ? "review" : lesson.type, extra,
      mechanic, goal: extra ? "review" : lesson.goal,
      startedAt: now, intro: Boolean(!extra && lesson.intro && !completed(data).includes(lesson.id)),
      slots: planned.map((s, i) => ({ ...s, id: round + ":" + i })), attempts: [], hintUsed: false,
    };
    save();
    return data.active;
  }
  function resume() {
    if (!data.active) return;
    data.active.intro = data.active.paused = false;
    save();
  }
  function pause() {
    if (!data.active) return;
    data.active.paused = true;
    save();
  }
  function hint(questionId) {
    const r = data.active;
    if (!r || r.intro || r.slots[r.attempts.length]?.id !== questionId) return;
    r.hintUsed = true;
    save();
  }
  function selectSource(questionId) {
    const r = data.active;
    if (r?.mechanic !== "match" || r.paused || r.slots[r.attempts.length]?.id !== questionId) return false;
    r.selected = questionId;
    save();
    return true;
  }
  function answer(questionId, choice) {
    const r = data.active;
    if (!r || r.intro || r.paused) return null;
    const i = r.attempts.length;
    const slot = r.slots[i];
    if (!slot || slot.id !== questionId) return null;
    if (r.mechanic === "match" && r.selected !== questionId) return null;
    const { targetId, role } = slot;
    const target = targets.get(targetId);
    if (slot.board ? !slot.board.includes(choice) : !target.question.options.includes(choice)) return null;
    const at = clock();
    const hintUsed = r.hintUsed || role === "guided";
    const firstAttempt = !r.attempts.some(a => a.targetId === targetId);
    const previous = data.items[targetId];
    const correction = role === "correction" || Boolean(previous?.afterError && previous.dueAt > at);
    const shown = !r.extra && i < 2 && current().examples.includes(targetId);
    const independent = firstAttempt && !hintUsed && !correction && !shown && !r.extra;
    const correct = choice === (slot.board ? targetId : target.question.answer);
    const attempt = { questionId, targetId, role, choice, correct, firstAttempt, hintUsed, correction,
      independent, at, ruleId: target.ruleId ?? null };
    // Powtórzenie po sukcesie nie odbiera wcześniejszego postępu.
    if (!correct || (firstAttempt && !r.extra) || hintUsed) data.items[targetId] = schedule(previous, attempt);
    attempt.dueAt = data.items[targetId].dueAt;
    delete r.selected;
    r.attempts.push(attempt);
    r.hintUsed = false;
    if (!correct) {
      retry(r.slots, i, current(), r.extra);
      if (slot.board) boards(r.slots, current(), random);
    }
    save();
    return attempt;
  }
  function finish(roundId) {
    const r = data.active;
    if (r?.id !== roundId || r.attempts.length !== r.slots.length) return false;
    data.rounds.push({ id: r.id, lessonId: r.lessonId, type: r.type, extra: r.extra,
      mechanic: r.mechanic, goal: r.goal, startedAt: r.startedAt, finishedAt: clock(), attempts: r.attempts,
      score: r.attempts.filter(a => a.correct).length, total: r.slots.length });
    data.active = null;
    save();
    return persisted;
  }
  return { data, current, reviewLesson, begin, resume, pause, hint, selectSource, answer, finish,
    get persisted() { return persisted; } };
}
