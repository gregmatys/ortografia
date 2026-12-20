import { reviewPriority } from "../adaptive-round.js";
import { targets, lessons, unlocked } from "./catalog.js";

export function studied(progress) {
  // W pilocie o-practice było uzupełnianiem. Zachowujemy wynik, ale gracz
  // nadal dostanie nowe ćwiczenie rozpoznawania błędów.
  return progress.rounds.filter(r => !r.extra && !(r.lessonId === "o-practice" && r.mechanic === "gap"))
    .map(r => r.lessonId)
    .concat((progress.deferred ?? []).map(r => r.lessonId));
}

export function nextLesson(completed) {
  return lessons.find(l => !completed.includes(l.id) && unlocked(l, completed))
    ?? (completed.includes("recap") ? lessons.find(l => l.id === "recap") : null);
}

const question = id => targets.get(id).question;
const position = id => question(id).options.indexOf(question(id).answer);
const unique = list => [...new Set(list)];
const words = ids => ids.map(id => question(id).word);

function allowed(tail, id, gap, lesson) {
  if (words(tail.slice(-gap)).includes(question(id).word)) return false;
  if (lesson.mechanic === "match") return true;
  const last = tail.slice(-2);
  return last.length < 2 || !last.every(k => position(k) === position(id));
}

function coverage(ids, lesson) {
  if (lesson.mechanic === "match") return ids.every(id => targets.get(id).helper);
  return lesson.categories.every(category => {
    const group = ids.filter(id => targets.get(id).topicId === category);
    return group.length && new Set(group.map(position)).size === question(group[0]).options.length;
  });
}

function recent(progress) {
  return progress.rounds.slice(-1).flatMap(r => r.attempts.map(a => a.targetId)).slice(-2);
}

// Losujemy raz. Kolejność przycisków pozostaje stała dla każdej pary.
// Ograniczony nawrót pozwala domknąć kontrasty i ostatni przykład bez zapętlenia.
export function plan(lesson, progress, { now = Date.now(), random = Math.random, extra = false, history } = {}) {
  const size = extra ? 5 : lesson.policy.size;
  const items = progress.items;
  const before = recent(progress);
  const completed = studied(progress);
  if (!unlocked(lesson, completed)) return null;
  let pool = unique(lesson.pool);
  if (pool.some(id => !targets.has(id))) return null;
  if (extra || ["mix", "review"].includes(lesson.type)) pool = pool.filter(id => items[id]);
  if (unique(words(pool)).length < 3 || (!extra && !coverage(pool, lesson))) return null;
  const first = !extra && !completed.includes(lesson.id);
  const transfer = first && lesson.transfer && !items[lesson.transfer] ? lesson.transfer : null;
  const guide = first && lesson.type === "rule" ? lesson.examples[0] : null;
  const gap = unique(words(pool)).length >= 5 ? 2 : 1;
  const selected = [];
  let budget = 500;
  const problem = id => items[id]?.needsWork;
  const recentErrors = new Set(progress.rounds.at(-1)?.attempts.filter(a => a.correct === false).map(a => a.targetId));
  const fresh = id => !items[id];
  const due = id => items[id]?.dueAt <= now;
  const priority = id => {
    const target = targets.get(id);
    const covered = selected.some(k => targets.get(k).topicId === target.topicId && position(k) === position(id));
    const uses = selected.filter(k => k === id).length;
    let score = random() * 3 - uses * 18;
    const prior = history?.items[id];
    if (!uses && prior) score += (prior.needsWork ? 3 : 0) + Math.max(-1, reviewPriority(prior, now));
    if (!uses && history?.rules[target.ruleId]?.needsWork) score += 2;
    if (!selected.length && lesson.id === "o-start" && progress.grade) {
      score += progress.grade <= 2 ? Math.max(0, 5 - question(id).word.length) * 2 :
        Number(question(id).word.length >= 4) * 4;
    }
    if (!covered) score += 12;
    if (recentErrors.has(id) && !uses) score += 10;
    if (problem(id) && selected.filter(problem).length < (extra ? size : lesson.policy.problems)) score += 9;
    else if (fresh(id) && selected.filter(fresh).length < lesson.policy.fresh) score += 6;
    else if (due(id)) score += 4;
    else if (!fresh(id) && selected.filter(k => !fresh(k) && !problem(k)).length < lesson.policy.practice) score += 2;
    if (lesson.examples.includes(id)) score += 4;
    if (target.strategy === "exception" && lesson.type === "exception") score += 5;
    if (guide && target.ruleId === lesson.ruleId && !uses) score += 3;
    return score;
  };
  function fill() {
    if (--budget < 0) return false;
    const i = selected.length;
    if (i === size) {
      if (extra) return selected.some(id => recentErrors.size ? recentErrors.has(id) : problem(id)) &&
        (lesson.mechanic === "match" || new Set(selected.map(position)).size >= 2);
      if (!coverage(selected, lesson)) return false;
      if (lesson.type === "exception" && !pool.filter(id => targets.get(id).strategy === "exception").every(id => selected.includes(id))) return false;
      if (guide && selected.slice(1, -1).filter(id => targets.get(id).ruleId === lesson.ruleId).length < 2) return false;
      return true;
    }
    const forced = i === 0 ? guide : i === size - 1 ? transfer : null;
    const options = forced ? [forced] : pool.filter(id => id !== transfer);
    const candidates = options.filter(id => !(first && i === 0 && !guide && lesson.examples.includes(id)) &&
      allowed(selected, id, gap, lesson) &&
      !words(before.concat(selected).slice(-2)).includes(question(id).word)).map(id => [id, priority(id)]);
    candidates.sort((a, b) => b[1] - a[1]);
    for (const [id] of candidates) {
      selected.push(id);
      if (fill()) return true;
      selected.pop();
    }
    return false;
  }
  if (!fill()) return null;
  return selected.map((targetId, i) => ({
    targetId, role: !i && guide ? "guided" : targetId === transfer ? "transfer" :
      selected.indexOf(targetId) < i ? "repeat" : problem(targetId) ? "review" : fresh(targetId) ? "new" : "practice",
  }));
}

// Po błędzie zarezerwuj jedno z istniejących miejsc. Nie wypieraj transferu,
// innego zaplanowanego powrotu ani jedynego kontrastu w miksie.
export function retry(slots, index, lesson, extra) {
  const ids = slots.map(s => s.targetId);
  const id = ids[index];
  const next = ids.indexOf(id, index + 1);
  if (next >= index + 3 && next <= index + 5) {
    slots[next].role = "correction";
    return;
  }
  for (let i = index + 3; i <= index + 5 && i < ids.length; i++) {
    if (["correction", "transfer"].includes(slots[i].role)) continue;
    const trial = [...ids];
    trial[i] = id;
    if (next !== -1) trial[next] = ids[i];
    if (!extra && !coverage(trial, lesson)) continue;
    if (lesson.id.endsWith("-start") && !trial.includes(ids[i])) continue;
    if (lesson.type === "exception" && targets.get(ids[i]).strategy === "exception" && !trial.includes(ids[i])) continue;
    if (trial.some((k, n) => n > index && !allowed(trial.slice(0, n), k, 2, lesson))) continue;
    if (next !== -1) slots[next] = { ...slots[i], id: slots[next].id };
    slots[i] = { ...slots[i], targetId: id, role: "correction" };
    return;
  }
}
