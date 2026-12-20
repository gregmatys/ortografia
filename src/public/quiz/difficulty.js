import { normalizePlayerName, roundLength } from "./quiz-rules.js?v=nowe-slowa";
import { listeningPairs } from "./quiz-topics.js?v=nowe-slowa";

export const MAX_LEVEL = 3;
const roundsToAdvance = 2;

export function topicLevel(topic, rounds, name) {
  if (topic.id === listeningPairs.id) return null;

  const player = normalizePlayerName(name).toLocaleLowerCase("pl");
  const total = roundLength(topic);
  const requiredScore = Math.ceil(total * .75);
  const wins = [0, 0];
  let level = 1;
  let played = false;
  for (const round of rounds) {
    const mode = round.mode ?? "game";
    if (round.topicId !== topic.id || round.finishedAt === null || round.review || (round.total !== total && round.total !== 12) ||
        (mode !== "game" && mode !== "timed") ||
        normalizePlayerName(round.playerName).toLocaleLowerCase("pl") !== player) continue;

    const playedLevel = round.level === 2 || round.level === 3 ? round.level : 1;
    played = true;
    level = Math.max(level, playedLevel);
    if (playedLevel < MAX_LEVEL && round.score >= Math.ceil(round.total * .75)) wins[playedLevel - 1] += 1;
  }

  while (level < MAX_LEVEL && wins[level - 1] >= roundsToAdvance) level += 1;
  return { level, played, requiredScore, remaining: level === MAX_LEVEL ? 0 : roundsToAdvance - wins[level - 1] };
}
