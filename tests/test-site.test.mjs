import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('test.ortolama.pl ma własną wersję online i offline bez pomiarów i kont', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ortolama-test-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  execFileSync(process.execPath,['build.mjs'], {
    env: {...process.env, ORTOLAMA_TARGET:'test', OUTPUT:dir}
  });
  const read = name => readFileSync(join(dir,name),'utf8');
  assert.match(read('index.html'), /<title>TEST · OrtoLama<\/title>/);
  assert.match(read('index.html'), /noindex/);
  assert.match(read('index.html'), />TEST</);
  assert.match(read('.htaccess'), /X-Robots-Tag "noindex/);
  assert.match(read('quiz/manifest.webmanifest'), /OrtoLama TEST/);
  assert.match(read('quiz/app.js'), /renderQuestion\(/);
  assert.ok(existsSync(join(dir,'quiz/education/catalog.js')));
  assert.equal(existsSync(join(dir,'quiz/education/lesson-preview.js')), false);
  for (const name of ['api','admin','family','rodzic.html','quiz/pomiar.js']) {
    assert.equal(existsSync(join(dir,name)),false,name);
  }
  for (const name of readdirSync(dir,{recursive:true})) {
    assert.doesNotMatch(name, /\.(?:php|pem|sqlite)/i);
    if (/\.(?:js|html|webmanifest)$/.test(name)) {
      assert.doesNotMatch(read(name), /https:\/\/ortolama\.pl|\/api\/|\/family\/|\/admin\/|\/rodzic\.html|statystyki\.|pomiar\.js/);
    }
  }
  const offline = JSON.parse(read('ortolama-sw.js').match(/self\.gameFiles = (\[.*\]);/)[1]);
  assert.ok(offline.includes('/') && offline.includes('/quiz/app.js'));
  for (const path of offline) assert.ok(existsSync(join(dir,path==='/' ? 'index.html' : path)),path);
});
