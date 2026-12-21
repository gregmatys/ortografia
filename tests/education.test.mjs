import test from "node:test";
import assert from "node:assert/strict";
import { lessons, targets } from "../src/public/quiz/education/catalog.js";
import { createCourse, storageKey } from "../src/public/quiz/education/progress.js";
import { proofWords, misspellings } from "../src/public/quiz/education/boards.js";
import { isDictationAttempt, stories } from "../src/public/quiz/education/stories.js";
import { plan } from "../src/public/quiz/education/planner.js";

function fixture(seed = 1) {
  let seq = 0, at = new Date(2026, 11, 18, 12).getTime();
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const store = new Map();
  const storage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) };
  const load = () => createCourse(storage, () => "id-" + ++seq, () => at, random);
  return { load, store, day: n => { at += n * 86400000; } };
}
const q = s => targets.get(s.targetId).question;
const right = s => s.board ? s.targetId : q(s).answer;
const wrong = s => s.board ? s.board.find(id => id !== s.targetId) : q(s).options.find(x => x !== right(s));
const misspelled = s => q(s).before + wrong(s) + q(s).after;
function finish(c, choose = right) {
  const r = c.data.active;
  c.resume();
  while (r.attempts.length < r.slots.length) {
    const s = r.slots[r.attempts.length];
    if (r.mechanic === "match") assert.ok(c.selectSource(s.id));
    const choice = r.mechanic === "writing" ? (choose(s) === right(s) ? q(s).word : misspelled(s)) : choose(s);
    assert.ok(c.answer(s.id, choice));
  }
  assert.ok(c.finish(r.id));
  assert.equal(c.finish(r.id), false);
  return r;
}

test("Program v1, nieprzewidywalność, pomoc, transfer, miksy tylko ze znanych luk", () => {
  const starts = new Set();
  for (let seed = 1; seed <= 32; seed++) {
    const c = fixture(seed).load();
    for (const [i, l] of lessons.entries()) {
      const r = c.begin(false);
      assert.equal(r.lessonId, l.id);
      if (r.storyId) assert.ok(r.slots.length >= 4 && r.slots.length <= 8);
      else assert.equal(r.slots.length, 10);
      assert.equal(r.intro, Boolean(l.intro));
      if (r.intro) assert.equal(c.answer(r.slots[0].id, right(r.slots[0])), null);
      if (l.type === "rule") {
        assert.equal(r.slots[0].role, "guided");
        assert.ok(r.slots.slice(1, -1).some(s => targets.get(s.targetId).ruleId === l.ruleId));
        assert.equal(r.slots.at(-1).targetId, l.transfer);
        assert.equal(c.data.items[l.transfer], undefined);
      }
      const sides = r.slots.map(s => q(s).options.indexOf(q(s).answer)).join("");
      if (!i) starts.add(sides);
      if (!r.storyId && l.mechanic !== "match") assert.doesNotMatch(sides, /000|111/);
      const known = new Set(Object.keys(c.data.items));
      if (["mix", "review"].includes(l.type)) assert.ok(r.slots.every(s => known.has(s.targetId)));
      assert.equal(l.categories.length, [8, 12, 13, 16, 17].includes(i) ? (i === 8 ? 2 : 3) : 1);
      finish(c, s => seed % 3 === 0 ? wrong(s) : right(s));
      for (const [n, s] of r.slots.entries()) {
        assert.ok(!r.slots.slice(Math.max(0, n - 2), n).some(prev => q(prev).word === q(s).word));
        assert.ok(l.pool.includes(s.targetId));
        if (s.role === "correction") {
          const earlier = r.attempts.slice(0, n).findLastIndex(a => a.targetId === s.targetId && !a.correct);
          assert.ok(n - earlier >= 3 && n - earlier <= 5);
          assert.ok(!r.attempts[n].independent);
        }
      }
      if (r.storyId || l.mechanic === "match") continue;
      for (const topic of l.categories) {
        assert.equal(new Set(r.slots.filter(s => q(s).topicId === topic).map(s => q(s).answer)).size, q(r.slots.find(s => q(s).topicId === topic)).options.length);
      }
    }
    assert.equal(c.current().id, "recap");
  }
  assert.ok(starts.size > 4);
});

test("Mała pula ma zaplanowane powtórki lub bezpieczny powrót do gry", () => {
  const l = lessons[0], p = { rounds: [], items: {} };
  const small = pool => plan({ ...l, pool }, p);
  assert.equal(small([]), null);
  assert.equal(small(["brak"]), null);
  assert.equal(small(l.pool.slice(0, 3)), null);
  const slots = small(l.pool.slice(1, 4));
  assert.equal(slots.length, 10);
  assert.equal(slots.filter(s => s.role === "repeat").length, 7);
  assert.ok(slots.every((s, i) => s.targetId !== slots[i - 1]?.targetId));
  assert.equal(plan(lessons[15], p), null);
});

test("Zapis obok starej rundy, odtworzenie planu i podpowiedzi, podwójne kliknięcie", () => {
  const f = fixture();
  f.store.set("ortolama-active-round-v1", '{"schemaVersion":1,"round":{"id":"old"}}');
  const c = f.load(), r = c.begin(), [first, second] = r.slots;
  c.hint(first.id);
  const after = f.load();
  assert.deepEqual(after.begin(), r);
  const a = after.answer(first.id, right(first));
  assert.ok(a.firstAttempt && a.hintUsed && !a.independent);
  assert.equal(after.data.items[first.targetId].stage, 0);
  assert.equal(after.answer(first.id, wrong(first)), null);
  after.answer(second.id, wrong(second));
  const resumed = f.load();
  assert.deepEqual(resumed.begin(), after.data.active);
  assert.equal(resumed.answer(second.id, right(second)), null);
  finish(resumed);
  assert.equal(resumed.data.rounds[0].attempts.length, 10);
  assert.equal(f.store.get("ortolama-active-round-v1"), '{"schemaVersion":1,"round":{"id":"old"}}');
  assert.equal(f.load().current().id, "o-swap");
  assert.doesNotMatch(f.store.get(storageKey), /playerName|pseudonym|name|email/i);
});

test("Pomyłka, korekta i krótka powtórka nie przeskakują etapu ani lekcji", () => {
  const c = fixture(42).load(), r = c.begin(), first = r.slots[0];
  c.answer(first.id, wrong(first));
  const corrected = finish(c).attempts.find(a => a.correction && a.targetId === first.targetId);
  assert.ok(corrected && !corrected.firstAttempt && !corrected.independent);
  assert.equal(c.data.items[first.targetId].stage, 0);
  assert.equal(c.current().id, "o-swap");
  const extra = c.begin(true);
  assert.equal(extra.slots.length, 5);
  assert.ok(extra.slots.some(s => s.targetId === first.targetId));
  const stages = structuredClone(c.data.items);
  finish(c);
  assert.deepEqual(c.data.items, stages);
  assert.equal(c.current().id, "o-swap");
  assert.equal(c.data.items[first.targetId].stage, 0);
  const next = c.begin();
  assert.ok(next.intro);
  finish(c);
  assert.equal(next.attempts[0].hintUsed, true);
  assert.equal(next.attempts.at(-1).independent, true);
});

test("Inna karta, nowszy format lub brak zapisu nie usuwają postępów", () => {
  const f = fixture();
  const old = f.load(), fresh = f.load();
  const round = fresh.begin();
  fresh.answer(round.slots[0].id, right(round.slots[0]));
  old.begin();
  assert.equal(old.persisted, false);
  assert.deepEqual(f.load().data.active, round);
  f.store.set(storageKey, '{"schema":2}');
  const offline = f.load();
  offline.begin();
  assert.equal(offline.persisted, false);
  assert.equal(f.store.get(storageKey), '{"schema":2}');
  const denied = createCourse({ getItem() { throw Error("brak"); } }, () => "local");
  assert.equal(denied.begin().slots.length, 10);
  assert.equal(denied.persisted, false);
});

test("Samodzielny sukces przyspiesza dopiero po terminie, przerwy 1, 3, 7, 14 dni", () => {
  const f = fixture(), c = f.load();
  const r = c.begin(), s = r.slots[0];
  finish(c);
  const item = () => c.data.items[s.targetId];
  const due = () => new Date(item().dueAt).getTime();
  assert.equal(item().stage, 1);
  // Powtarzamy tę samą pulę na kolejnych datach, bez przesuwania zegara systemu.
  c.data.rounds.length = 0;
  let previous = due();
  c.begin(); finish(c);
  assert.equal(due(), previous);
  for (const [i, days] of [1, 3, 7].entries()) {
    f.day(days);
    c.data.rounds.length = 0;
    c.begin(); finish(c);
    assert.equal(item().stage, i + 2);
    assert.equal((due() - previous) / 86400000, [3, 7, 14][i]);
    previous = due();
  }
});

test("Migracja zapisu pilota zachowuje pytania, wynik i rozpoczętą rundę", () => {
  const f = fixture(), old = f.load();
  old.begin();
  finish(old);
  old.begin();
  old.resume();
  const s = old.data.active.slots[0];
  old.answer(s.id, right(s));
  old.data.version = "2026.12.1";
  for (const r of [...old.data.rounds, old.data.active]) {
    delete r.mechanic;
    delete r.goal;
  }
  f.store.set(storageKey, JSON.stringify(old.data));
  const game = f.load();
  assert.equal(game.data.active.mechanic, "gap");
  assert.deepEqual(game.data.active.slots, old.data.active.slots);
  assert.deepEqual(game.data.active.attempts, old.data.active.attempts);
  finish(game);
  assert.deepEqual(f.load().data.rounds.map(r => r.score), [10, 10]);
});

test("Cztery kafle, dokładnie jeden błąd, losowa pozycja i wznowienie korekty", () => {
  const valid = new Set([...targets.values()].map(t => t.question.word));
  const indices = new Set();
  for (const l of lessons.filter(l => l.mechanic === "proof")) {
    const f = fixture(39), c = f.load();
    for (const id of l.pool) {
      const t = targets.get(id).question;
      const spelling = misspellings.get(t.word);
      assert.equal(spelling, t.before + t.options.find(v => v !== t.answer) + t.after);
      assert.ok(!valid.has(spelling) && !["lud", "może", "chełm", "stuł"].includes(spelling));
    }
    while (c.current() !== l) { c.begin(); finish(c); }
    const r = c.begin();
    for (const s of r.slots) {
      indices.add(s.board.indexOf(s.targetId));
      assert.equal(new Set(proofWords(s)).size, 4);
      assert.deepEqual(proofWords(s).filter(w => !valid.has(w)), [misspellings.get(q(s).word)]);
      assert.equal(c.answer(s.id, q(s).answer), null);
      assert.equal(c.answer(s.id, wrong(s)).correct, false);
      assert.deepEqual(f.load().data.active.slots, r.slots);
    }
    finish(c);
    assert.equal(c.data.rounds.at(-1).score, 0);
  }
  assert.equal(indices.size, 4);
});

test("Wybranie wyrazu nie jest odpowiedzią i nie znika po wznowieniu", () => {
  const f = fixture(87), c = f.load();
  for (let i = 0; i < 2; i++) { c.begin(); finish(c); }
  const r = c.begin(), s = r.slots[0];
  assert.equal(c.answer(s.id, right(s)), null);
  c.selectSource(s.id);
  assert.equal(r.attempts.length, 0);
  const loaded = f.load();
  assert.equal(loaded.data.active.selected, s.id);
  assert.ok(loaded.answer(s.id, right(s)).correct);
  assert.equal(loaded.answer(s.id, right(s)), null);
  for (const slot of r.slots) {
    assert.equal(new Set(slot.board.map(id => targets.get(id).helper.word)).size, 3);
    assert.ok(slot.board.includes(slot.targetId));
  }
  assert.equal(finish(loaded).attempts.length, 10);
});

test("Trzy historyjki ze znanych słów, odkładanie i powrót bez zaliczenia na skróty", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 18; seed++) {
    const f = fixture(seed), c = f.load();
    while (c.current().id !== "story") { c.begin(); finish(c); }
    const r = c.begin();
    seen.add(r.storyId);
    const before = structuredClone(r.slots);
    const s = r.slots[0];
    assert.ok(!c.answer(s.id, wrong(s)).correct);
    assert.ok(c.defer());
    const loaded = f.load();
    assert.equal(loaded.data.rounds.length, 13);
    assert.equal(loaded.current().id, "suffix");
    loaded.begin();
    assert.ok(!loaded.returnToStory());
    finish(loaded);
    assert.ok(loaded.returnToStory());
    assert.deepEqual(loaded.data.active.slots, before);
    assert.equal(loaded.data.active.attempts.length, 1);
    finish(loaded);
    const last = loaded.data.rounds.at(-1);
    assert.equal(last.mechanic, "reading");
    assert.equal(last.score, last.total - 1);
    assert.equal(loaded.current().id, "exceptions");
  }
  assert.equal(seen.size, 3);
});

test("Dyktando odróżnia słowo z innej luki od pomyłki w pisowni", () => {
  const slots = stories.flatMap(s => s.sentences.filter(line => line.targetId));
  for (const slot of slots) {
    const { word } = q(slot);
    assert.ok(isDictationAttempt(word, word));
    assert.ok(isDictationAttempt(word, misspelled(slot)), word);
    for (const other of slots) {
      if (other !== slot) assert.ok(!isDictationAttempt(word, q(other).word), word + " / " + q(other).word);
    }
  }
  for (const [word, typed] of [["góra", "gora"], ["róża", "rurza"], ["żółw", "zolw"],
    ["mucha", "muhca"], ["król", "kró"], ["kubek", "kubekk"], ["żaba", "żapa"]]) {
    assert.ok(isDictationAttempt(word, typed), typed);
  }
  assert.ok(!isDictationAttempt("król", "pies"));
  assert.ok(!isDictationAttempt("ul", "dom"));
});

test("Pisanie słów wznawia szkic i zachowuje tylko wynik po ocenie", () => {
  const f = fixture(5), c = f.load();
  while (c.current().id !== "write") { c.begin(); finish(c); }
  const r = c.begin(), [first, second] = r.slots;
  assert.notEqual(r.storyId, c.data.rounds.find(o => o.storyId).storyId);
  c.draft(first.id, "Szkic");
  assert.equal(f.load().data.active.draft, "Szkic");
  assert.equal(c.answer(first.id, ""), null);
  assert.equal(c.answer(first.id, q(first).word.toUpperCase().normalize("NFD")).correct, true);
  c.draft(second.id, "błądzik");
  const original = structuredClone(c.data);
  assert.equal(c.answer(second.id, "błądzik"), null);
  assert.deepEqual(c.data.items, original.items);
  assert.deepEqual(r.attempts, original.active.attempts);
  assert.equal(c.answer(second.id, ""), null);
  assert.equal(c.answer(second.id, "komputer").correct, false);
  assert.doesNotMatch(f.store.get(storageKey), /Szkic|błądzik|komputer|writingRetry/);
  finish(c);
});

test("Jedna poprawka na lukę także po odłożeniu dyktanda i wznowieniu gry", () => {
  const f = fixture(5), c = f.load();
  while (c.current().id !== "write") { c.begin(); finish(c); }
  const { slots: [first, second, third] } = c.begin();
  c.draft(first.id, "rower");
  assert.equal(c.answer(first.id, "rower"), null);
  assert.ok(c.defer());
  const loaded = f.load();
  assert.ok(loaded.returnToStory());
  loaded.resume();
  loaded.draft(first.id, "balon");
  const resumed = f.load();
  const r = resumed.data.active;
  assert.equal(resumed.answer(first.id, r.draft).correct, false);
  assert.equal(resumed.answer(first.id, "balon"), null);
  assert.equal(r.attempts.length, 1);
  assert.ok(resumed.data.items[first.targetId].needsWork);
  assert.equal(resumed.answer(second.id, "rower"), null);
  const fixed = resumed.answer(second.id, q(second).word);
  assert.ok(fixed.correct && fixed.independent && !fixed.hintUsed);
  assert.equal(resumed.answer(third.id, misspelled(third)).correct, false);
  finish(resumed);
  const outcome = resumed.data.rounds.at(-1);
  assert.equal(outcome.score, outcome.total - 2);
  assert.doesNotMatch(f.store.get(storageKey), /rower|balon|writingRetry/);
});

test("Klasa nie zalicza lekcji. Po słabej rundzie jedna powtórka i powrót na ścieżkę", () => {
  const f = fixture(7), c = f.load();
  c.setGrade(0);
  assert.equal(c.data.grade, undefined);
  c.setGrade(1);
  assert.equal(f.load().data.grade, 1);
  const start = c.begin();
  assert.ok(q(start.slots[0]).word.length <= 3);
  assert.ok(start.slots.every(s => q(s).topicId === "o-czy-u"));
  finish(c, wrong);
  assert.ok(c.suggestReview());
  assert.equal(c.begin().slots.length, 5);
  finish(c, wrong);
  assert.ok(!c.suggestReview());
  assert.equal(c.begin().lessonId, "o-swap");
  const other = fixture(7).load();
  other.setGrade(7);
  assert.ok(q(other.begin().slots[0]).word.length >= 4);
  assert.equal(other.data.rounds.length, 0);
});

test("Osobne umiejętności, odznaki i dobór powtórek po pełnym programie", () => {
  const f = fixture(43), c = f.load();
  for (const l of lessons) {
    const before = c.profile();
    c.begin();
    finish(c);
    if (l.mechanic === "proof") {
      assert.deepEqual(c.profile().words, before.words);
      assert.deepEqual(c.profile().history.items, before.history.items);
      assert.ok(c.profile().mechanics.proof.independent > 0);
      assert.equal(c.profile().mechanics.writing, undefined);
    }
    f.day(1);
  }
  const p = c.profile();
  assert.equal(Object.keys(p.topics).length, 10);
  assert.ok(p.mechanics.writing.independent >= 4 && p.mechanics.reading.independent >= 4);
  assert.ok(p.history.rules["o-o"].attempts > 0);
  for (const badge of ["first", "perfect", "ten"]) assert.ok(p.badges.includes(badge));
  const kinds = new Set();
  for (let i = 0; i < 20; i++) {
    const r = c.begin();
    assert.equal(r.mechanic, "gap");
    kinds.add(r.categories.length);
    assert.deepEqual(f.load().current().categories, r.categories);
    assert.ok(r.slots.every(s => r.categories.includes(q(s).topicId) && c.data.items[s.targetId]));
    finish(c);
    f.day(1);
  }
  assert.deepEqual(kinds, new Set([1, 2]));
});

test("Dawne uzupełnianie nie zalicza ćwiczenia z szukania błędów", () => {
  const f = fixture(92), c = f.load();
  for (let i = 0; i < 4; i++) { c.begin(); finish(c); }
  c.data.rounds = c.data.rounds.filter(r => r.lessonId !== "o-match");
  c.data.rounds.push({ ...c.data.rounds.at(-1), id: "old", lessonId: "o-practice", type: "practice" });
  c.data.version = "2026.12.1";
  f.store.set(storageKey, JSON.stringify(c.data));
  const game = f.load();
  assert.equal(game.data.rounds.at(-1).title, "Utrwal ó i u");
  assert.equal(game.begin().mechanic, "match");
  finish(game);
  assert.equal(game.begin().mechanic, "proof");
});

test("Krótka powtórka jednego tematu z miksu wznawia się z tymi samymi pytaniami", () => {
  const f = fixture(45), c = f.load();
  for (const lesson of lessons) { c.begin(); finish(c); }
  const r = c.begin();
  const topic = q(r.slots[0]).topicId;
  const second = [...targets.values()].find(t => t.topicId !== topic && c.data.items[t.id]).topicId;
  r.categories = [topic, second];
  r.extra = true;
  r.slots = r.slots.slice(0, 5);
  assert.ok(r.slots.every(s => q(s).topicId === topic));
  c.pause();
  assert.deepEqual(f.load().data.active, r);
});

test("Znajdź błąd · po odświeżeniu pozostaje poprawka i tylko jeden wynik za słowo", () => {
  const { load } = fixture();
  const c = load();
  for (let i=0; i<4; i++) { c.begin(); finish(c); }
  const r = c.begin();
  c.resume();
  const [a,b] = r.slots;
  assert.equal(r.mechanic, "proof");
  c.spot(a.id, wrong(a));
  c.spot(a.id, right(a));
  const resumed = load();
  assert.ok(resumed.data.active.proof.found);
  assert.equal(resumed.data.active.attempts.length,0);
  assert.equal(resumed.answer(a.id,q(a).answer).correct,false);
  assert.equal(resumed.answer(a.id,q(a).answer),null);
  assert.equal(resumed.data.active.proof,undefined);
  resumed.spot(b.id,right(b));
  assert.equal(resumed.answer(b.id,q(b).answer).correct,true);
  const next = resumed.data.active.slots[2];
  resumed.spot(next.id,right(next));
  assert.equal(resumed.answer(next.id,q(next).options.find(x=>x!==q(next).answer)).correct,false);
  assert.equal(resumed.data.active.attempts.length,3);
});
