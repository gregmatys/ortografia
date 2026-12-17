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

function sessionCookie(response) {
  return response.headers.match(/^Set-Cookie: (ortolama-parent=[a-f0-9]{64});/mi)?.[1];
}

function requestLoginLink({ cgi, mail }, email) {
  const response = cgi(action(parent, 'wyslij-kod'), { email });
  assert.equal(response.status, 200);
  const { challenge, numer } = JSON.parse(response.body);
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
  const code = plain.match(/^\d{6}$/m)?.[0];
  assert.ok(code && html.includes(`>${code}</td>`), 'Brakuje sześciocyfrowego kodu w obu wersjach e-maila.');

  const cookieHeader = response.headers.match(/^Set-Cookie: (ortolama-parent-login=[a-f0-9]{64});(.*)$/mi);
  assert.ok(cookieHeader, 'Brakuje ciasteczka przeglądarki, która poprosiła o link.');
  const [, cookie, attributes] = cookieHeader;
  assert.ok(/(?:^|; )path=\/api\/rodzic\.php(?:;|$)/i.test(attributes.trim()));
  assert.ok(/(?:^|; )HttpOnly(?:;|$)/i.test(attributes.trim()));
  assert.ok(/(?:^|; )Secure(?:;|$)/i.test(attributes.trim()));
  const maxAge = Number(attributes.match(/Max-Age=(\d+)/i)?.[1]);
  assert.ok(maxAge > 0 && maxAge <= 600);
  assert.ok(cookie.split('=')[1] !== token, 'Przeglądarka i e-mail powinny dostać odrębne sekrety.');
  return { challenge, linkChallenge, token, code, cookie, numer };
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

test('logowanie linkiem działa w przeglądarce, która go zamówiła, i zużywa kod', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const { challenge, linkChallenge, token, code, cookie } = requestLoginLink(server, 'link@example.test');
  const payload = { challenge: linkChallenge, token };
  const browser = { HTTP_COOKIE: cookie };
  const preview = cgi(`${linkLogin}&challenge=${linkChallenge}&token=${token}`, undefined, browser);
  assert.ok([404, 405].includes(preview.status));
  assert.equal(cgi(parent, undefined, browser).status, 401);
  assert.equal(cgi(codeLogin, { challenge: linkChallenge, code }).status, 429);
  assert.equal(cgi(linkLogin, payload, { ...browser, HTTP_ORIGIN: 'https://elsewhere.test' }).status, 403);
  assert.equal(cgi(linkLogin, payload, { ...browser, HTTP_SEC_FETCH_SITE: 'cross-site' }).status, 403);
  assert.equal(cgi(linkLogin, { ...payload, token: 'za-krótki' }, browser).status, 400);
  const incorrectToken = (token.startsWith('0') ? '1' : '0') + token.slice(1);
  assert.equal(cgi(linkLogin, { ...payload, token: incorrectToken }, browser).status, 403);
  const incorrectCode = code === '000000' ? '000001' : '000000';
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(cgi(codeLogin, { challenge, code: incorrectCode }).status, 403);
  }
  assert.equal(cgi(codeLogin, { challenge, code }).status, 429);

  const login = cgi(linkLogin, payload, browser);
  assert.equal(login.status, 200);
  assert.equal(JSON.parse(login.body).ok, true);
  const session = sessionCookie(login);
  assert.ok(session);
  assert.equal(cgi(parent, undefined, { HTTP_COOKIE: session }).status, 200);
  assert.equal(cgi(linkLogin, payload, browser).status, 403);
  assert.equal(cgi(codeLogin, { challenge, code }).status, 429);
  assert.equal(cgi(pollLogin, { challenge }, browser).status, 403);
});

test('potwierdzenie na telefonie loguje tylko przeglądarkę, która zamówiła link', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const { challenge, linkChallenge, token, code, cookie, numer } = requestLoginLink(server, 'komputer@example.test');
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
  assert.equal(cgi(codeLogin, { challenge, code }, browser).status, 429);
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

test('ręczny kod zużywa link, a po wygaśnięciu nie można skorzystać z żadnej metody', t => {
  const server = sandbox(t);
  const { cgi } = server;
  const manual = requestLoginLink(server, 'kod@example.test');
  const manualLink = { challenge: manual.linkChallenge, token: manual.token };
  const manualBrowser = { HTTP_COOKIE: manual.cookie };
  assert.equal(cgi(codeLogin, { challenge: manual.challenge, code: manual.code }).status, 200);
  assert.equal(cgi(linkLogin, manualLink, manualBrowser).status, 403);
  assert.equal(cgi(confirmLink, { ...manualLink, numer: manual.numer }).status, 403);
  assert.equal(cgi(pollLogin, { challenge: manual.challenge }, manualBrowser).status, 403);

  const { challenge, linkChallenge, token, code, cookie, numer } = requestLoginLink(server, 'wygasly@example.test');
  const link = { challenge: linkChallenge, token };
  const browser = { HTTP_COOKIE: cookie };
  expireLogin(server, challenge);
  assert.equal(cgi(linkLogin, link, browser).status, 403);
  assert.equal(cgi(linkLogin, link).status, 403);
  assert.equal(cgi(confirmLink, { ...link, numer }).status, 403);
  assert.equal(cgi(pollLogin, { challenge }, browser).status, 403);
  assert.equal(cgi(codeLogin, { challenge, code }).status, 429);

  const approved = requestLoginLink(server, 'wygasly-po-potwierdzeniu@example.test');
  const confirmation = cgi(confirmLink, { challenge: approved.linkChallenge, token: approved.token, numer: approved.numer });
  assert.equal(confirmation.status, 200);
  assert.equal(sessionCookie(confirmation), undefined);
  expireLogin(server, approved.challenge);
  const expiredClaim = cgi(pollLogin, { challenge: approved.challenge }, { HTTP_COOKIE: approved.cookie });
  assert.equal(expiredClaim.status, 403);
  assert.equal(sessionCookie(expiredClaim), undefined);
});

test('logowanie i zgoda przed połączeniem, izolacja kont i usunięcie historii po odłączeniu', t => {
  const { cgi, mail, box } = sandbox(t);
  const post = (route, command, data, cookie) =>
    cgi(action(route,command), data, cookie ? {HTTP_COOKIE:cookie} : {});
  const get = (route, cookie) => cgi(route, undefined, cookie ? {HTTP_COOKIE:cookie} : {});
  const decode = response => {
    assert.equal(response.status, 200, response.headers);
    return JSON.parse(response.body);
  };
  function requestCode(email) {
    const { challenge } = decode(post(parent,'wyslij-kod',{ email }));
    const { plain, html } = latestParentMail(mail());
    const code = plain.match(/^\d{6}$/m)?.[0];
    assert.match(code ?? '', /^\d{6}$/);
    assert.ok(html.includes(`>${code}</td>`));
    assert.ok(html.includes('src="https://ortolama.test/family/kropka-chustka-mail.png?v=2" alt="Kropka w chustce"'));
    assert.ok(html.includes('src="https://ortolama.test/family/ortolama-fredoka-mail.png" alt="OrtoLama"'));
    assert.ok(html.includes('src="https://ortolama.test/family/karty-mail.png" alt="ó, ś i ż"'));
    assert.ok(html.includes('href="https://ortolama.test/prywatnosc.html"'));
    assert.ok(plain.includes('Prywatność · https://ortolama.test/prywatnosc.html'));
    for (const body of [plain, html]) {
      assert.match(body, /© \d{4} Grzegorz Matyszewski\. Quiz powstał z udziałem GPT\./);
      assert.ok(body.includes('10 minut.'));
    }
    return { challenge, code };
  }
  function signIn(email) {
    const { challenge, code } = requestCode(email);
    const login = post(parent,'zaloguj',{ challenge, code });
    decode(login);
    assert.match(login.headers,/HttpOnly; SameSite=Strict/i);
    assert.equal(post(parent,'zaloguj',{ challenge, code }).status,429);
    return login.cookie;
  }

  assert.equal(get(parent).status,401);
  assert.equal(get(device).status,401);
  assert.equal(post(device,'zapisz',{rounds:[]}).status,401);
  assert.equal(post(parent,'polacz',{label:'Tablet',guardian:true,consent:true,consentVersion:1}).status,401);
  assert.equal(cgi(action(parent,'wyslij-kod'), {email:'test@example.test'}, {HTTP_ORIGIN:'https://elsewhere.test'}).status,403);
  const limited = requestCode('limit@example.test');
  const wrong = { ...limited, code: limited.code === '000000' ? '000001' : '000000' };
  assert.equal(post(parent,'zaloguj',{ ...limited, code:'12345' }).status,400);
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(post(parent,'zaloguj',wrong).status,403);
  }
  assert.equal(post(parent,'zaloguj',limited).status,429);
  const cookie = signIn('rodzic@example.test');
  const otherCookie = signIn('inny@example.test');
  const consent = { label:'Tablet', guardian:true, consent:true, consentVersion:1 };
  const ageLogin = spawnSync(process.env.PHP || 'php', ['-r',
    String.raw`require "api/core.php"; Orto\db()->exec("UPDATE ol_family_sessions SET verified_at=1");`],
    { env: { ...process.env, ORTOLAMA_CONFIG: box+'/config.php' } });
  assert.equal(ageLogin.status,0);
  assert.equal(post(parent,'polacz',consent,cookie).status,428);
  const freshCookie = signIn('rodzic@example.test');
  assert.equal(post(parent,'polacz',{...consent, consent:false},freshCookie).status,400);
  assert.equal(post(parent,'polacz',{...consent, consentVersion:0},freshCookie).status,400);
  const { code } = decode(post(parent,'polacz',consent,freshCookie));
  assert.deepEqual(decode(get(parent,freshCookie)).devices,[]);
  const timestamp = Date.now() + 600000;
  const linked = post(device,'polacz',{code,timestamp});
  const { id } = decode(linked);
  assert.equal(post(device,'polacz',{code,timestamp}).status,403);
  assert.equal(get(parent,linked.cookie).status,401);
  const { since } = decode(get(device,linked.cookie));
  assert.equal(since,timestamp);
  const task = Object.values(bank.tasks).find(q=>q.topic==='o-czy-u');
  const round = { id:crypto.randomUUID(), topicId:'o-czy-u', score:11, total:12, mode:'game',
    finishedAt: Math.max(Date.now(),since), level:1, review:false,
    mistakes:[{topicId:task.topic,word:task.word}], playerName:'NIEKOPIOWAC' };
  const older = { ...round, id:crypto.randomUUID(), finishedAt:since-1 };
  const invalid = { ...round, id:crypto.randomUUID(), mistakes:[{topicId:task.topic,word:'poza-słownikiem'}] };
  const upload = { rounds:[round,older,invalid] };
  assert.deepEqual(decode(post(device,'zapisz',upload,linked.cookie)).saved,[round.id]);
  assert.deepEqual(decode(post(device,'zapisz',upload,linked.cookie)).saved,[round.id]);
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
  assert.equal(get(device,linked.cookie).status,401);
  assert.equal(post(device,'zapisz',upload,linked.cookie).status,401);
  assert.deepEqual(decode(get(parent,freshCookie)).devices,[]);
  assert.equal(decode(post(parent,'wyloguj',{},freshCookie)).ok,true);
  assert.equal(get(parent,freshCookie).status,401);
});
