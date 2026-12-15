import { watch } from 'node:fs';
import { spawn } from 'node:child_process';
let timer, running = false, pending = false;
function sync() {
  if (running) { pending = true; return; }
  running = true;
  const child = spawn('npm', ['run', 'ios:sync'], { stdio: 'inherit' });
  child.on('exit', code => {
    running = false;
    console.log(code === 0 ? 'Zasoby iOS są aktualne.' : 'Synchronizacja nie powiodła się — sprawdź komunikat powyżej.');
    if (pending) { pending = false; sync(); }
  });
}
for (const path of ['src','mobile','capacitor.config.json','build.mjs','scripts/build-ios.mjs']) {
  watch(path, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(sync, 500); });
}
console.log('Śledzę zmiany wspólnych źródeł. Ctrl+C kończy śledzenie.');
sync();
