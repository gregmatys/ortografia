import { mixedTopic } from "./quiz-topics.js?v=nowe-slowa";
import { ROUND_SIZE, isAvailableAtLevel } from "./quiz-rules.js?v=nowe-slowa";
import { ruleKey, taskKey } from "./learning-history.js";

export function nextStep(completed, history, now = Date.now(), level = 1) {
  if ((completed + 1) % 5 === 0) return "challenge";
  const items = mixedTopic.questions.filter(q => isAvailableAtLevel(q, level) && (level > 1 || !q.challenging))
    .map(q => history.items[taskKey(q)]).filter(Boolean);
  if (!items.length && !completed) return "start";
  if (items.some(item => item.needsWork || item.dueAt <= now)) return "review";
  return "new";
}

export function reviewPriority(item, now) {
  if (!item || !Number.isFinite(item.dueAt)) return 0;
  return Math.min(5, (now - item.dueAt) / 86400000) - (item.mastery ?? 0) * 3;
}

// Zwracamy również powód wyboru do testów i lokalnego opisu trasy.
// Do gry oraz pomiaru trafiają oryginalne pytania z banku.
export function adaptiveRound(history, { level = 1, completed = 0, now = Date.now(), random = Math.random } = {}) {
  const step = nextStep(completed, history, now, level);
  const first = step === "start";
  const challenge = step === "challenge";
  const advancedLimit = first ? 0 : [0, 0, 4, 8][level];
  const candidates = mixedTopic.questions.filter(q => isAvailableAtLevel(q, level)).map(q => {
    const item = history.items[taskKey(q)];
    const rule = history.rules[ruleKey(q)];
    const weakRule = rule && (rule.needsWork || (rule.streak < 3 && rule.errors + rule.hints > 0));
    const easy = !q.challenging && q.word.length <= 5 && !q.context;
    const due = item && item.dueAt <= now;
    const priority = reviewPriority(item, now);
    return { q, item, rule, weakRule, easy, due, priority, noise: random() };
  });
  const selected = [];
  const words = new Set();
  const topics = new Map(), answers = new Map();
  let advanced = 0;
  function take(kind, count, filter, score, cap = 3) {
    for (let i = 0; i < count; i++) {
      let best, highest = -Infinity;
      for (const c of candidates) {
        const { q } = c;
        const topicCount = topics.get(q.topicId) ?? 0;
        const answerCount = answers.get(q.answer) ?? 0;
        if (words.has(q.word) || topicCount >= cap || (q.challenging && advanced >= advancedLimit) || !filter(c)) continue;
        const rank = score(c) + c.noise - topicCount * 1.5 - answerCount * 1.25;
        if (rank > highest) { highest = rank; best = c; }
      }
      if (!best) return;
      const { q } = best;
      words.add(q.word);
      topics.set(q.topicId, (topics.get(q.topicId) ?? 0) + 1);
      answers.set(q.answer, (answers.get(q.answer) ?? 0) + 1);
      if (q.challenging) advanced++;
      selected.push({ question: q, kind });
    }
  }

  if (first) {
    take("easy", ROUND_SIZE, c => c.q.topicId === "o-czy-u" && !c.q.challenging, c => c.easy ? 2 : 0, ROUND_SIZE);
  } else {
    // Miejsce na inne przykłady tej samej reguły, nawet przy wielu pomyłkach.
    const trouble = c => c.item?.needsWork;
    const urgency = c => c.priority + Math.min(4, c.item.errors + .5 * c.item.hints);
    take("weak", 3, trouble, urgency);
    take("transfer", Math.min(1, 4 - selected.length), c => !c.item && c.weakRule,
      c => Math.min(5, c.rule.errors + .5 * c.rule.hints));
    take("weak", 4 - selected.length, trouble, urgency);

    const reinforce = c => c.item && !c.item.needsWork && (c.due || c.item.stage < 2);
    const recall = c => c.priority + (c.due ? 6 : 0);
    take("recall", 3, c => reinforce(c) && c.due, recall);
    take("recall", 3 - selected.filter(e => e.kind === "recall").length, reinforce, recall);
    const unseen = c => !c.item;
    const explore = c => (c.q.challenging ? 2 : 0) + (c.rule ? 0 : 1) +
      (challenge ? Math.min(2, c.q.word.length / 5) : 0);
    take("new", 2, unseen, explore);
    take("easy", 1, c => c.easy && !c.item?.needsWork && !(c.item?.stage >= 3 && !c.due),
      c => c.item ? 1 : 0);

    // Gdy brakuje materiału, pierwszeństwo mają zaległe powtórki i nowe słowa.
    take("recall", ROUND_SIZE - selected.length, c => c.due, recall);
    take("new", ROUND_SIZE - selected.length, unseen, explore);
    take("recall", ROUND_SIZE - selected.length, reinforce, recall);
  }
  take("reserve", ROUND_SIZE - selected.length, () => true, c => c.priority, ROUND_SIZE);

  // Rozdziel podobne odpowiedzi, zacznij od czegoś łatwego.
  const ordered = [];
  while (selected.length) {
    const previous = ordered[ordered.length - 1]?.question;
    const pool = selected.filter(({ question: q, kind }) => previous
      ? q.topicId !== previous.topicId && q.answer !== previous.answer : kind === "easy");
    const options = pool.length ? pool : selected;
    const pick = options[Math.floor(random() * options.length)];
    ordered.push(pick);
    selected.splice(selected.indexOf(pick), 1);
  }
  return { step, entries: ordered };
}
