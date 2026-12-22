import assert from "node:assert/strict";
import { lessons, targets } from "../../src/public/quiz/education/catalog.js";
import { chapters, locate } from "../../src/public/quiz/education/design.js";
import { quizModes } from "../../src/public/quiz/quiz-topics.js";
import { storageKey } from "../../src/public/quiz/education/progress.js";
import { course, otherStories } from "./plan.mjs";

const home = "#start-screen", quiz = "#quiz-screen", results = "#result-screen";
const action = name => '[data-action="' + name + '"]';
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const click = (p, selector, index = 0) => p.locator(selector).nth(index).evaluate(el => {
  if (el.disabled || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden")
    throw Error("Niedostępny przycisk " + el.outerHTML.slice(0, 100));
  el.click();
});
async function press(p, selector) {
  const button = p.locator(selector);
  if (await p.evaluate(() => navigator.maxTouchPoints > 0)) {
    await button.tap();
    // Chrome po dotknięciu może przez chwilę zatrzymać przesunięcie z :active.
    await p.waitForFunction(() => !document.querySelector("button:active"));
  } else {
    await button.click();
    await p.mouse.move(1,1);
  }
}
const start = async (p, seed) => {
  await p.evaluate(n => window.resetVisualSeed(n), seed);
  await press(p, "#start-auto");
};

async function restore(p, data) {
  await p.evaluate(([key, value]) => {
    localStorage.clear();
    localStorage.setItem("ortografia-efekty-dzwiekowe", "off");
    if (value) localStorage.setItem(key, JSON.stringify(value));
  }, [storageKey, data]);
  await p.reload({ waitUntil:"domcontentloaded" });
}

async function onboarding(p, take, origin) {
  await take("start", "Powitanie", "[name=nickname]");
  await click(p, action("about"));
  await take("about", "O grze", "#about-game[open]");
  await click(p, "#about-game button");
  await click(p, "#sound-effects");
  await click(p, action("skip-name"));
  await take("anonymous", "Wybór klasy bez imienia", ".grade-question");
  await click(p, action("back"));
  await p.fill("[name=nickname]", "Ola");
  await take("name", "Wpisane imię", "[name=nickname]");
  await click(p, action("name"));
  await take("grade", "Wybór klasy", ".grade-question");
  await click(p, action("grade:2"));
  await take("selected", "Wybrana klasa", ".grade [aria-pressed=true]");
  await press(p, action("begin"));
  await take("first", "Pierwsze zadanie po powitaniu", "#answer-grid");
  await click(p, "#quiz-back");
  await take("resume", "Wznawianie lekcji", "#start-auto");
  await press(p, "#my-progress-button");
  await take("empty", "Postępy przed ukończeniem lekcji", "#lesson-history", "Postępy");
  await p.goto(origin + "/lekcje");
  assert.equal(await p.locator("a[id^=lekcja-]").count(), lessons.length);
  await take("list", "Pełny spis lekcji", "#lekcja-1", "Mapa");
  await p.goto(origin + "/?lekcja=1#lista");
  await take("preview", "Podgląd ze spisu lekcji", "#answer-grid");
  const size = Number(await p.getAttribute("#quiz-progress","max"));
  for (let i=0; i<size; i++) {
    await click(p, "#answer-grid button");
    await click(p, "#feedback-next");
  }
  await take("preview-end", "Powrót do spisu po podglądzie", "#result-home", "Wynik");
  await p.goto(origin);
  await restore(p, {schema:0});
  await click(p, action("skip-name"));
  await click(p, action("skip-grade"));
  await click(p, "#quiz-back");
  await take("storage", "Ostrzeżenie o braku zapisu", ".lesson-notice");
  const c = course();
  c.setGrade(2);
  await restore(p, c.data);
  await click(p, action("map"));
  await click(p, action("chapters"));
  await take("chapters", "Wszystkie rozdziały", "#start-screen .list", "Mapa");
  for (const [j, chapter] of chapters.entries()) {
    await click(p, action("chapter:" + j));
    if (j) await take("map-" + j, chapter.name + " · przed rozpoczęciem", ".trail", "Mapa");
    for (const [i, label] of chapter.labels.entries()) {
      const n = chapter.first + i;
      if (n === 1) continue;
      await click(p, action("node:" + (n-1)));
      await take("future-" + n, "Lekcja " + n + " · " + label, ".lesson .recap", "Przed lekcją");
      await click(p, ".lesson " + action("map"));
    }
    await click(p, home + " " + action("chapters"));
  }
  await restore(p, c.data);
}

// Ilustracja bieżącego pola to tło pseudoelementu, więc nie ma jej w document.images.
async function openGameProgress(p) {
  await press(p, "#my-progress-button");
  await p.locator("#progress-path .here .kropka-face").evaluate(async face => {
    const source = getComputedStyle(face, "::before").backgroundImage.match(/^url\("(.+)"\)$/);
    if (!source) throw Error("Brak ilustracji Kropki na ścieżce");
    const sprite = new Image();
    sprite.src = source[1];
    await sprite.decode();
    await new Promise(resolve => requestAnimationFrame(resolve));
  });
}

export async function topics(p, take) {
  // Identyczny czas ukończenia rund dawał losową kolejność rekordów w localStorage.
  const baseTime = await p.evaluate(()=>Date.now());
  let roundNumber = 0;
  await click(p, "#choose-topic");
  await take("topics", "Wybór tematu", "#topics-screen .tiles4");
  const inTopics = name => "#topics-screen " + action(name);
  for (const [id,label] of [["soft","Zmiękczenia"],["nasal","Nosówki"]]) {
    await click(p, inTopics("topic:" + id));
    await take(id, label, "#topic-list");
    await click(p, inTopics("groups"));
  }
  for (const [mode, label] of [["learn","Nauka"],["timed","Na czas"],["game","Gra"]]) {
    await p.locator('#play-modes input[value="' + mode + '"]').evaluate(el => el.click());
    for (const t of quizModes) {
      await p.clock.setFixedTime(new Date(baseTime + ++roundNumber * 60000));
      const direct = inTopics("topic:" + t.id);
      if (await p.locator(direct).count()) await click(p, direct);
      else {
        await click(p, inTopics("topic:" + (t.id.endsWith("-nosowe") ? "nasal" : "soft")));
        await click(p, '#topic-list [data-topic="' + t.id + '"]');
      }
      const pair = t.id === "pary";
      const title = label + " · " + t.title;
      const key = mode + "-" + t.id;
      const area = pair ? "#pair-choices" : "#answer-grid";
      await take(key, title, area, "Pytanie");
      if (t.id !== "o-czy-u" && !pair) { await click(p, "#quiz-back"); continue; }
      const size = Number(await p.getAttribute("#quiz-progress","max"));
      for (let i=0; i<size; i++) {
        const q = await p.evaluate(() => {
          const key = Object.keys(localStorage).find(k => k.startsWith("ortolama-active-round-v1"));
          const {round} = JSON.parse(localStorage.getItem(key));
          return round.questions[round.currentIndex];
        });
        if (!i && mode !== "timed") {
          await click(p, "#kropka-tip");
          await take(key+"-hint", title + " · podpowiedź", "#kropka-text", "Pomoc");
        }
        await click(p, area + ' [data-answer="' + choice(q,i===0) + '"]');
        if (i<2) await take(key+"-graded-"+i, title + (i ? " · dobra odpowiedź" : " · pomyłka"), "#feedback", i ? "Sukces" : "Błąd");
        // W grze swobodnej udana próba przechodzi sama, a „Dalej” jest ukryte.
        await p.locator("#feedback-next").evaluate(b=>b.click());
      }
      await take(key+"-end", title + " · wynik", results, "Wynik");
      await click(p, "#result-home");
      await click(p, "#choose-topic");
    }
  }
  await take("retry", "Powrót do błędów", "#retry-mistakes-button", "Powtórka");
  await click(p, "#retry-mistakes-button");
  assert.ok(await p.locator("#pair-exercise").isVisible(), "Powtórka nie dotyczy ostatniej gry w pary");
  await take("mistakes", "Poprawianie błędów z gry", quiz, "Powtórka");
  await click(p, "#quiz-back");
  await click(p, inTopics("home"));
  await openGameProgress(p);
  await take("records", "Wyniki gier swobodnych", "#my-progress-results", "Postępy");
  await press(p, "#my-progress-results summary");
  await take("expanded", "Historia i rekordy", "#my-progress-rounds", "Postępy");
  await press(p, "#my-progress-results summary");
  assert.ok(await p.locator("#lesson-history").isVisible() && await p.locator("#progress-path").isVisible(),
    "Brak podsumowania po zamknięciu historii");
  await p.clock.setFixedTime(new Date(baseTime));
}

// Po dwóch rundach z każdego tematu sprawdzamy także przejścia między stronami.
// Dane trafiają jedynie do osobnego, tymczasowego profilu przeglądarki.
export async function longHistory(p, take) {
  const c = course();
  c.setGrade(2);
  await restore(p, c.data);
  await p.evaluate(ids => {
    const topics = [...ids, ...ids];
    topics.forEach((topicId, i) => {
      const id = "visual-" + i;
      localStorage.setItem("ortografia-runda-v1:" + id, JSON.stringify({
        id, topicId, mode:i < ids.length ? "game" : "timed", score:10, total:10, level:1,
        playerName:"", review:false, durationMs:93000, finishedAt:Date.now() - (topics.length-i)*120000,
      }));
    });
  }, quizModes.map(t=>t.id));
  await p.reload();
  await p.evaluate(()=>document.fonts.ready);
  await openGameProgress(p);
  const tab = ".progress-pages select";
  const progress = (id, name, selector) => take("history-" + id, name, selector, "Postępy");
  await progress("recent", "Długa ścieżka · bieżąca runda", "#progress-path .here");
  await press(p, ".progress-pages button:first-child");
  const first = '#progress-path button[aria-label^="Runda 1,"]';
  await progress("first", "Długa ścieżka · początek", first);
  await press(p, first);
  await progress("stamp", "Wynik wybranej rundy", "#progress-path .stamp-detail");
  await press(p, first);
  await press(p, "#my-progress-results summary");
  await p.waitForFunction(()=>document.querySelector(".progress-pages select").value.startsWith("Ostatnie rundy"));
  for (const [id,label,selector,count] of [
    ["rounds","Ostatnie rundy","#my-progress-rounds",10],
    ["records","Rekordy","#my-progress-topics",quizModes.length],
    ["levels","Poziomy trudności","#my-progress-level-list",quizModes.length-1],
  ]) {
    await p.selectOption(tab, {label});
    assert.equal(await p.locator(selector + " li:visible").count(), count, label);
    await progress(id, "Długa historia · " + label, selector);
  }
  await press(p, "#my-progress-results summary");
  await p.locator(first).waitFor({state:"visible"});
}

const choice = (q, wrong) => wrong ? q.options.find(v => v !== q.answer) : q.answer;
async function answer(p, r, s, q, wrong) {
  if (r.mechanic === "writing") {
    const field = p.locator(".write-word input");
    if (wrong) await field.fill(q.before + choice(q, true) + q.after);
    else await field.fill(q.word);
    await click(p, "#lesson-task .primary");
  } else if (r.mechanic === "match") {
    await click(p, ".word-tiles .answer", s.board.findIndex(id => (id === s.targetId) !== wrong));
  } else {
    const scope = r.mechanic === "gap" ? "#answer-grid" : "#lesson-task .choices";
    await click(p, scope + ' [data-answer="' + choice(q, wrong) + '"]');
  }
}

async function storyOptions(p, put, writing) {
  if (writing) {
    await click(p, ".story-more");
    await put("options", "Opcje dyktanda", ".story-dialog[open]", "Pomoc");
    await click(p, ".typing-trigger");
    for (const [key,label] of [["touch","Ekran dotykowy"],["windows","Windows"],["mac","Mac"]]) {
      await click(p, '[data-platform="' + key + '"]');
      await put("typing-" + key, "Polskie litery · " + label, "#typing-help[open]", "Pomoc");
    }
    await click(p, ".typing-done");
    await p.fill(".write-word input", "pró");
    await click(p, ".story-more");
  }
  await click(p, "#defer-story");
  await put("deferred", "Odłożona historyjka", "#resume-story", "Wznowienie");
  const { deferred } = await read(p);
  const pos = locate(deferred[0].lessonId);
  await click(p, action("map"));
  await click(p, action("chapters"));
  await click(p, action("chapter:" + chapters.indexOf(pos.chapter)));
  await put("bookmark", "Mapa z zakładką", ".trail", "Mapa");
  await click(p, action("node:" + (pos.n - 1)));
  await put("return", "Dokończ historyjkę", ".lesson .recap", "Wznowienie");
  await click(p, ".lesson .primary");
  await put("resumed", "Wznowienie historyjki", writing ? ".write-word" : ".booklet", "Wznowienie");
  if (writing) {
    assert.equal(await p.inputValue(".write-word input"), "pró");
    await p.fill(".write-word input","");
    await p.locator(".write-word input").blur();
  }
}

// Drugi kontekst odtwarza tę samą lukę przed próbą. Błąd nie zmienia kolejnego
// pytania na głównej ścieżce ani planu na innym urządzeniu.
async function play(p, branch, take, { extras = false } = {}) {
  const { active:r } = await read(p);
  const count = r.slots.length;
  const writing = r.mechanic === "writing";
  if (r.intro) {
    await take("intro", "Wprowadzenie", "#lesson-intro[open]", "Zasada");
    await press(p, '#lesson-intro [data-action="start"]');
    await p.locator(quiz).waitFor({ state:"visible" });
  }
  if (extras && r.storyId) await storyOptions(p, take, writing);
  if (extras && r.lessonId === lessons[0].id) {
    await restore(branch, await read(p));
    await click(branch, "#quiz-back");
    await take("paused", "Przerwana lekcja", "#start-auto", "Wznowienie", {}, branch);
  }
  for (const [i,s] of r.slots.entries()) {
    const q = targets.get(s.targetId).question;
    const step = { task:i + 1, total:count, word:q.word, target:s.targetId };
    const shot = (page, id, label, anchor, type) => take("q" + (i+1) + "-" + id, label, anchor, type, step, page);
    const data = await read(p);
    assert.equal(data.active.slots[i].id, s.id);
    assert.equal(data.active.attempts.length, i);
    assert.equal(await p.locator("#quiz-screen .count").textContent(), (i+1) + " / " + count);
    const prompt = {proof:"Znajdź błąd", match:"Dobierz parę", reading:"Uzupełnij tekst",
      writing:"Wpisz słowo", gap:"Uzupełnij słowo"}[r.mechanic];
    await shot(p, "ask", prompt, {gap:"#answer-grid", writing:".write-word", reading:".booklet", match:"#match-source", proof:".word-tiles"}[r.mechanic], "Pytanie");
    await restore(branch, data);
    assert.equal((await read(branch)).active.slots[i].targetId, s.targetId);
    if (["proof","gap","match"].includes(r.mechanic)) {
      await press(branch, "#kropka-tip");
      await shot(branch, "hint", "Podpowiedź Kropki", "#kropka-text", "Pomoc");
      await press(branch, "#kropka-tip");
    }
    if (r.mechanic === "proof") {
      await click(branch, ".word-tiles .answer", s.board.findIndex(id => id !== s.targetId));
      await shot(branch, "miss", "Szukaj dalej", "#lesson-task [role=status]", "Błąd");
      await click(branch, ".word-tiles .answer", s.board.indexOf(s.targetId));
      await press(branch, "#kropka-tip");
      await shot(branch, "fix-hint", "Pomoc przy poprawianiu", "#kropka-text", "Pomoc");
      await press(branch, "#kropka-tip");
    }
    if (writing) {
      await branch.fill(".write-word input", "samolocik");
      await click(branch, "#lesson-task .primary");
      await shot(branch, "retry", "Ponowna próba bez utraty punktu", ".write-word h3", "Ponowna próba");
      assert.equal((await read(branch)).active.writingRetry, "waiting");
    }
    await answer(branch, r, s, q, true);
    assert.equal((await read(branch)).active.attempts[i]?.correct, false);
    await shot(branch, "wrong", "Błędna odpowiedź", "#feedback.is-wrong", "Błąd");
    if (extras && !i && writing) {
      await click(branch, ".story-more");
      await shot(branch,"more-after", "Opcje po ocenie", ".story-dialog[open]", "Pomoc");
      await click(branch, ".story-dialog button.ic");
    }
    if (i === count - 1) {
      await click(branch, "#feedback-next");
      await take("mixed", "Wynik z błędem", results, "Wynik", {}, branch);
      if (extras) {
        await click(branch, "#result-home");
        await take("optional", "Dobrowolna powtórka", "#lesson-review", "Powtórka", {}, branch);
      }
    }
    if (r.mechanic === "proof") {
      await click(p, ".word-tiles .answer", s.board.indexOf(s.targetId));
      await shot(p, "fix", "Popraw słowo", "#lesson-task .choices", "Korekta");
    }
    if (writing) {
      await p.fill(".write-word input", q.word);
      await shot(p, "input", "Wpisane słowo", "#lesson-task .primary:enabled", "Wpis");
    }
    await answer(p, r, s, q, false);
    await shot(p, "ok", "Poprawna odpowiedź", "#feedback:not(.is-wrong)", "Sukces");
    assert.equal((await read(p)).active.attempts[i]?.correct, true);
    await click(p, "#feedback-next");
  }
  await take("score", "Wynik bez pomyłki", results, "Wynik");
  const last = (await read(p)).rounds.at(-1);
  assert.equal(last.lessonId, r.lessonId);
  assert.equal(last.score, count);
  await click(p, "#result-home");
}

async function review(p, branch, data, take) {
  await restore(p, data);
  if (data.active.intro) {
    await click(p, "#lesson-intro .primary");
    await p.locator(quiz).waitFor({state:"visible"});
  }
  const size = data.active.slots.length;
  for (let i=0; i<size; i++) {
    const { active:r } = await read(p);
    const s = r.slots[i];
    if (r.mechanic === "proof") await click(p, ".word-tiles .answer", s.board.indexOf(s.targetId));
    await answer(p, r, s, targets.get(s.targetId).question, i < size * .6);
    await click(p, "#feedback-next");
  }
  await take("poor", "Zalecana powtórka", "#result-screen.recommend", "Wynik");
  await click(p, "#result-home");
  await take("suggest", "Propozycja pięciu słów", "#start-auto", "Powtórka");
  await press(p, "#my-progress-button");
  await take("practice", "Słowa do powtórzenia", "#lesson-history", "Postępy");
  await click(p, "#my-progress-screen " + action("home"));
  await start(p, 9);
  assert.equal((await read(p)).active.extra, true, "Brak krótkiej powtórki " + data.active.lessonId);
  await play(p, branch, take);
}

export async function scenarios({ page:p, branch, origin, capture, log }) {
  const group = (id, name, n = 0, page = p) =>
    (key, title, selector, kind = "Nawigacja", step = {}, on = page) =>
      capture(on, { id:id + "-" + key, group:id, name, n, title, kind, ...step }, selector);
  await onboarding(p, group("welcome", "Początek i mapa"), origin);
  await restore(branch, await read(p));
  await topics(branch, group("topics", "Gra poza kursem", 0, branch));
  await longHistory(branch, group("topics", "Gra poza kursem", 0, branch));
  const reviews = [], variants = [];
  for (const [i,l] of lessons.entries()) {
    log("Lekcja " + (i+1) + " · " + l.title);
    const n = i+1, take = group("l" + n, l.title, n);
    await take("home", "Ekran główny", "#start-auto", "Przed lekcją");
    await click(p, action("map"));
    await take("map", "Mapa rozdziału", ".trail .current", "Mapa");
    await click(p, "#start-screen .head " + action("home"));
    await start(p, n);
    const saved = await read(p);
    assert.equal(saved.active?.lessonId, l.id);
    reviews.push(saved);
    if (saved.active.storyId) variants.push(...otherStories(saved));
    await play(p, branch, take, {extras:true});
    await press(p, "#my-progress-button");
    await take("progress", "Postępy po lekcji", "#lesson-history", "Postępy");
    await click(p, "#lesson-history .mini");
    await click(p, action("node:" + i));
    await take("detail", "Ukończona lekcja", ".lesson .recap", "Postępy");
    await click(p, ".lesson .primary");
    await click(p, "#start-screen .head " + action("home"));
  }
  const tail = group("end", "Po ukończeniu kursu");
  await tail("home", "Wielka powtórka", "#start-auto", "Powtórka");
  await start(p, 33);
  await play(p, branch, tail);
  for (const data of variants) {
    const r = data.active;
    const name = (r.mechanic === "writing" ? "Dyktando" : "Czytanie") + " · " + r.storyId + " · " + (r.slots.length === 4 ? "4 luki" : r.slots.length + " luk");
    log(name);
    await restore(p, data);
    await play(p, branch, group("alt-" + r.lessonId + "-" + r.storyId + "-" + r.slots.length, name, locate(r.lessonId).n));
  }
  for (const data of reviews) {
    const n = locate(data.active.lessonId).n;
    log("Powtórka · " + n);
    await review(p, branch, data, group("review-" + data.active.lessonId, "Krótka powtórka · lekcja " + n, n));
  }
}
