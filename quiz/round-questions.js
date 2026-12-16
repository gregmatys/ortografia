import { listeningPairs, mixedTopic, topics } from "./quiz-topics.js?v=nowe-slowa";
import { isAvailableAtLevel, practiceTargetOf, roundLength } from "./quiz-rules.js?v=nowe-slowa";

export function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
  }
  return result;
}

function drawQuestions(banks, count, used) {
  const questions = [];
  while (questions.length < count) {
    const size = questions.length;
    for (const bank of banks) {
      let question = bank.pop();
      while (question && used.has(question.word)) question = bank.pop();
      if (!question) continue;
      used.add(question.word);
      questions.push(question);
      if (questions.length === count) break;
    }
    if (size === questions.length) break;
  }
  return questions;
}

export function roundQuestions(topic, target, level = 1) {
  const length = roundLength(topic, target);
  const used = new Set();
  const isMixed = topic.id === mixedTopic.id;
  if (target !== null) {
    const bank = topic.questions.filter(question => isAvailableAtLevel(question, 1) && practiceTargetOf(question) === target);
    return drawQuestions([shuffle(bank)], length, used);
  }

  if (topic.id === listeningPairs.id) {
    const [first, ...rest] = topic.questions;
    return [first, ...shuffle(rest)].slice(0, length);
  }

  const groups = (isMixed ? shuffle(topics).map(entry => entry.questions) :
    topic.options.map(answer => topic.questions.filter(question => question.answer === answer)))
    .map(questions => questions.filter(question => isAvailableAtLevel(question, level)));
  const advancedCount = level === 1 ? 0 : level === 2 ? 4 : 8;
  const advanced = advancedCount === 0 ? [] : drawQuestions(groups.map(questions => [
    ...shuffle(questions.filter(question => question.challenging && question.minimumLevel !== level)),
    ...shuffle(questions.filter(question => question.minimumLevel === level)),
  ]), advancedCount, used);
  const offset = advanced.length % groups.length;
  const basicBanks = [...groups.slice(offset), ...groups.slice(0, offset)]
    .map(questions => shuffle(questions.filter(question => !question.challenging)));
  const basic = drawQuestions(basicBanks, length - advanced.length, used);
  // Uzupełnij rundę, jeśli któryś temat ma za mało słów na danym poziomie.
  const missing = length - advanced.length - basic.length;
  const remaining = missing > 0 ? drawQuestions(groups.map(shuffle), missing, used) : [];
  return shuffle([...advanced, ...basic, ...remaining]);
}
