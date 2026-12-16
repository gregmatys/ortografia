import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { topics, listeningPairs } from '../../src/public/quiz/quiz-topics.js';
import { wordRecordingUrl, pairRecordingUrl, explanationRecordingUrl } from '../../src/public/quiz/word-recordings.js';
import { wordAssetSlug } from '../../src/public/quiz/quiz-rules.js';
test('wszystkie słowa, ilustracje i obie kolejności par są w pakiecie offline', () => {
  const missing = [];
  function check(url) { if (!url || !existsSync(fileURLToPath(url))) missing.push(url); }
  for (const topic of topics) for (const q of topic.questions) {
    check(wordRecordingUrl(q.word));
    const explanation = explanationRecordingUrl(q);
    if (explanation) check(explanation);
    const path = new URL('../../src/public/quiz/illustrations/'+wordAssetSlug(q.word)+'.webp', import.meta.url);
    check(path);
  }
  for (const q of listeningPairs.questions) {
    check(pairRecordingUrl(...q.options)); check(pairRecordingUrl(...[...q.options].reverse()));
  }
  assert.deepEqual(missing, []);
});
test('WWW nie zawiera natywnych plików, a iOS nie zawiera serwera i pomiarów', () => {
  for (const name of ['ios', 'node_modules', 'mobile', 'src', 'scripts', 'capacitor.config.json']) assert.ok(!existsSync('dist/'+name));
  for (const name of ['api', 'admin', 'family', 'rodzic.html', 'quiz/pomiar.js']) assert.ok(!existsSync('dist-ios/'+name));
  assert.deepEqual(JSON.parse(readFileSync('dist/build-info.json')),JSON.parse(readFileSync('dist-ios/build-info.json')));
  assert.ok(readFileSync('dist/index.html','utf8').includes('app.js?v='));
  assert.ok(!readFileSync('dist/index.html','utf8').includes('ios.css'));
  assert.ok(readFileSync('dist-ios/index.html','utf8').includes("connect-src 'none'"));
  assert.ok(readdirSync('dist-ios/quiz').some(name=>/^app-.*\.js$/.test(name)));
});
