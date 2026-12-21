import { nextReview, dueDay } from "../learning-history.js";
import { skills, tailoredReview } from "./skills.js";
import { lessons, targets, version } from "./catalog.js";
import { boards } from "./boards.js";
import { chooseStory, isDictationAttempt, storySlots } from "./stories.js";
import { nextLesson, plan, retry, studied as completed } from "./planner.js";

export const storageKey = "ortolama-education-v1";
const isStory = mechanic => ["reading", "writing"].includes(mechanic);
const byId = id => lessons.find(lesson => lesson.id === id);
function validRound(r, items) {
  const lesson = byId(r.lessonId);
  if (!lesson || !Array.isArray(r.attempts) || !Array.isArray(r.slots) ||
      !["gap", lesson.mechanic].includes(r.mechanic) || Boolean(r.storyId) !== isStory(r.mechanic)) return false;
  // Pięć zadań krótkiej powtórki może obejmować tylko część poprzedniego miksu.
  if (r.categories) {
    const known = new Set(Object.keys(items).map(key => targets.get(key)?.topicId).filter(Boolean));
    if (r.lessonId !== "recap" || !Array.isArray(r.categories) || !r.categories.length ||
        r.categories.some(id => !known.has(id)) ||
        r.slots.some(s => !r.categories.includes(targets.get(s.targetId)?.topicId))) return false;
  }
  const story = r.storyId && storySlots(r.storyId, items);
  if (isStory(r.mechanic) && (!story || r.slots.length < 4 || r.slots.length > 8 ||
      !r.slots.every(s => story.some(t => t.targetId === s.targetId)))) return false;
  if (!story && r.slots.length !== (r.extra ? 5 : lesson.policy.size)) return false;
  const count = { match: 3, proof: 4 }[r.mechanic];
  return r.slots.every((s, i) => targets.has(s.targetId) && s.id === r.id + ":" + i &&
    (!count || (Array.isArray(s.board) && new Set(s.board).size === count && s.board.length === count && s.board.includes(s.targetId) && s.board.every(id => lesson.pool.includes(id))))) &&
    r.attempts.every((a, i) => a.questionId === r.slots[i]?.id && a.targetId === r.slots[i]?.targetId);
}

function schedule(previous, attempt) {
  const { at, correct, independent } = attempt;
  if (!correct || !independent) {
    return { stage: 0, needsWork: true, afterError: !correct || attempt.correction,
      dueAt: dueDay(at, 1), lastAt: at };
  }
  if (previous?.dueAt > at) return { ...previous, lastAt: at };
  return { ...nextReview(previous, at), needsWork: false, lastAt: at };
}

// Jeden atomowy zapis obejmuje plan, odpowiedzi i terminy. Dane starych rund
// pozostają pod wcześniejszymi kluczami i wciąż obsługuje je player-progress.
export function createCourse(storage, id, clock = Date.now, random = Math.random) {
  let data;
  let legacy = [];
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
        if (!r) continue;
        r.mechanic = "gap";
        r.goal = r.type;
        if (r.lessonId === "o-practice") r.title = "Utrwal ó i u";
      }
    }
    if (saved && (saved.schema !== 1 || saved.version !== version || !saved.profile ||
        !Array.isArray(saved.rounds) || !saved.items ||
        saved.rounds.some(r => !byId(r.lessonId) || !Array.isArray(r.attempts)) ||
        (saved.active && !validRound(saved.active, saved.items)) ||
        (saved.deferred ?? []).some(r => !r.storyId || !validRound(r, saved.items)))) throw Error("Nieznany zapis");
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
  function setGrade(value) {
    if (data.active || data.rounds.length || data.grade !== undefined) return;
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 8)) return;
    data.grade = value;
    save();
  }
  const profile = () => skills(data, legacy);
  const fromRound = r => r.categories ? tailoredReview(byId(r.lessonId), data, null, clock(), r.categories) : byId(r.lessonId);
  function reviewLesson() {
    const last = data.rounds.at(-1);
    return last && !last.extra && last.attempts.some(a => !a.correct || a.hintUsed && a.role !== "guided")
      ? fromRound(last) : null;
  }
  function current() {
    if (data.active) return fromRound(data.active);
    const done = completed(data);
    const lesson = nextLesson(done);
    return lesson.id === "recap" && done.includes(lesson.id)
      ? tailoredReview(lesson, data, profile(), clock()) : lesson;
  }
  function suggestReview() {
    const last = data.rounds.at(-1);
    return Boolean(!data.active && last?.total && last.score < last.total * .5 && reviewLesson());
  }
  function begin(extra = suggestReview()) {
    if (data.active) return data.active;
    const lesson = extra ? reviewLesson() : current();
    if (!lesson) return null;
    const now = clock();
    const storyId = !extra && isStory(lesson.mechanic) ? chooseStory(data, random) : null;
    if (!extra && isStory(lesson.mechanic) && !storyId) return null;
    const planned = storyId ? storySlots(storyId, data.items) : plan(lesson, data, { extra: Boolean(extra), now, random, history: profile().history });
    if (!planned) return extra ? begin(false) : null;
    const mechanic = extra && lesson.mechanic !== "match" ? "gap" : lesson.mechanic;
    boards(planned, { ...lesson, mechanic }, random);
    data.grade ??= null;
    const round = id();
    data.active = {
      id: round, lessonId: lesson.id, type: extra ? "review" : lesson.type, extra: Boolean(extra),
      categories: lesson.tailored ? lesson.categories : null,
      mechanic, storyId, goal: extra ? "review" : lesson.goal,
      startedAt: now, intro: Boolean(!extra && lesson.intro && !completed(data).includes(lesson.id)),
      slots: planned.map((s, i) => ({ ...s, id: round + ":" + i })), attempts: [], hintUsed: false,
    };
    save();
    return data.active;
  }
  function defer() {
    if (!data.active?.storyId || data.active.attempts.length === data.active.slots.length) return false;
    (data.deferred ??= []).push(data.active);
    data.active = null;
    save();
    return true;
  }
  function returnToStory(lessonId) {
    if (data.active || !data.deferred?.length) return false;
    const i = lessonId ? data.deferred.findIndex(r => r.lessonId === lessonId) : 0;
    if (i < 0) return false;
    [data.active] = data.deferred.splice(i, 1);
    save();
    return true;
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
  // Rozpoznanie błędu i jego poprawienie to jedno zadanie. Zachowujemy
  // pierwszą próbę również wtedy, gdy dziecko odświeży stronę w połowie.
  function spot(questionId, targetId) {
    const r = data.active;
    const s = r?.slots[r.attempts.length];
    if (r?.mechanic !== "proof" || r.paused || s?.id !== questionId || !s.board.includes(targetId)) return;
    r.proof ??= { first:targetId, checked:[] };
    if (!r.proof.checked.includes(targetId)) r.proof.checked.push(targetId);
    if (targetId === s.targetId) r.proof.found = true;
    save();
    return r.proof;
  }
  function draft(questionId, text) {
    const r = data.active;
    if (r?.mechanic !== "writing" || r.slots[r.attempts.length]?.id !== questionId || r.paused) return;
    if (r.writingRetry === "waiting") r.writingRetry = "edited";
    r.draft = text.normalize("NFC").replace(/[^\p{L}\p{M}]/gu, "").slice(0, 24);
    save();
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
    const writing = r.mechanic === "writing";
    const fixing = r.mechanic === "proof" && r.proof?.found;
    if (fixing) {
      if (!target.question.options.includes(choice)) return null;
    } else if (writing) {
      if (typeof choice !== "string" || !/^\p{L}{1,24}$/u.test(choice.trim().normalize("NFC"))) return null;
      choice = choice.trim().normalize("NFC").toLocaleLowerCase("pl");
      // Tylko pierwsze zupełnie inne słowo w danej luce można poprawić bez oceny.
      if (!r.writingRetry && !isDictationAttempt(target.question.word, choice)) {
        r.writingRetry = "waiting";
        save();
        return null;
      }
    } else if (slot.board ? !slot.board.includes(choice) : !target.question.options.includes(choice)) return null;
    const at = clock();
    const hintUsed = r.hintUsed || role === "guided";
    const firstAttempt = !r.attempts.some(a => a.targetId === targetId);
    const previous = data.items[targetId];
    const correction = role === "correction" || Boolean(previous?.afterError && previous.dueAt > at);
    const shown = (!r.extra && current().examples.includes(targetId)) ||
      (r.mechanic === "proof" && r.slots.slice(0, i).some(s => s.board.includes(targetId)));
    const independent = firstAttempt && !hintUsed && !correction && !shown && !r.extra;
    const correct = fixing ? r.proof.first === targetId && choice === target.question.answer :
      choice === (writing ? target.question.word : slot.board ? targetId : target.question.answer);
    // Tekst dziecka nie trafia do historii, statystyk ani do synchronizacji.
    if (fixing) choice = r.proof.first;
    if (writing) {
      choice = null;
      delete r.draft;
      delete r.writingRetry;
    }
    const attempt = { questionId, targetId, role, choice, correct, firstAttempt, hintUsed, correction,
      independent, at, ruleId: target.ruleId ?? null };
    // Powtórzenie po sukcesie nie odbiera wcześniejszego postępu.
    if (correct && slot.board) {
      // Rozpoznanie słowa wystarcza do włączenia go do miksu.
      // Właściwy termin pisowni pozostaje bez zmian.
      data.items[targetId] ??= { stage: 0, needsWork: false, dueAt: dueDay(at, 1), lastAt: at };
    } else if (!correct || (firstAttempt && !r.extra) || hintUsed) {
      data.items[targetId] = schedule(previous, attempt);
    }
    attempt.dueAt = data.items[targetId].dueAt;
    delete r.selected;
    delete r.proof;
    r.attempts.push(attempt);
    r.hintUsed = false;
    if (!correct && !r.storyId) {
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
      title: r.title ?? current().title, categories: r.categories, mechanic: r.mechanic, storyId: r.storyId, goal: r.goal, startedAt: r.startedAt, finishedAt: clock(), attempts: r.attempts,
      score: r.attempts.filter(a => a.correct).length, total: r.slots.length });
    data.active = null;
    save();
    return persisted;
  }
  return { data, setGrade, profile, suggestReview, setLegacy: rounds => { legacy = rounds; }, current, reviewLesson, begin, defer, returnToStory, resume, pause, hint, selectSource, spot, draft, answer, finish,
    get persisted() { return persisted; } };
}
