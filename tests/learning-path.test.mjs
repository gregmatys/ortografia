import test from "node:test";
import assert from "node:assert/strict";
import { mixedTopic, listeningPairs } from "../src/public/quiz/quiz-topics.js";
import { topicLevel } from "../src/public/quiz/difficulty.js";
import { adaptiveRound, nextStep } from "../src/public/quiz/adaptive-round.js";
import { attempt, applyAttempt, learningHistory, playerHistory, taskKey } from "../src/public/quiz/learning-history.js";
import { achievements } from "../src/public/quiz/achievements.js";
import { sandbox } from "./cgi.mjs";
import { idZadania } from "../pomiar.js";

const day = d => new Date(2026, 2, 27 + d, 12).getTime();
const midnight = d => new Date(2026, 2, 27 + d).getTime();
const all = mixedTopic.questions;
const rz = all.filter(q => q.rule === "rz-after" && !q.challenging);
function seed(n) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

test("nowy gracz · 10 słów z ó/u i unikalne luki z katalogu", () => {
  const keys = new Set();
  for (const q of [...all, ...listeningPairs.questions]) {
    assert.equal(taskKey(q), idZadania(q));
    keys.add(taskKey(q));
  }
  assert.equal(keys.size, all.length + listeningPairs.questions.length);
  const gaps = all.filter(q => q.word === "ciężar");
  const history = learningHistory([{ practice: gaps.map((q, i) => attempt(q, i === 1, i === 2, day(0))) }]);
  assert.equal(Object.keys(history.items).length, 3);
  assert.equal(history.items[taskKey(gaps[1])].correct, 1);
  assert.equal(history.items[taskKey(gaps[2])].hints, 1);
  for (let i = 0; i < 50; i++) {
    const plan = adaptiveRound(learningHistory([]), { random: seed(i) });
    assert.equal(plan.step, "start");
    assert.equal(plan.entries.length, 10);
    assert.ok(plan.entries.every(({question:q}) => !q.challenging && q.topicId === "o-czy-u"));
    assert.equal(new Set(plan.entries.map(e => e.question.topicId)).size, 1);
  }
});

test("powtórka po 1, 3, 7, 14 i 30 dniach kalendarzowych, podpowiedź oraz poprawka", () => {
  const h = learningHistory([]);
  const q = rz[0];
  const item = () => h.items[taskKey(q)];
  for (const [at, due] of [[0,1],[1,4],[4,11],[11,25],[25,55]]) {
    applyAttempt(h, attempt(q, true, false, day(at)));
    assert.equal(item().dueAt, midnight(due));
    applyAttempt(h, attempt(q, true, false, day(at)+1000));
    assert.equal(item().dueAt, midnight(due));
  }
  assert.equal(item().mastery, 1);
  applyAttempt(h, attempt(q, true, true, day(26)));
  assert.equal(item().hints, 1);
  assert.ok(item().mastery < 1);
  assert.equal(item().dueAt, midnight(27));
  applyAttempt(h, attempt(q, false, false, day(27)));
  applyAttempt(h, attempt(q, true, false, day(27)+1000), true);
  assert.equal(item().streak, 0);
  assert.equal(item().mastery, 0);
  assert.equal(item().needsWork, true);
  assert.equal(item().errors, 1);
  assert.deepEqual(h.fixed, {});
  assert.equal(item().dueAt, day(27));
  assert.equal(nextStep(4, h), "challenge");
});

test("proporcje 4/3/2/1, powrót do rz po spółgłosce oraz inne przykłady tej zasady", () => {
  const h = learningHistory([]);
  const random = seed(4);
  const start = adaptiveRound(h, {random, completed: 1}).entries.filter(e => e.question.topicId !== "z-dot-czy-rz");
  for (const [i, { question }] of start.entries()) applyAttempt(h, attempt(question, i >= 2, false, day(0)));
  for (let i = 0; i < 4; i++) applyAttempt(h, attempt(rz[0], false, false, day(0)));
  const { entries } = adaptiveRound(h, { random, now: day(4), completed: 3 });
  assert.equal(entries.filter(e => ["weak","transfer"].includes(e.kind)).length, 4);
  for (const [kind, n] of [["recall",3],["new",2],["easy",1]]) assert.equal(entries.filter(e => e.kind === kind).length,n);
  assert.ok(entries.some(e => taskKey(e.question) === taskKey(rz[0])));
  assert.ok(entries.some(e => e.question.rule === "rz-after" && e.question.word !== rz[0].word));
  assert.equal(entries.filter(e => e.kind === "recall" && h.items[taskKey(e.question)].dueAt <= day(4)).length,3);
});

test("opanowane słowa czekają, a po terminie wracają", () => {
  const h = learningHistory([]);
  for (const d of [0,1,4]) applyAttempt(h, attempt(rz[0], true, false, day(d)));
  const selected = d => adaptiveRound(h, { random: seed(7), now: day(d), completed: 3 }).entries
    .some(e => e.question.word === rz[0].word && e.kind === "recall");
  assert.equal(selected(5), false);
  assert.equal(selected(12), true);
});

test("stare zapisy · wyniki, odznaki i awans są przypisane do gracza", () => {
  const round = { topicId:"miks", playerName:"Ala", score:9, total:12, finishedAt:day(0), review:false };
  const old = [round,{ ...round, score:12 },{ ...round, playerName:"Ola" },{ ...round, profile:"moon" }];
  const own = playerHistory(old, " aLA ");
  assert.equal(own.length, 2);
  assert.equal(topicLevel(mixedTopic, own, "Ala").level, 2);
  assert.equal(topicLevel(mixedTopic, playerHistory(old, "Ola"), "Ola").level, 1);
  assert.deepEqual(achievements(own, learningHistory(own)), ["first","perfect"]);
  assert.deepEqual(learningHistory(own).items, {});
});

test("odznaki za zasadę i pięć różnych poprawek zostają po kolejnej pomyłce", () => {
  const history = learningHistory([]);
  for (const q of all.slice(0,5)) {
    applyAttempt(history, attempt(q, false, false, day(0)));
    applyAttempt(history, attempt(q, true, false, day(1)));
  }
  for (let i=0;i<5;i++) applyAttempt(history, attempt(rz[i % 3], true, false, day(i+2)));
  assert.equal(history.rules["rz-after"].mastery, 1);
  applyAttempt(history, attempt(rz[0], false, false, day(8)));
  assert.equal(history.rules["rz-after"].mastery, 0);
  assert.deepEqual(achievements([], history), ["rule","fixed"]);
});

for (const style of ["regularne błędy w rz", "niemal bezbłędnie", "często z pomocą", "wiele pomyłek"]) {
  test("60 rund · " + style, () => {
    const random = seed(45);
    const rounds = [];
    let advanced = 0, repeated = 0, rzCount = 0;
    for (let i=0;i<60;i++) {
      const now = day(Math.floor(i/2));
      const level = topicLevel(mixedTopic, rounds, "").level;
      const history = learningHistory(rounds);
      const { entries, step } = adaptiveRound(history, { random, now, level, completed:i });
      assert.equal(entries.length, 10);
      assert.equal(new Set(entries.map(e => e.question.word)).size, 10);
      if (i) assert.ok(new Set(entries.map(e => e.question.topicId)).size >= 4);
      if (i) assert.ok(new Set(entries.map(e => e.question.answer)).size >= 4);
      assert.equal(step === "challenge", i%5 === 4);
      assert.ok(entries.filter(e => e.question.challenging).length <= [0,0,4,8][level]);
      const practice = entries.map(({ question:q }, index) => {
        assert.ok((q.minimumLevel ?? 1) <= level);
        if (q.minimumLevel > 1) advanced++;
        if (history.items[taskKey(q)]) repeated++;
        if (q.rule === "rz-after") rzCount++;
        const correct = style.startsWith("regularne") ? q.rule !== "rz-after" :
          random() < (style.startsWith("wiele") ? .25 : .98);
        return attempt(q, correct, style.startsWith("często") && random() < .7, now + i * 1000 + index);
      });
      rounds.unshift({ practice, level, review:false, total:10, topicId:"miks", mode:"game", finishedAt:now,
        score:practice.filter(e => e.correct).length });
    }
    assert.ok(repeated > 150);
    assert.ok(achievements(rounds, learningHistory(rounds)).includes("ten"));
    if (style.startsWith("regularne")) assert.ok(rzCount > 40, String(rzCount));
    if (style.startsWith("niemal")) assert.ok(advanced > 25);
    if (style.startsWith("wiele")) assert.equal(advanced, 0);
  });
}

test("PHP przyjmuje pełne automatyczne miksy na trzech poziomach i ich powtórki", t => {
  const {emit} = sandbox(t);
  const history = learningHistory([]);
  for (const level of [1,2,3]) {
    const {entries} = adaptiveRound(history, {level, random:seed(14), completed:level*2-2});
    const base = { topic:"miks", mode:"game", level, review:false, length:10 };
    assert.equal(emit({...base, type:"start"}).status,204);
    for (const [index, {question:q}] of entries.entries()) {
      const event = {...base,type:"answer",index,task:taskKey(q),choice:q.options[0],hint:index===2,ms:1200};
      assert.equal(emit(event).status,204);
      if (index===2) assert.equal(emit({...event,review:true,index:0,length:1}).status,204);
      applyAttempt(history, attempt(q, event.choice===q.answer, event.hint, day(level)));
    }
  }
});

test("dziennik · aktualizacja starego wyniku, przerwana gra, powtórny zapis i przejęcie przez profil", async t => {
  const { useStorageAdapter } = await import("../src/public/quiz/storage.js");
  const { readLearning, storePlayerRound, readCoinBalance, updateLocalPlayerName, readCompletedRounds } =
    await import("../src/public/quiz/player-progress.js");
  const old = JSON.stringify({ topicId:"miks", playerName:"Ala", total:12, score:10,
    level:2, review:false, finishedAt:day(0) });
  const values = new Map([["ortografia-runda-v1:old", old]]);
  useStorageAdapter({ keys: () => [...values.keys()], getItem: key => values.get(key),
    setItem: (key,value) => values.set(key,value), removeItem: key => values.delete(key) });
  t.after(() => useStorageAdapter(null));
  const result = { topicId:"miks", level:1, playerName:"", anonymous:true, mode:"game", score:1,
    total:12, finishedAt:null, review:false, practice:[attempt(rz[1],true,false,day(1))] };
  storePlayerRound("ongoing", result);
  storePlayerRound("ongoing", result);
  assert.equal(readLearning("", "").items[taskKey(rz[1])].attempts, 1);
  assert.equal(readCoinBalance(), 11);
  assert.equal(readCompletedRounds().length, 1);
  const completed = { ...result, finishedAt:day(2), earned:["first"], score:2,
    practice:[...result.practice, attempt(rz[0],true,true,day(2))] };
  storePlayerRound("ongoing", completed);
  storePlayerRound("ongoing", result);
  updateLocalPlayerName("Ola", "");
  assert.equal(readCoinBalance(), 12);
  assert.equal(readCompletedRounds().length, 2);
  assert.deepEqual(readLearning("", "").items, {});
  assert.deepEqual(readLearning("Ala", "").items, {});
  values.set("ortolama-learning-v1:ola", "{");
  assert.equal(readLearning("OLA", "").rules["rz-after"].attempts, 2);
  assert.equal(readLearning("Ola", "").items[taskKey(rz[0])].hints, 1);
  assert.equal(topicLevel(mixedTopic, readCompletedRounds(), "Ala").level, 2);
  assert.equal(values.get("ortografia-runda-v1:old"),old);
});

test("Awans wymaga 8/10 lub historycznego 9/12, bez przeliczania zapisów", () => {
  const result = (score, total) => ({ topicId: mixedTopic.id, playerName: "Ala", finishedAt: 123, score, total });
  const rounds = [result(8, 12), result(7, 10), result(9, 12)];
  const current = topicLevel(mixedTopic, rounds, "Ala");
  assert.equal(current.requiredScore, 8);
  assert.equal(current.remaining, 1);
  assert.equal(topicLevel(mixedTopic, [...rounds, result(8, 10)], "Ala").level, 2);
  assert.deepEqual(rounds[2], result(9, 12));
});
