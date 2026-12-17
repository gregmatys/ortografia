import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { idZadania, sources, campaigns, media } from './pomiar.js';

const root = dirname(fileURLToPath(import.meta.url));
const mobile = process.env.ORTOLAMA_TARGET === 'ios';
const dir = mobile ? root+'/src' : resolve(process.env.QUIZ_ROOT || (existsSync(root+'/src/app/quiz.html') ? root+'/src' : root + '/../.sites-checkout'));
const output = resolve(process.env.OUTPUT || root + (mobile ? '/dist-ios' : '/dist'));
const bank = resolve(dir,'public/quiz');
// Archiwum OVH zawiera pełny zestaw zasobów raz, w gotowym katalogu WWW.
if (dir === root+'/src' && !existsSync(bank+'/quiz-topics.js')) {
  cpSync(root+'/dist/quiz',bank,{recursive:true,force:false,
    filter:f=>!['typefaces','pomiar.js','app.js','recording.js','manifest.webmanifest'].includes(f.split('/').pop())});
}
const {topics, listeningPairs, mixedTopic} = await import(pathToFileURL(bank+'/quiz-topics.js'));
const { roundLength } = await import(pathToFileURL(bank+'/quiz-rules.js'));
const meta = { sources, campaigns, media, topics: {}, tasks: {} };
for (const topic of [...topics, listeningPairs, mixedTopic]) {
  meta.topics[topic.id] = { title: topic.title, size: roundLength(topic) };
  if (topic === mixedTopic) continue;
  for (const q of topic.questions) {
    const key = idZadania(q);
    if (meta.tasks[key] || !q.options.includes(q.answer)) throw Error('Błąd katalogu ' + key);
    meta.tasks[key] = { topic: q.topicId, word: q.word, before: q.before, after: q.after,
      answer: q.answer, options: q.options, min: q.minimumLevel ?? 1 };
  }
}
function replaceOne(content, from, to) {
  if (content.split(from).length !== 2) throw Error('Sprawdź integrację gry przy ' + from.slice(0,55));
  return content.replace(from, () => to);
}
const read = file => readFileSync(file, 'utf8');
let app = read(bank+'/app.js');
const legacyRecording = app.includes('async function recordResult(round) {');
const inject = (at, code) => { app = replaceOne(app, at, at + '\n' + code); };
if (!mobile) {
inject('  renderCombo();\n  setScreen("quiz");', '  statystyki.runda(topic.id, mode, state.sourceLevel ?? state.level, isMistakeRound, state.questions.length, resuming);');
inject('function renderQuestion(restoreHint = false) {','  statystyki.pytanie(state.questions[state.currentIndex]);\n  if (restoreHint) statystyki.podpowiedz();');
inject('  const choice = chosenButton.dataset.answer;','  statystyki.odpowiedz(choice, state.currentIndex);');
inject('  const open = elements.kropkaTip.getAttribute("aria-expanded") !== "true";','  if (open) statystyki.podpowiedz();');
inject('renderTopics();','statystyki.otwarcie();');
}
// Starsze źródła wskazane przez QUIZ_ROOT odwołują się jeszcze do zapisu w Sites.
if (legacyRecording) {
  const removeBlock = (from, until) => {
    const pos = app.indexOf(from), end = app.indexOf(until, pos + from.length);
    if (pos < 0 || end < 0) throw Error('Sprawdź integrację zapisu: ' + from);
    app = app.slice(0,pos) + app.slice(end);
  };
  removeBlock('      if (state.name) {\n        const snapshot = roundPayload(state);','\n    }\n  } else {\n    state.streak');
  removeBlock('async function recordResult(round) {','function retryMistakes() {');
  app = app.replace(', saveRound }', ' }').replace('clearPendingRound, ', '').replace('pendingRounds, queueRound, ', '')
    .replace('  void recordResult(round);','')
    .replace(/^.*(?:recordResult\(state\)|syncPendingRounds\(\)).*$/gm,'');
}
if (/\b(?:syncRound|syncPendingRounds|recordResult|roundPayload|queueRound|saveRound)\b/.test(app)) throw Error('Niekompletna integracja');
const stamp = text => createHash('sha256').update(text).digest('hex').slice(0,12);
const measurement = read(root+'/pomiar.js');
if (!mobile && existsSync(bank+'/offline-worker.js')) app += `
if (window.navigator.serviceWorker) {
  window.navigator.serviceWorker.register("/ortolama-sw.js").catch(() => {
    // Prywatne okno lub brak miejsca nie blokuje gry online.
  });
}
`;
if (!mobile) app = 'import { statystyki } from "./pomiar.js?v='+stamp(measurement)+'";\n'+app;
let page = read(dir + '/app/quiz.html').replaceAll('mistrz ortografii','OrtoLama');
page = page.replace(/\/quiz\/app\.js\?v=[^"]+/, '/quiz/app.js?v='+stamp(app));
page = replaceOne(page, '<a href="/postepy">Panel autora</a>', '<a href="/prywatnosc.html">Prywatność</a>');
const childPairing = !mobile && !legacyRecording && page.includes('id="open-device-pairing"');
if (!childPairing) page = page.replace(/<!-- family-only -->[\s\S]*?<!-- \/family-only -->\s*/g, '');
if (!mobile && !legacyRecording) {
  const sync = read(root+'/family/progress-sync.js');
  page = page.replace('</body>', '<script type="module" src="/family/progress-sync.js?v='+stamp(sync)+'"></script>\n</body>');
}
if (!page.includes('app.js?v='+stamp(app))) throw Error('Brak odwołania do aplikacji');
mkdirSync(output, {recursive:true});
if (!mobile && existsSync(output+'/index.html') && !existsSync(output+'/api/katalog.json')) throw Error('Nieznany katalog docelowy');
cpSync(bank,output+'/quiz',{recursive:true,filter:f=>!(mobile && f.endsWith('/offline-worker.js')) && !['app.js','recording.js'].includes(f.split('/').pop())});
cpSync(bank+'/fonts',output+'/quiz/typefaces',{recursive:true});
if (!mobile) {
  for (const file of ['admin','api','family','rodzic.html','prywatnosc.html','.htaccess']) cpSync(root+'/'+file,output+'/'+file,{recursive:true});
  cpSync(fileURLToPath(import.meta.resolve('qrcode-generator')), output+'/family/qrcode-generator.js');
  cpSync(root+'/family/third-party/qrcode-generator-LICENSE.txt', output+'/family/qrcode-generator-LICENSE.txt');
  // Starszy szablon z QUIZ_ROOT nie zawiera metadanych udostępniania.
  if (page.includes('<!-- web-only -->')) {
    for (const file of ['og-image.jpg','favicon.ico','apple-touch-icon.png']) cpSync(dir+'/public/'+file,output+'/'+file);
  }
  writeFileSync(output+'/api/katalog.json',JSON.stringify(meta));
}
writeFileSync(output+'/quiz/app.js',app);
if (!mobile) writeFileSync(output+'/quiz/pomiar.js',measurement);
const storage = read(bank+'/recording.js');
writeFileSync(output+'/quiz/recording.js', legacyRecording ? storage.slice(0,storage.indexOf('function recordingCode()'))
  .replace(/^const CODE_KEY = .*$/m,'') + storage.slice(storage.indexOf('export function getPlayerName()'),storage.indexOf('export async function saveRound')) : storage);
writeFileSync(output+'/quiz/manifest.webmanifest',read(bank+'/manifest.webmanifest').replaceAll('mistrz ortografii','OrtoLama'));
if (mobile) {
  page = page.replace(/<!-- web-only -->[\s\S]*?<!-- \/web-only -->\s*/g, '');
  page = page.replace(/^ *<a[^\n]*id="parent-area"[^\n]*<\/a>\n/m, '');
  page = page.replace('initial-scale=1', 'initial-scale=1, viewport-fit=cover');
  page = page.replace('<head>', `<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`);
  page = page.replace('</head>', '<link rel="stylesheet" href="/ios.css"></head>');
  page = page.replace(/<script src="[^"]*app\.js[^"]*" type="module"><\/script>/, '<script src="/mobile.js" type="module"></script>');
  page = page.replace('<a href="/prywatnosc.html">Prywatność</a>', '<button id="ios-privacy-open" class="ios-link" type="button">Prywatność</button>');
  page = page.replace('Wyniki z tej przeglądarki', 'Wyniki na tym urządzeniu').replace('Zapisz wynik po rundzie, aby zobaczyć go tutaj.', 'Ukończ rundę, aby zobaczyć tutaj swoje wyniki.');
  page = page.replace('</body>', read(root+'/mobile/panels.html')+'\n</body>');
  // Nazwę profilu iOS przechowuje lokalnie, oddzielnie od wyników.
  writeFileSync(output+'/quiz/recording.js', 'export function getPlayerName() { return ""; }\nexport function rememberPlayerName() {}\n');
  cpSync(root+'/mobile/ios.css', output+'/ios.css');
}
writeFileSync(output+'/index.html',page);
if (childPairing) {
  // Skan QR omija kopię strony głównej zapisaną przez starszy pakiet offline.
  writeFileSync(output+'/polacz.html', page.replace('<head>', '<head>\n    <meta name="robots" content="noindex" />'));
}
function sourceFiles(folder) {
  return readdirSync(folder, {withFileTypes:true}).filter(entry=>entry.name!=='.DS_Store')
    .flatMap(entry=>entry.isDirectory()?sourceFiles(folder+'/'+entry.name):[folder+'/'+entry.name]).sort();
}
if (!mobile && existsSync(bank+'/offline-worker.js')) {
  const worker = read(bank+'/offline-worker.js');
  const assets = sourceFiles(output+'/quiz').map(file => file.slice(output.length))
    .filter(path => !/^\/quiz\/(?:fonts|summary-audio|explanation-audio)\//.test(path) &&
      /\.(?:js|webp|svg|mp3|css|woff2|ttf|webmanifest)$/.test(path) && !path.endsWith('/offline-worker.js'));
  const files = ['/', '/prywatnosc.html', '/admin/panel.css', ...(!legacyRecording ? ['/family/progress-sync.js', '/family/device-client.js'] : []), ...assets];
  if (childPairing) files.push('/polacz.html', '/family/child-pairing.css', '/family/child-pairing.js', '/family/pairing-actions.js');
  const version = createHash('sha256').update(worker);
  for (const path of files) version.update(path).update(readFileSync(output+(path === '/' ? '/index.html' : path)));
  const header = 'self.gameVersion = "ortolama-game-'+version.digest('hex').slice(0,16)+'";\nself.gameFiles = '+JSON.stringify(files)+';\n';
  writeFileSync(output+'/ortolama-sw.js', header + worker);
}
const fingerprint = createHash('sha256');
for (const file of [dir+'/app/quiz.html', ...sourceFiles(bank)]) {
  fingerprint.update(file.slice(dir.length)); fingerprint.update(readFileSync(file));
}
writeFileSync(output+'/build-info.json', JSON.stringify({version:JSON.parse(read(root+'/package.json')).version,
  sharedSourceHash:fingerprint.digest('hex')},null,2)+'\n');
console.log('Gotowe:', output, Object.keys(meta.tasks).length, 'zadań z parami.');
