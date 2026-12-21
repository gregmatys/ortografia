import { test, expect } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { nativeHarness, localRoutes, namePlayer, activeRoundKey } from './harness.mjs';
import { topics } from '../../src/public/quiz/quiz-topics.js';
import { latestParentMail, sandbox } from '../cgi.mjs';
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

async function expectCenteredRound(page) {
  const { top, bottom } = await page.locator('#quiz-screen').evaluate(el => {
    const rect = el.getBoundingClientRect();
    return { top: rect.top, bottom: innerHeight - rect.bottom };
  });
  expect(top).toBeGreaterThan(0);
  expect(Math.abs(top - bottom)).toBeLessThan(1);
}

test('offline: pełna runda, automatyczny zapis, restart, aktualizacja, haptyka i linki', async ({ browser }) => {
  const h = await nativeHarness(browser); const { page } = h;
  await namePlayer(page);
  await expect(page.locator('[data-topic]')).toHaveCount(12);
  await page.locator('#sound-effects').tap();
  await expect(page.locator('#sound-effects')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  await expect(page.locator('#quiz-back')).toHaveAccessibleName('Zamknij rundę i wróć do tematów');
  for (let i=0;i<10;i++) { await answer(page, i!==2); await next(page); }
  await expect(page.locator('#result-screen')).toBeVisible();
  await expect(page.locator('#summary-audio')).not.toHaveAttribute('src');
  await expect(page.locator('.reward-coin')).toHaveCount(5);
  await expect(page.locator('.reward-coin')).toHaveCount(0);
  await expect(page.locator('.book-header')).toBeVisible();
  await expect(page.locator('.book-footer')).toBeVisible();
  await expect(page.locator('#coin-count')).toHaveText('9');
  await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
  await expect(page.locator('#player-form')).toBeHidden();
  await page.locator('#my-progress-button').tap();
  await expect(page.locator('#my-progress-rounds li')).toHaveCount(1);
  const coins = await page.locator('#coin-count').textContent();
  const impacts = () => h.calls.filter(c=>c.plugin==='Haptics' && c.method==='impact').map(c=>c.args.style);
  expect(impacts()).toEqual(Array(10).fill('LIGHT'));
  await expect(page.locator('#ios-haptics')).toHaveCount(0);
  await expect(page.locator('.book-footer')).not.toContainText('Wibracje');
  // Starszy zapis z wyłączonymi wibracjami nie może blokować impulsów po aktualizacji.
  h.preferences.set('ortolama-haptics', 'off');
  await page.reload();
  await page.locator('#ios-boot').waitFor({state:'hidden'});
  await expect(page.locator('#coin-count')).toHaveText(coins);
  await expect(page.locator('#ios-haptics')).toHaveCount(0);
  await page.locator('#choose-topic').tap();
  await page.locator('[data-topic="o-czy-u"]').tap();
  await answer(page);
  await expect(page.locator('.coin-flight')).toHaveCount(0);
  expect(impacts()).toEqual(Array(11).fill('LIGHT'));
  await page.locator('#quiz-back').tap();
  await expect(page.locator('.book-header')).toBeVisible();
  await expect(page.locator('.book-footer')).toBeVisible();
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

test('Kropka sama komentuje wynik po ostatniej odpowiedzi i milknie po wyjściu', async ({ browser }) => {
  const h = await nativeHarness(browser);
  const { page, preferences } = h;
  try {
    await namePlayer(page);
    await expect(page.locator('#sound-effects')).toBeChecked();
    await page.locator('#start-auto').tap();
    const active = activeRoundKey(preferences);
    await expect.poll(() => preferences.has(active)).toBe(true);
    const { questions } = JSON.parse(preferences.get(active)).round;
    for (const q of questions.slice(0, -1)) {
      await page.locator(`#answer-grid [data-answer="${q.answer}"]`).evaluate(button => button.click());
      await next(page);
    }
    await page.locator(`#answer-grid [data-answer="${questions.at(-1).answer}"]`).tap();
    await expect(page.locator('#result-screen')).toBeVisible();
    const voice = page.locator('#summary-audio');
    await expect(voice).toHaveAttribute('src', /summary-audio\/perfect-\d+\.mp3$/);
    await expect.poll(() => voice.evaluate(a => !a.paused && !a.muted && a.currentTime > 0)).toBe(true);
    const face = page.locator('#kropka-result .kropka-motion');
    await expect(face).toHaveAttribute('data-mouth', /^[1-4]$/);
    await expect(face).toHaveCSS('animation-name', 'kropka-cheer', {pseudo:'before'});
    await expect(face).toHaveCSS('animation-name', 'none', {pseudo:'after'});
    const first = await face.getAttribute('data-mouth');
    await expect.poll(async () => {
      const current = await face.getAttribute('data-mouth');
      return current !== null && current !== first;
    }, { intervals: [40, 80] }).toBe(true);
    await page.locator('#result-home').tap();
    await expect(voice).toHaveJSProperty('paused', true);
    await expect(face).not.toHaveAttribute('data-mouth');
    expect(h.errors).toEqual([]);
    expect(h.missing).toEqual([]);
  } finally { await h.context.close(); }
});

test('uśpienie zatrzymuje czas, powrót i zimny start odtwarzają rundę bez dodatkowego ekranu', async ({ browser }) => {
  const h = await nativeHarness(browser); const { page } = h;
  await namePlayer(page);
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
  await page.evaluate(()=>window.__appState({isActive:true}));
  await expect(page.locator('#ios-resume')).toHaveCount(0);
  await expect(page.locator('#round-timer')).not.toHaveText(time);
  await answer(page); await next(page);
  await expect.poll(()=>JSON.parse(h.preferences.get(activeRoundKey(h.preferences))||'null')?.round.currentIndex).toBe(1);
  await page.reload(); await page.locator('#ios-boot').waitFor({state:'hidden'});
  await expect(page.locator('#ios-resume')).toHaveCount(0);
  await expect(page.locator('#quiz-screen')).toBeVisible();
  await expect(page.locator('#quiz-progress')).toHaveAttribute('value','1');
  for (let i=1;i<10;i++) { await answer(page); await next(page); }
  await expect(page.locator('#result-screen')).toBeVisible();
  await expect(page.locator('#round-coins')).toBeHidden();
  await expect(page.locator('.reward-coin')).toHaveCount(0);
  await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
  expect(h.errors).toEqual([]); expect(h.external).toEqual([]); expect(h.missing).toEqual([]);
  await h.context.close();
});

test('powrót z prywatności i z tła nie blokuje pytania ani nie pomija odpowiedzi', async ({ browser }) => {
  const h = await nativeHarness(browser, { context: { reducedMotion: 'reduce' } });
  const { page } = h;
  try {
    await namePlayer(page);
    await page.locator('#ios-privacy-open').tap();
    await page.locator('#ios-privacy-close').tap();
    await page.locator('#start-auto').tap();
    await expect(page.locator('#quiz-topic')).toBeHidden();
    await page.locator('#kropka-tip').tap();
    const hint = await page.locator('#kropka-text').innerText();
    const background = () => page.evaluate(() => window.__appState({isActive:false}));
    const foreground = () => page.evaluate(() => window.__appState({isActive:true}));
    await background();
    await foreground();
    await expect(page.locator('#kropka-text')).toHaveText(hint);
    await expect(page.locator('#kropka-text')).toBeVisible();
    await page.locator('#answer-grid button').first().tap();
    await expect(page.locator('#feedback')).toBeVisible();
    await background();
    await foreground();
    await foreground();
    await expect(page.locator('#feedback')).toBeHidden();
    await expect(page.locator('#quiz-progress')).toHaveAttribute('value', '1');
    await expect(page.locator('#answer-grid button').first()).toBeEnabled();
    expect(h.errors).toEqual([]);
  } finally { await h.context.close(); }
});

for (const [name, width, height] of [['iphone-se',320,568],['iphone-island',393,852],['iphone-landscape',852,393],['ipad',768,1024],['ipad-landscape',1024,768]]) {
  test(`układ ${name}, animacje maskotki i lokalny dźwięk`, async ({ browser }, testInfo) => {
    const h = await nativeHarness(browser,{viewport:{width,height}}); const {page}=h;
    await expect.poll(() => h.calls.filter(c=>c.method==='finishLaunch').length).toBe(1);
    await expect(page.locator('#profile-intro')).toContainText('Jak masz na imię?');
    await expect(page.locator('#new-profile-name')).toBeInViewport();
    await expect(page.locator('#new-profile button[type=submit]')).toBeInViewport();
    await expect(page.locator('.first-player .page-shell')).toHaveCSS('background-image', /valley\.jpg/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('#players-screen').evaluate(el => Promise.all(el.getAnimations({ subtree: true })
      .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished)));
    await page.screenshot({path:testInfo.outputPath(name+'-welcome.png'),fullPage:true});
    await namePlayer(page);
    await expect(page.locator('.kropka').first()).toBeVisible();
    await expect(page.locator('[data-topic]')).toHaveCount(12);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.waitForTimeout(900);
    await expect(page.locator('#start-title')).toContainText('Miło Cię poznać!');
    const lines = await page.locator('#start-title .kropka-bubble').evaluate(el => {
      const greeting = document.createRange();
      greeting.setStart(el.firstChild, 0);
      greeting.setEnd(el.firstChild, 'Miło Cię poznać!'.length);
      return greeting.getClientRects().length;
    });
    expect(lines).toBe(1);
    await page.screenshot({path:testInfo.outputPath(name+'-start.png'),fullPage:true});
    await page.locator('#choose-topic').tap();
    await page.waitForTimeout(800);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(name+'-topics.png'),fullPage:true});
    await page.locator('[data-topic="o-czy-u"]').tap();
    await expect(page.locator('.book-header')).toBeHidden();
    await expect(page.locator('.book-footer')).toBeHidden();
    await expect(page.locator('#quiz-back')).toBeInViewport();
    await expect(page.locator('#quiz-progress')).toBeVisible();
    await page.locator('#speak-button').tap();
    await expect.poll(()=>page.locator('#word-audio').evaluate(a=>a.readyState)).toBeGreaterThanOrEqual(2);
    await expect.poll(()=>page.locator('#word-audio').evaluate(a=>a.currentTime)).toBeGreaterThan(0);
    await page.locator('#quiz-screen').evaluate(el => Promise.all(el.getAnimations({ subtree: true })
      .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished)));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(name+'-quiz.png'),fullPage:true});
    if (name.startsWith('ipad')) await expectCenteredRound(page);
    const answers = page.locator('#answer-grid');
    const face = page.locator('#kropka-tip .kropka');
    const before = await face.boundingBox();
    const keys = await answers.boundingBox();
    if (name.startsWith('iphone')) {
      const spaceBelow = height - keys.y - keys.height;
      expect(spaceBelow).toBeGreaterThanOrEqual(10);
      expect(spaceBelow).toBeLessThan(30);
    }
    await expect(page.locator('#kropka-text')).toBeHidden();
    await page.locator('#kropka-tip').tap();
    await expect(page.locator('#kropka-text')).toBeVisible();
    expect(await face.boundingBox()).toEqual(before);
    expect(await answers.boundingBox()).toEqual(keys);
    if (name.startsWith('ipad')) await expectCenteredRound(page);
    await answer(page, false);
    await expect(page.locator('#feedback-face')).toBeVisible();
    await expect(page.locator('#feedback-next')).toBeVisible();
    if (name.startsWith('ipad')) await expectCenteredRound(page);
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
  await expect(page.locator('.book-header')).toBeVisible();
  await expect(page.locator('.book-footer')).toBeVisible();
  for(let i=0;i<10;i++){await answer(page);await next(page);}
  await expect(page.locator('#player-form')).toBeHidden();
  await expect(page.locator('#result-screen .result-actions > *')).toHaveText(['Dalej']);
  await page.locator('#result-home').tap();
  await expect(page.locator('#home-path [aria-current=step] .path-number')).toHaveText('2');
  await expect(page.locator('#start-auto')).toHaveText('Graj dalej');
  await expect(page.locator('#choose-topic')).toBeVisible();
  await page.locator('#my-progress-button').tap();
  await page.locator('#edit-player-button').tap();
  await expect(page.locator('#player-form')).toBeVisible();
  await page.locator('#player-name').fill('Test'); await page.locator('#save-player-button').tap();
  await expect(page.locator('#my-progress-name')).toHaveText('Test');
  await expect(page.locator('#my-progress-rounds li')).toHaveCount(1);
  expect(errors).toEqual([]);expect(external).toEqual([]);expect(missing).toEqual([]);
  await context.close();
});

test('WWW: rodzic potwierdza logowanie na telefonie i widzi rundę z innej przeglądarki', async ({ browser }) => {
  const cleanups = [];
  const server = sandbox({ after(callback) { cleanups.push(callback); } });
  const contexts = [];
  let pairingResponseGate;
  async function client(phone = true) {
    const viewport = phone ? { width: 393, height: 852 } : { width: 1280, height: 800 };
    const context = await browser.newContext({ viewport, hasTouch: phone });
    contexts.push(context);
    await localRoutes(context, 'dist', [], []);
    await context.route('**/api/*.php*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      const cookies = await context.cookies(url.href);
      const data = request.method() === 'POST' ? request.postDataJSON() : undefined;
      const response = server.cgi(url.pathname + url.search, data, {
        HTTP_COOKIE: cookies.map(({ name, value }) => `${name}=${value}`).join('; '),
      });
      if (url.searchParams.get('akcja') === 'zglos-polaczenie' && pairingResponseGate) {
        await pairingResponseGate;
      }
      const output = {};
      const contentType = response.headers.match(/^Content-Type: (.+)$/mi)?.[1].trim();
      if (contentType) output['Content-Type'] = contentType;
      // WebKit nie stosuje Set-Cookie z odpowiedzi podstawionej przez route.fulfill.
      for (const [,name,value,path] of response.headers.matchAll(/^Set-Cookie: ([^=]+)=([^;]*);[^\r\n]*\bpath=([^;\r\n]+)/gmi)) {
        if (value && value !== 'deleted') await context.addCookies([{ name, value, domain:url.hostname, path,
          secure:true, httpOnly:true, sameSite:'Strict' }]);
        else await context.clearCookies({ name });
      }
      await route.fulfill({ status: response.status, headers: output, body: response.body });
    });
    return context.newPage();
  }
  try {
    const parent = await client(false);
    const child = await client();
    const phone = await client();
    // Starszy pakiet offline gry może nadal podawać starszy moduł synchronizacji.
    await parent.route('**/family/progress-sync.js*', route => route.fulfill({
      contentType: 'application/javascript', body: 'export const familyRequest = async () => ({})',
    }));
    await parent.goto('https://ortolama.test/rodzic.html');
    const signIn = parent.getByRole('region', { name: 'Logowanie rodzica' });
    await expect(signIn.getByRole('button')).toHaveCount(1);
    await expect(parent.locator('#device-code')).toHaveCount(0);
    await expect(parent.getByRole('button', { name: 'Mam kod od rodzica' })).toHaveCount(0);
    await parent.locator('#parent-email').fill('web-rodzic@example.test');
    await signIn.getByRole('button', { name: 'Wyślij link do logowania' }).press('Enter');
    await expect(parent.getByRole('heading', { name: 'Sprawdź pocztę' })).toBeVisible();
    await expect(parent.locator('#check-mail-title')).toBeFocused();
    await expect(parent.locator('#parent-email')).toBeHidden();
    await expect(parent.locator('#parent-login-number')).toBeHidden();
    await expect(parent.locator('#send-login-code')).toBeHidden();
    const mail = latestParentMail(server.mail());
    const signInLink = mail.plain.split('\n').find(line => line.startsWith('https://ortolama.test/rodzic.html#logowanie='));
    expect(signInLink).toBeTruthy();
    expect(mail.plain).not.toMatch(/^\d{6}$/m);
    await phone.goto(signInLink);
    let approval = phone.getByRole('dialog', { name: 'Potwierdź logowanie na drugim urządzeniu' });
    await expect(approval).toBeVisible();
    await parent.getByText('Otwierasz link na innym urządzeniu?', { exact: true }).press('Enter');
    const loginNumber = parent.locator('#parent-login-number');
    await expect(loginNumber).toBeVisible();
    await expect(loginNumber).toHaveText(/^\d{4}$/);
    await expect(approval.locator('#approve-login-number')).toHaveText(await loginNumber.textContent());
    await expect(parent.locator('#parent-dashboard')).toBeHidden();
    await approval.getByRole('button', { name: 'Anuluj' }).tap();
    await expect(approval).toBeHidden();
    await expect(parent.locator('#parent-dashboard')).toBeHidden();
    await phone.goto(signInLink);
    await expect(approval).toBeVisible();
    await approval.getByRole('button', { name: 'Potwierdź logowanie' }).tap();
    await expect(phone.locator('#parent-status')).toContainText('Panel otworzy się');
    await expect(phone.locator('#parent-dashboard')).toBeHidden();
    expect(phone.url()).toBe('https://ortolama.test/rodzic.html');
    await expect(parent.locator('#parent-dashboard')).toBeVisible();
    await expect(parent.locator('#parent-results-title')).toBeFocused();
    await parent.getByRole('button', { name: 'Wyloguj się' }).press('Enter');
    await parent.locator('#parent-email').fill('web-rodzic@example.test');
    await parent.locator('#parent-email').press('Enter');
    await expect(parent.getByRole('heading', { name: 'Sprawdź pocztę' })).toBeVisible();
    await parent.getByText('Link nie działa?', { exact: true }).press('Enter');
    await parent.getByRole('button', { name: 'Wyślij mi kod' }).press('Enter');
    await expect(parent.locator('#mail-code')).toBeVisible();
    await expect(parent.locator('#mail-code')).toBeFocused();
    const codeMail = latestParentMail(server.mail());
    const loginCode = codeMail.plain.match(/^\d{6}$/m)?.[0];
    expect(loginCode).toBeTruthy();
    expect(codeMail.html).not.toContain('#logowanie=');
    await parent.locator('#mail-code').fill(loginCode);
    await parent.getByRole('button', { name: 'Zaloguj się', exact: true }).press('Enter');
    await expect(parent.locator('#parent-dashboard')).toBeVisible();
    expect(parent.url()).toBe('https://ortolama.test/rodzic.html');
    await parent.locator('#new-device summary').press('Enter');
    await parent.locator('#device-label').fill('Tablet testowy');
    await parent.locator('#guardian').press('Space');
    await parent.locator('#consent').press('Space');
    await parent.getByRole('button', { name: 'Pokaż kod i QR' }).press('Enter');
    const pairing = parent.locator('#pairing-value');
    await expect(pairing).toHaveText(/^\d{6}$/);
    const qr = parent.locator('#pairing-qr');
    await expect(qr).toBeVisible();
    const qrPng = PNG.sync.read(await qr.screenshot());
    const scanned = jsQR(new Uint8ClampedArray(qrPng.data), qrPng.width, qrPng.height)?.data;
    expect(scanned).toMatch(/^https:\/\/ortolama\.test\/polacz\.html#polaczenie=[a-f0-9]{64}$/);
    expect(scanned).not.toContain('#polaczenie=' + await pairing.textContent());
    const qrDialog = child.getByRole('dialog', { name: 'Połącz urządzenie dziecka' });
    await child.goto(scanned);
    await expect(qrDialog).toBeVisible();
    await expect(child).toHaveURL('https://ortolama.test/polacz.html');
    await expect(child.locator('#my-progress-screen')).toBeVisible();
    await expect(child.locator('#device-code')).toBeHidden();
    const previousQr = scanned.replace('/polacz.html#', '/rodzic.html#');
    await child.goto(previousQr);
    await expect(child).toHaveURL('https://ortolama.test/polacz.html');
    await expect(qrDialog).toBeVisible();
    await expect(child.locator('#device-code')).toBeHidden();
    await expect(parent.locator('#pairing-approval')).toBeHidden();
    let releasePairing;
    pairingResponseGate = new Promise(resolve => { releasePairing = resolve; });
    try {
      const requestButton = qrDialog.getByRole('button', { name: 'Poproś o połączenie' });
      await requestButton.tap();
      await expect(requestButton).toBeDisabled();
      await qrDialog.getByRole('button', { name: 'Zamknij' }).tap();
    } finally {
      releasePairing();
      pairingResponseGate = undefined;
    }
    await expect(child.locator('#progress-device-status')).toHaveText('Czekamy na potwierdzenie rodzica.');
    await expect(qrDialog).toBeHidden();
    await child.reload();
    await expect(child.locator('#progress-device-status')).toHaveText('Czekamy na potwierdzenie rodzica.');
    await expect(qrDialog).toBeHidden();
    await child.getByRole('button', { name: 'Mam kod od rodzica' }).tap();
    await expect(qrDialog).toBeVisible();
    await expect(child.locator('#device-pairing-number')).toHaveText(/^\d{4}$/);
    await expect(parent.locator('#pairing-approval-number')).toHaveText(await child.locator('#device-pairing-number').textContent());
    await expect(child.locator('#device-linked')).toBeHidden();
    await parent.getByRole('button', { name: 'Zatwierdź połączenie' }).press('Enter');
    await expect(child.locator('#device-linked')).toContainText('Tablet testowy');
    await expect(parent.getByRole('heading', { name: 'Tablet testowy' })).toBeVisible();

    await parent.getByRole('button', { name: 'Odłącz urządzenie' }).press('Enter');
    await parent.getByRole('button', { name: 'Odłącz i usuń historię online' }).press('Enter');
    await expect(parent.locator('.connected-device')).toHaveCount(0);
    await parent.locator('#device-label').fill('Tablet testowy');
    await parent.getByRole('button', { name: 'Pokaż kod i QR' }).press('Enter');
    await expect(pairing).toHaveText(/^\d{6}$/);
    await child.goto('https://ortolama.test/');
    await child.locator('#sound-effects').tap();
    await child.locator('#my-progress-button').tap();
    await expect(child.getByRole('link', { name: 'Dla rodzica' })).toHaveAttribute('href', '/rodzic.html');
    await child.getByRole('button', { name: 'Mam kod od rodzica' }).tap();
    const pairingDialog = child.getByRole('dialog', { name: 'Połącz urządzenie dziecka' });
    await expect(pairingDialog).toBeVisible();
    await expect(child).toHaveURL('https://ortolama.test/');
    await child.locator('#device-code').fill(await pairing.textContent());
    await child.getByRole('button', { name: 'Poproś o połączenie' }).tap();
    await expect(child.locator('#device-pairing-number')).toHaveText(/^\d{4}$/);
    await expect(parent.locator('#pairing-approval-number')).toHaveText(await child.locator('#device-pairing-number').textContent());
    await parent.getByRole('button', { name: 'Zatwierdź połączenie' }).press('Enter');
    await expect(child.locator('#device-linked')).toContainText('Tablet testowy');
    await expect(child.locator('#open-device-pairing')).toHaveText('Połączone urządzenie');
    await pairingDialog.getByRole('button', { name: 'Zamknij' }).tap();
    await expect(child.locator('#open-device-pairing')).toBeFocused();
    await child.locator('#my-progress-back').tap();
    await child.locator('#choose-topic').tap();
    await child.locator('[data-topic="o-czy-u"]').tap();
    for (let i=0;i<10;i++) { await answer(child,i!==0); await next(child); }
    await expect(child.locator('#result-home')).toBeVisible();
    await expect.poll(async () => {
      await parent.reload();
      await expect(parent.locator('#parent-dashboard')).toBeVisible();
      return await parent.locator('.connected-device li').allTextContents();
    }).toEqual([expect.stringContaining('9/10')]);
    await expect(parent.locator('.connected-device li')).toContainText('Do powtórki');
    await parent.getByRole('button', { name: 'Odłącz urządzenie' }).press('Enter');
    await parent.getByRole('button', { name: 'Odłącz i usuń historię online' }).press('Enter');
    await expect(parent.locator('.connected-device')).toHaveCount(0);
    await child.locator('#my-progress-button').tap();
    await child.locator('#my-progress-results summary').tap();
    await expect(child.locator('#my-progress-rounds li')).toContainText('9/10');
  } finally {
    for (const context of contexts) await context.close();
    cleanups.forEach(cleanup=>cleanup());
  }
});

test('nauka, miks i pary: lokalne zasoby, pełne rundy i powtórka błędów', async ({ browser }) => {
  const h = await nativeHarness(browser, { context: { reducedMotion: 'reduce' } }); const {page}=h;
  await namePlayer(page);
  const active = activeRoundKey(h.preferences);
  await page.locator('#sound-effects').tap();
  await expect(page.locator('#sound-effects')).not.toBeChecked();
  await page.locator('#choose-topic').tap();
  for (const [mode, topic] of [['learn','o-czy-u'],['game','miks'],['game','pary']]) {
    await page.locator(`input[value="${mode}"]`).locator('..').tap();
    await page.locator(`[data-topic="${topic}"]`).tap();
    const total = Number(await page.locator('#quiz-progress').getAttribute('max'));
    for (let i=0;i<total;i++) {
      await expect.poll(()=>JSON.parse(h.preferences.get(active)||'null')?.round.currentIndex).toBe(i);
      const round = JSON.parse(h.preferences.get(active)).round;
      const q = round.questions[i];
      const choice = i===0 ? q.options.find(a=>a !== q.answer) : q.answer;
      await page.locator(q.pair?'#pair-choices button':'#answer-grid button').evaluateAll((buttons,choice)=>buttons.find(b=>b.dataset.answer===choice).click(),choice);
      await next(page);
    }
    await expect(page.locator('#result-screen')).toBeVisible();
    await expect(page.locator('#final-score')).toHaveText(Math.round(100 * (total - 1) / total) + '%');
    await expect(page.locator('.reward-coin')).toHaveCount(0);
    await expect(page.locator('#result-streak')).toHaveText(String(total - 1));
    await expect(page.locator('#result-words')).not.toBeEmpty();
    await expect(page.locator('#result-save-status')).toHaveText('Wynik zapisany na tym urządzeniu.');
    await page.locator('#result-home').tap();
    await expect(page.locator('#home-path .path-runner, #home-path .path-spark')).toHaveCount(0);
    await page.locator('#choose-topic').tap();
    await page.locator('#retry-mistakes-button').tap();
    await expect(page.locator('#quiz-screen')).toBeVisible();
    await page.locator('#quiz-back').tap();
  }
  expect(h.errors).toEqual([]);expect(h.external).toEqual([]);expect(h.missing).toEqual([]);
  await h.context.close();
});
