import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const bank = JSON.parse(readFileSync(root+'/dist/api/katalog.json','utf8'));

export function latestParentMail(raw) {
  const message = raw.replaceAll('\r\n', '\n');
  const boundary = [...message.matchAll(/^Content-Type: multipart\/alternative; boundary="([^"\n]+)"$/gmi)].at(-1);
  assert.ok(boundary, 'Brakuje wiadomości z kodem.');
  const [, plain, html, closing] = message.slice(boundary.index).split('\n--' + boundary[1]);
  assert.ok(closing?.startsWith('--'), 'Brakuje zakończenia wiadomości.');

  function decode(part, format) {
    const header = `\nContent-Type: text/${format}; charset=UTF-8\nContent-Transfer-Encoding: quoted-printable\n\n`;
    assert.ok(part?.startsWith(header), 'Brakuje części ' + format);
    const bytes = part.slice(header.length).replace(/=\n/g, '')
      .replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
    return Buffer.from(bytes, 'latin1').toString('utf8');
  }

  return { plain: decode(plain, 'plain'), html: decode(html, 'html') };
}

export function sandbox(t) {
  const box=mkdtempSync(tmpdir()+'/ortolama-test-');
  t.after(()=>rmSync(box,{recursive:true,force:true}));
  const password=randomBytes(24).toString('hex');
  const origin='https://ortolama.test';
  const env = { PATH: process.env.PATH, ORTOLAMA_CONFIG: box+'/config.php', ...(
    process.env.OL_TEST_DSN?{ORTOLAMA_DSN:process.env.OL_TEST_DSN,ORTOLAMA_DB_USER:process.env.OL_TEST_USER||'root'}:{}) };
  const setup=spawnSync(process.env.PHP || 'php',[root+'/configure.php',box,origin],{input:password,encoding:'utf8',env});
  assert.equal(setup.status,0,setup.stderr);
  const capture = box+'/mail';
  writeFileSync(capture, '');
  const captureScript = box+'/capture-mail';
  writeFileSync(captureScript, '#!/bin/sh\ncat >> "$OL_TEST_MAIL"\n', {mode:0o700});
  function cgi(path,body,options={}) {
    const [url,query='']=path.split('?');
    const script=url==='/admin/'?'/admin/index.php':url;
    const method=body===undefined?'GET':'POST';
    const input=typeof body==='object'?JSON.stringify(body):body||'';
    const result=spawnSync(process.env.PHP_CGI || 'php-cgi',['-d','session.save_path='+box,'-d','display_errors=0','-d','sendmail_path='+captureScript],{input,encoding:'utf8',maxBuffer:10e6,env:{
      ...env, OL_TEST_MAIL:capture, REDIRECT_STATUS:'200',GATEWAY_INTERFACE:'CGI/1.1',SERVER_PROTOCOL:'HTTP/1.1',REQUEST_URI:path,
      SCRIPT_FILENAME:root+'/dist'+script,SCRIPT_NAME:script,DOCUMENT_ROOT:root+'/dist',QUERY_STRING:query,
      HTTP_HOST:'ortolama.test',HTTPS:'on',HTTP_ORIGIN:origin,HTTP_SEC_FETCH_SITE:'same-origin',REMOTE_ADDR:'192.0.2.6',
      CONTENT_TYPE:typeof body==='object'?'application/json':'application/x-www-form-urlencoded',
      CONTENT_LENGTH:String(Buffer.byteLength(input)),REQUEST_METHOD:method,...options,
    }});
    assert.equal(result.status,0,result.stderr);
    assert.ok(!result.stderr.includes('Fatal error'),result.stderr);
    const [headers,...rest]=result.stdout.split(/\r?\n\r?\n/);
    const status=+(headers.match(/^Status: (\d+)/mi)?.[1]||200);
    return {status,headers,body:rest.join('\n\n'),cookie:headers.match(/Set-Cookie: ([^;]+)/i)?.[1],
      csrf:result.stdout.match(/name="csrf" value="([a-f0-9]+)"/)?.[1]};
  }
  function login() {
    const form=cgi('/admin/');
    assert.equal(form.status,200);
    assert.ok(form.csrf);
    const auth=cgi('/admin/',new URLSearchParams({csrf:form.csrf,password}).toString(),{HTTP_COOKIE:form.cookie});
    assert.equal(auth.status,303,auth.headers);
    assert.ok(auth.cookie && auth.cookie!==form.cookie);
    return auth.cookie;
  }
  function report(cookie,days='30') {
    const r=cgi('/admin/?dane='+days,undefined,{HTTP_COOKIE:cookie});
    assert.equal(r.status,200,r.headers);
    return JSON.parse(r.body);
  }
  function emit(e,options) {return cgi('/api/pomiar.php',{nonce:crypto.randomUUID(),...e},options);}
  return {cgi,emit,login,report,box,password,mail:()=>readFileSync(capture,'utf8')};
}
