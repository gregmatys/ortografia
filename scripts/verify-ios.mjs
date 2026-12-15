import { readdirSync, readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
const config = JSON.parse(readFileSync('capacitor.config.json'));
assert.equal(config.appId, 'pl.ortolama.app');
assert.equal(config.server.url, undefined);
assert.equal(config.webDir, 'dist-ios');
function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir,e.name)) : [join(dir,e.name)]); }
const files = walk('dist-ios');
for (const file of files) {
  assert.ok(!/\.(php|sqlite|pem|map)$/.test(file), 'Plik serwera lub prywatny: '+file);
  assert.ok(!/\/(pomiar\.js|admin|api|ios|node_modules)\//.test(file));
  if (!/\.(js|css|html)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  assert.ok(!/googletagmanager|google-analytics|gtag\s*\(|\/api\/(pomiar|wyniki)|statystyki\./.test(text), 'Pomiar w iOS: '+file);
  for (const [, path] of text.matchAll(/(?:src|href)=["'](\/quiz\/[^"'#?]+)|url\(["']?(\/quiz\/[^"')?#]+)/g)) {
    if (path) assert.ok(existsSync('dist-ios'+path), 'Brak zasobu '+path);
  }
}
assert.ok(!existsSync('dist-ios/quiz/pomiar.js'));
assert.ok(!existsSync('dist-ios/api'));
assert.ok(readFileSync('dist-ios/index.html','utf8').includes("connect-src 'none'"));
console.log('Audyt pakietu iOS: lokalne zasoby, brak API/statystyk/PHP, poprawny Bundle ID.');
