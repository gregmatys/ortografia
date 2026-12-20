export const ROUND_SIZE = 10;

export const modeLabels = {
  learn: "Nauka",
  game: "Gra",
  timed: "Na czas",
};

export function practiceTargetOf(question) {
  return question.sound ?? question.answer;
}

export function isAvailableAtLevel(question, level) {
  return (question.minimumLevel ?? 1) <= level;
}

/** @param {string | null} [target] */
export function roundLength(topic, target = null) {
  const questions = target === null
    ? topic.questions
    : topic.questions.filter(question => isAvailableAtLevel(question, 1) && practiceTargetOf(question) === target);
  return Math.min(ROUND_SIZE, new Set(questions.map(question => question.word)).size);
}

export function formatRoundTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function wordAssetSlug(word) {
  return word.toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizePlayerName(value) {
  if (typeof value !== "string") return "";
  const name = value.normalize("NFC").trim().replace(/ +/g, " ");
  if (name.length > 32 || !/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(name)) return "";
  return name;
}
