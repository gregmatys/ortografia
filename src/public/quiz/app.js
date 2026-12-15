import { platform, roundId, isFocusVisible, animateFrames } from "./platform.js";
import { appStorage } from "./storage.js";
import { listeningPairs, mixedTopic, quizModes } from "./quiz-topics.js?v=nowe-slowa";
import { formatRoundTime, isAvailableAtLevel, modeLabels, normalizePlayerName, practiceTargetOf, roundLength, wordAssetSlug } from "./quiz-rules.js?v=nowe-slowa";
import { getPlayerName, rememberPlayerName, saveRound } from "./recording.js";
import { claimGuestProgress, clearPendingRound, isRoundStorageKey, pendingRounds, queueRound, readCoinBalance, readCompletedRounds, readLearning, storePlayerRound } from "./player-progress.js?v=sciezka";
import { explanationRecordingUrl, pairRecordingUrl, summaryRecordingUrl, wordRecordingUrl } from "./word-recordings.js?v=zasady-magdalena";
import { pairTimings } from "./pair-timings.js";
import { explanationFor, previousRound, roundSummary } from "./round-summary.js?v=reakcje";
import { MAX_LEVEL, topicLevel } from "./difficulty.js?v=nowe-slowa";
import { roundQuestions, shuffle } from "./round-questions.js?v=nowe-slowa";
import { kropkaHint, kropkaReaction, praisePlan } from "./kropka.js?v=reakcje";
import { kropkaGreeting } from "./kropka-greetings.js?v=sciezka";
import { createKropkaVoice } from "./kropka-voice.js?v=reakcje";

import { attempt, playerHistory, playerKey, ruleKey, taskKey } from "./learning-history.js";
import { adaptiveRound, nextStep } from "./adaptive-round.js";
import { achievements, titles } from "./achievements.js";
import { pathSteps, renderPath, renderBadges } from "./learning-path.js";

const elements = {
  topicsScreen: document.querySelector("#topics-screen"),
  profile: document.querySelector("#profile-choice"),
  homePath: document.querySelector("#home-path"),
  resume: document.querySelector("#resume-round"),
  startScreen: document.querySelector("#start-screen"),
  startTitle: document.querySelector("#start-title"),
  playModes: document.querySelector("#play-modes"),
  topicList: document.querySelector("#topic-list"),
  homeLink: document.querySelector("#home-link"),
  quizBack: document.querySelector("#quiz-back"),
  myProgressButton: document.querySelector("#my-progress-button"),
  chooseTopicLink: document.querySelector("#choose-topic-link"),
  coinCount: document.querySelector("#coin-count"),
  coinTarget: document.querySelector("#coin-target"),
  combo: document.querySelector("#combo"),
  comboCount: document.querySelector("#combo-count"),
  roundCoins: document.querySelector("#round-coins"),
  roundCoinCount: document.querySelector("#round-coin-count"),
  playerProfile: document.querySelector("#player-profile"),
  playerDisplayName: document.querySelector("#player-display-name"),
  editPlayerButton: document.querySelector("#edit-player-button"),
  playerForm: document.querySelector("#player-form"),
  startPlayerSlot: document.querySelector("#start-player-slot"),
  resultPlayerSlot: document.querySelector("#result-player-slot"),
  playerName: document.querySelector("#player-name"),
  editPlayerHint: document.querySelector("#edit-player-hint"),
  playerError: document.querySelector("#player-error"),
  savePlayerButton: document.querySelector("#save-player-button"),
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
  quizLevel: document.querySelector("#quiz-level"),
  resultScreen: document.querySelector("#result-screen"),
  resultTopic: document.querySelector("#result-topic"),
  resultLevel: document.querySelector("#result-level"),
  playAgainButton: document.querySelector("#play-again-button"),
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
  resultTime: document.querySelector("#result-time"),
  resultMessage: document.querySelector("#result-message"),
  resultHint: document.querySelector("#result-hint"),
  replaySummary: document.querySelector("#replay-summary"),
  newRecord: document.querySelector("#new-record"),
  resultSaveStatus: document.querySelector("#result-save-status"),
  retrySaveButton: document.querySelector("#retry-save-button"),
  answerEffects: document.querySelector("#answer-effects"),
};

const topicById = new Map(quizModes.map(topic => [topic.id, topic]));
const progressDate = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });
const plurals = new Intl.PluralRules("pl");
const coinsByCount = { one: "moneta", few: "monety", many: "monet" };
const answersByCount = { one: "poprawna odpowiedź", few: "poprawne odpowiedzi", many: "poprawnych odpowiedzi" };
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

const selectedPlayerKey = "ortolama-player-v1";
let playerName = getPlayerName();
if (!platform.native && !playerName) {
  try { playerName = normalizePlayerName(appStorage.getItem(selectedPlayerKey)); } catch { /* Gość. */ }
}
const profilePreference = "ortolama-profile-v1";
if (platform.native) elements.profile.value = appStorage.getItem(profilePreference) || "";
let profile = platform.native ? elements.profile.value : "";
let learning;

function ownRounds() {
  return playerHistory(readCompletedRounds(), playerName, profile);
}

function refreshLearning() {
  learning = readLearning(playerName, profile);
}

function renderHome() {
  refreshLearning();
  renderPlayerProfile();
  const saved = readActiveRound();
  elements.resume.hidden = !saved;
  if (saved) elements.resume.textContent = "Wznów · " + saved.topic.title;
  const rounds = ownRounds();
  renderPath(elements.homePath, pathSteps(rounds), learning, { level: topicLevel(mixedTopic, rounds, playerName).level });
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
    if (round.topicId === topic.id && (round.mode ?? "game") === "game" && !round.review && round.total === total) {
      best = Math.max(best ?? 0, round.score);
    }
  }
  return best;
}

function readGuestBestScore(topic) {
  try {
    const stored = Number(appStorage.getItem(`${topic.id}-best-score`));
    return Number.isInteger(stored) && stored >= 0 && stored <= roundLength(topic) ? stored : 0;
  } catch {
    return 0;
  }
}

function saveGuestBestScore(topic, score) {
  try {
    appStorage.setItem(`${topic.id}-best-score`, String(score));
  } catch {
    // Gra pozostaje dostępna przy zablokowanej pamięci przeglądarki.
  }
}

function coinLabel(amount) {
  return `${amount} ${coinsByCount[plurals.select(amount)]}`;
}

function renderCoinBalance() {
  if (flyingCoin) return;
  elements.coinCount.textContent = String(readCoinBalance());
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

function renderPlayerProfile() {
  elements.playerProfile.hidden = platform.native;
  document.querySelector("#local-profile").hidden = !platform.native;
  document.querySelector("#playing-as").hidden = !playerName;
  elements.playerDisplayName.textContent = playerName || "Wpisz imię";
}

function renderGreeting() {
  const rounds = ownRounds();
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

function openPlayerForm(slot, action) {
  slot.append(elements.playerForm);
  elements.playerName.value = playerName;
  elements.savePlayerButton.textContent = action;
  const isOnMenu = slot === elements.startPlayerSlot;
  elements.editPlayerHint.hidden = !isOnMenu;
  elements.playerName.setAttribute("aria-describedby", isOnMenu ? "edit-player-hint player-error" : "player-error");
  elements.cancelPlayerButton.hidden = !isOnMenu;
  elements.editPlayerButton.setAttribute("aria-expanded", String(isOnMenu));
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
  button.dataset.enter = "question";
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

function setScreen(screenName) {
  const screens = {
    start: elements.startScreen,
    topics: elements.topicsScreen,
    quiz: elements.quizScreen,
    result: elements.resultScreen,
    progress: elements.myProgressScreen,
  };

  Object.entries(screens).forEach(([name, element]) => {
    element.hidden = name !== screenName;
  });

  document.body.classList.toggle("is-playing", screenName === "quiz");
  elements.myProgressButton.hidden = screenName === "quiz";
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
    if (state.answers.length || state.hintUsed) {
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
  if (!leaveScreen(event)) return;
  renderHome();
  if (roundGreetingPending) renderGreeting();
  setScreen("start");
  elements.startTitle.focus({ preventScroll: true });
}

function showTopics(event) {
  if (!leaveScreen(event)) return;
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
  renderBadges(document.querySelector("#badges"), achievements(rounds, learning));
  renderPath(document.querySelector("#progress-path"), pathSteps(rounds), learning, { full: true, level: topicLevel(mixedTopic, rounds, playerName).level });
  const history = rounds.filter(round => topicById.has(round.topicId));
  const records = [];
  for (const topic of quizModes) {
    const record = personalRecord(topic, history);
    if (record !== null) records.push(progressItem(topic.title, record, roundLength(topic)));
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
}

function showMyProgress() {
  cancelAdvance();
  stopQuizAudio();
  closePlayerForm();
  state = null;
  elements.myProgressName.textContent = platform.native ? elements.profile.selectedOptions[0].textContent : playerName;
  elements.myProgressName.hidden = !elements.myProgressName.textContent;
  renderMyProgress(ownRounds());
  setScreen("progress");
  elements.myProgressTitle.focus({ preventScroll: true });
}

function startAuto() {
  startQuiz(mixedTopic, playerName, { auto: true });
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
    profile,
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
    nameSaved: false,
    saving: false,
  };

  openQuiz();
  renderQuestion();
  playSoundEffect(elements.questionAudio);
}

function openQuiz(resuming = false) {
  const { topic, mode, target, isMistakeRound, step } = state;
  const roundTitle = target === null ? topic.title : `Nauka · ${target}`;
  document.querySelector("#back-label").textContent = step ? "Start" : "Tematy";
  elements.quizTopic.textContent = isMistakeRound ? "Powtórka błędów" :
    step === "challenge" ? "Wyzwanie · 3 z rzędu" : step ? "Gra z Kropką" : roundTitle;
  elements.quizLevel.hidden = state.level === null;
  elements.quizLevel.textContent = state.level === null ? "" : `Poziom ${state.level}`;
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
  if (state.mode === "timed") {
    state.questionStartedAt = performance.now();
    updateRoundTimer();
    timerInterval = window.setInterval(updateRoundTimer, 200);
  }

  finishCoinFlight();
  elements.kropkaTip.hidden = state.mode === "timed";
  elements.kropkaTip.setAttribute("aria-expanded", "false");
  elements.kropkaText.textContent = "";
  elements.feedback.hidden = true;
  elements.feedback.classList.remove("is-wrong");
  const pair = Boolean(question.pair);
  elements.spellingQuestion.hidden = pair;
  elements.pairExercise.hidden = !pair;
  elements.answerGrid.hidden = pair;

  if (pair) {
    const focusPair = moveFocus || activeElement === elements.replayPair ||
      elements.pairChoices.contains(activeElement);
    renderPair(question);
    if (focusPair) elements.pairQuestion.focus({ preventScroll: true });
    return;
  }

  elements.questionContext.textContent = question.context;
  elements.questionContext.hidden = !question.context;

  elements.questionIllustration.replaceChildren(wordIllustration(question.word));

  elements.wordBefore.textContent = question.before;
  elements.wordBlank.hidden = false;
  elements.wordAfter.textContent = question.after;
  elements.questionHeading.style.setProperty("--word-length", String(question.word.length));
  elements.speakButton.hidden = !wordRecordingUrl(question.word) && !window.SpeechSynthesisUtterance;
  elements.speakButton.disabled = false;
  renderAnswerButtons(question.options);

  speakCurrentWord();
  if (moveFocus) elements.questionHeading.focus({ preventScroll: true });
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
  if (!state || state.answered || suspended || elements.quizScreen.hidden) return;
  state.answered = true;
  elements.kropkaTip.hidden = true;
  if (state.mode === "timed") {
    state.durationMs += Math.max(0, Math.round(performance.now() - state.questionStartedAt));
    window.clearInterval(timerInterval);
    timerInterval = null;
    elements.roundTimer.textContent = formatRoundTime(state.durationMs);
  }

  const question = state.questions[state.currentIndex];
  const choice = chosenButton.dataset.answer;
  const isCorrect = choice === question.answer;
  platform.feedback(isCorrect);
  state.answers.push({ topicId: question.topicId, word: question.word, choice });
  state.practice.push(attempt(question, isCorrect, state.hintUsed));
  elements.progress.value = state.currentIndex + 1;

  answerButtons.forEach(button => {
    button.disabled = true;
    if (button === chosenButton) button.dataset.state = isCorrect ? "correct" : "wrong";
    else if (button.dataset.answer === question.answer) button.dataset.state = "revealed";
  });
  if (question.pair || !isCorrect) stopQuizAudio();
  if (question.pair) {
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
    if (state.mode === "game") {
      if (state.name) {
        const snapshot = roundPayload(state);
        queueRound(snapshot);
        void syncRound(snapshot);
      }
    }
  } else {
    state.streak = 0;
    state.mistakes.push(question);
  }

  saveActiveRound();
  storePlayerRound(state.id, localResult(state, !state.name));
  renderCombo();
  const { face, praise } = kropkaReaction(state, isCorrect);
  const lesson = isCorrect ? null : explanationFor(question);
  const text = lesson?.hint || question.explanation;
  const speech = praise ? spokenMessage(praise) : lesson && spokenHint(lesson);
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
  const encouragement = !state.hintUsed && !state.isMistakeRound && !question.pair &&
    (known?.stage >= 2 ? "To słowo już świetnie znasz!" :
      known?.needsWork ? "Udało się! Teraz już pasuje!" :
      rule?.errors && rule.streak === 2 ? `Coraz lepiej idzie Ci z „${question.answer}”!` : "");
  elements.feedbackTitle.textContent = isCorrect ? praise?.text ?? (encouragement || "Dobrze!") : correction;
  elements.feedbackText.textContent = text;
  elements.feedbackExplanation.hidden = !text;
  elements.feedbackNext.hidden = isCorrect;
  elements.feedback.hidden = false;
  if (!isCorrect && isFocusVisible(chosenButton)) elements.feedbackNext.focus({ preventScroll: true });
  playSoundEffect(isCorrect ? elements.correctAudio : elements.wrongAudio);
  animateAnswer(chosenButton, isCorrect);
  const correctDelay = question.pair ? 3500 : 1200;
  const wrongDelay = Math.min(4500, 2100 + text.length * 26);
  void advanceAfterFeedback(isCorrect ? correctDelay : wrongDelay, speech);
}

async function advanceAfterFeedback(delay, speech) {
  const round = state;
  const index = round.currentIndex;
  if (speech && elements.soundEffects.checked) {
    const start = performance.now();
    await kropkaVoice.play([speech]);
    // „Dalej”, zmiana tematu i powrót do menu przerywają poprzednią wypowiedź.
    if (state !== round || round.currentIndex !== index || round.completedAt !== null) return;
    delay = Math.max(250, delay - (performance.now() - start));
  }
  if (!suspended) advanceTimer = window.setTimeout(nextQuestion, delay);
}

function nextQuestion() {
  if (!state?.answered || suspended || elements.quizScreen.hidden) return;
  window.clearTimeout(advanceTimer);
  advanceTimer = null;
  kropkaVoice.stop();
  if (state.currentIndex < state.questions.length - 1) {
    state.currentIndex += 1;
    renderQuestion();
    animateEntrance(elements.quizScreen, '[data-enter="question"]');
    playSoundEffect(elements.questionAudio);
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

function renderRoundSummary(round, previous) {
  const summary = roundSummary(round, previous, recentMessages);
  const { title, pose, message, hint } = summary;
  recentMessages = [...recentMessages.filter(id => id !== message.id), message.id].slice(-72);
  try {
    appStorage.setItem(recentMessagesKey, JSON.stringify(recentMessages));
  } catch {
    // Kolejność pozostaje w pamięci do zamknięcia strony.
  }

  elements.resultTitle.textContent = title;
  elements.kropkaResult.dataset.pose = pose;
  elements.resultMessage.textContent = message.text;
  elements.resultHint.textContent = hint;
  elements.resultHint.hidden = !hint;
  currentSummary = [spokenMessage(message), spokenHint(summary)].filter(Boolean);
}

function playRoundSummary({ messageOnly = false } = {}) {
  if (elements.resultScreen.hidden || !currentSummary.length) return;
  stopQuizAudio();
  void kropkaVoice.play(messageOnly ? currentSummary.slice(0, 1) : currentSummary);
}

function renderResultLevel(round, before) {
  elements.resultLevel.hidden = !before;
  if (!before) return;

  const { level, remaining, requiredScore } = topicLevel(round.topic, ownRounds(), round.name);
  if (level > before.level) {
    elements.resultLevel.textContent = `Awans na poziom ${level}!`;
  } else {
    const target = round.questions.length;
    const goal = remaining === 1 ? "runda" : "rundy";
    elements.resultLevel.textContent = remaining === 0 ? `Poziom ${level} · Wszystkie poziomy odblokowane!` :
      `Poziom ${level} · Do awansu ${remaining} ${goal} z wynikiem ${requiredScore}/${target} lub lepszym.`;
  }
}

function showResult() {
  cancelAdvance({ keepConfetti: true });
  stopQuizAudio();
  const round = state;
  if (round.completedAt !== null) return;
  const history = ownRounds();
  const before = round.level === null ? null : topicLevel(round.topic, history, round.name);
  const previous = previousRound(round, history);
  round.completedAt = Date.now();
  if (before) {
    const after = topicLevel(round.topic, [localResult(round, !round.name), ...history], round.name);
    if (after.level > before.level) round.unlocked = after.level;
  }
  const previousAwards = achievements(history, learning);
  refreshLearning();
  round.earned = achievements([localResult(round, !round.name), ...history], learning)
    .filter(id => !previousAwards.includes(id));
  roundGreetingPending = true;
  elements.newRecord.hidden = true;
  if (!round.name) {
    const best = platform.native ? personalRecord(round.topic, history) ?? 0 : readGuestBestScore(round.topic);
    if (round.mode === "game" && !round.isMistakeRound && round.score > best) {
      if (!platform.native) saveGuestBestScore(round.topic, round.score);
      elements.newRecord.hidden = false;
    }
    storePlayerRound(round.id, localResult(round, true));
    renderCoinBalance();
  }

  const details = [round.topic.title, modeLabels[round.mode], round.target,
    round.isMistakeRound ? "Powtórka błędów" : null];
  elements.resultTopic.textContent = details.filter(Boolean).join(" · ");
  elements.finalScore.textContent = String(round.score);
  elements.resultLabel.textContent = answersByCount[plurals.select(round.score)];
  elements.roundCoins.hidden = round.mode !== "game" || round.score === 0;
  elements.roundCoinCount.textContent = `+${coinLabel(round.score)}`;
  elements.resultTime.hidden = round.mode !== "timed";
  elements.resultTime.textContent = `Czas odpowiedzi ${formatRoundTime(round.durationMs)}`;
  elements.retryMistakesButton.hidden = round.mistakes.length === 0;
  elements.resultSaveStatus.hidden = true;
  elements.retrySaveButton.hidden = true;
  renderRoundSummary(round, previous);
  setScreen("result");

  if (round.name) {
    saveNamedRound(round);
    elements.playAgainButton.focus({ preventScroll: true });
  } else {
    if (!platform.native) openPlayerForm(elements.resultPlayerSlot, "Zapisz wynik");
    elements.resultTitle.focus({ preventScroll: true });
  }
  renderResultLevel(round, before);
  renderResultPath(round);
  clearActiveRound();
  if (platform.native) {
    elements.resultSaveStatus.hidden = false;
    elements.resultSaveStatus.textContent = "Zapisuję wynik na urządzeniu…";
    void appStorage.flush().then(() => {
      if (state === round) elements.resultSaveStatus.textContent = "Wynik zapisany na tym urządzeniu.";
    }).catch(() => {
      if (state === round) elements.resultSaveStatus.textContent = "Nie udało się trwale zapisać wyniku. Spróbuj ponownie w komunikacie zapisu.";
    });
  }
  if (elements.soundEffects.checked) {
    // Nie powtarzaj od razu tej samej zasady. Głośnik odtwarza zawsze całość.
    const lastHint = round.streak === 0 && explanationFor(round.questions[round.questions.length - 1]).hint;
    playRoundSummary({ messageOnly: lastHint === currentSummary[1]?.text });
  }
}

function renderResultPath(round, move = true) {
  const rounds = ownRounds();
  refreshLearning();
  const earned = document.querySelector("#earned");
  earned.hidden = !round.earned.length;
  earned.textContent = round.earned.map(id => "★ " + titles[id]).join("  ");
  const challengeWon = round.step === "challenge" && round.practice.some((_, index, events) =>
    index >= 2 && events.slice(index - 2, index + 1).every(e => e.correct));
  renderPath(document.querySelector("#result-path"), pathSteps(rounds), learning, {
    level: topicLevel(mixedTopic, rounds, playerName).level,
    move: move && !round.isMistakeRound,
    goal: challengeWon ? "Wyzwanie zdobyte! Trzy z rzędu!" : "",
  });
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
    durationMs: round.mode === "timed" ? round.durationMs : null,
    coins: round.mode === "game" ? round.score : 0,
    playerName: round.name,
    anonymous,
  };
}

function saveNamedRound(round) {
  if (round.nameSaved) return;
  round.nameSaved = true;
  const previousBest = personalRecord(round.topic, ownRounds().filter(r => r.id !== round.id)) ?? 0;
  const isNewRecord = round.mode === "game" && !round.isMistakeRound && round.score > previousBest;
  const persisted = storePlayerRound(round.id, localResult(round, false));
  renderCoinBalance();

  elements.newRecord.hidden = !isNewRecord;
  elements.resultSaveStatus.hidden = false;
  elements.resultSaveStatus.textContent = persisted
    ? "Wynik zapisany w Moich postępach."
    : "Wynik dostępny do zamknięcia tej strony.";
  void recordResult(round);
}

async function recordResult(round) {
  if (!round?.name || round.saving) return;
  round.saving = true;
  if (state === round && !elements.resultScreen.hidden) {
    elements.resultSaveStatus.textContent = "Zapisuję wynik w historii autora…";
    elements.retrySaveButton.hidden = true;
  }

  const snapshot = roundPayload(round);
  queueRound(snapshot);
  let saved;
  try {
    saved = await syncRound(snapshot);
  } finally {
    round.saving = false;
  }

  if (state !== round || elements.resultScreen.hidden) return;
  if (saved) {
    elements.resultSaveStatus.textContent = "Wynik zapisany w historii autora.";
  } else {
    elements.resultSaveStatus.textContent = "Nie udało się zapisać wyniku w historii autora.";
    elements.retrySaveButton.hidden = false;
  }
}

function roundPayload(round) {
  return {
    id: round.id,
    name: round.name,
    topicId: round.topic.id,
    mode: round.mode,
    target: round.target,
    durationMs: round.mode === "timed" ? round.durationMs : null,
    review: round.isMistakeRound,
    answers: [...round.answers],
    completed: round.completedAt !== null,
  };
}

async function syncRound(snapshot) {
  try {
    if (await saveRound(snapshot) === 200) {
      clearPendingRound(snapshot);
      return true;
    }
  } catch {
    // Zachowaj próbę, aby wysłać ją po wznowieniu połączenia.
  }
  return false;
}

async function syncPendingRounds() {
  for (const snapshot of pendingRounds()) await syncRound(snapshot);
}

function retryMistakes() {
  if (state?.mistakes.length) {
    startQuiz(state.topic, state.name, { mode: state.mode, target: state.target, mistakes: state.mistakes, sourceLevel: state.sourceLevel });
  }
}

function changePlayerName(event) {
  event.preventDefault();
  if (elements.playerForm.hidden) return;
  const value = elements.playerName.value.trim();
  const name = normalizePlayerName(value);
  if (!name) {
    elements.playerError.textContent = value ? "Wpisz poprawne imię." : "Wpisz swoje imię.";
    elements.playerError.hidden = false;
    elements.playerName.setAttribute("aria-invalid", "true");
    elements.playerName.focus();
    return;
  }

  if (!playerName) {
    claimGuestProgress(name);
    try {
      const guest = appStorage.getItem(activeRoundKey());
      const destination = activeRoundKey(name);
      if (guest && !appStorage.getItem(destination)) appStorage.setItem(destination, guest);
      if (guest) appStorage.removeItem(activeRoundKey());
    } catch { /* Zapis gościa może być niedostępny. */ }
  }
  try { appStorage.setItem(selectedPlayerKey, name); } catch { /* Pozostaje bieżąca sesja. */ }
  const changedPlayer = name !== playerName;
  playerName = name;
  rememberPlayerName(name);
  renderPlayerProfile();
  closePlayerForm();
  if (!elements.resultScreen.hidden) {
    state.name = name;
    saveNamedRound(state);
    renderResultPath(state, false);
    elements.playAgainButton.focus({ preventScroll: true });
  } else {
    renderHome();
    if (changedPlayer) renderGreeting();
    elements.editPlayerButton.focus({ preventScroll: true });
  }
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
  if (!enabled) stopSoundEffects();
  try {
    appStorage.setItem(soundEffectsKey, enabled ? "on" : "off");
  } catch {
    // Ustawienie pozostaje aktywne do zamknięcia strony.
  }
}

function playSoundEffect(player) {
  if (!elements.soundEffects.checked) return;
  player.currentTime = 0;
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

function animateAnswer(button, isCorrect) {
  if (reducedMotion.matches) {
    if (isCorrect) renderCoinBalance();
    return;
  }
  const fragment = document.createDocumentFragment();
  const key = button.getBoundingClientRect();

  if (isCorrect) addGoldEffects(fragment, key);
  else addStoneEffects(fragment, button, key);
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

function addGoldEffects(fragment, key) {
  const startX = key.left + key.width / 2;
  const startY = key.top + key.height * .28;
  addConfetti(fragment, startX, startY);

  if (state.mode !== "game") return;
  const target = elements.coinTarget.getBoundingClientRect();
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
    if (!reducedMotion.matches) {
      elements.coinTarget.animate([{ scale: 1 }, { scale: 1.32 }, { scale: 1 }], { duration: 250 });
    }
  }, { once: true });
  coin.addEventListener("animationcancel", () => finishCoinFlight(coin), { once: true });
}

function addStoneEffects(fragment, button, key) {
  button.classList.add("is-crumbling");
  const frame = {
    "origin-x": `${key.left}px`,
    "origin-y": `${key.top}px`,
    "key-width": `${key.width}px`,
    "key-height": `${key.height}px`,
  };
  for (const piece of stonePieces) {
    const shard = addEffect(fragment, "stone-shard", {
      ...frame,
      "shard-shape": piece.shape,
      "shard-center": piece.center,
      drift: `${key.width * piece.x}px`,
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

  for (let index = 0; index < 10; index += 1) {
    const direction = index / 4.5 - 1;
    addEffect(fragment, "dust-puff", {
      "origin-x": `${key.left + key.width * (.5 + direction * .47)}px`,
      "origin-y": `${key.top + key.height * (.44 + Math.random() * .60)}px`,
      drift: `${direction * (14 + Math.random() * 37)}px`,
      lift: `${-16 - Math.random() * 31}px`,
      duration: `${480 + Math.random() * 210}ms`,
      delay: `${150 + index % 4 * 19}ms`,
      "puff-size": `${25 + Math.random() * 24}px`,
    });
  }
}

function addEffect(fragment, className, properties) {
  const piece = document.createElement("span");
  piece.className = className;
  for (const [name, value] of Object.entries(properties)) {
    piece.style.setProperty(`--${name}`, value);
  }
  piece.addEventListener("animationend", () => piece.remove(), { once: true });
  fragment.append(piece);
  return piece;
}

elements.homeLink.addEventListener("click", showHome);
elements.quizBack.addEventListener("click", event => state?.step ? showHome(event) : showTopics(event));
document.querySelector("#start-auto").addEventListener("click", startAuto);
document.querySelector("#choose-topic").addEventListener("click", showTopics);
document.querySelector("#topics-back").addEventListener("click", showHome);
document.querySelector("#result-home").addEventListener("click", showHome);
elements.homePath.addEventListener("click", showMyProgress);
elements.profile.addEventListener("change", () => {
  profile = elements.profile.value;
  appStorage.setItem(profilePreference, profile);
  renderHome();
  renderGreeting();
});
elements.chooseTopicLink.addEventListener("click", showTopics);
elements.myProgressBack.addEventListener("click", showHome);
elements.myProgressButton.addEventListener("click", showMyProgress);
function toggleNameForm(event) {
  if (event.currentTarget.getAttribute("aria-expanded") === "true") {
    closePlayerForm();
    return;
  }
  openPlayerForm(elements.startPlayerSlot, "Zapisz imię");
  animateEntrance(elements.startPlayerSlot);
  elements.playerName.focus();
}
elements.editPlayerButton.addEventListener("click", toggleNameForm);
elements.cancelPlayerButton.addEventListener("click", () => {
  closePlayerForm();
  elements.editPlayerButton.focus();
});
elements.playerForm.addEventListener("submit", changePlayerName);
elements.playAgainButton.addEventListener("click", startAuto);
elements.retryMistakesButton.addEventListener("click", retryMistakes);
elements.retrySaveButton.addEventListener("click", () => void recordResult(state));
elements.speakButton.addEventListener("click", speakCurrentWord);
elements.replayPair.addEventListener("click", speakCurrentPair);
elements.kropkaTip.addEventListener("click", () => {
  if (!state || state.answered || state.mode === "timed" || elements.quizScreen.hidden) return;
  const open = elements.kropkaTip.getAttribute("aria-expanded") !== "true";
  if (open) { state.hintUsed = true; saveActiveRound(); }
  elements.kropkaText.textContent = open ? kropkaHint(state.questions[state.currentIndex]) : "";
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
window.addEventListener("online", () => void syncPendingRounds());

document.addEventListener("keydown", event => {
  if (elements.quizScreen.hidden || !state || state.answered || suspended || event.repeat || event.metaKey || event.ctrlKey) return;
  const { shortcuts = [] } = state.questions[state.currentIndex];
  const key = event.key.toLocaleLowerCase("pl");
  const index = /^[1-9]$/.test(key) ? Number(key) - 1 : shortcuts.indexOf(key);
  if (!answerButtons[index]) return;
  event.preventDefault();
  chooseAnswer(answerButtons[index]);
});

function activeRoundKey(name = playerName) {
  const key = "ortolama-active-round-v1";
  const owner = profile || playerKey(name);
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
  if (!state || state.completedAt !== null) return;
  const { topic, ...round } = state;
  try {
    appStorage.setItem(activeRoundKey(), JSON.stringify({ schemaVersion: 1, topicId: topic.id,
      round: { ...round, paused, praise: [...state.praise], name: "" } }));
  } catch { /* W razie braku miejsca pierwszeństwo ma zapis wyniku. */ }
}
function suspendGame() {
  if (!platform.native || suspended) return;
  suspended = true;
  if (state && !elements.quizScreen.hidden && !state.answered && state.mode === "timed") {
    state.durationMs += Math.max(0, Math.round(performance.now() - state.questionStartedAt));
  }
  cancelAdvance();
  stopQuizAudio();
  saveActiveRound();
  void appStorage.flush().catch(() => {});
  document.querySelector("#ios-resume").hidden = false;
}
function resumeGame() {
  suspended = false;
  document.querySelector("#ios-resume").hidden = true;
  if (!state || elements.quizScreen.hidden) return;
  if (state.answered) nextQuestion();
  else {
    if (state.mode === "timed") {
      state.questionStartedAt = performance.now();
      timerInterval = window.setInterval(updateRoundTimer, 200);
    }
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
    if (typeof round.id !== "string" || (round.profile ?? "") !== profile ||
        ownRounds().some(r => r.id === round.id)) return;
    return { ...round, topic, name: playerName, profile,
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
  function continueRound() {
    suspended = false;
    if (state.answered) nextQuestion();
    else renderQuestion(Boolean(state.hintUsed));
  }
  if (!onBoot) { continueRound(); return; }
  // Po zimnym starcie dźwięk czeka na świadome dotknięcie.
  suspended = true;
  document.querySelector("#ios-resume").hidden = false;
  document.querySelector("#ios-resume-button").addEventListener("click", event => {
    event.stopImmediatePropagation();
    document.querySelector("#ios-resume").hidden = true;
    continueRound();
  }, { once: true, capture: true });
}
elements.resume.addEventListener("click", () => restoreActiveRound());
if (platform.native) {
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspendGame(); });
  window.addEventListener("ortolama:suspend", suspendGame);
  document.querySelector("#ios-resume-button").addEventListener("click", resumeGame);
}

restoreSoundEffects();
renderCoinBalance();
renderHome();
renderGreeting();
renderTopics();
animateEntrance(elements.startScreen);
void syncPendingRounds();

if (platform.native) restoreActiveRound(true);
