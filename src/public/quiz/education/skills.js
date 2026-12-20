import { applyAttempt, learningHistory } from "../learning-history.js";
import { reviewPriority } from "../adaptive-round.js";
import { achievements } from "../achievements.js";
import { targets } from "./catalog.js";

// Udział miksów po pierwszym przejściu programu. Klasa nie wyznacza poziomu.
export const mixShare = [.2, .4, .7, .9];

function tally(table, key, a) {
  const count = table[key] ??= { attempts: 0, independent: 0, correct: 0, helped: 0 };
  count.attempts++;
  if (a.independent) {
    count.independent++;
    count.correct += Number(a.correct);
  } else if (a.hintUsed || a.correction) count.helped++;
}

// Źródłem prawdy jest dziennik. Łączymy obie historie tylko na potrzeby
// doboru słów i osiągnięć. Nie dopisujemy fikcyjnych wyników do starych rund.
export function skills(data, legacy = []) {
  const history = learningHistory([]);
  const topics = {}, mechanics = {}, words = {};
  const rounds = data.rounds.map(r => ({ ...r, review: r.extra }));
  const events = legacy.flatMap(r => (r.practice ?? []).map(event => ({ event, review: r.review })));
  for (const r of rounds) {
    for (const a of r.attempts) {
      const t = targets.get(a.targetId);
      if (!t) continue;
      const mechanic = r.mechanic ?? "gap";
      tally(topics, t.topicId, a);
      tally(mechanics, mechanic, a);
      const recognition = mechanic === "proof" || mechanic === "match";
      if (!recognition) tally(words, t.wordId, a);
      // Rozpoznanie poprawnej formy daje wynik w tej mechanice, ale nie
      // poświadcza samodzielnej pisowni ani opanowania luki.
      if (recognition && a.correct) continue;
      if (a.correct && !a.independent && !a.hintUsed) continue;
      const rule = t.strategy === "rule" ? t.ruleId : null;
      const event = { task: t.id, correct: a.correct, hint: Boolean(a.hintUsed), at: a.at };
      events.push({ event, review: r.extra, target: { ...t.question, rule } });
    }
  }
  events.sort((a, b) => a.event.at - b.event.at);
  for (const { event, review, target } of events) applyAttempt(history, event, review, target);
  const recent = rounds.filter(r => !r.extra).slice(-8).flatMap(r => r.attempts.filter(a => a.firstAttempt));
  const accuracy = recent.filter(a => a.independent && a.correct).length / Math.max(1, recent.length);
  const stage = recent.length < 15 || accuracy < .65 ? 0 : accuracy < .8 ? 1 :
    accuracy < .93 || !Object.values(history.rules).some(r => r.masteredAt) ? 2 : 3;
  return { history, words, mechanics, topics, stage, badges: achievements([...legacy, ...rounds], history) };
}

export function tailoredReview(lesson, data, profile, now, categories) {
  if (!categories) {
    const n = data.rounds.filter(r => r.categories && r.lessonId === lesson.id && !r.extra).length;
    const share = mixShare[profile.stage];
    const mixed = Math.floor((n + 1) * share) > Math.floor(n * share);
    const urgency = new Map();
    for (const [id, item] of Object.entries(data.items)) {
      const topic = targets.get(id)?.topicId;
      if (!topic) continue;
      const weight = (item.needsWork ? 9 : 0) + reviewPriority(item, now);
      urgency.set(topic, Math.max(urgency.get(topic) ?? -Infinity, weight));
    }
    const ordered = [...urgency.keys()].sort((a, b) => urgency.get(b) - urgency.get(a));
    categories = ordered.slice(0, mixed ? 2 : 1);
    // Nawet przy równych terminach temat nie powinien powtarzać się stale.
    if (ordered.length > categories.length && data.rounds.at(-1)?.categories?.includes(categories[0])) {
      categories = ordered.slice(1, categories.length + 1);
    }
  }
  const pool = Object.keys(data.items).filter(id => categories.includes(targets.get(id)?.topicId));
  const names = categories.map(topic => targets.get(pool.find(id => targets.get(id).topicId === topic)).question.options.join("/"));
  return { ...lesson, categories, pool, title: "Powtórka · " + names.join(" i "), tailored: true };
}
