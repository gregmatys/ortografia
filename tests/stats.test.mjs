import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sandbox,bank } from './cgi.mjs';
import { idZadania, licznik, wejscie } from '../pomiar.js';
import { mediana, zadania, tabela, suma } from '../admin/model.js';
import { topics, listeningPairs } from '../dist/quiz/quiz-topics.js';

const src = {source:'facebook',campaign:'rodzice',medium:'social'};
const visit={type:'visit',...src};
const start={type:'start',topic:'miks',mode:'game',level:1,length:12,review:false};
const task=Object.keys(bank.tasks).find(id=>id.includes('cię[ż]ar'));
const answer={...start,type:'answer',index:0,ms:1230,choice:'rz',hint:true,task};

test('właściciel, wygaśnięcie sesji, ochrona odczytu i formularzy',t=>{
  const {cgi,login,report}=sandbox(t);
  const guest=cgi('/admin/');
  assert.match(guest.headers,/secure; HttpOnly; SameSite=Strict/i);
  assert.match(guest.headers,/no-store/i);
  assert.equal(cgi('/admin/?dane=7').status,401);
  assert.equal(cgi('/admin/','password=x').status,403);
  assert.equal(cgi('/admin/','csrf='+guest.csrf+'&password=x',{HTTP_COOKIE:guest.cookie}).status,401);
  assert.equal(cgi('/admin/',undefined,{ORTOLAMA_CONFIG:'/nonexistent/ol.php'}).status,503);
  const cookie=login();
  const panel=cgi('/admin/',undefined,{HTTP_COOKIE:cookie});
  assert.match(panel.body,/Trudność słów/);
  assert.equal(cgi('/admin/?dane=2000',undefined,{HTTP_COOKIE:cookie}).status,400);
  assert.equal(Object.keys(report(cookie,'7').days).length,7);
  assert.equal(Object.keys(report(cookie,'yesterday').days).length,1);
  assert.equal(cgi('/admin/','logout=1&csrf='+panel.csrf,{HTTP_COOKIE:cookie}).status,303);
  assert.equal(cgi('/admin/?dane=7',undefined,{HTTP_COOKIE:cookie}).status,401);
});

test('formularze i pomiar zachowują Origin, bez przekazywania ścieżki ani parametrów strony', t=>{
  const {cgi,emit}=sandbox(t);
  assert.match(cgi('/admin/').headers,/Referrer-Policy: strict-origin/i);
  assert.match(readFileSync(new URL('../dist/.htaccess',import.meta.url),'utf8'),/Referrer-Policy strict-origin/i);
  assert.equal(emit(visit,{HTTP_ORIGIN:'null'}).status,403);
  const request = t.mock.method(globalThis,'fetch',async()=>({status:204}));
  globalThis.document={referrer:'',hidden:false,addEventListener(){}};
  globalThis.location=new URL('https://ortolama.pl/?utm_source=qr&q=test-private');
  licznik().otwarcie();
  const [path,opts]=request.mock.calls[0].arguments;
  assert.equal(path,'/api/pomiar.php');
  assert.equal(opts.mode,'same-origin');
  assert.equal(opts.referrerPolicy,'strict-origin');
  assert.ok(!opts.body.includes('test-private'));
});

test('źródła i kampanie bez pełnych adresów i przypadkowych wartości',()=>{
  assert.deepEqual(wejscie('https://ortolama.test/?utm_source=facebook&utm_medium=social&utm_campaign=rodzice',''),src);
  assert.equal(wejscie('https://ortolama.test/','https://www.google.pl/search?q=tekst').source,'google');
  assert.equal(wejscie('https://ortolama.test/','https://notgoogle.pl/?q=tekst').source,'inne');
  assert.deepEqual(wejscie('https://ortolama.test/?utm_campaign=prywatny-tekst',''),{source:'brak',campaign:'inne',medium:''});
});
test('serwer odrzuca obce pochodzenie, dodatkowe pola i niepoprawne dane quizu',t=>{
  const {emit,cgi,login,report}=sandbox(t);
  assert.equal(emit(visit,{HTTP_ORIGIN:'https://example.test'}).status,403);
  assert.equal(emit(visit,{HTTP_SEC_FETCH_SITE:'cross-site'}).status,403);
  assert.equal(emit(visit,{CONTENT_TYPE:'text/plain'}).status,415);
  assert.equal(cgi('/api/pomiar.php').status,405);
  for (const extra of [{ms:-1},{ms:123000},{index:12},{hint:'tak'},{task:'abc'},{name:'imię'},{topic:'pary'},{level:0},{choice:'ó'},{nonce:'123'},{mode:'timed'},{source:'https://foo'}])
    assert.equal(emit({...answer,...extra}).status,400,JSON.stringify(extra));
  assert.equal(emit({...visit,source:'nieznane'}).status,400);
  assert.equal(report(login()).tasks.length,0);
});
test('liczniki są poprawne dla 3 luk, powtórek, niedokończonych rund, duplikatów i podpowiedzi',t=>{
  const {emit,report,login,box}=sandbox(t);
  const send=e=>assert.equal(emit(e).status,204,JSON.stringify(e));
  send(visit); send(start);
  const e={...answer,...src,nonce:crypto.randomUUID()};
  send(e); send(e);
  send({...answer,choice:'ż',hint:false,ms:2460,index:11});
  send({...start,length:1,review:true});
  send({...answer,length:1,review:true,ms:800,choice:'ż'});
  const ids=Object.keys(bank.tasks).filter(id=>bank.tasks[id].word==='ciężar' && id!==task);
  assert.equal(ids.length,2);
  for (const id of ids) send({...answer,task:id,choice:bank.tasks[id].answer,ms:null});
  const data=report(login());
  assert.equal(data.tasks.length,3);
  assert.equal(data.sources[0].active,1);
  assert.equal(data.sources[0].visits,1);
  assert.equal(suma(Object.values(data.days),'networks'),1);
  assert.equal(data.rounds[0].finished,2);
  assert.equal(data.rounds[0].starts,2);
  assert.equal(data.rounds[0].answers,5);
  const row=zadania(data,{mode:'game'}).find(r=>r.id===task);
  assert.equal(row.rate,.5);assert.equal(row.n,2);assert.equal(row.help,.5);assert.equal(row.fixed,1);
  assert.equal(row.mistake,'rz');assert.equal(row.median,1.85);assert.equal(row.mean,1.845);
  assert.equal(tabela([row],{small:false,query:''}).length,0);
  assert.equal(tabela([{...row,n:100}],{small:false,query:'ciezar'}).length,1);
  assert.equal(zadania(data,{level:'3'}).length,0);
  assert.equal(mediana({'12':2,'14':3}),1.4);
  assert.ok(!JSON.stringify(data).includes(e.nonce));
  if(!process.env.OL_TEST_DSN){
    const raw=readFileSync(box+'/statystyki.sqlite','latin1');
    assert.ok(!raw.includes('192.0.2.6')&&!raw.includes(e.nonce));
  }
});
test('każda luka ma osobny kod, pary, nauka i poziomy przekazują poprawne dane',t=>{
  const {emit,report,login}=sandbox(t);
  const tasks=[...topics,listeningPairs].flatMap(t=>t.questions);
  assert.equal(new Set(tasks.map(idZadania)).size,tasks.length);
  const events=[];
  globalThis.document={referrer:'',hidden:false,addEventListener(){}};
  globalThis.location={href:'https://ortolama.test/'};
  const m=licznik(event=>events.push(event));
  m.otwarcie();m.otwarcie();
  for (const [q,mode,level] of [[listeningPairs.questions[0],'game',null],[tasks[0],'learn',null],
    [tasks.find(q=>q.minimumLevel===3),'timed',3]]) {
    m.runda(q.topicId,mode,level,false,mode==='learn'?4:12);
    m.pytanie(q);m.odpowiedz(q.answer,0);m.odpowiedz(q.answer,0);
    m.runda(q.topicId,mode,null,true,1);
    m.pytanie(q);m.odpowiedz(q.answer,0);
  }
  assert.equal(events.length,13);
  assert.equal(events.filter(e=>e.source).length,2);
  for(const e of events) assert.equal(emit(e).status,204,JSON.stringify(e));
  const result=report(login());
  assert.equal(result.tasks.length,3);
  assert.equal(suma(result.tasks,'fixed'),3);
});

test('pominięcie odpowiedzi poza widoczną kartą w statystyce czasu',()=>{
  let hide;
  globalThis.document={referrer:'',hidden:false,addEventListener(_,cb){hide=cb;}};
  globalThis.location={href:'https://ortolama.test/'};
  const events=[];
  const measure=licznik(event=>events.push(event));
  measure.otwarcie();
  const q=topics[0].questions[0];
  measure.runda(q.topicId,'game',1,false,12);
  measure.pytanie(q);measure.podpowiedz();
  document.hidden=true; hide();
  document.hidden=false; hide();
  measure.odpowiedz(q.answer,0);
  assert.equal(events.at(-1).ms,null);
  assert.equal(events.at(-1).hint,true);
  measure.pytanie(q); measure.odpowiedz(q.answer,1);
  assert.equal(events.at(-1).hint,false);
  assert.equal(typeof events.at(-1).ms,'number');
});
test('po 10 nieudanych próbach ograniczane jest tempo logowania',t=>{
  const {cgi}=sandbox(t);
  const a=cgi('/admin/');
  for (let i=0;i<11;i++) {
    const b=cgi('/admin/','password=bledne&csrf='+a.csrf,{HTTP_COOKIE:a.cookie});
    assert.equal(b.status,i===10?429:401);
  }
});
test('brak wysyłki z aplikacji mobilnej, ChatGPT Sites i obcych domen',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>({status:204}));
  globalThis.document={referrer:'',hidden:false,addEventListener(){}};
  for (const url of ['capacitor://localhost/','https://ortografia.example.chatgpt.site/','https://ortolama.pl.example.org/']) {
    globalThis.location=new URL(url);
    const m=licznik();
    m.otwarcie();
    m.runda('miks','game',1,false,12);
    m.pytanie(topics[0].questions[0]);
    m.odpowiedz('n',0);
  }
  assert.equal(fetch.mock.callCount(),0);
  globalThis.location=new URL('https://ortolama.pl/');
  licznik().otwarcie();
  assert.equal(fetch.mock.callCount(),1);
});
