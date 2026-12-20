import { mixedTopic, listeningPairs, retiredQuestions } from "./quiz-topics.js?v=nowe-slowa";
import { normalizePlayerName } from "./quiz-rules.js?v=nowe-slowa";

// Ten sam klucz co w katalogu PHP. Zmiana kolejności pytań nie zmienia tożsamości luki.
export function taskKey(q) {
  return q.topicId + ":" + (q.pair ? q.options.join("/") : q.before + "[" + q.answer + "]" + q.after);
}

export function ruleKey(q) {
  return q.rule ?? q.topicId + ":" + (q.sound ?? q.answer);
}

const questions = new Map([...mixedTopic.questions, ...listeningPairs.questions, ...retiredQuestions]
  .map(q => [taskKey(q), q]));

export function playerKey(name) {
  return normalizePlayerName(name).toLocaleLowerCase("pl");
}

export function playerHistory(rounds, name, profile = "") {
  const key = playerKey(name);
  return rounds.filter(r => (r.profile ?? "") === profile && playerKey(r.playerName) === key);
}

export function attempt(q, correct, hint, at = Date.now()) {
  return { task: taskKey(q), correct, hint, at };
}

const intervals = [1, 3, 7, 14, 30];
export function dueDay(time, days) {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

export function nextReview(previous, at) {
  const stage = Math.min(intervals.length, (previous?.stage ?? 0) + 1);
  return { stage, dueAt: dueDay(at, intervals[stage - 1]), mastery: stage / intervals.length };
}

function update(stats, event, review) {
  const { at, correct, hint } = event;
  stats.attempts++;
  stats.correct += Number(correct);
  stats.errors += Number(!correct);
  stats.hints += Number(hint);
  stats.lastAt = at;
  stats.lastHint = hint;
  if (!correct) {
    stats.streak = stats.stage = stats.mastery = 0;
    stats.dueAt = at;
    stats.needsWork = true;
  } else if (review || hint) {
    // Poprawka chwilę po pokazaniu rozwiązania nie przesuwa terminu.
    stats.streak = 0;
    if (!review) {
      stats.stage = Math.max(0, stats.stage - 1);
      stats.mastery = (stats.stage + .25) / intervals.length;
      stats.dueAt = Math.min(stats.dueAt || Infinity, dueDay(at, 1));
      stats.needsWork = true;
    }
  } else {
    stats.streak++;
    stats.needsWork = false;
    // Kilka gier jednego dnia nie zastępuje odpowiedzi po przerwie.
    if (!stats.stage || at >= stats.dueAt) {
      Object.assign(stats, nextReview(stats, at));
    }
  }
}

function blank() {
  return { attempts: 0, correct: 0, errors: 0, hints: 0, streak: 0, stage: 0, mastery: 0, dueAt: 0 };
}

export function applyAttempt(history, event, review = false, target = null) {
  const q = target ?? questions.get(event?.task);
  if (!q || typeof event.correct !== "boolean" || typeof event.hint !== "boolean" ||
      !Number.isFinite(new Date(event.at).getTime()) || !Number.isFinite(event.at)) return;
  const item = history.items[event.task] ??= blank();
  const rule = history.rules[ruleKey(q)] ??= { ...blank(), examples: [] };
  update(item, event, review);
  update(rule, event, review);
  if (event.correct && !event.hint && !review) {
    if (!rule.examples.includes(q.word)) rule.examples.push(q.word);
    if (item.errors && !q.pair) history.fixed[q.word] ??= event.at;
  }
  if (!event.correct || event.hint) rule.examples = [];
  rule.mastery = Math.min(rule.stage / 2, rule.streak / 5, rule.examples.length / 3, 1);
  if (q.rule && rule.mastery === 1) rule.masteredAt ??= event.at;
}

// Dziennik w jednym wpisie na rundę jest źródłem prawdy. Id rundy + indeks
// identyfikuje próbę, również po odtworzeniu checkpointu lub przejęciu gry gościa.
export function learningHistory(rounds) {
  const history = { schemaVersion: 1, items: {}, rules: {}, fixed: {} };
  const events = rounds.flatMap(round => Array.isArray(round.practice)
    ? round.practice.map(event => ({ event, review: round.review })) : []);
  events.sort((a, b) => a.event?.at - b.event?.at);
  for (const { event, review } of events) applyAttempt(history, event, review);
  return history;
}
