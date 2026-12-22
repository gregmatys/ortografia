import { lessons, targets, words } from "./catalog.js";
import { renderStory } from "./story-view.js";
import { createDictation } from "./dictation.js";
import { proofWords } from "./boards.js";
import { createCourse } from "./progress.js";
import { previewFromUrl } from "./lesson-preview.js";
import { appStorage } from "../storage.js";
import { roundId } from "../platform.js";
import { createJourney } from "./journey.js";
import { icon as I } from "./icons.js";
import { art, exampleRow, intro, locate, mark, play, speaker, tag, top } from "./design.js";
import { praisePlan } from "../kropka.js?v=reakcje";

function part(tag, text, className = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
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
  const journey = createJourney(elements, course, begin);
  const el = elements;
  const lead = part("div", "", "lead");
  const head = part("div", "", "head");
  el.quizScreen.prepend(head, lead);
  const resultHead = part("div", "", "result-bar");
  const correction = part("div", "", "page recap");
  const review = part("button", "Krótka powtórka · 5 słów", "tinybtn");
  review.type = "button";
  review.onclick = () => begin(true);
  el.resultScreen.prepend(resultHead);
  el.resultSaveStatus.before(correction);
  el.resultHome.after(review);
  const oldBack = el.quizBack.parentNode;
  const originalBack = el.quizBack.innerHTML;
  const heading = el.resultScreen.querySelector(".round-stat").firstChild;
  const originalLabel = heading.textContent;
  resultHead.addEventListener("click", event => {
    if (event.target.closest("[data-action=home]")) el.resultHome.click();
  });
  correction.addEventListener("click", event => {
    const id = event.target.closest("button")?.dataset.action.slice(5);
    if (!id) return;
    el.summaryAudio.pause();
    play(el.wordAudio, words.get(targets.get(id).wordId).audio);
  });

  function home(move, legacy) {
    if (legacy) course.setLegacy(legacy);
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
    journey.today();
    journey.screen("start");
  }
  function progress(hasLegacy) {
    document.querySelector("#progress-path").hidden = !hasLegacy;
    if (data.rounds.length) elements.myProgressEmpty.hidden = true;
    elements.editPlayerButton.hidden = !document.querySelector("#parent-area");
    journey.progress();
  }
  function begin(extra) {
    const round = session.begin(extra);
    if (!round) {
      journey.today();
      journey.notice("Wybierz temat i zagrajmy w zwykłą grę.");
      document.querySelector("#choose-topic")?.focus();
      return;
    }
    const lesson = session.current();
    function start() {
      session.resume();
      openLesson({ ...restore(round, round.title ?? lesson.title), preview: session !== course });
      if (fromList) elements.quizBack.setAttribute("aria-label", "Zamknij rundę i wróć do listy lekcji");
    }
    if (round.intro) intro(lesson, start, () => { session.pause(); home(false); },
      elements);
    else start();
  }
  function answer(state, choice) {
    const slot = session.data.active.slots[state.currentIndex];
    const a = session.answer(state.questions[state.currentIndex].id, slot.board && state.mechanic === 'match' ? slot.board[choice] : choice);
    if (!a) {
      if (state.mechanic === "writing" && choice) dictation?.tryAgain();
      return null;
    }
    if (!a.correct) state.questions = questions(session.data.active);
    return a;
  }
  let dictation;
  function screen(name, round) {
    dictation?.dispose();
    dictation = null;
    const inQuiz = name === "quiz" && round.education;
    if (inQuiz) {
      head.innerHTML = `<span class="meter" aria-hidden="true"></span><span class="count"></span>${speaker}`;
      head.prepend(el.quizBack);
      el.quizBack.innerHTML = I("x");
      el.quizBack.classList.add("ic");
    } else if (head.contains(el.quizBack)) {
      oldBack.prepend(el.quizBack);
      el.quizBack.innerHTML = originalBack;
      el.quizBack.classList.remove("ic");
    }
    head.hidden = !inQuiz;
    lead.hidden = !inQuiz || round.mechanic === "writing";
    if (name === "topics") journey.filterTopics();
    if (name === "result") {
      const lesson = !!round.education;
      resultHead.hidden = !lesson;
      correction.hidden = !lesson || !round.mistakes.length;
      review.hidden = !lesson || round.preview || !course.reviewLesson();
      heading.textContent = lesson ? "Poprawne" : originalLabel;
      el.resultHome.textContent = lesson && fromList ? "Do listy lekcji" : "Dalej";
      el.resultScreen.classList.toggle("recommend", !review.hidden && course.suggestReview());
      if (lesson) {
        const last = session.data.rounds.at(-1);
        resultHead.innerHTML = top(round.isMistakeRound ? "Krótka powtórka" : "Koniec lekcji");
        const number = locate(last.lessonId).n;
        el.resultTitle.textContent = round.isMistakeRound ? "Powtórka za nami!" :
          `Lekcja ${number} · ${round.score === round.questions.length ? "Bez pomyłki!" : round.score < round.questions.length / 2 ? "Ćwiczymy dalej!" : "Brawo!"}`;
        const missed = last.attempts.find(a => !a.correct);
        if (missed) correction.innerHTML = '<div class="eyebrow">Warto zapamiętać</div>' + exampleRow(targets.get(missed.targetId));
      }
    }
    journey.screen(name,round);
  }
  function layoutWord(q) {
    el.questionHeading.style.setProperty("--letters", String(Math.max(5, q.word.length)));
    el.answerGrid.classList.toggle("three", q.options.length === 3);
  }
  function feedback(state, graded) {
    const t = targets.get(graded.targetId);
    if (state.mechanic === "gap") {
      el.wordBefore.innerHTML = mark(t.question);
      el.wordBefore.querySelector("mark").classList.add("correct");
    }
    if (state.mechanic === "proof") {
      el.feedbackTitle.textContent = graded.correct ? "Błąd poprawiony!" : "Tak piszemy to słowo.";
    }
    if (state.mechanic === "writing" && !graded.correct) {
      el.feedbackTitle.textContent = `W słowie „${t.question.word}” piszemy „${t.question.answer}”.`;
      el.feedbackExplanation.hidden = true;
    }
    if (t.helper && (!graded.correct || state.mechanic === "match")) {
      el.feedbackText.innerHTML = `${mark(t.question)}, bo ${mark(t.helper)}.`;
      el.feedbackExplanation.hidden = false;
    }
  }
  let reveal;
  function renderTask(state, choose) {
    if (!dictation) task.replaceChildren();
    task.hidden = !state.education || state.mechanic === "gap";
    if (!state.education) return;
    const r = session.data.active;
    const slot = r.slots[state.currentIndex];
    const t = targets.get(slot.targetId);
    const n = r.slots.length, i = state.currentIndex;
    head.querySelector(".meter").innerHTML = r.slots.map((_,j) => `<i class="${j < i ? "past" : j === i ? "active" : ""}"></i>`).join("");
    head.querySelector(".count").textContent = `${i+1} / ${n}`;
    el.quizScreen.classList.toggle("sea", r.mechanic === "proof");
    el.quizScreen.dataset.mechanic = r.mechanic;
    const lesson = session.current();
    const label = r.extra ? "Krótka powtórka" : lesson.id === "o-swap" ? "Ó wymienne" : lesson.title;
    const title = (symbol, section, text, tip = "") => {
      lead.innerHTML = tag(symbol, section) + `<h2 tabindex="-1" class="tasktitle">${text}</h2>` +
        (tip ? `<p class="subtask">${tip}</p>` : "");
    };
    if (task.hidden) {
      title(r.extra ? "repeat-2" : "pencil", label, "Uzupełnij słowo");
      return;
    }
    if (r.storyId) {
      const defer = state.preview ? null : () => {
        if (session.defer()) elements.quizBack.click();
      };
      let exercise;
      if (r.mechanic === "writing") {
        dictation ??= createDictation({ task, head, part, round:r, choose, saveDraft:session.draft, el, defer });
        exercise = dictation.step(slot);
      } else {
        title("book-open", "Historyjka · " + r.storyId, "Uzupełnij tekst");
        exercise = renderStory(task, r, slot, choose, part, el.wordAudio, defer);
      }
      reveal = exercise.reveal;
      return exercise;
    }
    return boardExercise({ title, slot, t, r, label, lesson, choose });
  }
  function boardExercise({ title, slot, t, r, label, lesson, choose }) {
    const grid = part("div", "", "word-tiles");
    const buttons = [];
    if (r.mechanic === "match") {
      title("pair-cards", label, "Które słowo pasuje?");
      grid.classList.add("partners","choices","triple","words");
      const anchor = part("button", "", "match-card");
      anchor.id = "match-source";
      anchor.type = "button";
      anchor.innerHTML = `<span class="page paircard rings">${art(t,37)}<span class="ic pale">${I("volume-2")}</span></span>
        <span class="chain"><b>${t.question.word}</b>${I("arrow-right")}<b>?</b></span>`;
      anchor.setAttribute("aria-label", "Posłuchaj słowa „" + t.question.word + "”");
      anchor.onclick = () => play(el.wordAudio, words.get(t.wordId).audio);
      for (const [j,id] of slot.board.entries()) {
        const button = part("button", targets.get(id).helper.word, "key answer aqua");
        button.dataset.answer = String(j);
        button.onclick = () => {
          if (session.selectSource(slot.id)) choose(button);
        };
        buttons.push(button);
        grid.append(button);
      }
      task.append(anchor,grid);
      reveal = () => {
        anchor.disabled = true;
        anchor.querySelector(".chain").innerHTML = `<b>${mark(t.question)}</b>${I("arrow-right")}<b class="filled">${mark(t.helper)}</b>`;
        grid.hidden = true;
      };
      lead.querySelector("h2").focus({preventScroll:true});
      return { buttons, hint:`Poszukaj słowa z tej samej rodziny co „${t.question.word}”.` };
    }
    return proof({ title, slot, t, r, lesson, choose, grid, buttons });
  }
  function proof({ title, slot, t, r, lesson, choose, grid, buttons }) {
    title("search", lesson.title.split("·").at(-1).trim(), "Znajdź błąd", "Dotknij słowa, które trzeba poprawić.");
    const labels = proofWords(slot);
    grid.classList.add("tiles4");
    const prompt = part("p", "", "subtask");
    prompt.setAttribute("role","status");
    function correctionStep() {
      title("search", "Znajdź błąd", "Popraw słowo");
      task.innerHTML = `<div class="page ruled taped flash">${art(t,44)}
        <div class="label">${t.question.before}<span class="blank">&nbsp;</span>${t.question.after}</div></div>`;
      const row = part("div", "", "choices");
      buttons.length = 0;
      for (const [j,option] of t.question.options.entries()) {
        const b = part("button",option,"key answer " + (j ? "aqua" : "lilac"));
        b.dataset.answer = option;
        b.onclick = () => choose(b);
        buttons.push(b);
        row.append(b);
      }
      task.append(row);
      el.kropkaText.textContent = t.helper ? `Pomyśl o słowie „${t.helper.word}”.` : "Spróbuj zobaczyć to słowo w pamięci.";
      el.kropkaTip.setAttribute("aria-expanded", "false");
      lead.querySelector("h2").focus({preventScroll:true});
      reveal = () => {
        task.querySelector(".label").innerHTML = mark(t.question);
        row.hidden = true;
      };
    }
    function markChecked() {
      for (const [index,b] of buttons.entries()) {
        const checked = r.proof?.checked.includes(slot.board[index]);
        b.disabled = !!checked;
        b.classList.toggle("mint", !!checked);
        b.classList.toggle("cream", !checked);
      }
      if (r.proof?.checked.length) prompt.textContent = "To słowo jest poprawne. Szukaj dalej!";
    }
    for (const [index,id] of slot.board.entries()) {
      const b = part("button", "", "key answer cream");
      b.innerHTML = art(targets.get(id),25) + labels[index];
      b.onclick = () => {
        const result = session.spot(slot.id,id);
        if (result?.found) correctionStep();
        else if (result) markChecked();
      };
      buttons.push(b);
      grid.append(b);
    }
    task.append(grid,prompt);
    if (r.proof?.found) correctionStep();
    else markChecked();
    lead.querySelector("h2").focus({preventScroll:true});
    return { buttons, hint: r.proof?.found ? el.kropkaText.textContent : "Przeczytaj po kolei każde słowo. Czy wszystkie litery są na swoim miejscu?" };
  }
  return {
    begin, home, progress, answer, screen, layoutWord, feedback, renderTask, reveal: () => reveal(),
    badges(legacy) {
      course.setLegacy(legacy);
      return course.profile().badges;
    },
    pause: () => session.pause(),
    hint: id => session.hint(id),
    finish: id => session.finish(id),
    boot() {
      session = previewFromUrl(new URL(location.href)) ?? course;
      if (session === course && (location.hash === "#tematy" || location.hash === "#postepy")) {
        const tab = location.hash === "#tematy" ? document.querySelector("#choose-topic") : el.myProgressButton;
        history.replaceState(history.state, "", location.pathname + location.search);
        tab.click();
        return;
      }
      fromList = session !== course && location.hash === "#lista";
      if (fromList) elements.resultHome.textContent = "Do listy lekcji";
      if (session !== course || (data.active && !data.active.paused)) begin();
      else if (data.grade === undefined && !data.active && !data.rounds.length && el.resume.hidden &&
          !el.startScreen.hidden && location.pathname !== "/polacz.html") journey.setup(true);
    },
    number: () => session.data.rounds.filter(r => !r.extra).length,
    coins: () => (data.deferred ?? []).reduce((n, r) => n + r.attempts.filter(a => a.correct).length, 0) +
      data.rounds.reduce((sum, r) => sum + r.score, 0) +
      (data.active?.attempts.filter(a => a.correct).length ?? 0),
  };
}
