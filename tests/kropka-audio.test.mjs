import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mixedTopic, listeningPairs } from '../dist/quiz/quiz-topics.js';
import { explanationFor } from '../dist/quiz/round-summary.js';
import { explanationRecordingUrl, summaryRecordingUrl } from '../dist/quiz/word-recordings.js';

test('każda zasada i każdy przykład mają nagranie zgodne z tekstem Kropki', () => {
  for (const question of [...mixedTopic.questions, ...listeningPairs.questions]) {
    const { hint, rule } = explanationFor(question);
    const url = rule ? summaryRecordingUrl(rule, 'rule') : explanationRecordingUrl(question);
    const context = [question.topicId, question.word, question.answer].join(' / ');
    assert.ok(hint && url, context);

    // Przy kilku lukach w tym samym słowie tytuł MP3 rozróżnia omawiane litery.
    const clip = readFileSync(new URL(url));
    assert.ok(clip.includes('Magdalena (ElevenLabs)'), context);
    assert.ok(clip.includes(hint), context);
  }
});
