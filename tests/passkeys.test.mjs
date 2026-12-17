import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, randomBytes, createHash, sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {sandbox,root} from './cgi.mjs';
const {JSDOM}=createRequire(import.meta.url)('jsdom');

const origin='https://ortolama.test';
const sha=bytes=>createHash('sha256').update(bytes).digest();
const hex=value=>Buffer.from(value,'hex');
const encode=bytes=>Buffer.from(bytes).toString('base64url');
const decode=str=>Buffer.from(str,'base64url');
const join=(...bytes)=>Buffer.concat(bytes);

// Niezależny testowy autentykator ES256, bez dostępu do pęku kluczy użytkownika.
function authenticator() {
  const {publicKey, privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const {x,y}=publicKey.export({format:'jwk'});
  const cose=join(hex('a5010203262001215820'),decode(x),hex('225820'),decode(y));
  const rawId=randomBytes(32);
  let userHandle;
  function fields(type,opts,extra={}) {
    const clientDataJSON=Buffer.from(JSON.stringify({type:'webauthn.'+type,origin,
      challenge:opts.challenge,crossOrigin:false,...extra}));
    return {rawId,clientDataJSON};
  }
  function create(opts,{client,flags=0x5d,rp=opts.rp.id}={}) {
    userHandle=decode(opts.user.id);
    // CBOR {fmt:'none',attStmt:{},authData:<rpHash|flags|counter|AAGUID|credentialId|COSE>}
    const auth=join(sha(rp),Buffer.from([flags]),Buffer.alloc(20),hex('0020'),rawId,cose);
    const attestationObject=join(hex('a363666d74646e6f6e656761747453746d74a068617574684461746158'),
      Buffer.from([auth.length]),auth);
    return {...fields('create',opts,client),attestationObject};
  }
  function get(opts,{client,rp=opts.rpId,flags=0x1d,count=0}={}) {
    const base=fields('get',opts,client);
    const n=Buffer.alloc(4);
    n.writeUInt32BE(count);
    const authenticatorData=join(sha(rp),Buffer.from([flags]),n);
    const signature=sign('sha256',join(authenticatorData,sha(base.clientDataJSON)),privateKey);
    return {...base,authenticatorData,signature,userHandle};
  }
  return {create,get,rawId};
}
const wire=fields=>Object.fromEntries(Object.entries(fields).map(([field,bytes])=>[field,encode(bytes)]));
function json(response) {
  assert.equal(response.status,200,response.body.slice(0,120));
  return JSON.parse(response.body);
}
function service(t) {
  const {cgi,login,report,box,password}=sandbox(t);
  const page=cookie=>cgi('/admin/',undefined,cookie?{HTTP_COOKIE:cookie}:{});
  function post(session,action,data={},headers={}) {
    return cgi('/admin/?passkey='+action,new URLSearchParams({csrf:session.csrf,...data}).toString(),
      {HTTP_COOKIE:session.cookie,...headers});
  }
  const cookie=login();
  const admin={cookie,csrf:page(cookie).csrf};
  const key=authenticator();
  const options=()=>json(post(admin,'register-options'));
  const save=()=>json(post(admin,'register',wire(key.create(options()))));
  const challenge=guest=>json(post(guest,'login-options'));
  return {admin,key,options,save,challenge,page,post,cgi,report,box,password};
}

test('tylko administrator może zarejestrować klucz, żądania wymagają CSRF i właściwej domeny',t=>{
  const {admin,key,options,page,post,cgi}=service(t);
  const guest=page();
  assert.doesNotMatch(guest.body,/id="use-key"/);
  assert.match(page(admin.cookie).body,/id="manage-keys"/);
  assert.equal(cgi('/admin/?passkey=login-options').status,405);
  for(const action of ['list','register-options','register','remove','confirm']){
    assert.equal(post(guest,action).status,401);
  }
  assert.equal(post(admin,'register-options',{csrf:'wrong'}).status,403);
  assert.equal(post(admin,'register-options',{},{HTTP_ORIGIN:'https://example.test'}).status,403);
  assert.equal(post(admin,'register-options',{},{HTTP_SEC_FETCH_SITE:'cross-site'}).status,403);
  const opts=options();
  assert.equal(opts.rp.id,'ortolama.test');
  assert.equal(opts.authenticatorSelection.userVerification,'required');
  assert.equal(opts.authenticatorSelection.residentKey,'required');
  assert.equal(opts.authenticatorSelection.authenticatorAttachment,'platform');
  assert.equal(decode(opts.challenge).length,32);
  assert.equal(decode(opts.user.id).length,32);
  assert.equal(post(admin,'register',{...wire(key.create(opts)),rawId:encode(randomBytes(32))}).status,403);
  for(const problem of [{client:{origin:'https://www.ortolama.test'}},{flags:0x41},{rp:'example.test'},{flags:0x55}]){
    assert.equal(post(admin,'register',wire(key.create(options(),problem))).status,403);
  }
  assert.deepEqual(json(post(admin,'list')).keys,[]);
});

test('logowanie, synchronizowany klucz z licznikiem 0, potwierdzenie hasła i natychmiastowe usunięcie dostępu',t=>{
  const {admin,key,options,save,challenge,page,post,cgi,report,password}=service(t);
  const {keys}=save();
  assert.equal(keys.length,1);
  assert.deepEqual(options().excludeCredentials,[{type:'public-key',id:encode(key.rawId)}]);
  assert.equal(post(admin,'register',wire(key.create(options()))).status,409);
  const guest=page();
  assert.match(guest.body,/id="use-key"/);
  const begin=challenge(guest);
  assert.equal(begin.userVerification,'required');
  assert.equal(begin.allowCredentials,undefined);
  assert.equal(begin.user,undefined);
  const valid=wire(key.get(begin));
  const logged=post(guest,'login',valid);
  assert.equal(json(logged).ok,true);
  assert.ok(logged.cookie && logged.cookie!==guest.cookie);
  assert.ok(report(logged.cookie).days);
  assert.equal(cgi('/admin/?dane=7',undefined,{HTTP_COOKIE:guest.cookie}).status,401);
  const current={cookie:logged.cookie,csrf:page(logged.cookie).csrf};
  assert.notEqual(current.csrf,guest.csrf);
  assert.equal(post(current,'register-options').status,428);
  assert.equal(post(current,'remove',{id:keys[0].id}).status,428);
  assert.equal(post(current,'confirm',{password:'zle'}).status,422);
  const fresh=post(current,'confirm',{password});
  assert.equal(json(fresh).fresh,true);
  assert.notEqual(fresh.cookie,current.cookie);
  const other=page();
  const second=post(other,'login',wire(key.get(challenge(other))));
  assert.equal(json(second).ok,true);
  const owner={cookie:fresh.cookie,csrf:json(fresh).csrf};
  assert.ok(json(post(owner,'list')).keys[0].used);
  assert.deepEqual(json(post(owner,'remove',{id:keys[0].id})).keys,[]);
  assert.equal(cgi('/admin/?dane=7',undefined,{HTTP_COOKIE:second.cookie}).status,401);
  assert.doesNotMatch(page().body,/id="use-key"/);
  const revoked=page();
  assert.equal(post(revoked,'login',wire(key.get(challenge(revoked)))).status,403);
  assert.ok(report(owner.cookie).days);
});

test('podpis, weryfikacja użytkownika, domena, wygaśnięcie i jednorazowość wyzwania',t=>{
  const {key,save,challenge,page,post,box}=service(t);
  save();
  const guest=page();
  for(const problem of [{flags:0x19},{flags:0x1c},{flags:0x05},{rp:'other.test'},
    {client:{type:'webauthn.create'}},{client:{origin:'https://sub.ortolama.test'}},
    {client:{crossOrigin:true}},{client:{topOrigin:'https://other.test'}},{client:{challenge:'abc'}}]){
    const response=wire(key.get(challenge(guest),problem));
    assert.equal(post(guest,'login',response).status,403,JSON.stringify(problem));
  }
  for(const field of ['userHandle','rawId','signature']){
    const valid=wire(key.get(challenge(guest)));
    assert.equal(post(guest,'login',{...valid,[field]:encode(randomBytes(32))}).status,403);
    assert.equal(post(guest,'login',valid).status,403);
  }
  const expected=wire(key.get(challenge(guest)));
  const other=page();
  challenge(other);
  assert.equal(post(other,'login',expected).status,403);
  const file=box+'/sess_'+guest.cookie.split('=')[1];
  const session=readFileSync(file,'utf8');
  const expired=session.replace(/"until";i:\d+;/,'"until";i:1;');
  assert.notEqual(session,expired);
  writeFileSync(file,expired);
  assert.equal(post(guest,'login',expected).status,403);
  const signed=wire(key.get(challenge(guest),{count:1}));
  assert.equal(post(guest,'login',signed).status,200);
  assert.equal(post(other,'login',wire(key.get(challenge(other),{count:1}))).status,403);
  assert.equal(post(other,'login',wire(key.get(challenge(other),{count:2}))).status,200);
});

test('przyciski panelu i ekran logowania obsługują dodanie, anulowanie, ponowną próbę i usunięcie',async t=>{
  const {admin,key,cgi,page,report,password}=service(t);
  const script=readFileSync(root+'/dist/admin/keys.js','utf8');
  let cancel=true;
  const credentials={
    async create({publicKey:opts}) {
      assert.equal(encode(opts.user.id).length,43);
      assert.equal(opts.challenge.length,32);
      const {rawId,...response}=key.create({...opts,challenge:encode(opts.challenge),user:{id:encode(opts.user.id)}});
      return {type:'public-key',rawId,response};
    },
    async get({publicKey:opts}) {
      if (cancel) throw new DOMException('Anulowano','NotAllowedError');
      const {rawId,...response}=key.get({...opts,challenge:encode(opts.challenge)});
      return {type:'public-key',rawId,response};
    }
  };
  function ui(cookie,available=true,route='/admin/') {
    const r=cgi(route,undefined,cookie ? {HTTP_COOKIE:cookie} : {});
    const {window:w}=new JSDOM(r.body,{url:origin+'/admin/',runScripts:'outside-only'});
    t.after(()=>w.close());
    const state={cookie:r.cookie||cookie};
    Object.defineProperty(w,'isSecureContext',{value:true});
    if(available) {
      w.PublicKeyCredential=class {};
      Object.defineProperty(w.navigator,'credentials',{value:credentials});
    }
    Object.defineProperty(w.navigator,'platform',{value:'MacIntel'});
    w.confirm=()=>true;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.fetch=async (path,opts)=>{
      assert.equal(opts.method,'POST');
      assert.equal(opts.mode,'same-origin');
      const out=cgi(path,opts.body.toString(),{HTTP_COOKIE:state.cookie});
      if(out.cookie) state.cookie=out.cookie;
      return {ok:out.status===200,status:out.status,json:()=>json(out)};
    };
    w.Function('location',script)({replace:href=>{state.redirect=href;}});
    const $=s=>w.document.querySelector(s);
    return {state,$,click:async s=>{$(s).click();await new Promise(r=>setImmediate(r));}};
  }
  const first=ui();
  assert.equal(first.$('#method-name').textContent,'Touch ID');
  const enrollment=ui(admin.cookie,true,'/admin/?ustaw=klucz');
  assert.equal(enrollment.$('#key-label').textContent,'Włącz Touch ID');
  assert.equal(enrollment.$('#key-login').hidden,false);
  const panel=ui(admin.cookie);
  await panel.click('#manage-keys');
  assert.equal(panel.$('#add-key').hidden,false);
  await panel.click('#add-key');
  assert.ok(panel.$('#key-list button'));
  assert.match(panel.$('#key-status').textContent,/Klucz dodany/);
  const fallback=ui(null,false);
  assert.equal(fallback.$('#key-login').hidden,true);
  assert.ok(fallback.$('#password').required);
  const login=ui();
  assert.equal(login.$('#key-login').hidden,false);
  assert.equal(login.$('#key-label').textContent,'Zaloguj się przez Touch ID');
  assert.equal(login.$('#password-login').hidden,true);
  await login.click('#switch-login');
  assert.equal(login.$('#password-login').hidden,false);
  assert.equal(login.$('#key-login').hidden,true);
  await login.click('#switch-login');
  await login.click('#use-key');
  assert.match(login.$('#key-status').textContent,/Nie potwierdzono/);
  assert.equal(login.$('#use-key').disabled,false);
  cancel=false;
  await login.click('#use-key');
  assert.equal(login.state.redirect,'/admin/');
  assert.ok(report(login.state.cookie).days);
  const after=ui(login.state.cookie);
  await after.click('#manage-keys');
  assert.equal(after.$('#add-key').hidden,true);
  assert.equal(after.$('#key-confirm').hidden,false);
  after.$('#key-password').value=password;
  await after.click('#key-confirm button');
  assert.equal(after.$('#key-password').value,'');
  assert.equal(after.$('#key-list button').hidden,false);
  await after.click('#key-list button');
  assert.equal(after.$('#key-empty').hidden,false);
  assert.doesNotMatch(page().body,/id="use-key"/);
  const freshLogin=ui(admin.cookie,true,'/admin/?raport=tydzien&ustaw=klucz');
  await freshLogin.click('#use-key');
  assert.equal(freshLogin.state.redirect,'/admin/?raport=tydzien');
  const back=ui(null,true,'/admin/?raport=tydzien');
  await back.click('#use-key');
  assert.equal(back.state.redirect,'/admin/?raport=tydzien');
  assert.match(cgi(back.state.redirect,undefined,{HTTP_COOKIE:back.state.cookie}).body,/Tydzień w grze/);
});

test('zwykły link do raportu używa panelu, konfiguracja wymaga zalogowania, kod jest tylko dla automatu',t=>{
  const {cgi,password}=sandbox(t);
  const fromReport=cgi('/admin/tydzien.php');
  assert.equal(fromReport.status,303);
  assert.match(fromReport.headers,/Location: \/admin\/\?raport=tydzien/i);
  assert.doesNotMatch(fromReport.body,/Podpis|Wyzwanie|<samp>|Tydzień w grze/);
  const route='/admin/?raport=tydzien';
  const guest=cgi(route);
  assert.match(guest.body,/Hasło do panelu/);
  assert.doesNotMatch(guest.body,/Tydzień w grze|<samp>/);
  assert.equal(cgi('/admin/tydzien.php?automat=1').status,404); // domena testowa
  assert.equal(cgi('/admin/tydzien.php','proof=abc').status,405);
  const reply=cgi(route,new URLSearchParams({csrf:guest.csrf,password}).toString(),{HTTP_COOKIE:guest.cookie});
  assert.equal(reply.status,303);
  assert.match(reply.headers,/Location: \/admin\/\?raport=tydzien&ustaw=klucz/i);
  const session={HTTP_COOKIE:reply.cookie};
  const setup=route+'&ustaw=klucz';
  assert.doesNotMatch(cgi(setup).body,/data-action="register"/);
  assert.match(cgi(setup,undefined,session).body,/data-action="register"/);
  const weekly=cgi(route,undefined,session);
  assert.equal(weekly.status,200);
  assert.match(weekly.body,/Tydzień w grze/);
  assert.doesNotMatch(weekly.body,/Podpis dla tej sesji|<samp>/);
  assert.match(weekly.body,/Wróć do panelu/);
  assert.match(cgi('/admin/',undefined,session).body,/id="manage-keys"/);
});
