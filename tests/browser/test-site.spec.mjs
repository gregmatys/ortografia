import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { preview } from '../../scripts/preview.mjs';

test('TEST · cała runda bez wysyłania wyników i bez kont rodzica', async ({ browser }) => {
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
    await expect(page.locator('#start-auto')).toBeVisible();
    await page.locator('#sound-effects').press('Space');
    await page.locator('#start-auto').tap();
    for (let n=0; n<10; n++) {
      await page.locator('#answer-grid [data-answer]').first().evaluate(button => button.click());
      await page.locator('#feedback-next').evaluate(button => button.click());
    }
    await expect(page.locator('#result-screen')).toBeVisible();
    await page.locator('#result-home').tap();
    await expect(page.locator('#my-progress-button')).toBeVisible();
    expect(problems).toEqual([]);
  } finally {
    await context.close();
    server.close();
    rmSync(dir,{recursive:true,force:true});
  }
});
