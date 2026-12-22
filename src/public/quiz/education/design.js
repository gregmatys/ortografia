import { icon as I } from "./icons.js";
import { lessons, targets, words } from "./catalog.js";

// Kolejność należy do katalogu. Układ rozdziałów służy wyłącznie nawigacji.
export const chapters = [
  { name: "Ó czy u?", first: 1, picture: "roza",
    labels: ["Pierwsze słowa","Ó wymienne","Słowa do pary","Zapamiętaj ó","Znajdź błąd"], icons: ["pencil","book-open","pair-cards","star","search"] },
  { name: "Ch czy h?", first: 6, picture: "chomik",
    labels: ["Pierwsze słowa","Ch wymienne","Znajdź błąd","Miks z ó i u"], icons: ["pencil","book-open","search","shuffle"] },
  { name: "Rz czy ż?", first: 10, picture: "zaba",
    labels: ["Pierwsze słowa","Rz wymienne","Zapamiętaj rz i ż","Trzy pary","Czytanie z lukami"], icons: ["pencil","book-open","star","shuffle","book-open"] },
  { name: "Końcówki i powtórki", first: 15, picture: "zaglowka",
    labels: ["Słowa na -ówka","Wyjątki","Wielka powtórka","Wpisywanie słów"], icons: ["book-open","star","rotate-ccw","pencil"] },
  { name: "Zmiękczenia", first: 19, picture: "kon",
    labels: ["Ń czy ni?","Ć czy ci?","Ś czy si?","Ź czy zi?","Dź czy dzi?"], icons: ["pencil","pencil","pencil","pencil","pencil"] },
  { name: "Nosówki", first: 24, picture: "beben",
    labels: ["Ą, om czy on?","Ę, em czy en?"], icons: ["pencil","pencil"] },
];

export function locate(id) {
   const n = lessons.findIndex(lesson => lesson.id === id) + 1;
   const chapter = chapters.findLast(c => c.first <= n);
   return { chapter, position: n - chapter.first, n };
 }
export function btn(action, body, css = "", label = "") {
   return `<button type="button" class="${css}" data-action="${action}"${label ? ` aria-label="${label}"` : ""}>${body}</button>`;
 }
// Gra przełącza ekrany przyciskami, a statyczny spis lekcji prowadzi do nich linkami.
const sections = [
  ["home", "route", "Nauka", "/"],
  ["topics", "layout-grid", "Tematy", "/#tematy"],
  ["progress", "chart-no-axes-column", "Postępy", "/#postepy"],
];
export function nav(active, asLinks = false) {
  const items = sections.map(([action, icon, label, href]) => {
    const body = I(icon) + label;
    const css = action === active ? "on" : "";
    return asLinks ? `<a class="${css}" href="${href}">${body}</a>` : btn(action, body, css);
  });
  return `<nav class="foot" aria-label="Gra">${items.join("")}</nav>`;
}
export const primary = (label, action) => btn(action, label + I("arrow-right"), "key primary");
export const pic = (name, size, css = "") => `<img alt="" src="/quiz/illustrations/${name}.webp" class="pic ${css}" style="--size:${size}cqw">`;
export const llama = (pose, n) => `<span aria-hidden="true" class="lama ${pose}" style="--size:${n}cqw"><span class="kropka-tail"></span><span class="kropka-head"><span class="kropka-ears"></span><span class="kropka-motion"></span></span></span>`;
export const spark = (x,y,n,c="#ffdf76") => `<i class="spark" aria-hidden="true" style="--x:${x}cqw;--y:${y}cqw;--r:${n}cqw;--co:${c}"></i>`;
export const speaker = `<label class="ic disc audio-switch"><span class="on">${I("volume-2")}</span><span class="off">${I("volume-x")}</span></label>`;
export const close = (action = "home", symbol = "chevron-left") => btn(action, I(symbol), "ic", symbol === "x" ? "Zamknij" : "Wróć");
export const top = (title, action = "home") => `<div class="head">${close(action)}<div class="subhead">${title}</div>${speaker}</div>`;
export const tag = (symbol, text) => `<div class="section">${I(symbol)} ${text}</div>`;
export const mark = q => `${q.before}<mark>${q.answer}</mark>${q.after}`;
export function art(target, size, css = "") {
   const file = words.get(target.wordId).illustration;
   return file ? `<img alt="" class="pic ${css}" style="--size:${size}cqw" src="/quiz/${file}">` : "";
 }
export function exampleRow(target, compact = false) {
   const { question, helper, strategy } = target;
   const audio = words.get(target.wordId).audio;
   const sample = art(target, 16) + `<span>${mark(question)}</span>` +
     (!compact && helper && strategy === "rule" ? I("arrow-right") + `<span>${mark(helper)}</span>` : "");
   const css = compact ? "memory-word" : "exrow" + (question.word.length > 5 ? " wide-word" : "");
   return audio ? btn("word:" + target.id, sample + (compact ? "" : `<span class="ic pale">${I("volume-2")}</span>`),
     css, `Posłuchaj słowa „${question.word}”` + (helper ? `, przykład „${helper.word}”` : "")) : `<div class="${css}">${sample}</div>`;
 }
export function play(audio, url) {
   if (!url) return;
   audio.pause();
   audio.src = url;
   void audio.play().catch(() => {});
 }
export function intro(lesson, start, cancel, elements) {
   const dialog = document.createElement("dialog");
   dialog.id = "lesson-intro";
   dialog.setAttribute("aria-labelledby", "lesson-title");
   const { chapter, position } = locate(lesson.id);
   const compact = lesson.examples.length > 2;
   const heading = lesson.ruleId === "o-o" ? '<span class="gold">ó</span> wymienia się na <span class="gold">o</span>' :
     lesson.title.replace(/^(Ch|Rz) (wymienia się na\s+)(sz|r)$/, '<span class="gold">$1</span> $2<span class="gold">$3</span>');
   const kind = lesson.type === "remember" ? "Do zapamiętania" : lesson.type === "exception" ? "Wyjątki" : "Nowa zasada";
   dialog.innerHTML = `<div class="path-screen">
     <div class="head">${btn("cancel", I("chevron-left"), "ic soft-button", "Zamknij wprowadzenie")}
       <div class="subhead">Lekcja ${position + 1} z ${chapter.labels.length}</div>
       ${btn("mute", "", "ic disc")}</div>
     <div class="lesson"><div class="rulebox">${tag(lesson.type === "rule" ? "book-open" : "star", kind)}
       <h2 id="lesson-title">${heading}</h2><div class="talker">${llama("think",35)}
         ${btn("intro", lesson.intro, "say lesson-intro-replay", "Posłuchaj wprowadzenia. " + lesson.intro)}
       </div></div>
       <div class="practice-examples"><div class="page example rings lesson-examples">${compact ? '<div class="memoryWords">' : ""}
         ${lesson.examples.map(id => exampleRow(targets.get(id), compact)).join("")}${compact ? "</div>" : ""}
       </div><div class="seat">${primary("Ćwiczymy","start")}</div></div>
     </div></div>`;
   const { wordAudio: audio, soundEffects: sound } = elements;
   const mute = dialog.querySelector('[data-action="mute"]');
   function sync() {
     mute.innerHTML = I(sound.checked ? "volume-2" : "volume-x");
     mute.setAttribute("aria-label", sound.checked ? "Wycisz dźwięk" : "Włącz dźwięk");
   }
   sync();
   dialog.querySelector('[data-action="start"]').autofocus = true;
   dialog.onclick = event => {
     const a = event.target.closest("button")?.dataset.action;
     if (a === "start" || a === "cancel") dialog.close(a);
     if (a === "mute") {
       sound.click();
       sync();
       if (sound.checked) play(audio, lesson.introAudio);
       else audio.pause();
     }
     if (a === "intro") play(audio, lesson.introAudio);
     if (a?.startsWith("word:")) play(audio, words.get(targets.get(a.slice(5)).wordId).audio);
   };
   dialog.addEventListener("close", () => {
     audio.pause();
     dialog.remove();
     if (dialog.returnValue === "start") start();
     else cancel();
   }, { once: true });
   document.body.append(dialog);
   dialog.showModal();
   if (sound.checked) play(audio, lesson.introAudio);
 }

export function landscape(){
   return `<div class="panorama" aria-hidden="true"><i class="sunny"></i>${pic('chmura',31,'cloud')+pic('chmura',19,'cloud tiny')+pic('gora',32,'peak')+pic('gora',26,'peak little')}<div class="mount"></div><div class="hill"></div>${[[-6,53,28],[7,60,21],[14,57,26],[24,67,13],[27,64,16],[68,65,21],[75,59,23],[83,62,20],[90,54,30],[2,62,21],[80,68,16]].map(([x,y,h],i)=>`<i class="pine" style="--x:${x}cqw;--y:${y}cqw;--h:${h}cqw;--co:${i%2?'#504280':'#5d4c8d'}"></i>`).join('')}<div class="hill grass"></div>${spark(9,24,3)+spark(87,30,4)+spark(73,39,2,'#fff6ff')+spark(29,52,4)+spark(68,58,5)+spark(71,55,2,'white')}</div>`
 }
