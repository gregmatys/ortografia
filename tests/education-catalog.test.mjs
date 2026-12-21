import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { idZadania } from "../pomiar.js";
import { mixedTopic, topics } from "../src/public/quiz/quiz-topics.js";
import { lessons, targets, words, rules, unlocked } from "../src/public/quiz/education/catalog.js";
import { stories } from "../src/public/quiz/education/stories.js";

test("Luki, ID, dwuznaki, skróty, kontekst i media pilota", () => {
  const keys = new Set(), referenced = new Set();
  for (const [id, t] of targets) {
    const q = t.question, w = words.get(t.wordId);
    assert.equal(id, idZadania(q));
    assert.equal(q.word, w.word);
    assert.equal(q.word, q.before + q.answer + q.after);
    assert.equal(t.start, q.before.length);
    assert.equal(q.word.slice(t.start, t.start + t.length), q.answer);
    assert.ok(t.length > 0 && t.start >= 0 && t.length + t.start <= q.word.length);
    assert.ok(!keys.has(id));
    keys.add(id);
    referenced.add(w.id);
    assert.deepEqual(q.options, topics.find(topic => topic.id === t.topicId).options);
    assert.ok([2, 3].includes(new Set(q.options).size));
    assert.equal(new Set(q.shortcuts).size, q.options.length);
    assert.ok(q.options.includes(q.answer));
    assert.ok(!q.context.toLowerCase().split(/[^\p{L}]/u).includes(q.word));
    if (q.word === "morze") assert.match(q.context, /woda/);
    if (q.answer === "ch" || q.answer === "rz") assert.equal(t.length, 2);
    const other = q.before + q.options.find(v => v !== q.answer) + q.after;
    if (mixedTopic.questions.some(k => k.word === other) || other === "może") assert.ok(q.context);
    if (t.ruleId) assert.equal(rules[t.ruleId].topicId, t.topicId);
    if (t.helper) assert.equal(t.helper.answer, { "o-o": "o", "ch-sz": "sz", "rz-r": "r", owka: "u" }[t.ruleId]);
    assert.ok(w.difficulty >= 1 && w.difficulty <= 3);
    if (["dworzec", "wsuwka", "zasuwka"].includes(w.word)) {
      assert.ok(q.context && q.textOnly && !w.illustration && !w.audio);
    } else {
      assert.equal(readFileSync(new URL("../src/public/quiz/" + w.illustration, import.meta.url)).toString("ascii", 8, 12), "WEBP");
      assert.ok(readFileSync(new URL(w.audio)).length > 500);
    }
  }
  assert.equal(keys.size, 91);
  assert.equal(referenced.size, words.size);
  assert.equal(words.size, 87);
  assert.equal([...targets.values()].filter(t => t.question.word === "orzech").length, 2);
  assert.equal([...targets.values()].find(t => t.question.word === "góra").strategy, "remember");
});

test("Zależności, kontrasty, ręcznie przypisane reguły i wszystkie trzy wyjątki", () => {
  const done = [], introduced = new Set(), pool = new Set();
  assert.equal(lessons.length, 25);
  for (const l of lessons) {
    assert.ok(!done.includes(l.id) && unlocked(l, done));
    if (done.length) assert.ok(!unlocked(l, done.slice(0, -1)));
    if (l.intro) {
      const clip = readFileSync(new URL(l.introAudio));
      assert.ok(clip.includes(l.intro.replaceAll("\u00a0", " ")), l.id);
      assert.ok(clip.includes("Magdalena (ElevenLabs)"), l.id);
    } else assert.equal(l.introAudio, null);
    if (l.type === "rule") {
      const r = rules[l.ruleId];
      assert.ok(r.requires.every(id => introduced.has(id)));
      assert.ok(l.intro && l.examples.length && l.transfer && !pool.has(l.transfer));
      assert.ok(l.pool.includes(l.transfer) && !l.examples.includes(l.transfer));
      assert.equal(r.norm, "2026-01-01");
      assert.equal(r.status, "teacher-review");
      for (const name of r.contrasts) assert.ok(l.pool.some(id => targets.get(id).question.word === name &&
        targets.get(id).question.answer !== targets.get(l.examples[0]).question.answer));
      introduced.add(r.id);
    }
    for (const id of l.examples) assert.ok(l.pool.includes(id));
    assert.equal(l.pool.length, new Set(l.pool).size);
    for (const id of l.pool) {
      const t = targets.get(id);
      assert.ok(l.categories.includes(t.topicId));
      if (t.ruleId) assert.ok(introduced.has(t.ruleId));
      if (t.strategy === "exception") assert.ok(done.includes("suffix") && rules.owka.exceptions.includes(t.question.word));
      if (["mix", "review"].includes(l.type)) assert.ok(pool.has(id));
      pool.add(id);
    }
    done.push(l.id);
  }
  assert.deepEqual(pool, new Set(targets.keys()));
  assert.deepEqual(introduced, new Set(Object.keys(rules)));
  assert.equal(unlocked(lessons[15], done.filter(id => id !== "suffix")), false);
  assert.deepEqual(rules.owka.exceptions, ["zasuwka", "skuwka", "wsuwka"]);
});

test("Nagrania całych historyjek i każdego zdania odpowiadają katalogowi", () => {
  for (const story of stories) {
    const clips = [{ text: story.sentences.map(line => line.text).join(" "), audio: story.audio }, ...story.sentences];
    for (const { text, audio } of clips) {
      const clip = readFileSync(new URL(audio));
      assert.ok(clip.includes(text.replaceAll("\u00a0", " ")), audio);
      assert.ok(clip.includes("Paweł (ElevenLabs)"), audio);
    }
  }
});
