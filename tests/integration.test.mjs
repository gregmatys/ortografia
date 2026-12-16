import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import {root,sandbox,bank} from './cgi.mjs';
import {suma,szukaj,tabela} from '../admin/model.js';
const {JSDOM} = createRequire(import.meta.url)('jsdom');

function dom(file) {
  const d=new JSDOM(readFileSync(root+'/dist/'+file,'utf8'),{url:'http://localhost/?utm_source=qr&utm_campaign=szkola',pretendToBeVisual:true});
  const w=d.window;
  w.matchMedia=()=>({matches:true});w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLMediaElement.prototype.play=async()=>{};
  w.HTMLMediaElement.prototype.pause=()=>{};
  w.HTMLMediaElement.prototype.load=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  for (const k of ['window','location','document','Image','localStorage','sessionStorage','Option','Audio','AbortController'])
    Object.defineProperty(globalThis,k,{value:w[k],configurable:true});
  return w;
}
test('podgląd linku i ikony strony działają bez uruchamiania gry',()=>{
  const {window}=new JSDOM(readFileSync(root+'/dist/index.html','utf8'),{url:'https://ortolama.pl/'});
  const head=window.document.head;
  const meta=key=>head.querySelector(`meta[property="${key}"],meta[name="${key}"]`).content;
  assert.equal(meta('og:url'),window.location.href);
  const image=new URL(meta('og:image'));
  assert.equal(image.origin,window.location.origin);
  assert.equal(meta('twitter:image'),image.href);
  assert.equal(meta('twitter:card'),'summary_large_image');
  assert.ok(meta('og:image:alt'));
  assert.equal(readFileSync(root+'/dist'+image.pathname).readUInt16BE(),0xffd8);
  for (const rel of ['icon','apple-touch-icon']) {
    const icons=head.querySelectorAll(`link[rel="${rel}"]`);
    assert.ok(icons.length);
    for (const icon of icons) assert.ok(readFileSync(root+'/dist'+new URL(icon.href).pathname).length);
  }
  window.close();
});

test('panel wyszukuje fragment słowa niezależnie od wielkości liter i polskich znaków',()=>{
  const rows=['król','królik','ul'].map(word=>({word,n:1}));
  const found=tabela(rows,{query:'KROL',small:true,sort:'word',dir:1});
  assert.deepEqual(found.map(r=>r.word),['król','królik']);
});

test('pełna runda z podpowiedzią, zapis lokalny, powtórka, przerwanie gry i odczyt raportu w panelu',async t=>{
  const {cgi,login,report}=sandbox(t);
  const win=dom('index.html');
  t.after(()=>win.close());
  const $=s=>document.querySelector(s);
  const all=s=>[...document.querySelectorAll(s)];
  const calls=[];
  globalThis.fetch=async(path,opt)=>{
    const data=JSON.parse(opt.body);
    const r=cgi(path,data);
    calls.push({path, status:r.status,data,options:opt});
    return {status:r.status};
  };
  localStorage.setItem('ortografia-efekty-dzwiekowe','off');
  const timers=[];
  win.setTimeout=cb=>timers.push(cb);
  await import('../dist/quiz/app.js');
  assert.equal(all('[data-topic]').length,12);
  $('#choose-topic').click();
  $('[data-topic="o-czy-u"]').click();
  $('#kropka-tip').click();
  // Dwie celowe pomyłki pozwalają przerwać powtórkę po pierwszej odpowiedzi.
  const taskBank=Object.values(bank.tasks).filter(q=>q.topic==='o-czy-u');
  for(let i=0;i<12;i++){
    const task=taskBank.find(q=>q.before===$('#word-before').textContent && q.after===$('#word-after').textContent);
    all('#answer-grid button').find(button=>(button.dataset.answer===task.answer)===(i>=2)).click();
    assert.equal(timers.length,1);
    timers.shift()();
  }
  assert.equal($('#result-screen').hidden,false);
  $('#result-home').click();
  assert.equal($('#home-path .here .path-number').textContent,'2');
  assert.equal($('#player-form').hidden,true);
  const saved=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key=>key.startsWith('ortografia-runda-v1:'))));
  assert.equal(saved.mistakes.length,2);
  $('#my-progress-button').click();
  $('#edit-player-button').click();
  $('#player-name').value='TylkoLokalnie';
  $('#player-form').dispatchEvent(new win.Event('submit',{cancelable:true}));
  assert.equal($('#my-progress-name').textContent,'TylkoLokalnie');
  $('#my-progress-back').click();
  $('#choose-topic').click();
  assert.equal($('#retry-mistakes-button').hidden,false);
  $('#retry-mistakes-button').click();
  assert.equal($('#quiz-screen').hidden,false);
  $('#answer-grid button').click();
  $('#quiz-back').click();
  assert.ok(calls.every(c=>c.status===204&&c.path==='/api/pomiar.php'&&c.options.credentials==='omit'));
  assert.ok(calls.every(c=>!c.options.body.includes('TylkoLokalnie')));
  assert.equal(calls.filter(c=>c.data.type==='answer').length,13);
  assert.equal(calls.filter(c=>c.data.hint).length,1);
  const cookie=login();
  const result=report(cookie);
  assert.equal(suma(result.tasks,'reviews'),1);
  assert.equal(suma(result.tasks,'n'),12);
  assert.equal(suma(result.tasks,'errors'),2);
  assert.equal(suma(result.tasks,'hintErrors'),1);
  assert.equal(suma(result.rounds,'starts'),2);
  assert.equal(suma(result.rounds,'finished'),1);
  assert.equal(result.sources[0].active,1);
  assert.equal(result.sources[0].source,'qr');

  const panel=dom('admin/panel.html');
  t.after(()=>panel.close());
  globalThis.fetch=async path=>{
    const r=cgi(path,undefined,{HTTP_COOKIE:cookie});
    return {ok:r.status===200,status:r.status,json:()=>JSON.parse(r.body)};
  };
  await import('../dist/admin/panel.js');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal($('#status').hidden,true);
  assert.equal($('#empty').hidden,false);
  $('#reset').click();
  assert.equal(all('#rows tr').length,12);
  $('#rows .word').click();
  assert.equal($('#detail').open,true);
  assert.match($('#details').textContent,/Mediana/);
  $('#detail').close();
  // W tej samej losowej rundzie mogą pojawić się np. „król” i „królik”.
  const words=all('#rows .word').map(button=>button.textContent);
  const query=words[0];
  $('#query').value=query;
  $('#query').dispatchEvent(new panel.Event('input'));
  assert.deepEqual(all('#rows .word').map(button=>button.textContent),
    words.filter(word=>szukaj(word).includes(szukaj(query))));
  $('[data-tab="traffic"]').click();
  assert.equal(all('.chart button').length,30);
  $('#range').value='today';
  await $('#range').onchange();
  assert.equal(all('.chart button').length,1);
  $('[data-tab="sources"]').click();
  assert.match($('#sources').textContent,/Kod QR/);
  assert.match($('#sources').textContent,/szkola/);
});
