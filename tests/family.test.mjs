import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { bank, latestParentMail, sandbox } from './cgi.mjs';

const parent = '/api/rodzic.php';
const device = '/api/postepy-urzadzenia.php';
const action = (route, name) => route + '?akcja=' + name;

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
    assert.ok(html.includes('src="https://ortolama.test/family/kropka-chustka-mail.png" alt="Kropka w chustce"'));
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
