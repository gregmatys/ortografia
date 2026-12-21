import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { preview } from '../../scripts/preview.mjs';

test('TEST · runda i wprowadzenie offline bez wysyłania wyników i bez kont rodzica', async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'ortolama-web-test-'));
  const server = preview(dir + sep);
  const context = await browser.newContext({hasTouch:true, viewport:{width:375,height:812}});
  const page = await context.newPage();
  const problems = [];
  try {
    execFileSync(process.execPath,['build.mjs'], {
      env: {...process.env, ORTOLAMA_TARGET:'test', OUTPUT:dir}
    });
    const csp = readFileSync(join(dir,'.htaccess'),'utf8').match(/Content-Security-Policy "([^"]+)"/)[1];
    server.prependListener('request', (req,res) => {
      res.setHeader('Content-Security-Policy', csp);
      if (req.method !== 'GET' || /pomiar|\/family\/|\/api\/|\/admin\//.test(req.url)) problems.push(req.url);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const host = 'http://127.0.0.1:' + server.address().port;
    page.on('pageerror', e => problems.push(e.message));
    page.on('request', r => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== host) problems.push(r.url());
    });
    await page.goto(host);
    await expect(page.locator('.brand small')).toHaveText('TEST');
    await expect(page.locator('#parent-area')).toHaveCount(0);
    await expect(page.locator('[name=nickname]')).toBeVisible();
    await page.locator('#sound-effects').press('Space');
    await page.locator('[data-action=skip-name]').tap();
    await page.locator('[data-action=skip-grade]').tap();
    await page.locator('#quiz-back').tap();
    await expect(page.locator('.grade-question')).toBeHidden();
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, {timeout: 35000});
    await context.setOffline(true);
    await page.reload();
    await page.locator('#start-auto').tap();
    for (let n=0; n<10; n++) {
      await page.evaluate(async () => {
        const {targets} = await import('/quiz/education/catalog.js');
        const {active} = JSON.parse(localStorage.getItem('ortolama-education-v1'));
        const q = targets.get(active.slots[active.attempts.length].targetId).question;
        document.querySelector('#answer-grid [data-answer="' + q.answer + '"]').click();
      });
      await page.locator('#feedback-next').evaluate(button => button.click());
    }
    await expect(page.locator('#result-screen')).toBeVisible();
    await page.locator('#result-home').tap();
    await expect(page.locator('#my-progress-button')).toBeVisible();
    await page.locator('#start-auto').tap();
    await expect(page.locator('#lesson-intro')).toBeVisible();
    const replay = page.locator('.lesson-intro-replay');
    await expect(replay).toBeVisible();
    await expect(page.locator('#word-audio')).not.toHaveAttribute('src', /intro-audio/);
    await replay.tap();
    await expect(page.locator('#word-audio')).toHaveAttribute('src', /intro-audio\/o-swap\.mp3$/);
    await expect.poll(() => page.locator('#word-audio').evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    await page.locator('.lesson-examples button').first().tap();
    await expect(page.locator('#word-audio')).not.toHaveAttribute('src', /intro-audio/);
    await expect.poll(() => page.locator('#word-audio').evaluate(a => a.readyState)).toBeGreaterThanOrEqual(2);
    expect(problems).toEqual([]);
  } finally {
    await context.close();
    server.close();
    rmSync(dir,{recursive:true,force:true});
  }
});
