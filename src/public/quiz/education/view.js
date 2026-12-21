import { lessons, targets, words } from "./catalog.js";
import { renderStory } from "./story-view.js";
import { proofWords } from "./boards.js";
import { createCourse } from "./progress.js";
import { previewFromUrl } from "./lesson-preview.js";
import { appStorage } from "../storage.js";
import { roundId } from "../platform.js";
import { renderPath } from "../learning-path.js";
import { praisePlan } from "../kropka.js?v=reakcje";

function part(tag, text, className = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

function example(q, suffix = false) {
  const word = part("span", "");
  word.append(q.before, part("mark", q.answer + (suffix ? q.after : "")), suffix ? "" : q.after);
  return word;
}

function intro(lesson, start, cancel, player, autoplay) {
  const dialog = document.createElement("dialog");
  dialog.id = "lesson-intro";
  dialog.setAttribute("aria-labelledby", "lesson-title");
  const heading = part("h2", lesson.title, "view-title");
  heading.id = "lesson-title";
  const close = part("button", "×", "soft-button");
  close.type = "button";
  close.setAttribute("aria-label", "Zamknij wprowadzenie");
  close.onclick = () => dialog.close();
  const note = part("div", "", "kropka-welcome");
  const llama = part("span", "", "kropka");
  llama.dataset.pose = "think";
  const bubble = part("button", lesson.intro, "kropka-bubble lesson-intro-replay");
  bubble.type = "button";
  bubble.setAttribute("aria-label", "Posłuchaj wprowadzenia. " + lesson.intro);
  const speaker = new Image(22, 22);
  speaker.src = "/quiz/replay-speaker.svg";
  speaker.alt = "";
  bubble.append(speaker);
  function playIntro() {
    player.pause();
    player.src = lesson.introAudio;
    void player.play().catch(() => {});
  }
  bubble.onclick = playIntro;
  note.append(llama, bubble);
  const paper = part("div", "", "path-paper lesson-examples");
  for (const id of lesson.examples) {
    const { question, helper, strategy, wordId } = targets.get(id);
    const { audio, illustration } = words.get(wordId);
    const line = part(audio ? "button" : "div", "");
    if (illustration) {
      const image = new Image(46, 46);
      image.src = new URL("../" + illustration, import.meta.url);
      image.alt = "";
      line.append(image);
    }
    line.append(example(question, lesson.ruleId === "owka"));
    if (helper && strategy === "rule") line.append(part("span", "→", "lesson-arrow"), example(helper));
    if (lesson.type === "exception" && strategy === "rule") line.className = "regular-ending";
    if (audio) {
      const replay = new Image(22, 22);
      replay.src = "/quiz/replay-speaker.svg";
      replay.alt = "";
      line.append(replay);
      line.type = "button";
      line.setAttribute("aria-label", line.textContent + ". Posłuchaj słowa „" + question.word + "”");
      line.onclick = () => {
        player.src = audio;
        void player.play().catch(() => {});
      };
    }
    paper.append(line);
  }
  const go = part("button", "Ćwiczymy", "key path-primary");
  go.type = "button";
  go.autofocus = true;
  go.onclick = () => dialog.close("start");
  dialog.append(close, heading, note, paper, go);
  dialog.addEventListener("close", () => {
    player.pause();
    dialog.remove();
    if (dialog.returnValue === "start") start();
    else cancel();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  if (autoplay) playIntro();
}

function questions(round) {
  return round.slots.map(({ targetId, role, id }) => {
    const { question, helper, ruleId, strategy } = targets.get(targetId);
    const guide = helper ? "Pomyśl o słowie „" + helper.word + "”." :
      ruleId === "owka" ? "Porównaj z końcówką słowa „" + (question.word === "żaglówka" ? "żarówka" : "żaglówka") + "”." :
        "Spróbuj zobaczyć to słowo w pamięci.";
    const context = [question.context, role === "guided" ? guide : ""].filter(Boolean).join(" ");
    let tip = guide;
    if (strategy === "remember") tip = "Przypomnij sobie, jak wygląda to słowo. Spróbuj napisać je palcem w powietrzu.";
    if (role === "guided") tip = helper ? "Poszukaj „" + helper.answer + "” w słowie pomocniczym." :
      "Tę samą końcówkę ma żarówka.";
    return { ...question, id, context, tip };
  });
}

// Dopasowanie planu do istniejącego renderera. Pełne pytania i adresy
// zasobów są odtwarzane z katalogu, nie trafiają do zapisu gracza.
function restore(round, title) {
  const list = questions(round);
  const attempts = round.attempts;
  const done = attempts.length === list.length;
  const answers = attempts.map(({ choice }, i) => ({ topicId: list[i].topicId, word: list[i].word, choice }));
  const practice = attempts.map(a => ({ task: a.targetId, hint: a.hintUsed, correct: a.correct, at: a.at }));
  return {
    education: true, mechanic: round.mechanic, step: "game", id: round.id, name: "", mode: "game", level: null, target: null,
    topic: { id: round.lessonId, title }, questions: list, completedAt: null, praise: praisePlan(),
    currentIndex: done ? list.length - 1 : attempts.length, answered: done, hintUsed: round.hintUsed,
    answers, practice, mistakes: list.filter((_, i) => attempts[i]?.correct === false),
    score: attempts.filter(a => a.correct).length,
    streak: attempts.length - 1 - attempts.findLastIndex(a => !a.correct),
    durationMs: 0, isMistakeRound: round.extra,
  };
}

export function createEducation(elements, openLesson) {
  const task = part("section", "");
  task.id = "lesson-task";
  task.hidden = true;
  elements.spellingQuestion.before(task);
  const course = createCourse(appStorage, roundId);
  let session = course;
  let fromList = false;
  const { data } = course;
  const grade = part("div", "", "grade-question");
  const label = part("label", "Do której klasy chodzisz?");
  label.htmlFor = "school-grade";
  const select = part("select", "");
  select.id = label.htmlFor;
  select.add(new Option("Wybierz", ""));
  for (let n = 1; n <= 8; n++) select.add(new Option("Klasa " + n, String(n)));
  const skip = part("button", "Pomiń", "soft-button");
  skip.type = "button";
  function gradeAnswer(value) {
    course.setGrade(value);
    grade.hidden = true;
    elements.startAuto.focus({ preventScroll: true });
  }
  skip.onclick = () => gradeAnswer(null);
  select.onchange = () => { if (select.value) gradeAnswer(Number(select.value)); };
  grade.append(label, select, skip);
  elements.homePath.before(grade);
  const review = part("button", "Krótka powtórka · 5 słów", "soft-button");
  review.id = "lesson-review";
  review.hidden = true;
  review.onclick = () => begin(true);
  const later = part("button", "Dokończ historyjkę", "soft-button");
  later.id = "resume-story";
  later.hidden = true;
  later.onclick = () => { if (course.returnToStory()) begin(); };
  elements.startAuto.after(review, later);
  const saved = part("div", "", "path-paper");
  saved.id = "lesson-history";
  document.querySelector("#progress-path").before(saved);
  const message = part("p", "", "lesson-notice");
  message.setAttribute("role", "status");
  message.hidden = true;
  elements.homePath.after(message);

  function steps() {
    const rows = [];
    for (const r of data.rounds) {
      if (r.extra) {
        if (rows.length) rows.at(-1).reviewed = true;
        continue;
      }
      rows.push({ kind: "game", topic: r.title ?? lessons.find(l => l.id === r.lessonId).title,
        perfect: r.score === r.total, score: r.score, total: r.total });
    }
    return rows;
  }
  function home(move, legacy) {
    if (legacy) course.setLegacy(legacy);
    grade.hidden = data.grade !== undefined || Boolean(data.active || data.rounds.length);
    if (session !== course) {
      session = course;
      const url = new URL(location.href);
      if (fromList) {
        const previous = document.referrer && new URL(document.referrer);
        if (history.length > 1 && previous.origin === location.origin && /^\/lekcje(?:\.html|\/)?$/.test(previous.pathname)) {
          history.back();
        } else {
          location.replace("/lekcje#lekcja-" + url.searchParams.get("lekcja"));
        }
        return;
      }
      url.searchParams.delete("lekcja");
      history.replaceState(history.state, "", url);
    }
    const rows = steps();
    const suggested = course.suggestReview();
    const label = data.active?.extra || suggested ? "Krótka powtórka" : data.active?.title ?? course.current().title;
    elements.startAuto.textContent = data.active ? "Wznów" : "Zaczynajmy";
    later.hidden = Boolean(data.active) || !data.deferred?.length;
    review.hidden = Boolean(data.active) || suggested || !course.reviewLesson();
    elements.startTitle.querySelector(".kropka-bubble").textContent = data.active ? "Dokończmy rundę!" :
      rows.length ? "Gotowi na kolejne słowa?" : "Cześć! Zagramy razem?";
    renderPath(elements.homePath, rows, null, { planned: true, move: move && !data.rounds.at(-1)?.extra,
      goal: data.active?.extra || suggested ? label : "Runda " + (rows.length + 1) + " · " + label });
    message.hidden = course.persisted;
    message.textContent = "Postęp tej gry będzie dostępny tylko do zamknięcia strony.";
  }
  function progress(hasLegacy) {
    const rows = steps();
    renderPath(saved, rows, null, { planned: true, full: true, goal: "Lekcje z Kropką" });
    document.querySelector("#progress-path").hidden = !hasLegacy;
    if (rows.length) elements.myProgressEmpty.hidden = true;
    elements.myProgressName.hidden = true;
    elements.editPlayerButton.hidden = true;
  }
  function begin(extra) {
    const round = session.begin(extra);
    if (!round) {
      message.hidden = false;
      message.textContent = "Wybierz temat i zagrajmy w zwykłą grę.";
      document.querySelector("#choose-topic").focus();
      return;
    }
    const lesson = session.current();
    function start() {
      session.resume();
      openLesson({ ...restore(round, round.title ?? lesson.title), preview: session !== course });
      if (fromList) elements.quizBack.setAttribute("aria-label", "Zamknij rundę i wróć do listy lekcji");
    }
    if (round.intro) intro(lesson, start, () => { session.pause(); home(false); },
      elements.wordAudio, elements.soundEffects.checked);
    else start();
  }
  function answer(state, choice) {
    const slot = session.data.active.slots[state.currentIndex];
    const a = session.answer(state.questions[state.currentIndex].id, slot.board ? slot.board[choice] : choice);
    if (!a) return null;
    if (!a.correct) state.questions = questions(session.data.active);
    return a;
  }
  let reveal;
  function renderTask(state, choose) {
    task.replaceChildren();
    task.hidden = !state.education || state.mechanic === "gap";
    if (task.hidden) return;
    const r = session.data.active;
    const slot = r.slots[state.currentIndex];
    if (r.storyId) {
      const reading = renderStory(task, r, slot, choose, part, session.draft, elements.wordAudio, () => {
        if (session.defer()) elements.quizBack.click();
      });
      reveal = reading.reveal;
      return reading;
    }
    const matching = r.mechanic === "match";
    const source = targets.get(slot.targetId);
    const heading = part("h2", matching ? "Wybierz słowo i dobierz do niego parę" : "Które słowo jest zapisane źle?");
    heading.tabIndex = -1;
    const grid = part("div", "", "word-tiles");
    const labels = matching ? slot.board.map(id => targets.get(id).helper.word) : proofWords(slot);
    const buttons = slot.board.map((id, i) => {
      const button = part("button", labels[i], "key answer key-blue");
      button.type = "button";
      button.dataset.answer = String(i);
      button.onclick = () => choose(button);
      grid.append(button);
      return button;
    });
    task.append(heading);
    let anchor;
    if (matching) {
      grid.classList.add("partners");
      anchor = part("button", source.question.word, "key answer key-lavender");
      anchor.id = "match-source";
      anchor.type = "button";
      const activate = () => {
        anchor.setAttribute("aria-pressed", "true");
        for (const button of buttons) button.disabled = false;
      };
      anchor.onclick = () => {
        if (!session.selectSource(slot.id)) return;
        activate();
        buttons[0].focus({ preventScroll: true });
      };
      anchor.setAttribute("aria-pressed", "false");
      if (r.selected === slot.id) activate();
      else for (const button of buttons) button.disabled = true;
      task.append(anchor);
    }
    task.append(grid);
    heading.focus({ preventScroll: true });
    const correct = buttons[slot.board.indexOf(slot.targetId)];
    reveal = () => {
      if (matching) {
        anchor.disabled = true;
        anchor.replaceChildren(example(source.question));
        grid.dataset.link = String(buttons.indexOf(correct));
      }
      correct.replaceChildren(example(matching ? source.helper : source.question));
      correct.dataset.state ??= "revealed";
    };
    return { buttons };
  }
  return {
    begin, home, progress, answer, renderTask, reveal: () => reveal(),
    badges(legacy) {
      course.setLegacy(legacy);
      return course.profile().badges;
    },
    pause: () => session.pause(),
    hint: id => session.hint(id),
    finish: id => session.finish(id),
    boot() {
      session = previewFromUrl(new URL(location.href)) ?? course;
      fromList = session !== course && location.hash === "#lista";
      if (fromList) elements.resultHome.textContent = "Do listy lekcji";
      if (session !== course || (data.active && !data.active.paused)) begin();
    },
    number: () => session.data.rounds.filter(r => !r.extra).length,
    coins: () => (data.deferred ?? []).reduce((n, r) => n + r.attempts.filter(a => a.correct).length, 0) +
      data.rounds.reduce((sum, r) => sum + r.score, 0) +
      (data.active?.attempts.filter(a => a.correct).length ?? 0),
  };
}
