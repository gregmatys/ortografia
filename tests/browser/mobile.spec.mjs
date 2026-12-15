import { test, expect } from '@playwright/test';
import { nativeHarness, localRoutes } from './harness.mjs';
import { topics } from '../../src/public/quiz/quiz-topics.js';
const bank = topics.flatMap(t=>t.questions);
async function answer(page, correct = true) {
  const text = await page.locator('#word-before').textContent();
  const after = await page.locator('#word-after').textContent();
  const options = await page.locator("#answer-grid button").evaluateAll(buttons=>buttons.map(b=>b.dataset.answer));
  const question = bank.find(q=>q.before === text && q.after === after && q.options.every(o=>options.includes(o)));
  if (!question) throw Error('Nieznane pytanie: '+text+'_'+after);
  const choice = correct ? question.answer : question.options.find(a=>a !== question.answer);
  await page.locator('#answer-grid button').filter({ hasText: new RegExp('^'+choice+'$') }).tap();
  await expect(page.locator('#feedback')).toBeVisible();
}
async function next(page) { await page.locator('#feedback-next').evaluate(button=>button.click()); }

test('offline: pełna runda, automatyczny zapis, restart, aktualizacja, haptyka i linki', async ({ browser }) => {
  const h = await nativeHarness(browser); const { page } = h;
  await expect(page.locator('[data-topic]')).toHaveCount(12);
  await page.locator('#sound-effects').tap();
  await expect(page.locator('#sound-effects')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  for (let i=0;i<12;i++) { await answer(page, i!==2); await next(page); }
  await expect(page.locator('#result-screen')).toBeVisible();
  await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
  await expect(page.locator('#player-form')).toBeHidden();
  await page.locator('#my-progress-button').tap();
  await expect(page.locator('#my-progress-rounds li')).toHaveCount(1);
  const coins = await page.locator('#coin-count').textContent();
  expect(h.calls.filter(c=>c.plugin==='Haptics')).toHaveLength(12);
  await page.locator('#ios-haptics').tap();
  await expect.poll(()=>h.preferences.get('ortolama-haptics')).toBe('off');
  await page.reload();
  await page.locator('#ios-boot').waitFor({state:'hidden'});
  await expect(page.locator('#coin-count')).toHaveText(coins);
  await expect(page.locator('#ios-haptics')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  await answer(page);
  expect(h.calls.filter(c=>c.plugin==='Haptics')).toHaveLength(12);
  await page.locator('#quiz-back').tap();
  await page.getByRole('link', {name:/Nagrania Pawła/}).tap();
  await expect.poll(()=>h.calls.filter(c=>c.method==='openExternal').length).toBe(1);
  expect(page.url()).toBe('https://ortolama.test/');
  expect(h.errors).toEqual([]); expect(h.external).toEqual([]); expect(h.missing).toEqual([]);
  await h.context.close();
  // Nowy WebView bez pamięci przeglądarki; pozostaje wyłącznie magazyn natywny.
  const updated = await nativeHarness(browser, { preferences:h.preferences });
  await expect(updated.page.locator('#coin-count')).toHaveText(String(Number(coins)+1));
  await updated.page.locator('#my-progress-button').tap();
  await expect(updated.page.locator('#my-progress-rounds li')).toHaveCount(1);
  await updated.context.close();
});

test('uśpienie zatrzymuje czas, a zimny start odtwarza rundę', async ({ browser }) => {
  const h = await nativeHarness(browser); const { page } = h;
  await page.locator('#sound-effects').tap();
  await expect(page.locator('#sound-effects')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  await page.locator('input[value="timed"]').locator('..').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  await page.waitForTimeout(1100);
  await page.evaluate(()=>window.__appState({isActive:false}));
  const time = await page.locator('#round-timer').textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator('#round-timer')).toHaveText(time);
  await expect(page.locator('#ios-resume')).toBeVisible();
  await page.locator('#ios-resume-button').tap();
  await answer(page); await next(page);
  await expect.poll(()=>JSON.parse(h.preferences.get('ortolama-active-round-v1')||'null')?.round.currentIndex).toBe(1);
  await page.reload(); await page.locator('#ios-boot').waitFor({state:'hidden'});
  await expect(page.locator('#ios-resume')).toBeVisible();
  await page.locator('#ios-resume-button').tap();
  await expect(page.locator('#quiz-screen')).toBeVisible();
  await expect(page.locator('#quiz-progress')).toHaveAttribute('value','1');
  for (let i=1;i<12;i++) { await answer(page); await next(page); }
  await expect(page.locator('#result-screen')).toBeVisible();
  await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
  expect(h.errors).toEqual([]); expect(h.external).toEqual([]); expect(h.missing).toEqual([]);
  await h.context.close();
});

for (const [name, width, height] of [['iphone-se',320,568],['iphone-island',393,852],['iphone-landscape',852,393],['ipad',768,1024],['ipad-landscape',1024,768]]) {
  test(`układ ${name}, animacje maskotki i lokalny dźwięk`, async ({ browser }, testInfo) => {
    const h = await nativeHarness(browser,{viewport:{width,height}}); const {page}=h;
    await expect(page.locator('.kropka').first()).toBeVisible();
    await expect(page.locator('[data-topic]')).toHaveCount(12);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.waitForTimeout(900);
    await page.screenshot({path:testInfo.outputPath(name+'-start.png'),fullPage:true});
    await page.locator('#choose-topic').tap();
    await page.waitForTimeout(800);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(name+'-topics.png'),fullPage:true});
    await page.locator('[data-topic="o-czy-u"]').tap();
    await page.locator('#speak-button').tap();
    await expect.poll(()=>page.locator('#word-audio').evaluate(a=>a.readyState)).toBeGreaterThanOrEqual(2);
    await expect.poll(()=>page.locator('#word-audio').evaluate(a=>a.currentTime)).toBeGreaterThan(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(name+'-quiz.png'),fullPage:true});
    await answer(page, false);
    await expect(page.locator('#feedback-face')).toBeVisible();
    await expect(page.locator('#feedback-next')).toBeVisible();
    expect(h.errors).toEqual([]); expect(h.external).toEqual([]); expect(h.missing).toEqual([]);
    await h.context.close();
  });
}

test('WWW zachowuje wygląd, formularz, grę i lokalne wyniki', async ({ browser }) => {
  const context = await browser.newContext({viewport:{width:393,height:852},hasTouch:true});
  const external=[],missing=[],errors=[]; await localRoutes(context,'dist',external,missing);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://ortolama.test/');
  await expect(page.locator('[data-topic]')).toHaveCount(12);
  await expect(page.locator('#ios-haptics')).toHaveCount(0);
  await page.locator('#sound-effects').tap();
  await page.locator('#choose-topic').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  for(let i=0;i<12;i++){await answer(page);await next(page);}
  await expect(page.locator('#player-form')).toBeVisible();
  await page.locator('#player-name').fill('Test'); await page.locator('#save-player-button').tap();
  await page.locator('#my-progress-button').tap();
  await expect(page.locator('#my-progress-rounds li')).toHaveCount(1);
  expect(errors).toEqual([]);expect(external).toEqual([]);expect(missing).toEqual([]);
  await context.close();
});

test('nauka, miks i pary: lokalne zasoby, pełne rundy i powtórka błędów', async ({ browser }) => {
  const h = await nativeHarness(browser); const {page}=h;
  await page.locator('#sound-effects').tap();
  await expect(page.locator('#sound-effects')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  for (const [mode, topic] of [['learn','o-czy-u'],['game','miks'],['game','pary']]) {
    await page.locator(`input[value="${mode}"]`).locator('..').tap();
    await page.locator(`[data-topic="${topic}"]`).tap();
    const total = Number(await page.locator('#quiz-progress').getAttribute('max'));
    for (let i=0;i<total;i++) {
      await expect.poll(()=>JSON.parse(h.preferences.get('ortolama-active-round-v1')||'null')?.round.currentIndex).toBe(i);
      const round = JSON.parse(h.preferences.get('ortolama-active-round-v1')).round;
      const q = round.questions[i];
      const choice = i===0 ? q.options.find(a=>a !== q.answer) : q.answer;
      await page.locator(q.pair?'#pair-choices button':'#answer-grid button').evaluateAll((buttons,choice)=>buttons.find(b=>b.dataset.answer===choice).click(),choice);
      await next(page);
    }
    await expect(page.locator('#result-screen')).toBeVisible();
    await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
    await page.locator('#retry-mistakes-button').tap();
    await expect(page.locator('#quiz-screen')).toBeVisible();
    await page.locator('#quiz-back').tap();
  }
  expect(h.errors).toEqual([]);expect(h.external).toEqual([]);expect(h.missing).toEqual([]);
  await h.context.close();
});
