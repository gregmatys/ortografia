import { gap, topics } from "../quiz-topics.js?v=nowe-slowa";
import { taskKey } from "../learning-history.js";
import { ROUND_SIZE, wordAssetSlug } from "../quiz-rules.js?v=nowe-slowa";
import { wordRecordingUrl } from "../word-recordings.js?v=wymowa";

export const version = "program-1";
const status = "teacher-review";
const O = "o-czy-u", H = "h-czy-ch", R = "z-dot-czy-rz";
const rules = {};
function rule(id, topicId, intro, examples, contrasts, exceptions = []) {
  rules[id] = { id, topicId, intro, examples, contrasts, exceptions, requires: [], norm: "2026-01-01", status };
}
rule("o-o", O, "W słowie „stół” piszemy „ó”, bo mówimy „stoły”. Szukaj „o” w słowie z tej samej rodziny.",
  ["stół", "wóz"], ["but", "kubek"]);
rule("ch-sz", H, "Mała mucha to muszka. Słyszysz „sz”? To podpowiedź, że w słowie „mucha” piszemy „ch”.",
  ["mucha", "ucho"], ["hak", "hamak"]);
rule("rz-r", R, "Morze piszemy przez „rz”, bo mówimy „morski”. Szukaj „r” w słowie z tej samej rodziny.",
  ["morze", "orzeł"], ["żaba", "żuk"]);
rule("owka", O, "Żaglówka i żarówka kończą się tak samo. W końcówce -ówka piszemy „ó”.",
  ["żaglówka", "żarówka"], ["kubek", "but"], ["zasuwka", "skuwka", "wsuwka"]);
export { rules };

// Nowe cele używają tego samego konstruktora i opcji co zwykły katalog.
// Trzy znane ilustracje można wykorzystać przy innym miejscu luki.
const extra = [
  [O, "żar[ó]wka"], [O, "ciężar[ó]wka"], [O, "temper[ó]wka"],
  [O, "zas[u]wka", "Przesuwasz ją, żeby zamknąć drzwi."],
  [O, "ws[u]wka", "Cienka spinka do włosów."],
  [R, "dwo[rz]ec", "Tu czekasz na pociąg."],
].map(([topicId, pattern, context]) => {
  const { options, shortcuts } = topics.find(t => t.id === topicId);
  return { ...gap(pattern, { context }), topicId, options, shortcuts, textOnly: Boolean(context) };
});

export const words = new Map();
export const targets = new Map();
const index = new Map();
const wordId = word => "pl:" + word.normalize("NFC");
const key = (topicId, word) => topicId + ":" + word;
export function getTarget(topicId, word) {
  return targets.get(index.get(key(topicId, word)));
}

function select(topicId, word, ruleId, helperPattern, strategy = ruleId ? "rule" : "remember") {
  const topic = topics.find(t => t.id === topicId);
  const match = [...topic.questions, ...extra].filter(q => q.topicId === topicId && q.word === word);
  if (match.length !== 1) throw Error("Niejednoznaczny cel " + word);
  const source = match[0];
  const id = taskKey(source);
  if (targets.has(id)) throw Error("Powtórzony cel " + id);
  const wid = wordId(word);
  if (!words.has(wid)) words.set(wid, {
    id: wid, word, difficulty: source.minimumLevel ?? (source.challenging ? 2 : 1),
    illustration: source.textOnly ? null : "illustrations/" + wordAssetSlug(word) + ".webp",
    audio: wordRecordingUrl(word), status,
  });
  const helper = helperPattern ? gap(helperPattern) : null;
  let explanation = "W słowie „" + word + "” piszemy „" + source.answer + "”. To warto zapamiętać.";
  if (strategy === "exception") explanation = "To wyjątek. Piszemy u, jak w słowie „" + helper.word + "”.";
  else if (helper) explanation = "Piszemy „" + source.answer + "”, bo mówimy „" + helper.word + "”.";
  else if (ruleId === "owka") explanation = "Tutaj na końcu jest -ówka z ó.";
  // Stare nagrania objaśnień dotyczą oryginalnego pytania, czasem innej reguły.
  const question = { ...source, rule: undefined, explanation };
  targets.set(id, { id, wordId: wid, topicId, start: source.before.length, length: source.answer.length,
    strategy, ruleId, helper, question });
  index.set(key(topicId, word), id);
}

const remember = (topicId, list) => list.split(" ").forEach(word => select(topicId, word));
remember(O, "ul but kubek król góra róża wróbel królik ogórek guzik kura");
remember(H, "hak hamak herbata chleb chomik chmura hełm");
remember(R, "żaba żuk żyrafa rzeka orzech rzodkiewka jeż róża rzeźba nietoperz żółw");
for (const [word, helper] of Object.entries({
  stół: "st[o]ły", kółko: "k[o]ło", wóz: "w[o]zy", lód: "l[o]dy", miód: "mi[o]dy", dziób: "dzi[o]by",
})) select(O, word, "o-o", helper);
for (const [word, helper] of Object.entries({
  mucha: "mu[sz]ka", ucho: "u[sz]y", dach: "da[sz]ek", orzech: "orze[sz]ek",
})) select(H, word, "ch-sz", helper);
for (const [word, helper] of Object.entries({
  morze: "mo[r]ski", orzeł: "o[r]ła", dworzec: "dwo[r]ca",
})) select(R, word, "rz-r", helper);
for (const word of ["żarówka", "żaglówka", "ciężarówka", "temperówka"]) select(O, word, "owka");
for (const word of rules.owka.exceptions) select(O, word, "owka", word === "skuwka" ? "k[u]ć" : "s[u]wać", "exception");

export const lessons = [];
function lesson(id, type, title, groups, options = {}) {
  const previous = lessons.at(-1);
  const pool = Object.entries(groups).flatMap(([topic, names]) => names.split(" ").map(w => getTarget(topic, w).id));
  const resolve = word => pool.find(k => targets.get(k).question.word === word);
  const { mechanic = "gap", goal = type, ruleId, transfer, examples = [], intro, requires = [] } = options;
  const teaching = type === "rule" ? rules[ruleId] : null;
  const introText = teaching?.intro ?? intro;
  lessons.push({ id, type, mechanic, goal, title, categories: Object.keys(groups), pool, ruleId,
    requires: [...new Set([...(previous ? [previous.id] : []), ...requires])],
    unlock: "completed", goals: [...new Set(pool.map(k => targets.get(k).ruleId || "remember"))],
    policy: { size: ROUND_SIZE, fresh: 3, practice: 5, problems: 2 },
    intro: introText, introAudio: introText ? new URL(`./intro-audio/${id}.mp3`, import.meta.url).href : null,
    examples: (teaching?.examples ?? examples).map(resolve),
    transfer: transfer && resolve(transfer) });
}
function mix(...categories) {
  return Object.fromEntries(categories.map(topic => [topic, [...new Set(lessons.flatMap(l => l.pool)
    .map(id => targets.get(id)).filter(t => t.topicId === topic).map(t => t.question.word))].join(" ")]));
}
lesson("o-start", "practice", "Ó czy u?", { [O]: "ul but kubek król góra róża" });
lesson("o-swap", "rule", "Ó wymienia się na o", { [O]: "stół wóz kółko lód ul but kubek" },
  { ruleId: "o-o", transfer: "lód" });
lesson("o-match", "practice", "Słowa do pary", { [O]: "stół wóz kółko lód miód dziób" },
  { ruleId: "o-o", mechanic: "match", goal: "reinforce" });
lesson("o-memory", "remember", "Zapamiętaj ó", { [O]: "wróbel król królik ogórek kubek but ul kura" },
  { intro: "Popatrz, gdzie ukryło się ó. Te słowa warto zapamiętać.", examples: ["wróbel", "król", "królik", "ogórek"] });
lesson("o-practice", "practice", "Znajdź błąd · ó i u", { [O]: "but kubek guzik kura król góra wróbel królik ogórek wóz kółko miód dziób" },
  { mechanic: "proof", goal: "reinforce" });
lesson("h-start", "practice", "Ch czy h?", { [H]: "hak hamak herbata chleb chomik chmura" });
lesson("h-swap", "rule", "Ch wymienia się na sz", { [H]: "mucha ucho dach orzech hak hamak herbata hełm" },
  { ruleId: "ch-sz", transfer: "orzech" });
lesson("h-check", "practice", "Znajdź błąd · ch i h", { [H]: "hak hamak herbata chleb chomik chmura mucha ucho dach" },
  { mechanic: "proof", goal: "check" });
lesson("oh-mix", "mix", "Ó, u, ch i h", mix(O, H));
lesson("rz-start", "practice", "Rz czy ż?", { [R]: "żaba żuk żyrafa rzeka orzech rzodkiewka żółw" });
lesson("rz-swap", "rule", "Rz wymienia się na r", { [R]: "morze orzeł dworzec żaba żuk żyrafa" },
  { ruleId: "rz-r", transfer: "dworzec" });
lesson("rz-memory", "remember", "Zapamiętaj rz i ż", { [R]: "rzeźba nietoperz orzech jeż róża rzeka żaba" },
  { intro: "Przyjrzyj się słowom. Które mają rz, a które ż?", examples: ["rzeźba", "jeż", "nietoperz", "róża"] });
lesson("all-mix", "mix", "Trzy pary", mix(O, H, R));
lesson("story", "mix", "Czytanie z lukami", mix(O, H, R), { mechanic: "reading", goal: "check" });
lesson("suffix", "rule", "Słowa na -ówka", { [O]: "żaglówka żarówka ciężarówka temperówka kubek but kura guzik" },
  { ruleId: "owka", transfer: "temperówka" });
lesson("exceptions", "exception", "Wyjątki od -ówka", { [O]: "zasuwka skuwka wsuwka żaglówka żarówka ciężarówka temperówka" },
  { ruleId: "owka", requires: ["suffix"], examples: ["żarówka", "zasuwka", "skuwka", "wsuwka"],
    intro: "Zapamiętaj trzy wyjątki. Zasuwka i wsuwka mają „u” jak „suwać”, a skuwka jak „kuć”." });
lesson("recap", "review", "Wielka powtórka", mix(O, H, R));
lesson("write", "mix", "Wpisz całe słowa", mix(O, H, R), { mechanic: "writing", goal: "check" });

// Tylko małe zestawy z istniejącego banku. Jedno nowe zagadnienie na rundę.
const later = [
  ["n-czy-ni", "koń niebo bańka nietoperz słońce niania"],
  ["c-czy-ci", "ćma ciasto spać bocian pić pociąg"],
  ["s-czy-si", "miś siatka ślimak siano gęś siostra"],
  ["z-czy-zi", "gałąź ziarno źrebak jezioro koźlę ziemia"],
  ["dz-czy-dzi", "dźwig dziecko dźwignia dziewczynka dźwięk dziadek"],
  ["a-nosowe", "ząb bombka fontanna gąbka kompas kontakt"],
  ["e-nosowe", "zęby stempel dentysta bęben temperówka encyklopedia"],
];
for (const [id, names] of later) {
  remember(id, names);
  lesson(id, "practice", topics.find(t => t.id === id).title, { [id]: names }, { goal: "introduce" });
}

// Propozycje do recenzji. Nie rejestrujemy jeszcze zadań w banku.
export const futureTopics = Object.entries({
  "w/f": ["[w]szystko", "ła[w]ka"], "b/p": ["chle[b]", "ba[b]ka"],
  "d/t": ["sa[d]", "kre[d]ka"], "g/k": ["śnie[g]", "pró[g]"],
}).map(([pair, patterns]) => ({ family: "devoicing", options: pair.split("/"), patterns, status }));

export function unlocked(lesson, completed) {
  return lesson.requires.every(id => completed.includes(id));
}
