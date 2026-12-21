import { platform, roundId, isFocusVisible, animateFrames } from "./platform.js";
import { appStorage } from "./storage.js";
import { listeningPairs, mixedTopic, quizModes } from "./quiz-topics.js?v=nowe-slowa";
import { formatRoundTime, isAvailableAtLevel, normalizePlayerName, practiceTargetOf, roundLength, wordAssetSlug } from "./quiz-rules.js?v=nowe-slowa";
import { getPlayerName, rememberPlayerName } from "./recording.js?v=gra-gosc";
import { isRoundStorageKey, readCoinBalance, readCompletedRounds, readLearning, storePlayerRound, updateLocalPlayerName } from "./player-progress.js?v=sciezka";
import { explanationRecordingUrl, pairRecordingUrl, summaryRecordingUrl, wordRecordingUrl } from "./word-recordings.js?v=wymowa";
import { pairTimings } from "./pair-timings.js";
import { explanationFor, previousRound, roundSummary } from "./round-summary.js?v=reakcje";
import { MAX_LEVEL, topicLevel } from "./difficulty.js?v=nowe-slowa";
import { roundQuestions, shuffle } from "./round-questions.js?v=nowe-slowa";
import { kropkaHint, kropkaReaction, praisePlan } from "./kropka.js?v=reakcje";
import { kropkaGreeting, rememberGreeting } from "./kropka-greetings.js?v=sciezka";
import { followSpeech } from "./kropka-motion.js";
import { createKropkaVoice } from "./kropka-voice.js?v=komentarz";

import { attempt, playerHistory, playerKey, ruleKey, taskKey } from "./learning-history.js";
import { adaptiveRound, nextStep } from "./adaptive-round.js";
import { achievements } from "./achievements.js";
import { pathSteps, renderPath, renderBadges } from "./learning-path.js";
import { createTypingHelp } from "./typing-help.js";
import { setupLocalProfiles } from "./local-profiles.js";

const elements = {
  topicsScreen: document.querySelector("#topics-screen"),
  playersScreen: document.querySelector("#players-screen"),
  homePath: document.querySelector("#home-path"),
  resume: document.querySelector("#resume-round"),
  startScreen: document.querySelector("#start-screen"),
  startTitle: document.querySelector("#start-title"),
  playModes: document.querySelector("#play-modes"),
  topicList: document.querySelector("#topic-list"),
  homeLink: document.querySelector("#home-link"),
  quizBack: document.querySelector("#quiz-back"),
  myProgressButton: document.querySelector("#my-progress-button"),
  startAuto: document.querySelector("#start-auto"),
  coinCount: document.querySelector("#coin-count"),
  coinTarget: document.querySelector("#coin-target"),
  combo: document.querySelector("#combo"),
  comboCount: document.querySelector("#combo-count"),
  roundCoins: document.querySelector("#round-coins"),
  roundCoinCount: document.querySelector("#round-coin-count"),
  editPlayerButton: document.querySelector("#edit-player-button"),
  playerForm: document.querySelector("#player-form"),
  playerName: document.querySelector("#player-name"),
  playerError: document.querySelector("#player-error"),
  cancelPlayerButton: document.querySelector("#cancel-player-button"),
  myProgressScreen: document.querySelector("#my-progress-screen"),
  myProgressTitle: document.querySelector("#my-progress-title"),
  myProgressName: document.querySelector("#my-progress-name"),
  myProgressLevels: document.querySelector("#my-progress-levels"),
  myProgressLevelList: document.querySelector("#my-progress-level-list"),
  myProgressEmpty: document.querySelector("#my-progress-empty"),
  myProgressResults: document.querySelector("#my-progress-results"),
  myProgressRecords: document.querySelector("#my-progress-records"),
  myProgressTopics: document.querySelector("#my-progress-topics"),
  myProgressRounds: document.querySelector("#my-progress-rounds"),
  myProgressBack: document.querySelector("#my-progress-back"),
  quizScreen: document.querySelector("#quiz-screen"),
  quizTopic: document.querySelector("#quiz-topic"),
  resultScreen: document.querySelector("#result-screen"),
  retryMistakesButton: document.querySelector("#retry-mistakes-button"),
  speakButton: document.querySelector("#speak-button"),
  wordAudio: document.querySelector("#word-audio"),
  summaryAudio: document.querySelector("#summary-audio"),
  soundEffects: document.querySelector("#sound-effects"),
  correctAudio: document.querySelector("#correct-audio"),
  wrongAudio: document.querySelector("#wrong-audio"),
  questionAudio: document.querySelector("#question-audio"),
  progress: document.querySelector("#quiz-progress"),
  roundTimer: document.querySelector("#round-timer"),
  questionContext: document.querySelector("#question-context"),
  spellingQuestion: document.querySelector("#spelling-question"),
  pairExercise: document.querySelector("#pair-exercise"),
  pairQuestion: document.querySelector("#pair-question"),
  replayPair: document.querySelector("#replay-pair"),
  pairChoices: document.querySelector("#pair-choices"),
  questionIllustration: document.querySelector("#question-illustration"),
  questionHeading: document.querySelector("#question-heading"),
  wordBefore: document.querySelector("#word-before"),
  wordBlank: document.querySelector("#word-blank"),
  wordAfter: document.querySelector("#word-after"),
  answerGrid: document.querySelector("#answer-grid"),
  kropkaTip: document.querySelector("#kropka-tip"),
  kropkaText: document.querySelector("#kropka-text"),
  kropkaResult: document.querySelector("#kropka-result"),
  feedback: document.querySelector("#feedback"),
  feedbackFace: document.querySelector("#feedback-face"),
  feedbackNext: document.querySelector("#feedback-next"),
  feedbackTitle: document.querySelector("#feedback-title"),
  feedbackExplanation: document.querySelector("#feedback-explanation"),
  feedbackText: document.querySelector("#feedback-text"),
  finalScore: document.querySelector("#final-score"),
  resultLabel: document.querySelector("#result-label"),
  resultTitle: document.querySelector("#result-title"),
  resultStreak: document.querySelector("#result-streak"),
  roundTime: document.querySelector("#round-time"),
  resultTime: document.querySelector("#result-time"),
  resultMessage: document.querySelector("#result-message"),
  resultCorrections: document.querySelector("#result-corrections"),
  resultWords: document.querySelector("#result-words"),
  resultHint: document.querySelector("#result-hint"),
  replaySummary: document.querySelector("#replay-summary"),
  resultSaveStatus: document.querySelector("#result-save-status"),
  resultHome: document.querySelector("#result-home"),
  answerEffects: document.querySelector("#answer-effects"),
};

const topicById = new Map(quizModes.map(topic => [topic.id, topic]));
const progressDate = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });
const plurals = new Intl.PluralRules("pl");
const coinsByCount = { one: "moneta", few: "monety", many: "monet" };
const topicArtwork = {
  "n-czy-ni": "słońce",
  "c-czy-ci": "ciasto",
  "s-czy-si": "ślimak",
  "z-czy-zi": "poziomka",
  "dz-czy-dzi": "dzięcioł",
  "o-czy-u": "król",
  "z-dot-czy-rz": "żaba",
  "h-czy-ch": "helikopter",
  "a-nosowe": "zając",
  "e-nosowe": "tęcza",
};
const letterHops = [
  { delay: 0, duration: 390, height: 11, turn: -8 },
  { delay: 92, duration: 490, height: 8, turn: 8 },
  { delay: 180, duration: 330, height: 10, turn: 6 },
];
const confettiColors = ["#fff1ad", "#ffdb69", "#ffbf3f", "#f7a62e", "#ffe795"];
const stonePieces = [
  { shape: "polygon(0 0, 40% 0, 32% 27%, 40% 44%, 21% 59%, 0 49%)", center: "22% 26%", x: -.23, y: .53, turn: -25 },
  { shape: "polygon(40% 0, 74% 0, 65% 30%, 76% 57%, 54% 60%, 40% 44%, 32% 27%)", center: "54% 25%", x: .03, y: .66, turn: 13 },
  { shape: "polygon(74% 0, 100% 0, 100% 56%, 76% 57%, 65% 30%)", center: "85% 28%", x: .24, y: .52, turn: 24 },
  { shape: "polygon(0 49%, 21% 59%, 40% 44%, 43% 72%, 29% 100%, 0 100%)", center: "20% 77%", x: -.34, y: .88, turn: -32 },
  { shape: "polygon(40% 44%, 54% 60%, 76% 57%, 63% 78%, 69% 100%, 29% 100%, 43% 72%)", center: "52% 80%", x: .02, y: 1.17, turn: -18 },
  { shape: "polygon(76% 57%, 100% 56%, 100% 100%, 69% 100%, 63% 78%)", center: "85% 81%", x: .31, y: .93, turn: 28 },
];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const soundEffectsKey = "ortografia-efekty-dzwiekowe";
const recentMessagesKey = "ortografia-komentarze";
const kropkaVoice = createKropkaVoice(elements.summaryAudio);
followSpeech(elements.summaryAudio, () => elements.resultScreen.hidden ? elements.feedbackFace : elements.kropkaResult, reducedMotion);
followSpeech(elements.wordAudio, () => document.querySelector("#lesson-intro .lama"), reducedMotion);
const typingHelp = createTypingHelp({ pause: pauseTimer, resume: resumeTimer });
elements.typingHelp = typingHelp;
// Pakiet testowy podłącza ścieżkę podczas budowania.
const education = null;

const selectedPlayerKey = "ortolama-player-v1";
let playerName = getPlayerName();
if (!platform.native && !playerName) {
  try { playerName = normalizePlayerName(appStorage.getItem(selectedPlayerKey)); } catch { /* Gość. */ }
}
const localProfile = platform.native ? setupLocalProfiles({
  open() { setScreen("players"); },
  close(changed, first) {
    if (changed) {
      renderHome();
      renderGreeting(first);
    }
    setScreen("start");
    if (first) {
      elements.homeLink.setAttribute("href", "/");
      elements.startTitle.focus({ preventScroll: true });
      restoreActiveRound(true);
    }
  },
}) : { id: "" };
let learning;

function ownRounds() {
  return playerHistory(readCompletedRounds(), playerName, localProfile.id);
}

function refreshLearning() {
  learning = readLearning(playerName, localProfile.id);
}

function renderHome() {
  refreshLearning();
  const saved = readActiveRound();
  elements.resume.hidden = !saved;
  if (saved) elements.resume.textContent = "Wznów · " + saved.topic.title;
  if (education) {
    education.home(roundGreetingPending, ownRounds());
    roundGreetingPending = false;
    return;
  }
  const rounds = ownRounds();
  const steps = pathSteps(rounds);
  elements.startAuto.textContent = steps.length ? "Graj dalej" : "Zaczynajmy";
  renderPath(elements.homePath, steps, learning, {
    level: topicLevel(mixedTopic, rounds, playerName).level,
    move: roundGreetingPending && !rounds[0]?.review,
  });
}

let roundGreetingPending = false;
let state = null;
let answerButtons = [];
let advanceTimer = null;
let flyingCoin = null;
let playbackRequest = 0;
let pairHighlight = null;
let currentSummary = [];
let recentMessages = [];
let timerInterval = null;

try {
  const savedMessages = JSON.parse(appStorage.getItem(recentMessagesKey) ?? "[]");
  if (Array.isArray(savedMessages)) recentMessages = savedMessages.filter(id => typeof id === "string");
} catch {
  // Komentarze nadal działają podczas bieżącej wizyty.
}

function personalRecord(topic, rounds) {
  const total = roundLength(topic);
  let best = null;
  for (const round of rounds) {
    if (round.topicId === topic.id && (round.mode ?? "game") === "game" && !round.review && (round.total === total || round.total === 12)) {
      if (!best || round.score / round.total > best.score / best.total) best = round;
    }
  }
  return best;
}

function coinLabel(amount) {
  return `${amount} ${coinsByCount[plurals.select(amount)]}`;
}

function renderCoinBalance() {
  if (flyingCoin) return;
  elements.coinCount.textContent = String(readCoinBalance() + (education?.coins() ?? 0));
}

function finishCoinFlight(coin = flyingCoin) {
  if (!coin || flyingCoin !== coin) return;
  flyingCoin = null;
  renderCoinBalance();
}

function renderCombo() {
  elements.comboCount.textContent = String(state.streak);
  elements.combo.dataset.active = String(state.streak > 0);
}

function renderPlayerName() {
  elements.myProgressName.textContent = playerName;
  elements.myProgressName.hidden = !playerName;
  elements.editPlayerButton.textContent = playerName ? "Zmień pseudonim" : "Ustaw pseudonim";
}

function renderGreeting(first = false) {
  if (education) return;
  const rounds = ownRounds();
  if (first && !rounds.length) {
    const text = "Miło Cię poznać! Zagramy?";
    elements.startTitle.querySelector(".kropka-bubble").textContent = text;
    rememberGreeting(text);
    return;
  }
  const step = nextStep(pathSteps(rounds).length, learning, Date.now(), topicLevel(mixedTopic, rounds, playerName).level);
  const { text, pose = "smile" } = kropkaGreeting(rounds, playerName, roundGreetingPending, new Date(), step);
  elements.startTitle.querySelector(".kropka-bubble").textContent = text;
  elements.startTitle.querySelector(".kropka").dataset.pose = pose;
  roundGreetingPending = false;
}

function resetNameError() {
  elements.playerError.hidden = true;
  elements.playerName.removeAttribute("aria-invalid");
}

function openPlayerForm() {
  elements.playerName.value = playerName;
  elements.editPlayerButton.setAttribute("aria-expanded", "true");
  resetNameError();
  elements.playerForm.hidden = false;
}

function closePlayerForm() {
  elements.playerForm.hidden = true;
  elements.editPlayerButton.setAttribute("aria-expanded", "false");
}

function topicLabel(topic) {
  const label = document.createElement("span");
  if (topic === mixedTopic) {
    label.className = "mode-label";
    label.append(elements.homeLink.querySelector(".letter-stack").cloneNode(true), topic.title);
    return label;
  }
  if (topic === listeningPairs) {
    label.className = "mode-label";
    const icon = document.createElement("img");
    icon.className = "pair-topic-icon";
    icon.src = new URL("./pair-speaker.svg?v=dwie-karty", import.meta.url).href;
    icon.alt = "";
    icon.width = 36;
    icon.height = 36;
    label.append(icon, topic.title);
    return label;
  }

  label.className = "topic-options";
  const leftOptions = document.createElement("span");
  leftOptions.className = "topic-option-group";
  const letters = topic.options.map(option => {
    const letter = document.createElement("span");
    letter.className = "topic-letter";
    letter.textContent = option;
    return letter;
  });
  const last = letters.pop();
  letters.forEach((letter, index) => {
    if (index > 0) {
      const comma = document.createElement("span");
      comma.className = "topic-comma";
      comma.textContent = ",";
      leftOptions.append(comma);
    }
    leftOptions.append(letter);
  });
  label.append(leftOptions, last);
  return label;
}

function animateTopicLetters(button) {
  if (reducedMotion.matches || typeof button.animate !== "function") return;
  button.querySelectorAll(".topic-letter, .letter-stack > span").forEach((letter, index) => {
    const { delay, duration, height, turn } = letterHops[index % letterHops.length];
    letter.getAnimations().forEach(animation => animation.cancel());
    animateFrames(letter, [
      { translate: "0 0", rotate: "0deg", easing: "cubic-bezier(.15,.55,.5,1)" },
      { translate: `0 ${-height}px`, rotate: `${turn}deg`, offset: .36,
        easing: "cubic-bezier(.55,.02,.85,.55)" },
      { translate: "0 0", rotate: `${-turn / 4}deg`, offset: .75, easing: "ease-out" },
      { translate: "0 -2px", rotate: "0deg", offset: .87, easing: "ease-in" },
      { translate: "0 0", rotate: "0deg" },
    ], { delay, duration });
  });
}

function renderTopics() {
  const buttons = quizModes.map(topic => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "key topic-choice";
    button.dataset.topic = topic.id;
    button.setAttribute("aria-label", topic.title);
    if (topic === mixedTopic) {
      button.classList.add("mix-choice");
    } else if (topic === listeningPairs) {
      button.classList.add("pair-choice");
    } else {
      if (topic.options.length > 2) button.classList.add("topic-with-three-options");
      const word = topicArtwork[topic.id];
      if (word) {
        const art = new Image(384, 384);
        art.alt = "";
        art.className = "topic-art";
        art.decoding = "async";
        art.src = new URL(`./illustrations/${wordAssetSlug(word)}.webp`, import.meta.url).href;
        art.addEventListener("error", () => art.remove(), { once: true });
        button.append(art);
      }
      const connector = document.createElement("span");
      connector.className = "topic-connector";
      connector.textContent = "czy";
      connector.setAttribute("aria-hidden", "true");
      button.append(connector);
    }
    const label = topicLabel(topic);
    label.setAttribute("aria-hidden", "true");
    button.append(label);
    button.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse") animateTopicLetters(button);
    });
    button.addEventListener("pointerdown", event => {
      if (event.pointerType !== "mouse" && event.isPrimary) animateTopicLetters(button);
    });
    button.addEventListener("focus", () => {
      if (!isFocusVisible(button)) return;
      button.getAnimations?.().find(animation => animation.id === "topic-entrance")?.cancel();
      animateTopicLetters(button);
    });
    button.addEventListener("click", () => selectTopic(topic));
    return button;
  });
  elements.topicList.replaceChildren(...buttons);
}

function selectTopic(topic) {
  const mode = elements.playModes.querySelector("input:checked").value;
  startQuiz(topic, playerName, { mode });
}

function answerButton(option, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = index % 2 ? "key answer key-blue" : "key answer key-lavender";
  button.dataset.answer = option;
  button.addEventListener("click", () => chooseAnswer(button));
  return button;
}

function renderAnswerButtons(options) {
  answerButtons = options.map((option, index) => {
    const button = answerButton(option, index);
    button.textContent = option;
    return button;
  });
  elements.answerGrid.replaceChildren(...answerButtons);
}

function animateTopicChoices() {
  const tiles = shuffle(elements.topicList.children);
  tiles.forEach((tile, index) => {
    tile.getAnimations().find(animation => animation.id === "topic-entrance")?.cancel();
    if (tile === document.activeElement) return;

    const x = Math.random() * 12 - 6;
    const y = Math.random() * 18 - 9;
    const turn = (x < 0 ? -1 : 1) * (3 + Math.random() * 3);
    const animation = animateFrames(tile, [
      { opacity: .16, translate: `${x}px ${y}px`, rotate: `${turn}deg`, scale: .9,
        easing: "cubic-bezier(.18,.72,.26,1)" },
      { opacity: 1, translate: "0 -1px", rotate: "0deg", scale: 1.02, offset: .74, easing: "ease-out" },
      { opacity: 1, translate: "none", rotate: "none", scale: 1 },
    ], { delay: 48 + index * 24, duration: 290 + Math.random() * 75, fill: "backwards" });
    animation.id = "topic-entrance";
  });
}

function animateEntrance(container, selector = "[data-enter]") {
  if (reducedMotion.matches || typeof container.animate !== "function") return;
  // W nowym interfejsie wejścia kafelków i liczników mają wspólny rytm.
  if (education && container === elements.resultScreen) return;
  const items = [...container.querySelectorAll(selector)].filter(element => element.getClientRects().length);
  const interval = Math.min(42, 320 / Math.max(1, items.length - 1));
  items.forEach((element, index) => {
    element.getAnimations().find(animation => animation.id === "quiz-entrance")?.cancel();
    const animation = animateFrames(element, [
      { opacity: 0.18, translate: "0 9px" },
      { opacity: 1, translate: "0 -1px", offset: 0.75 },
      { opacity: 1, translate: "none" },
    ], { delay: index * interval, duration: 230, easing: "cubic-bezier(.16,.84,.32,1)", fill: "backwards" });
    animation.id = "quiz-entrance";
  });
  if (container === elements.topicsScreen) animateTopicChoices();
}

function animateAnswerChoices() {
  if (state?.education && state.mechanic === "writing") return;
  const stagger = 92;
  // Przy dwóch odpowiedziach odtwarzamy dwa ostatnie „pu” z nagrania.
  playSoundEffect(elements.questionAudio, Math.max(0, 3 - answerButtons.length) * stagger / 1000);
  if (reducedMotion.matches || typeof elements.quizScreen.animate !== "function") return;
  answerButtons.forEach((button, index) => {
    animateFrames(button, [
      { opacity: .16, translate: "0 8px", scale: .94 },
      { opacity: 1, translate: "0 -1px", scale: 1.02, offset: .74 },
      { opacity: 1, translate: "none", scale: 1 },
    ], { delay: index * stagger, duration: 210, easing: "cubic-bezier(.16,.84,.32,1)", fill: "backwards" });
  });
}

function setScreen(screenName) {
  const screens = {
    start: elements.startScreen,
    players: elements.playersScreen,
    topics: elements.topicsScreen,
    quiz: elements.quizScreen,
    result: elements.resultScreen,
    progress: elements.myProgressScreen,
  };

  Object.entries(screens).forEach(([name, element]) => {
    element.hidden = name !== screenName;
  });

  document.body.classList.toggle("is-playing", screenName === "quiz");
  document.body.classList.remove("is-correcting");
  elements.myProgressButton.hidden = screenName === "quiz";
  education?.screen(screenName, state);
  window.scrollTo({ top: 0 });
  queueMicrotask(() => animateEntrance(screens[screenName]));
}

function cancelAdvance({ keepConfetti = false } = {}) {
  window.clearTimeout(advanceTimer);
  advanceTimer = null;
  window.clearInterval(timerInterval);
  timerInterval = null;
  finishCoinFlight();
  if (!keepConfetti) elements.answerEffects.replaceChildren();
}

function leaveScreen(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  event.preventDefault();
  if (state && !elements.quizScreen.hidden) {
    suspended = false;
    if (state.education) education.pause();
    else if (state.answers.length || state.hintUsed) {
      saveActiveRound(true);
      refreshLearning();
    } else clearActiveRound();
  }
  cancelAdvance();
  stopQuizAudio();
  closePlayerForm();
  state = null;
  return true;
}

function showHome(event) {
  if (platform.native && !localProfile.name) return;
  if (!leaveScreen(event)) return;
  setScreen("start");
  renderHome();
  if (roundGreetingPending) renderGreeting();
  elements.startTitle.focus({ preventScroll: true });
}

function lastMistakes() {
  const round = ownRounds()[0];
  const topic = topicById.get(round?.topicId);
  if (!topic || !Array.isArray(round.practice)) return null;
  const missed = new Set(round.practice.filter(entry => entry?.correct === false).map(entry => entry.task));
  const mistakes = topic.questions.filter(question => missed.has(taskKey(question)));
  if (!mistakes.length) return null;
  return { topic, options: { mode: round.mode, target: round.target, mistakes, sourceLevel: round.sourceLevel ?? round.level } };
}

function showTopics(event) {
  if (!leaveScreen(event)) return;
  elements.retryMistakesButton.hidden = !lastMistakes();
  setScreen("topics");
  document.querySelector("#topics-title").focus({ preventScroll: true });
}

function progressItem(title, score, total, details) {
  const item = document.createElement("li");
  const label = document.createElement("div");
  label.className = "progress-label-cell";
  label.textContent = title;
  if (details) label.append(details);
  const result = document.createElement("strong");
  result.textContent = `${score}/${total}`;
  item.append(label, result);
  return item;
}

function renderTopicLevels(rounds) {
  const list = [];
  for (const topic of quizModes) {
    const progress = topicLevel(topic, rounds, playerName);
    if (!progress?.played) continue;
    const item = document.createElement("li");
    const level = document.createElement("strong");
    level.textContent = `Poziom ${progress.level}/${MAX_LEVEL}`;
    item.append(topic.title, level);
    list.push(item);
  }
  elements.myProgressLevelList.replaceChildren(...list);
  elements.myProgressLevels.hidden = list.length === 0;
}

function renderMyProgress(rounds) {
  refreshLearning();
  renderTopicLevels(rounds);
  renderBadges(document.querySelector("#badges"), education?.badges(rounds) ?? achievements(rounds, learning));
  renderPath(document.querySelector("#progress-path"), pathSteps(rounds), learning, { full: true, level: topicLevel(mixedTopic, rounds, playerName).level });
  const history = rounds.filter(round => topicById.has(round.topicId));
  const records = [];
  for (const topic of quizModes) {
    const record = personalRecord(topic, history);
    if (record !== null) records.push(progressItem(topic.title, record.score, record.total));
  }

  const recent = history.slice(0, 10).map(round => {
    const topic = topicById.get(round.topicId);
    const details = document.createElement("small");
    const date = document.createElement("time");
    date.dateTime = new Date(round.finishedAt).toISOString();
    date.textContent = progressDate.format(round.finishedAt);
    details.append(date);
    if (round.level) details.append(` · Poziom ${round.level}`);
    if (round.mode === "learn") details.append(` · Nauka · ${round.target}`);
    if (round.mode === "timed") details.append(` · Na czas · ${formatRoundTime(round.durationMs)}`);
    if (round.review) details.append(" · Powtórka błędów");
    return progressItem(topic.title, round.score, round.total, details);
  });

  elements.myProgressTopics.replaceChildren(...records);
  elements.myProgressRounds.replaceChildren(...recent);
  elements.myProgressRecords.hidden = records.length === 0;
  const hasResults = recent.length > 0 || !elements.myProgressLevels.hidden;
  elements.myProgressResults.hidden = !hasResults;
  elements.myProgressEmpty.hidden = hasResults;
  elements.myProgressRounds.parentElement.hidden = recent.length === 0;
  education?.progress(rounds.length > 0);
}

function showMyProgress() {
  cancelAdvance();
  stopQuizAudio();
  closePlayerForm();
  state = null;
  renderPlayerName();
  elements.editPlayerButton.hidden = platform.native;
  if (platform.native) {
    elements.myProgressName.textContent = localProfile.name;
    elements.myProgressName.hidden = !localProfile.name;
  }
  elements.myProgressResults.open = false;
  renderMyProgress(ownRounds());
  setScreen("progress");
  elements.myProgressTitle.focus({ preventScroll: true });
}

function startAuto() {
  if (education) return education.begin();
  startQuiz(mixedTopic, playerName, { auto: true });
}

function openLesson(round) {
  cancelAdvance();
  stopQuizAudio();
  closePlayerForm();
  refreshLearning();
  state = round;
  openQuiz(Boolean(round.answers.length));
  if (round.answered) return nextQuestion();
  renderQuestion(round.hintUsed);
  animateAnswerChoices();
}

function startQuiz(topic, name, { mode = "game", target = null, mistakes = null, auto = false, sourceLevel = null } = {}) {
  cancelAdvance();
  stopQuizAudio();
  closePlayerForm();
  if (mode === "learn" && target === null) {
    const targets = [...new Set(topic.questions.filter(question => isAvailableAtLevel(question, 1)).map(practiceTargetOf))];
    target = targets[Math.floor(Math.random() * targets.length)];
  }
  const rounds = ownRounds();
  refreshLearning();
  const level = target === null && !mistakes ? topicLevel(topic, rounds, name)?.level : null;
  const plan = auto ? adaptiveRound(learning, { level, completed: pathSteps(rounds).length }) : null;
  state = {
    topic,
    name,
    id: roundId(),
    mode,
    target,
    level: level ?? null,
    profile: localProfile.id,
    practice: [],
    step: plan?.step ?? null,
    sourceLevel: sourceLevel ?? level ?? null,
    questions: plan ? plan.entries.map(entry => entry.question) :
      mistakes ? shuffle(mistakes) : roundQuestions(topic, target, level),
    praise: praisePlan(),
    currentIndex: 0,
    score: 0,
    streak: 0,
    durationMs: 0,
    questionStartedAt: 0,
    mistakes: [],
    answers: [],
    answered: false,
    isMistakeRound: Boolean(mistakes),
    completedAt: null,
  };

  openQuiz();
  renderQuestion();
  animateAnswerChoices();
}

// W wersji WWW pomiar odróżnia wznowienie od rozpoczęcia nowej rundy.
function openQuiz(resuming = false) {
  const { topic, mode, target, isMistakeRound, step } = state;
  const roundTitle = target === null ? topic.title : `Nauka · ${target}`;
  elements.quizBack.setAttribute("aria-label", step
    ? "Zamknij rundę i wróć do ekranu głównego"
    : "Zamknij rundę i wróć do tematów");
  elements.quizTopic.textContent = isMistakeRound ? "Powtórka błędów" :
    step === "challenge" ? "Wyzwanie · 3 z rzędu" : step ? "" : roundTitle;
  elements.quizTopic.hidden = !elements.quizTopic.textContent;
  elements.progress.max = state.questions.length;
  elements.progress.value = state.currentIndex + Number(state.answered);
  elements.roundTimer.hidden = mode !== "timed";
  elements.combo.hidden = mode !== "game";
  renderCombo();
  setScreen("quiz");
}

function renderQuestion(restoreHint = false) {
  const question = state.questions[state.currentIndex];
  const activeElement = document.activeElement;
  const moveFocus = activeElement !== elements.soundEffects &&
    (!elements.quizScreen.contains(activeElement) || elements.answerGrid.contains(activeElement) ||
      activeElement === elements.feedbackNext);
  state.answered = false;
  state.hintUsed = restoreHint;
  saveActiveRound();
  resumeTimer();

  finishCoinFlight();
  elements.kropkaTip.hidden = state.mode === "timed";
  elements.kropkaTip.setAttribute("aria-expanded", "false");
  elements.kropkaText.textContent = elements.kropkaTip.hidden ? "" : question.tip ?? kropkaHint(question);
  elements.feedback.hidden = true;
  elements.feedback.classList.remove("is-wrong");
  document.body.classList.remove("is-correcting");
  const pair = Boolean(question.pair);
  const task = education?.renderTask(state, chooseAnswer);
  elements.spellingQuestion.hidden = pair || Boolean(task);
  elements.pairExercise.hidden = !pair;
  elements.answerGrid.hidden = pair || Boolean(task);
  if (task) {
    elements.kropkaTip.hidden = !task.hint;
    if (task.hint) elements.kropkaText.textContent = task.hint;
    answerButtons = task.buttons;
    return;
  }

  if (pair) {
    const focusPair = moveFocus || activeElement === elements.replayPair ||
      elements.pairChoices.contains(activeElement);
    renderPair(question);
    if (focusPair) elements.pairQuestion.focus({ preventScroll: true });
    return;
  }

  elements.questionContext.textContent = question.context;
  elements.questionContext.hidden = !question.context;

  elements.questionIllustration.replaceChildren(...(question.textOnly ? [] : [wordIllustration(question.word)]));
  elements.questionIllustration.hidden = Boolean(question.textOnly);
  elements.spellingQuestion.classList.toggle("text-only", Boolean(question.textOnly));
  elements.questionHeading.setAttribute("aria-describedby", question.context ? "word-prompt question-context" : "word-prompt");

  elements.wordBefore.textContent = question.before;
  elements.wordBlank.hidden = false;
  elements.wordAfter.textContent = question.after;
  elements.questionHeading.style.setProperty("--word-length", String(question.word.length));
  elements.speakButton.hidden = question.textOnly || (!wordRecordingUrl(question.word) && !window.SpeechSynthesisUtterance);
  elements.speakButton.disabled = false;
  renderAnswerButtons(question.options);
  if (state.education) education.layoutWord(question);

  if (!question.textOnly && (!state.education || elements.soundEffects.checked)) speakCurrentWord();
  if (moveFocus) elements.questionHeading.focus({ preventScroll: true });
}

function pauseTimer() {
  if (timerInterval === null) return;
  window.clearInterval(timerInterval);
  timerInterval = null;
  state.durationMs += Math.max(0, Math.round(performance.now() - state.questionStartedAt));
  elements.roundTimer.textContent = formatRoundTime(state.durationMs);
}

function resumeTimer() {
  if (state?.mode !== "timed" || state.answered || timerInterval !== null ||
      typingHelp.open || suspended || elements.quizScreen.hidden) return;
  state.questionStartedAt = performance.now();
  updateRoundTimer();
  timerInterval = window.setInterval(updateRoundTimer, 200);
}

function updateRoundTimer() {
  const elapsed = state.durationMs + performance.now() - state.questionStartedAt;
  elements.roundTimer.textContent = formatRoundTime(elapsed);
}

function wordIllustration(word) {
  const illustration = new Image(384, 384);
  illustration.alt = "";
  illustration.decoding = "async";
  illustration.addEventListener("error", () => illustration.remove(), { once: true });
  illustration.src = new URL(`./illustrations/${wordAssetSlug(word)}.webp`, import.meta.url).href;
  return illustration;
}

function renderPair(question) {
  elements.pairQuestion.textContent = question.prompt;
  elements.replayPair.disabled = false;
  answerButtons = shuffle(question.options).map((word, index) => {
    const choice = answerButton(word, index);
    choice.classList.add("pair-answer");
    choice.setAttribute("aria-label", `Wybierz obrazek ${index + 1}`);
    const caption = document.createElement("span");
    caption.className = "pair-caption";
    choice.append(wordIllustration(word), caption);
    return choice;
  });
  elements.pairChoices.replaceChildren(...answerButtons);
  speakCurrentPair();
}

function revealPair(question) {
  for (const button of answerButtons) {
    const { before, answer, after } = question.pair.find(word => word.word === button.dataset.answer);
    const letters = document.createElement("mark");
    letters.textContent = answer;
    button.querySelector(".pair-caption").replaceChildren(before, letters, after);
    button.removeAttribute("aria-label");
  }
}

function chooseAnswer(chosenButton) {
  if (!state || state.answered || suspended || typingHelp.open || elements.quizScreen.hidden) return;
  let graded;
  if (state.education) {
    if (!answerButtons.includes(chosenButton)) return;
    const event = education.answer(state, chosenButton.dataset.answer);
    if (!event) return;
    graded = event;
    state.hintUsed = event.hintUsed;
  }
  state.answered = true;
  elements.kropkaTip.hidden = true;
  pauseTimer();

  const question = state.questions[state.currentIndex];
  const choice = chosenButton.dataset.answer;
  const isCorrect = graded?.correct ?? choice === question.answer;
  // Po nadaniu data-state ścieżka chowa cały wiersz odpowiedzi.
  const writing = state.education && state.mechanic === "writing";
  const key = writing || reducedMotion.matches ? null : chosenButton.getBoundingClientRect();
  if (!isCorrect && key?.width) animateStone(chosenButton, key);
  platform.feedback(isCorrect);
  state.answers.push({ topicId: question.topicId, word: question.word, choice: graded ? graded.choice : choice });
  state.practice.push(attempt(question, isCorrect, state.hintUsed));
  elements.progress.value = state.currentIndex + 1;

  answerButtons.forEach(button => {
    button.disabled = true;
    if (button === chosenButton) button.dataset.state = isCorrect ? "correct" : "wrong";
    else if (button.dataset.answer === question.answer) button.dataset.state = "revealed";
  });
  if (question.pair || !isCorrect) stopQuizAudio();
  else elements.questionAudio.pause();
  if (graded && state.mechanic !== "gap") {
    education.reveal();
  } else if (question.pair) {
    elements.replayPair.disabled = true;
    revealPair(question);
  } else {
    elements.speakButton.disabled = !isCorrect;
    elements.wordBefore.textContent = question.word;
    elements.wordBlank.hidden = true;
    elements.wordAfter.textContent = "";
  }

  if (isCorrect) {
    state.score += 1;
    state.streak += 1;
  } else {
    state.streak = 0;
    state.mistakes.push(question);
  }

  saveActiveRound();
  if (!state.education) storePlayerRound(state.id, localResult(state, !state.name));
  renderCombo();
  const { face, praise } = kropkaReaction(state, isCorrect);
  const lesson = isCorrect ? null : explanationFor(question);
  const explainSuccess = state.mechanic === "proof" || state.mechanic === "match";
  const text = state.education && isCorrect && !explainSuccess ? "" : lesson?.hint || question.explanation;
  const speech = praise ? spokenMessage(praise) : !state.education && lesson && spokenHint(lesson);
  if (praise && elements.soundEffects.checked) {
    stopQuizAudio();
    elements.speakButton.disabled = true;
  }
  elements.feedbackFace.dataset.face = face;
  elements.feedback.classList.toggle("is-wrong", !isCorrect);
  const correction = question.pair
    ? `Poprawna odpowiedź to „${question.answer}”.`
    : `Tak piszemy „${question.word}”.`;
  const known = learning.items[taskKey(question)];
  const rule = learning.rules[ruleKey(question)];
  const encouragement = !state.education && !state.hintUsed && !state.isMistakeRound && !question.pair &&
    (known?.stage >= 2 ? "To słowo już świetnie znasz!" :
      known?.needsWork ? "Udało się! Teraz już pasuje!" :
      rule?.errors && rule.streak === 2 ? `Coraz lepiej idzie Ci z „${question.answer}”!` : "");
  elements.feedbackTitle.textContent = isCorrect ? praise?.text ?? (encouragement || "Dobrze!") : correction;
  elements.feedbackText.textContent = text;
  elements.feedbackExplanation.hidden = !text;
  elements.feedbackNext.hidden = isCorrect && !state.education;
  elements.feedback.hidden = false;
  if (state.education) education.feedback(state, graded);
  if (writing) elements.feedbackNext.focus({ preventScroll: true });
  playSoundEffect(isCorrect ? elements.correctAudio : elements.wrongAudio);
  if (!isCorrect) {
    document.body.classList.add("is-correcting");
    if (isFocusVisible(chosenButton)) elements.feedbackNext.focus({ preventScroll: true });
    if (elements.feedbackNext.getBoundingClientRect().bottom > window.innerHeight - 16) {
      elements.feedbackNext.scrollIntoView({ block: "end" });
    }
  }
  if (isCorrect) animateReward(key);
  const correctDelay = question.pair ? 3500 : graded && text ? 2350 : 1200;
  const wrongDelay = Math.min(4500, 2100 + text.length * 26);
  void advanceAfterFeedback(isCorrect ? correctDelay : wrongDelay, speech);
}

async function advanceAfterFeedback(delay, speech) {
  const round = state;
  const index = round.currentIndex;
  if (speech && elements.soundEffects.checked) {
    const start = performance.now();
    const playback = kropkaVoice.play([speech]);
    if (round.education) {
      // Wolne nagranie pochwały nie wstrzymuje następnego zadania.
      await Promise.race([playback, new Promise(resolve => window.setTimeout(resolve, delay))]);
    } else await playback;
    // „Dalej”, zmiana tematu i powrót do menu przerywają poprzednią wypowiedź.
    if (state !== round || round.currentIndex !== index || round.completedAt !== null) return;
    delay = Math.max(250, delay - (performance.now() - start));
  }
  // Dziecko ma czas na poprawkę i na przeczytanie dopisanego fragmentu dyktanda.
  if (round.education && (!round.practice[index].correct || round.mechanic === "writing")) return;
  if (!suspended) advanceTimer = window.setTimeout(nextQuestion, delay);
}

function nextQuestion() {
  if (!state?.answered || suspended || elements.quizScreen.hidden) return;
  elements.answerEffects.querySelectorAll(".stone-shard, .dust-puff").forEach(piece => piece.remove());
  window.clearTimeout(advanceTimer);
  advanceTimer = null;
  kropkaVoice.stop();
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex += 1;
    window.scrollTo({ top: 0 });
    renderQuestion();
    animateEntrance(elements.quizScreen, '[data-enter="question"]');
    animateAnswerChoices();
  } else {
    showResult();
  }
}

function spokenMessage({ id, text }) {
  return { text, url: summaryRecordingUrl(id) };
}

function spokenHint({ hint, rule, mistake }) {
  if (!hint) return null;
  const url = rule ? summaryRecordingUrl(rule, "rule") : explanationRecordingUrl(mistake);
  return { text: hint, url };
}

function renderRoundSummary(round, previous, roundNumber) {
  const summary = roundSummary(round, previous, recentMessages);
  const { title, pose, message, hint } = summary;
  recentMessages = [...recentMessages.filter(id => id !== message.id), message.id].slice(-72);
  try {
    appStorage.setItem(recentMessagesKey, JSON.stringify(recentMessages));
  } catch {
    // Kolejność pozostaje w pamięci do zamknięcia strony.
  }

  const challengeWon = round.step === "challenge" && round.practice.some((_, index, events) =>
    index >= 2 && events.slice(index - 2, index + 1).every(e => e.correct));
  elements.resultTitle.textContent = round.isMistakeRound ? title :
    `Runda ${roundNumber}` + (challengeWon ? " · Trzy z rzędu!" : "");
  elements.kropkaResult.dataset.pose = pose;
  elements.replaySummary.hidden = !!round.education;
  elements.resultMessage.textContent = message.text;
  const example = summary.mistake ?? round.mistakes.find(q => q.rule === summary.rule);
  const words = [...new Set([example, ...round.mistakes].filter(Boolean).map(q => q.pair ? q.answer : q.word))];
  elements.resultCorrections.hidden = !words.length;
  elements.resultWords.textContent = words.slice(0, 3).join(", ") + (words.length > 3 ? ` + ${words.length - 3}` : "");
  elements.resultHint.textContent = hint;
  elements.resultHint.hidden = !hint;
  currentSummary = [spokenMessage(message), !round.education && spokenHint(summary)].filter(Boolean);
}

function renderRoundStats(round) {
  const total = round.questions.length;
  const percent = Math.round(100 * round.score / total);
  let consecutive = 0, best = 0;
  for (const { correct } of round.practice) {
    consecutive = correct ? consecutive + 1 : 0;
    best = Math.max(best, consecutive);
  }
  const timed = round.mode === "timed";
  const coins = round.mode === "game" && round.score > 0;
  elements.roundCoins.hidden = !coins;
  elements.roundTime.hidden = !timed;
  // Czytnik ekranu ogłasza gotowy wynik tylko raz, niezależnie od animacji.
  elements.resultLabel.textContent = `${percent}%. Poprawne odpowiedzi ${round.score} z ${total}. Najdłuższa seria ${best}.`
    + (coins ? ` +${coinLabel(round.score)}.` : "")
    + (timed ? ` Czas ${formatRoundTime(round.durationMs)}.` : "");

  const counters = [];
  function counter(node, format) {
    const delay = education ? 320 + counters.length * 140 : 0;
    if (education) node.closest(".round-stat").style.setProperty("--stat-delay", `${delay}ms`);
    counters.push({ node, format, delay });
  }
  counter(elements.finalScore, f => round.education ? `${Math.round(round.score * f)} / ${total}` : Math.round(percent * f) + "%");
  counter(elements.resultStreak, f => String(Math.round(best * f)));
  if (coins) counter(elements.roundCoinCount, f => "+" + Math.round(round.score * f));
  if (timed) counter(elements.resultTime, f => formatRoundTime(round.durationMs * f));

  const lead = education ? 80 : 150;
  const duration = education ? 420 : 650;
  const start = performance.now();
  function tick(now) {
    if (state !== round || elements.resultScreen.hidden) return;
    const instant = reducedMotion.matches || !window.requestAnimationFrame;
    let running = false;
    for (const { node, format, delay } of counters) {
      const t = instant ? 1 : Math.min(1, Math.max(0, (now - start - delay - lead) / duration));
      const value = format(1 - (1 - t) ** 3);
      if (node.textContent !== value) node.textContent = value;
      if (t < 1) running = true;
    }
    if (running) window.requestAnimationFrame(tick);
    // Położenie monety mierzymy dopiero, gdy kafelek skończył się poruszać.
    else if (education && coins && !instant) animateRoundCoins(round.score);
  }
  tick(start);
  if (!education && coins) animateRoundCoins(round.score);
}

function playRoundSummary({ messageOnly = false } = {}) {
  if (elements.resultScreen.hidden || !currentSummary.length) return;
  stopQuizAudio();
  void kropkaVoice.play(messageOnly ? currentSummary.slice(0, 1) : currentSummary);
}

function showResult() {
  cancelAdvance({ keepConfetti: true });
  stopQuizAudio();
  const round = state;
  if (round.completedAt !== null) return;
  const history = round.education ? [] : ownRounds();
  const before = round.level === null ? null : topicLevel(round.topic, history, round.name);
  const previous = previousRound(round, history);
  round.completedAt = Date.now();
  if (before) {
    const after = topicLevel(round.topic, [localResult(round, !round.name), ...history], round.name);
    if (after.level > before.level) round.unlocked = after.level;
  }
  let saved;
  if (round.education) {
    saved = education.finish(round.id);
  } else {
    const previousAwards = achievements(history, learning);
    refreshLearning();
    round.earned = achievements([localResult(round, !round.name), ...history], learning)
      .filter(id => !previousAwards.includes(id));
    saved = storePlayerRound(round.id, localResult(round, !round.name));
  }
  roundGreetingPending = !round.preview && (!education || round.education);
  renderCoinBalance();
  elements.resultSaveStatus.classList.toggle("sr-only", saved);
  elements.resultSaveStatus.hidden = false;
  elements.resultSaveStatus.textContent = round.preview ? "Podgląd lekcji bez zapisu wyników." : saved
    ? "Wynik zapisany na tym urządzeniu."
    : "Wynik dostępny do zamknięcia tej strony.";
  renderRoundSummary(round, previous, round.education ? education.number() : pathSteps(history).length + 1);
  setScreen("result");
  renderRoundStats(round);
  elements.resultTitle.focus({ preventScroll: true });
  if (!round.education) {
    clearActiveRound();
    window.dispatchEvent(new window.Event("ortolama:round-completed"));
  }
  if (platform.native) {
    elements.resultSaveStatus.classList.add("sr-only");
    elements.resultSaveStatus.hidden = false;
    elements.resultSaveStatus.textContent = "Zapisuję wynik na urządzeniu…";
    void appStorage.flush().then(() => {
      if (state === round) elements.resultSaveStatus.textContent = "Wynik zapisany na tym urządzeniu.";
    }).catch(() => {
      if (state === round) {
        elements.resultSaveStatus.classList.remove("sr-only");
        elements.resultSaveStatus.textContent = "Nie udało się trwale zapisać wyniku. Spróbuj ponownie w komunikacie zapisu.";
      }
    });
  }
  if (elements.soundEffects.checked) {
    // Nie powtarzaj od razu tej samej zasady.
    const lastHint = round.streak === 0 && explanationFor(round.questions[round.questions.length - 1])?.hint;
    playRoundSummary({ messageOnly: lastHint === currentSummary[1]?.text });
  }
}

function localResult(round, anonymous) {
  return {
    topicId: round.topic.id,
    score: round.score,
    total: round.questions.length,
    review: round.isMistakeRound,
    finishedAt: round.completedAt,
    profile: round.profile,
    step: round.step,
    unlocked: round.unlocked,
    earned: round.earned,
    practice: round.practice,
    mode: round.mode,
    target: round.target,
    level: round.level,
    sourceLevel: round.sourceLevel,
    durationMs: round.mode === "timed" ? round.durationMs : null,
    coins: round.mode === "game" ? round.score : 0,
    mistakes: round.completedAt === null ? undefined : round.mistakes.map(({ word, topicId }) => ({ word, topicId })),
    playerName: round.name,
    anonymous,
  };
}

function retryMistakes() {
  const review = lastMistakes();
  if (review) startQuiz(review.topic, playerName, review.options);
}

function changePlayerName(event) {
  event.preventDefault();
  if (elements.playerForm.hidden) return;
  const name = normalizePlayerName(elements.playerName.value);
  if (!name) {
    elements.playerError.textContent = "Wpisz pseudonim z liter.";
    elements.playerError.hidden = false;
    elements.playerName.setAttribute("aria-invalid", "true");
    elements.playerName.focus();
    return;
  }

  if (name !== playerName) {
    updateLocalPlayerName(name, playerName);
    const previous = activeRoundKey();
    const destination = activeRoundKey(name);
    try {
      const round = appStorage.getItem(previous);
      if (round && destination !== previous && !appStorage.getItem(destination)) {
        appStorage.setItem(destination, round);
        appStorage.removeItem(previous);
      }
      appStorage.setItem(selectedPlayerKey, name);
    } catch { /* Pseudonim działa w bieżącej sesji. */ }
  }
  playerName = name;
  rememberPlayerName(name);
  closePlayerForm();
  renderPlayerName();
  renderMyProgress(ownRounds());
  elements.editPlayerButton.focus({ preventScroll: true });
}

function stopQuizAudio() {
  playbackRequest += 1;
  pairHighlight?.abort();
  pairHighlight = null;
  elements.wordAudio.pause();
  stopSoundEffects();
  window.speechSynthesis?.cancel();
  platform.stopSpeech();
}

function stopSoundEffects() {
  kropkaVoice.stop();
  elements.correctAudio.pause();
  elements.wrongAudio.pause();
  elements.questionAudio.pause();
}

function restoreSoundEffects() {
  try {
    elements.soundEffects.checked = appStorage.getItem(soundEffectsKey) !== "off";
  } catch {
    // Przełącznik działa również przy zablokowanej pamięci przeglądarki.
  }
  if (!elements.soundEffects.checked) stopSoundEffects();
}

function saveSoundEffects() {
  const enabled = elements.soundEffects.checked;
  if (!enabled && state?.education) stopQuizAudio();
  if (!enabled) stopSoundEffects();
  try {
    appStorage.setItem(soundEffectsKey, enabled ? "on" : "off");
  } catch {
    // Ustawienie pozostaje aktywne do zamknięcia strony.
  }
}

function playSoundEffect(player, start = 0) {
  if (!elements.soundEffects.checked) return;
  player.currentTime = start;
  void player.play().catch(() => {});
}

function speakCurrentWord() {
  const question = state?.questions[state.currentIndex];
  if (!question) return;

  playRecording(wordRecordingUrl(question.word), question.word);
}

function speakCurrentPair() {
  const words = answerButtons.map(button => button.dataset.answer);
  const id = words.map(wordAssetSlug).join("--");
  const playback = playRecording(pairRecordingUrl(...words), words.join(". "));
  const timing = pairTimings[id];
  if (timing) trackPairHighlight(timing, [...answerButtons], playback);
}

function trackPairHighlight([firstStart, firstEnd, secondStart, secondEnd], buttons, playback) {
  const player = elements.wordAudio;
  const controller = new AbortController();
  const { signal } = controller;
  pairHighlight = controller;
  let frame = null;

  const stop = () => {
    window.cancelAnimationFrame(frame);
    frame = null;
    buttons.forEach(button => button.classList.remove("is-being-read"));
  };
  const update = () => {
    const position = player.currentTime;
    buttons[0].classList.toggle("is-being-read", position >= firstStart && position < firstEnd);
    buttons[1].classList.toggle("is-being-read", position >= secondStart && position < secondEnd);
    frame = window.requestAnimationFrame(update);
  };
  player.addEventListener("playing", () => {
    if (frame === null) update();
  }, { signal });
  for (const event of ["pause", "waiting", "ended", "error"]) {
    player.addEventListener(event, stop, { signal });
  }
  signal.addEventListener("abort", stop, { once: true });
  void playback.catch(() => controller.abort());
}

function playRecording(url, spokenText) {
  stopQuizAudio();
  if (!url) {
    speakWithBrowser(spokenText);
    return;
  }

  const player = elements.wordAudio;
  if (player.src !== url || player.error) {
    player.src = url;
  } else {
    player.currentTime = 0;
  }

  const request = playbackRequest;
  const playback = player.play();
  void playback.catch(error => {
    if (request === playbackRequest && error.name !== "AbortError" && error.name !== "NotAllowedError") {
      speakWithBrowser(spokenText);
    }
  });
  return playback;
}

function speakWithBrowser(word) {
  if (platform.speak) { void platform.speak(word).catch(() => {}); return; }
  const synth = window.speechSynthesis;
  if (elements.wordAudio.muted || !synth || !window.SpeechSynthesisUtterance) return;

  const utterance = new SpeechSynthesisUtterance(word);
  const polishVoice = synth.getVoices().find(voice => voice.lang.toLowerCase().startsWith("pl"));
  utterance.lang = "pl-PL";
  utterance.rate = 0.82;
  if (polishVoice) utterance.voice = polishVoice;
  synth.speak(utterance);
}

function animateReward(key) {
  if (reducedMotion.matches) {
    renderCoinBalance();
    return;
  }
  const fragment = document.createDocumentFragment();
  addGoldEffects(fragment, key ?? elements.feedbackNext.getBoundingClientRect());
  elements.answerEffects.append(fragment);
}

function addConfetti(fragment, startX, startY) {
  if (typeof elements.answerEffects.animate !== "function") return;

  const { clientHeight: height, clientWidth: width } = elements.answerEffects;
  const count = width < 500 ? 38 : 60;
  const blastSpeed = Math.min(1520, Math.max(720, height * 1.45));
  const spread = Math.min(2.15, Math.max(.66, width / 900));
  const samples = 24;

  for (let index = 0; index < count; index += 1) {
    const direction = ((index + Math.random()) / count - .5) * 2.64;
    const speed = blastSpeed * (.66 + Math.random() * .61);
    const launchX = Math.sin(direction) * speed * spread;
    const launchY = -Math.cos(direction) * speed;
    const airDrag = 1.8 + Math.random() * 1.2;
    const terminalSpeed = (660 + Math.random() * 460) / airDrag;
    const lifetime = 1.4 + Math.random() * .85;
    const phase = Math.random() * 2 * Math.PI;
    const sway = 8 + Math.random() * 16;
    const flutter = 7 + Math.random() * 7;
    const spin = Math.random() * 620 - 310;
    const tilt = 180 + Math.random() * 380;
    const paper = addEffect(fragment, "answer-particle", {
      "origin-x": `${startX + (Math.random() - .5) * 22}px`,
      "origin-y": `${startY + (Math.random() - .5) * 10}px`,
      "particle-color": confettiColors[index % confettiColors.length],
      "particle-width": `${5 + Math.random() * 5}px`,
      "particle-height": `${3 + Math.random() * 5}px`,
    });

    // Opór wyhamowuje wyrzut, a grawitacja sprowadza papier do prędkości opadania.
    const frames = [];
    for (let step = 0; step <= samples; step += 1) {
      const progress = step / samples;
      const time = progress * lifetime;
      const travel = (1 - Math.exp(-airDrag * time)) / airDrag;
      const flutterPhase = phase + flutter * time;
      const flutterX = (Math.sin(flutterPhase) - Math.sin(phase)) * sway * (1 - Math.exp(-3 * time));
      const x = launchX * travel + flutterX;
      const y = terminalSpeed * time + (launchY - terminalSpeed) * travel;
      const turn = phase * 180 / Math.PI + spin * time + 16 * Math.sin(flutterPhase);
      frames.push({
        transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(1)}deg) rotateY(${(tilt * time).toFixed(1)}deg)`,
        opacity: Math.min(1, (1 - progress) / .23),
      });
    }

    const animation = paper.animate(frames, {
      duration: lifetime * 1000,
      delay: index === 0 ? 0 : Math.random() * 70,
      fill: "forwards",
    });
    animation.addEventListener("finish", () => paper.remove(), { once: true });
  }
}

function pulseCoinTarget() {
  if (!reducedMotion.matches) {
    elements.coinTarget.animate([{ scale: 1 }, { scale: 1.32 }, { scale: 1 }], { duration: 250 });
  }
}

function animateRoundCoins(amount) {
  if (reducedMotion.matches) return;
  const source = elements.roundCoins.querySelector(".coin-icon").getBoundingClientRect();
  const target = elements.coinTarget.getBoundingClientRect();
  if (!source.width || !target.width || source.top >= innerHeight) return;
  const x = source.left + source.width / 2;
  const y = source.top + source.height / 2;
  const count = Math.min(amount, 5);
  for (let i = 0; i < count; i++) {
    const coin = addEffect(elements.answerEffects, "coin-icon coin-flight reward-coin", {
      "origin-x": `${x}px`,
      "origin-y": `${y}px`,
      "travel-x": `${target.left + target.width / 2 - x}px`,
      "travel-y": `${target.top + target.height / 2 - y}px`,
      arc: `${Math.min(innerWidth - x - 24, 36 + i * 15)}px`,
      delay: `${(education ? 0 : 430) + i * 75}ms`,
    });
    if (i === count - 1) coin.addEventListener("animationend", pulseCoinTarget, { once: true });
  }
}

function addGoldEffects(fragment, key) {
  const startX = key.left + key.width / 2;
  const startY = key.top + key.height * .28;
  addConfetti(fragment, startX, startY);

  if (state.mode !== "game") return;
  const target = elements.coinTarget.getBoundingClientRect();
  if (!target.width) {
    // Podczas rundy na iOS licznik monet jest ukryty razem z nagłówkiem.
    renderCoinBalance();
    return;
  }
  const coin = addEffect(fragment, "coin-icon coin-flight", {
    "origin-x": `${startX}px`,
    "origin-y": `${startY}px`,
    "travel-x": `${target.left + target.width / 2 - startX}px`,
    "travel-y": `${target.top + target.height / 2 - startY}px`,
  });
  flyingCoin = coin;
  coin.addEventListener("animationend", () => {
    if (flyingCoin !== coin) return;
    finishCoinFlight(coin);
    pulseCoinTarget();
  }, { once: true });
  coin.addEventListener("animationcancel", () => finishCoinFlight(coin), { once: true });
}

function animateStone(button, key) {
  const fragment = document.createDocumentFragment();
  const style = getComputedStyle(button);
  const frame = {
    "origin-x": `${key.left}px`,
    "origin-y": `${key.top}px`,
    "key-width": `${key.width}px`,
    "key-height": `${key.height}px`,
    "key-radius": style.borderTopLeftRadius,
    "key-font": style.fontSize,
    "key-weight": style.fontWeight,
    "key-color": style.backgroundColor,
  };
  if (!state.education) button.classList.add("is-crumbling");
  for (const piece of stonePieces) {
    const shard = addEffect(fragment, "stone-shard", {
      ...frame,
      "shard-shape": piece.shape,
      "shard-center": piece.center,
      drift: `${Math.min(220, key.width) * piece.x}px`,
      fall: `${key.height * piece.y}px`,
      angle: `${piece.turn}deg`,
    });
    const face = document.createElement("span");
    face.className = "key answer";
    face.classList.toggle("pair-answer", button.classList.contains("pair-answer"));
    face.dataset.state = "wrong";
    face.append(...Array.from(button.childNodes, node => node.cloneNode(true)));
    shard.append(face);
  }

  // Dwie smugi spod krawędzi. Środek zostaje czytelny, nawet na małych klawiszach.
  const size = Math.min(42, key.height * .48);
  for (let index = 0; index < 12; index += 1) {
    const side = index % 2 ? 1 : -1;
    const distance = Math.floor(index / 2) / 5;
    addEffect(fragment, "dust-puff", {
      "origin-x": `${key.left + key.width * (.5 + side * (.46 - distance * .35))}px`,
      "origin-y": `${key.top + key.height * (.83 + Math.random() * .2)}px`,
      drift: `${side * size * (1.45 - distance + Math.random() * .4)}px`,
      lift: `${-size * (.48 + Math.random() * 1.1)}px`,
      duration: `${410 + Math.random() * 160}ms`,
      delay: `${110 + distance * 100}ms`,
      "puff-size": `${size * (.48 + Math.random() * .68)}px`,
    });
  }
  elements.answerEffects.append(fragment);
}

function addEffect(fragment, className, properties) {
  const piece = document.createElement("span");
  piece.className = className;
  for (const [name, value] of Object.entries(properties)) {
    piece.style.setProperty(`--${name}`, value);
  }
  piece.addEventListener("animationend", event => {
    if (event.target === piece) piece.remove();
  });
  fragment.append(piece);
  return piece;
}

elements.homeLink.addEventListener("click", showHome);
elements.quizBack.addEventListener("click", event => state?.step ? showHome(event) : showTopics(event));
elements.startAuto.addEventListener("click", startAuto);
document.querySelector("#choose-topic").addEventListener("click", showTopics);
document.querySelector("#topics-back").addEventListener("click", showHome);
elements.resultHome.addEventListener("click", showHome);
elements.myProgressBack.addEventListener("click", showHome);
elements.myProgressButton.addEventListener("click", showMyProgress);
function toggleNameForm(event) {
  if (event.currentTarget.getAttribute("aria-expanded") === "true") {
    closePlayerForm();
    return;
  }
  openPlayerForm();
  elements.playerName.focus();
}
elements.editPlayerButton.addEventListener("click", toggleNameForm);
elements.cancelPlayerButton.addEventListener("click", () => {
  closePlayerForm();
  elements.editPlayerButton.focus();
});
elements.playerForm.addEventListener("submit", changePlayerName);
elements.retryMistakesButton.addEventListener("click", retryMistakes);
elements.speakButton.addEventListener("click", speakCurrentWord);
elements.replayPair.addEventListener("click", speakCurrentPair);
elements.kropkaTip.addEventListener("click", () => {
  if (!state || state.answered || state.mode === "timed" || elements.quizScreen.hidden) return;
  const open = elements.kropkaTip.getAttribute("aria-expanded") !== "true";
  if (open) {
    state.hintUsed = true;
    if (state.education) education.hint(state.questions[state.currentIndex].id);
    else saveActiveRound();
  }
  elements.kropkaTip.setAttribute("aria-expanded", String(open));
});
elements.feedbackNext.addEventListener("click", nextQuestion);
elements.replaySummary.addEventListener("click", () => playRoundSummary());
elements.soundEffects.addEventListener("change", saveSoundEffects);
elements.playerName.addEventListener("input", resetNameError);
window.addEventListener("storage", event => {
  if (event.storageArea !== localStorage) return;
  if (event.key === soundEffectsKey || event.key === null) restoreSoundEffects();
  renderCoinBalance();
  if (!isRoundStorageKey(event.key)) return;
  if (!elements.myProgressScreen.hidden) renderMyProgress(ownRounds());
  if (!elements.startScreen.hidden) renderHome();
});

document.addEventListener("keydown", event => {
  if (typingHelp.open || elements.quizScreen.hidden || !state || state.answered || suspended || event.repeat || event.metaKey || event.ctrlKey) return;
  if (state.education && state.mechanic !== "gap") {
    if (event.target instanceof HTMLInputElement) return;
    if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      answerButtons[Number(event.key) - 1]?.click();
    }
    return;
  }
  const { shortcuts = [] } = state.questions[state.currentIndex];
  const key = event.key.toLocaleLowerCase("pl");
  const index = /^[1-9]$/.test(key) ? Number(key) - 1 : shortcuts.indexOf(key);
  if (!answerButtons[index]) return;
  event.preventDefault();
  chooseAnswer(answerButtons[index]);
});

function activeRoundKey(name = playerName) {
  const key = "ortolama-active-round-v1";
  const owner = localProfile.id || playerKey(name);
  return owner ? key + ":" + owner : key;
}
let suspended = false;
function clearActiveRound() {
  try {
    const saved = JSON.parse(appStorage.getItem(activeRoundKey()));
    if (saved?.round?.id === state.id) appStorage.removeItem(activeRoundKey());
  } catch { /* Pamięć przeglądarki może być zablokowana. */ }
}

function saveActiveRound(paused = false) {
  if (!state || state.education || state.completedAt !== null) return;
  const { topic, ...round } = state;
  try {
    appStorage.setItem(activeRoundKey(), JSON.stringify({ schemaVersion: 1, topicId: topic.id,
      round: { ...round, paused, praise: [...state.praise], name: "" } }));
  } catch { /* W razie braku miejsca pierwszeństwo ma zapis wyniku. */ }
}
function suspendGame() {
  if (!platform.native || suspended) return;
  suspended = !elements.quizScreen.hidden;
  if (suspended) pauseTimer();
  cancelAdvance();
  stopQuizAudio();
  saveActiveRound();
  void appStorage.flush().catch(() => {});
}
function resumeGame() {
  if (!suspended || document.hidden) return;
  suspended = false;
  if (!state || elements.quizScreen.hidden) return;
  if (state.answered) nextQuestion();
  else {
    resumeTimer();
    if (typingHelp.open) return;
    if (state.questions[state.currentIndex].pair) speakCurrentPair();
    else speakCurrentWord();
  }
}
function readActiveRound() {
  try {
    const saved = JSON.parse(appStorage.getItem(activeRoundKey()) || "null");
    const round = saved?.round;
    const topic = topicById.get(saved?.topicId);
    if (saved?.schemaVersion !== 1 || !topic || !round || round.completedAt !== null ||
        !Array.isArray(round.questions) || !round.questions.length ||
        !Number.isInteger(round.currentIndex) || round.currentIndex < 0 ||
        round.currentIndex >= round.questions.length || !Array.isArray(round.answers) ||
        !Array.isArray(round.mistakes) || !["game", "learn", "timed"].includes(round.mode) ||
        !Number.isInteger(round.score) || round.score < 0 || round.score > round.questions.length ||
        !Number.isFinite(round.durationMs) || round.durationMs < 0 ||
        !round.questions.every(q => q && typeof q.word === "string" && Array.isArray(q.options) && q.options.includes(q.answer))) return;
    if (typeof round.id !== "string" || (round.profile ?? "") !== localProfile.id ||
        ownRounds().some(r => r.id === round.id)) return;
    return { ...round, topic, name: playerName, profile: localProfile.id,
      practice: Array.isArray(round.practice) ? round.practice : [],
      praise: new Map(Array.isArray(round.praise) ? round.praise : []) };
  } catch { /* Uszkodzony checkpoint nie usuwa zapisanych wyników. */ }
}

function restoreActiveRound(onBoot = false) {
  const round = readActiveRound();
  if (onBoot && round?.paused) return;
  if (!round) { elements.resume.hidden = true; return; }
  state = round;
  refreshLearning();
  closePlayerForm();
  openQuiz(true);
  if (state.answered) nextQuestion();
  else {
    renderQuestion(Boolean(state.hintUsed));
    if (!onBoot) animateAnswerChoices();
  }
}
elements.resume.addEventListener("click", () => restoreActiveRound());
if (platform.native) {
  window.addEventListener("ortolama:suspend", suspendGame);
  window.addEventListener("ortolama:resume", resumeGame);
}

restoreSoundEffects();
renderCoinBalance();
renderTopics();
if (platform.native && !localProfile.name) {
  elements.homeLink.removeAttribute("href");
  localProfile.welcome();
  rememberGreeting(document.querySelector("#profile-intro .kropka-bubble").innerText);
} else {
  renderHome();
  renderGreeting();
  animateEntrance(elements.startScreen);
  education?.boot();
  if (platform.native) restoreActiveRound(true);
}
