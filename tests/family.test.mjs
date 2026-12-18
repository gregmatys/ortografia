import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { bank, latestParentMail, sandbox } from './cgi.mjs';

const parent = '/api/rodzic.php';
const device = '/api/postepy-urzadzenia.php';
const action = (route, name) => route + '?akcja=' + name;
const linkLogin = action(parent, 'zaloguj-linkiem');
const confirmLink = action(parent, 'potwierdz-link');
const pollLogin = action(parent, 'sprawdz-logowanie');
const codeLogin = action(parent, 'zaloguj');

function decode(response) {
  assert.equal(response.status, 200, response.headers);
  return JSON.parse(response.body);
}

function sessionCookie(response) {
  return response.headers.match(/^Set-Cookie: (ortolama-parent=[a-f0-9]{64});/mi)?.[1];
}

function pairingCookie(response) {
  const header = response.headers.match(/^Set-Cookie: (ortolama-progress-pair=[a-f0-9]{64});(.*)$/mi);
  assert.ok(header);
  assert.match(header[2], /(?:^|; )HttpOnly(?:;|$)/i);
  return header[1];
}

function deviceCookie(response) {
  return response.headers.match(/^Set-Cookie: (ortolama-progress=[a-f0-9]{64});/mi)?.[1];
}

const pairingConsent = { label: 'Tablet', guardian: true, consent: true, consentVersion: 1 };

function requestLoginLink({ cgi, mail }, email) {
  const response = cgi(action(parent, 'wyslij-kod'), { email });
  const { challenge, numer } = decode(response);
  assert.match(challenge ?? '', /^[a-f0-9]{48}$/);
  assert.match(numer ?? '', /^\d{4}$/);
  const { plain, html } = latestParentMail(mail());
  const match = html.match(/href="(https:\/\/ortolama\.test\/rodzic\.html#logowanie=([a-f0-9]{48})\.([a-f0-9]{64}))"[^>]*>\s*Zaloguj się\s*<\/a>/);
  assert.ok(match, 'Brakuje przycisku z linkiem logowania.');
  const [, url, linkChallenge, token] = match;
  assert.ok(plain.includes(url), 'Brakuje linku w wersji tekstowej e-maila.');
  assert.notEqual(linkChallenge, challenge, 'Kod i link muszą mieć odrębne identyfikatory logowania.');
  assert.ok(!plain.includes(challenge) && !html.includes(challenge), 'Identyfikator ręcznego logowania powinien zostać w przeglądarce.');
  assert.ok(!response.body.includes(token), 'Sekret logowania powinien dotrzeć wyłącznie w e-mailu.');
  assert.doesNotMatch(plain, /^\s*\d{6}\s*$/m);
  assert.doesNotMatch(html, />\s*\d{6}\s*<\//);

  const cookieHeader = response.headers.match(/^Set-Cookie: (ortolama-parent-login=[a-f0-9]{64});(.*)$/mi);
  assert.ok(cookieHeader, 'Brakuje ciasteczka przeglądarki, która poprosiła o link.');
  const [, cookie, attributes] = cookieHeader;
  assert.ok(/(?:^|; )path=\/api\/rodzic\.php(?:;|$)/i.test(attributes.trim()));
  assert.ok(/(?:^|; )HttpOnly(?:;|$)/i.test(attributes.trim()));
  assert.ok(/(?:^|; )Secure(?:;|$)/i.test(attributes.trim()));
  const maxAge = Number(attributes.match(/Max-Age=(\d+)/i)?.[1]);
  assert.ok(maxAge > 0 && maxAge <= 600);
  assert.ok(cookie.split('=')[1] !== token, 'Przeglądarka i e-mail powinny dostać odrębne sekrety.');
  return { challenge, linkChallenge, token, cookie, numer };
}

function requestLoginCode({ cgi, mail }, email) {
  const response = cgi(action(parent, 'wyslij-kod'), { email, metoda: 'kod' });
  const { challenge, numer } = decode(response);
  assert.match(challenge ?? '', /^[a-f0-9]{48}$/);
  assert.equal(numer, undefined);
  assert.doesNotMatch(response.headers, /^Set-Cookie: ortolama-parent-login=/mi);
  const { plain, html } = latestParentMail(mail());
  const code = plain.match(/^\d{6}$/m)?.[0];
  assert.ok(code && html.includes(`>${code}</td>`), 'Brakuje sześciocyfrowego kodu w obu wersjach e-maila.');
  for (const body of [plain, html]) {
    assert.doesNotMatch(body, /\/rodzic\.html#logowanie=|Zaloguj się/);
    assert.match(body, /© \d{4} Grzegorz Matyszewski\. Quiz powstał z udziałem GPT\./);
    assert.ok(body.includes('10 minut.'));
  }
  assert.match(html, /src="https:\/\/ortolama\.test\/family\/kropka-chustka-mail\.png(?:\?v=\d+)?" alt="Kropka w chustce"/);
  assert.ok(html.includes('src="https://ortolama.test/family/ortolama-fredoka-mail.png" alt="OrtoLama"'));
  assert.ok(html.includes('src="https://ortolama.test/family/karty-mail.png" alt="ó, ś i ż"'));
  assert.ok(html.includes('href="https://ortolama.test/prywatnosc.html"'));
  assert.ok(plain.includes('Prywatność · https://ortolama.test/prywatnosc.html'));
  return { challenge, code };
}

function signIn(server, email) {
  const { challenge, code } = requestLoginCode(server, email);
  const login = server.cgi(codeLogin, { challenge, code });
  decode(login);
  assert.match(login.headers, /HttpOnly; SameSite=Strict/i);
  assert.equal(server.cgi(codeLogin, { challenge, code }).status, 429);
  const cookie = sessionCookie(login);
  assert.ok(cookie);
  return cookie;
}

function expireLogin({ box }, challenge) {
  const expire = spawnSync(process.env.PHP || 'php', ['-r', String.raw`
    require "api/core.php";
    require "api/family.php";
    $hash = Orto\familyDigest("challenge", stream_get_contents(STDIN));
    $row = Orto\run(Orto\db(), "UPDATE ol_family_login SET expires=1 WHERE challenge_hash=?", [$hash]);
    exit($row->rowCount() === 1 ? 0 : 1);
  `], { input: challenge, env: { ...process.env, ORTOLAMA_CONFIG: box + '/config.php' } });
  assert.equal(expire.status, 0);
}

test('wiadomość z linkiem loguje jednokrotnie w przeglądarce, która go zamówiła', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const { challenge, linkChallenge, token, cookie } = requestLoginLink(server, 'link@example.test');
  const payload = { challenge: linkChallenge, token };
  const browser = { HTTP_COOKIE: cookie };
  const preview = cgi(`${linkLogin}&challenge=${linkChallenge}&token=${token}`, undefined, browser);
  assert.ok([404, 405].includes(preview.status));
  assert.equal(cgi(parent, undefined, browser).status, 401);
  assert.equal(cgi(codeLogin, { challenge: linkChallenge, code: '000000' }).status, 429);
  assert.equal(cgi(linkLogin, payload, { ...browser, HTTP_ORIGIN: 'https://elsewhere.test' }).status, 403);
  assert.equal(cgi(linkLogin, payload, { ...browser, HTTP_SEC_FETCH_SITE: 'cross-site' }).status, 403);
  assert.equal(cgi(linkLogin, { ...payload, token: 'za-krótki' }, browser).status, 400);
  const incorrectToken = (token.startsWith('0') ? '1' : '0') + token.slice(1);
  assert.equal(cgi(linkLogin, { ...payload, token: incorrectToken }, browser).status, 403);
  for (let attempt = 0; attempt < 3; attempt++) {
    const guess = cgi(codeLogin, { challenge, code: '000000' });
    assert.ok([403, 429].includes(guess.status));
    assert.equal(sessionCookie(guess), undefined);
  }

  const login = cgi(linkLogin, payload, browser);
  assert.equal(login.status, 200);
  assert.equal(JSON.parse(login.body).ok, true);
  const session = sessionCookie(login);
  assert.ok(session);
  assert.equal(cgi(parent, undefined, { HTTP_COOKIE: session }).status, 200);
  assert.equal(cgi(linkLogin, payload, browser).status, 403);
  assert.equal(cgi(codeLogin, { challenge, code: '000000' }).status, 429);
  assert.equal(cgi(pollLogin, { challenge }, browser).status, 403);
});

test('potwierdzenie na telefonie loguje tylko przeglądarkę, która zamówiła link', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const { challenge, linkChallenge, token, cookie, numer } = requestLoginLink(server, 'komputer@example.test');
  const other = requestLoginLink(server, 'telefon@example.test');
  const link = { challenge: linkChallenge, token };
  const approval = { ...link, numer };
  const browser = { HTTP_COOKIE: cookie };
  const phone = { HTTP_COOKIE: other.cookie };
  const pending = { challenge };

  assert.ok([404, 405].includes(cgi(confirmLink, undefined, phone).status));
  assert.ok([404, 405].includes(cgi(pollLogin, undefined, browser).status));
  for (const settings of [{}, phone]) {
    const preview = cgi(linkLogin, link, settings);
    assert.equal(preview.status, 200);
    assert.deepEqual(JSON.parse(preview.body), { numer });
    assert.equal(sessionCookie(preview), undefined);
  }
  const waiting = cgi(pollLogin, pending, browser);
  assert.equal(waiting.status, 200);
  assert.deepEqual(JSON.parse(waiting.body), { ok: false });
  assert.equal(sessionCookie(waiting), undefined);
  assert.equal(cgi(pollLogin, pending, phone).status, 403);
  assert.equal(cgi(pollLogin, pending).status, 403);
  assert.equal(cgi(pollLogin, { challenge: linkChallenge }, browser).status, 403);
  assert.equal(cgi(pollLogin, { challenge: 'za-krótki' }, browser).status, 400);
  assert.equal(cgi(confirmLink, link, phone).status, 400);
  assert.equal(cgi(confirmLink, { ...approval, numer: '123' }, phone).status, 400);
  assert.equal(cgi(confirmLink, { ...approval, numer: numer === '0000' ? '0001' : '0000' }, phone).status, 403);
  assert.equal(cgi(confirmLink, { ...approval, token: 'za-krótki' }, phone).status, 400);
  assert.equal(cgi(confirmLink, { ...approval, token: other.token }, phone).status, 403);
  assert.equal(cgi(confirmLink, approval, { ...phone, HTTP_ORIGIN: 'https://elsewhere.test' }).status, 403);
  assert.equal(cgi(pollLogin, pending, { ...browser, HTTP_SEC_FETCH_SITE: 'cross-site' }).status, 403);

  const confirmation = cgi(confirmLink, approval, phone);
  assert.equal(confirmation.status, 200);
  assert.deepEqual(JSON.parse(confirmation.body), { ok: true });
  assert.equal(sessionCookie(confirmation), undefined);
  assert.equal(cgi(parent, undefined, phone).status, 401);
  assert.equal(cgi(parent, undefined, browser).status, 401);
  assert.equal(cgi(confirmLink, approval, phone).status, 403);
  assert.equal(cgi(linkLogin, link, phone).status, 403);
  assert.equal(cgi(codeLogin, { challenge, code: '000000' }, browser).status, 429);
  assert.equal(cgi(pollLogin, pending, phone).status, 403);

  const login = cgi(pollLogin, pending, browser);
  assert.equal(login.status, 200);
  assert.deepEqual(JSON.parse(login.body), { ok: true });
  const session = sessionCookie(login);
  assert.ok(session);
  assert.equal(cgi(parent, undefined, { HTTP_COOKIE: session }).status, 200);
  assert.equal(cgi(parent, undefined, phone).status, 401);
  const replay = cgi(pollLogin, pending, browser);
  assert.equal(replay.status, 403);
  assert.equal(sessionCookie(replay), undefined);
  assert.equal(cgi(linkLogin, link, browser).status, 403);
});

test('link i kod z osobnych wiadomości wygasają niezależnie', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const { challenge, linkChallenge, token, cookie, numer } = requestLoginLink(server, 'wygasly@example.test');
  const manual = requestLoginCode(server, 'wygasly@example.test');
  assert.notEqual(manual.challenge, challenge);
  const link = { challenge: linkChallenge, token };
  const browser = { HTTP_COOKIE: cookie };
  expireLogin(server, challenge);
  assert.equal(cgi(linkLogin, link, browser).status, 403);
  assert.equal(cgi(linkLogin, link).status, 403);
  assert.equal(cgi(confirmLink, { ...link, numer }).status, 403);
  assert.equal(cgi(pollLogin, { challenge }, browser).status, 403);
  assert.equal(cgi(codeLogin, manual).status, 200);
  assert.equal(cgi(codeLogin, manual).status, 429);

  const expiredCode = requestLoginCode(server, 'wygasly@example.test');
  expireLogin(server, expiredCode.challenge);
  assert.equal(cgi(codeLogin, expiredCode).status, 429);

  const approved = requestLoginLink(server, 'wygasly-po-potwierdzeniu@example.test');
  const confirmation = cgi(confirmLink, { challenge: approved.linkChallenge, token: approved.token, numer: approved.numer });
  assert.equal(confirmation.status, 200);
  assert.equal(sessionCookie(confirmation), undefined);
  expireLogin(server, approved.challenge);
  const expiredClaim = cgi(pollLogin, { challenge: approved.challenge }, { HTTP_COOKIE: approved.cookie });
  assert.equal(expiredClaim.status, 403);
  assert.equal(sessionCookie(expiredClaim), undefined);
});

test('QR zgłasza jedno urządzenie, które uzyskuje dostęp dopiero po zgodzie właściwego rodzica', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const parentBrowser = { HTTP_COOKIE: signIn(server, 'rodzic-qr@example.test') };
  const otherParent = { HTTP_COOKIE: signIn(server, 'inny-rodzic-qr@example.test') };
  const { id, code, qr, expiresIn } = decode(cgi(action(parent, 'polacz'), pairingConsent, parentBrowser));
  assert.match(id, /^[a-f0-9]{32}$/);
  assert.match(code, /^\d{6}$/);
  assert.match(qr, /^[a-f0-9]{64}$/);
  assert.notEqual(qr, code);
  assert.equal(expiresIn, 600);

  const status = action(parent, 'stan-polaczenia');
  const confirm = action(parent, 'potwierdz-polaczenie');
  const request = action(device, 'zglos-polaczenie');
  const claim = action(device, 'odbierz-polaczenie');
  const receive = { id, timestamp: Date.now() };
  assert.equal(decode(cgi(status, { id }, parentBrowser)).stan, 'oczekuje');
  assert.equal(cgi(status, { id: 'za-krótki' }, parentBrowser).status, 400);
  assert.equal(cgi(confirm, { id, numer: '0000' }, parentBrowser).status, 403);
  assert.equal(cgi(request, { code: 'za-krótki' }).status, 400);
  assert.equal(cgi(claim, receive).status, 403);

  const requested = cgi(request, { code: qr });
  const { id: requestedId, numer } = decode(requested);
  assert.equal(requestedId, id);
  assert.match(numer, /^\d{4}$/);
  const deviceBrowser = { HTTP_COOKIE: pairingCookie(requested) };
  assert.equal(deviceCookie(requested), undefined);
  assert.equal(cgi(device, undefined, deviceBrowser).status, 401);
  for (const entered of [qr, code]) {
    const duplicate = cgi(request, { code: entered });
    assert.equal(duplicate.status, 409);
    assert.equal(deviceCookie(duplicate), undefined);
  }
  const retried = cgi(request, { code: qr }, deviceBrowser);
  assert.deepEqual(decode(retried), { id, numer });
  assert.equal(deviceCookie(retried), undefined);
  assert.deepEqual(decode(cgi(status, { id }, parentBrowser)), { stan: 'do-potwierdzenia', numer });
  assert.equal(cgi(status, { id }, otherParent).status, 404);
  const waiting = cgi(claim, receive, deviceBrowser);
  assert.deepEqual(decode(waiting), { ok: false });
  assert.equal(deviceCookie(waiting), undefined);

  assert.equal(cgi(confirm, { id, numer }, otherParent).status, 404);
  assert.equal(cgi(confirm, { id: 'za-krótki', numer }, parentBrowser).status, 400);
  assert.equal(cgi(confirm, { id, numer: numer === '0000' ? '0001' : '0000' }, parentBrowser).status, 403);
  assert.equal(cgi(confirm, { id, numer: '123' }, parentBrowser).status, 400);
  assert.equal(decode(cgi(status, { id }, parentBrowser)).stan, 'do-potwierdzenia');
  const approved = cgi(confirm, { id, numer }, parentBrowser);
  assert.deepEqual(decode(approved), { ok: true });
  assert.equal(deviceCookie(approved), undefined);
  assert.equal(decode(cgi(status, { id }, parentBrowser)).stan, 'potwierdzone');
  assert.deepEqual(decode(cgi(parent, undefined, parentBrowser)).devices, []);
  assert.equal(cgi(device, undefined, deviceBrowser).status, 401);
  assert.equal(cgi(claim, receive).status, 403);
  assert.equal(cgi(claim, { id }, deviceBrowser).status, 400);
  const wrongBrowser = { HTTP_COOKIE: 'ortolama-progress-pair=' + 'f'.repeat(64) };
  assert.equal(cgi(claim, receive, wrongBrowser).status, 403);
  assert.equal(cgi(claim, receive, { ...deviceBrowser, HTTP_SEC_FETCH_SITE: 'cross-site' }).status, 403);

  const linked = cgi(claim, receive, deviceBrowser);
  assert.deepEqual(decode(linked), { ok: true, id });
  const cookie = deviceCookie(linked);
  assert.ok(cookie);
  assert.equal(decode(cgi(device, undefined, { HTTP_COOKIE: cookie })).id, id);
  assert.equal(decode(cgi(status, { id }, parentBrowser)).stan, 'polaczone');
  assert.equal(decode(cgi(parent, undefined, parentBrowser)).devices[0].id, id);
  assert.deepEqual(decode(cgi(parent, undefined, otherParent)).devices, []);
  const replay = cgi(claim, receive, deviceBrowser);
  assert.equal(replay.status, 403);
  assert.equal(deviceCookie(replay), undefined);
  assert.equal(cgi(request, { code: qr }).status, 403);
  assert.equal(cgi(request, { code }).status, 403);
  assert.equal(cgi(request, { code: qr }, { HTTP_COOKIE: cookie }).status, 409);
});

test('wygasłe parowanie nie wydaje ciasteczka urządzenia nawet po wcześniejszym potwierdzeniu', t => {
  const server = sandbox(t);
  const { cgi, box } = server;
  const parentBrowser = { HTTP_COOKIE: signIn(server, 'rodzic-wygasle-qr@example.test') };
  const { id, code, qr } = decode(cgi(action(parent, 'polacz'), pairingConsent, parentBrowser));
  const requested = cgi(action(device, 'zglos-polaczenie'), { code });
  const { numer } = decode(requested);
  const deviceBrowser = { HTTP_COOKIE: pairingCookie(requested) };
  decode(cgi(action(parent, 'potwierdz-polaczenie'), { id, numer }, parentBrowser));
  const expire = spawnSync(process.env.PHP || 'php', ['-r', String.raw`
    require "api/core.php";
    $row = Orto\run(Orto\db(), "UPDATE ol_family_devices SET pair_expires=1 WHERE id=?", [stream_get_contents(STDIN)]);
    exit($row->rowCount() === 1 ? 0 : 1);
  `], { input: id, env: { ...process.env, ORTOLAMA_CONFIG: box + '/config.php' } });
  assert.equal(expire.status, 0);
  const declined = cgi(action(device, 'odbierz-polaczenie'), { id, timestamp: Date.now() }, deviceBrowser);
  assert.equal(declined.status, 403);
  assert.equal(deviceCookie(declined), undefined);
  assert.equal(cgi(action(device, 'zglos-polaczenie'), { code: qr }).status, 403);
  assert.equal(cgi(device, undefined, deviceBrowser).status, 401);
  assert.deepEqual(decode(cgi(parent, undefined, parentBrowser)).devices, []);
});

test('ważny dziesięcioznakowy kod wydany przez poprzednią wersję nadal łączy urządzenie', t => {
  const server = sandbox(t);
  const { cgi, box } = server;
  const email = 'rodzic-stare-parowanie@example.test';
  const parentBrowser = { HTTP_COOKIE: signIn(server, email) };
  const id = 'a'.repeat(32);
  const code = 'A1B2C3D4E5';
  const seed = spawnSync(process.env.PHP || 'php', ['-r', String.raw`
    require "api/core.php";
    require "api/family.php";
    $now = time();
    Orto\run(Orto\familyDatabase(), "INSERT INTO ol_family_devices
      (id,parent_hash,label,pair_hash,pair_expires,consent_at,consent_version) VALUES(?,?,?,?,?,?,?)",
      [$argv[1], Orto\familyDigest("email", $argv[2]), "Tablet",
      Orto\familyDigest("pair", $argv[3]), $now + 600, $now, Orto\CONSENT_VERSION]);
  `, id, email, code], { env: { ...process.env, ORTOLAMA_CONFIG: box + '/config.php' } });
  assert.equal(seed.status, 0);
  const request = { code, timestamp: Date.now() };
  const legacy = cgi(action(device, 'polacz'), request);
  assert.equal(decode(legacy).id, id);
  assert.ok(deviceCookie(legacy));
  assert.equal(cgi(action(device, 'polacz'), request).status, 403);
  assert.equal(decode(cgi(parent, undefined, parentBrowser)).devices[0].id, id);
});

test('logowanie i zgoda przed połączeniem, izolacja kont i usunięcie historii po odłączeniu', t => {
  const server = sandbox(t);
  const { cgi, box } = server;
  const post = (route, command, data, cookie) =>
    cgi(action(route,command), data, cookie ? {HTTP_COOKIE:cookie} : {});
  const get = (route, cookie) => cgi(route, undefined, cookie ? {HTTP_COOKIE:cookie} : {});

  assert.equal(get(parent).status,401);
  assert.equal(get(device).status,401);
  assert.equal(post(device,'zapisz',{rounds:[]}).status,401);
  assert.equal(post(parent,'polacz',{label:'Tablet',guardian:true,consent:true,consentVersion:1}).status,401);
  assert.equal(cgi(action(parent,'wyslij-kod'), {email:'test@example.test'}, {HTTP_ORIGIN:'https://elsewhere.test'}).status,403);
  const limited = requestLoginCode(server, 'limit@example.test');
  const wrong = { ...limited, code: limited.code === '000000' ? '000001' : '000000' };
  assert.equal(post(parent,'zaloguj',{ ...limited, code:'12345' }).status,400);
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(post(parent,'zaloguj',wrong).status,403);
  }
  assert.equal(post(parent,'zaloguj',limited).status,429);
  const cookie = signIn(server, 'rodzic@example.test');
  const otherCookie = signIn(server, 'inny@example.test');
  const consent = pairingConsent;
  const ageLogin = spawnSync(process.env.PHP || 'php', ['-r',
    String.raw`require "api/core.php"; Orto\db()->exec("UPDATE ol_family_sessions SET verified_at=1");`],
    { env: { ...process.env, ORTOLAMA_CONFIG: box+'/config.php' } });
  assert.equal(ageLogin.status,0);
  assert.equal(post(parent,'polacz',consent,cookie).status,428);
  const freshCookie = signIn(server, 'rodzic@example.test');
  assert.equal(post(parent,'polacz',{...consent, consent:false},freshCookie).status,400);
  assert.equal(post(parent,'polacz',{...consent, consentVersion:0},freshCookie).status,400);
  const pairing = decode(post(parent,'polacz',consent,freshCookie));
  assert.match(pairing.id, /^[a-f0-9]{32}$/);
  assert.match(pairing.code, /^\d{6}$/);
  assert.deepEqual(decode(get(parent,freshCookie)).devices,[]);
  assert.equal(post(device,'polacz',{code:pairing.code,timestamp:Date.now()}).status,400);
  const requested = post(device, 'zglos-polaczenie', { code: pairing.code });
  const { id, numer } = decode(requested);
  assert.equal(id, pairing.id);
  assert.match(numer, /^\d{4}$/);
  const pendingCookie = pairingCookie(requested);
  assert.equal(get(device, pendingCookie).status, 401);
  assert.deepEqual(decode(post(parent, 'potwierdz-polaczenie', { id, numer }, freshCookie)), { ok: true });
  const timestamp = Date.now() + 600000;
  const linked = post(device, 'odbierz-polaczenie', { id, timestamp }, pendingCookie);
  assert.deepEqual(decode(linked), { ok: true, id });
  const linkedCookie = deviceCookie(linked);
  assert.ok(linkedCookie);
  assert.equal(post(device, 'odbierz-polaczenie', { id, timestamp }, pendingCookie).status, 403);
  assert.equal(get(parent,linkedCookie).status,401);
  const { since } = decode(get(device,linkedCookie));
  assert.equal(since,timestamp);
  const task = Object.values(bank.tasks).find(q=>q.topic==='o-czy-u');
  const round = { id:crypto.randomUUID(), topicId:'o-czy-u', score:11, total:12, mode:'game',
    finishedAt: Math.max(Date.now(),since), level:1, review:false,
    mistakes:[{topicId:task.topic,word:task.word}], playerName:'NIEKOPIOWAC' };
  const older = { ...round, id:crypto.randomUUID(), finishedAt:since-1 };
  const invalid = { ...round, id:crypto.randomUUID(), mistakes:[{topicId:task.topic,word:'poza-słownikiem'}] };
  const upload = { rounds:[round,older,invalid] };
  assert.deepEqual(decode(post(device,'zapisz',upload,linkedCookie)).saved,[round.id]);
  assert.deepEqual(decode(post(device,'zapisz',upload,linkedCookie)).saved,[round.id]);
  const dashboard = decode(get(parent,freshCookie));
  assert.equal(dashboard.devices[0].id,id);
  const [summary] = dashboard.devices[0].rounds;
  assert.equal(dashboard.devices[0].rounds.length,1);
  assert.equal(summary.coins,11);
  assert.ok(Math.abs(summary.finishedAt - Date.now()) < 10000);
  assert.deepEqual(summary.mistakes,[task.word]);
  assert.equal(JSON.stringify(dashboard).includes('NIEKOPIOWAC'),false);
  assert.deepEqual(decode(get(parent,otherCookie)).devices,[]);
  assert.equal(post(parent,'odlacz',{id},otherCookie).status,404);
  assert.equal(decode(post(parent,'odlacz',{id},freshCookie)).ok,true);
  assert.equal(get(device,linkedCookie).status,401);
  assert.equal(post(device,'zapisz',upload,linkedCookie).status,401);
  assert.deepEqual(decode(get(parent,freshCookie)).devices,[]);
  assert.equal(decode(post(parent,'wyloguj',{},freshCookie)).ok,true);
  assert.equal(get(parent,freshCookie).status,401);
});
