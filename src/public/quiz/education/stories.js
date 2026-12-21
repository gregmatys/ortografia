import { getTarget } from "./catalog.js";

const O = "o-czy-u", H = "h-czy-ch", R = "z-dot-czy-rz";
function story(id, lines) {
  const recording = name => new URL(`./story-audio/${id}/${name}.mp3`, import.meta.url).href;
  const sentences = lines.map(([text, topic], index) => {
    const audio = recording(`sentence-${index + 1}`);
    if (!topic) return { text, audio };
    const [before, word, after] = text.split(/[\[\]]/);
    const targetId = getTarget(topic, word).id;
    return { before, after, targetId, text: before + word + after, audio };
  });
  return { id, sentences, audio: recording("full") };
}

export const stories = [
  story("drzemka", [
    ["Za domem Kropki wznosi się [góra].", O],
    ["U jej stóp płynie [rzeka].", R],
    ["Nad wodą wisi [hamak].", H],
    ["Śpi w nim [chomik].", H],
    ["Nadciąga [chmura].", H],
    ["Kap!"], ["Już po drzemce."],
  ]),
  story("piknik", [
    ["Na piknik przybył [król].", O],
    ["Na kocu leży [chleb].", H],
    ["W dzbanku paruje [herbata].", H],
    ["A gdzie jest [kubek]?", O],
    ["Niesie go [żółw]!", R],
  ]),
  story("koncert", [
    ["Na skraju łąki stoi [ul].", O],
    ["Obok kwitnie [róża].", O],
    ["Na płatku gra [żuk].", R],
    ["Do rytmu brzęczy [mucha].", H],
    ["A kto rechocze najgłośniej?"],
    ["To [żaba]!", R],
  ]),
];

// Uproszczony zapis służy wyłącznie do rozpoznania próby. Ocenie podlega oryginalny wpis.
function spellingKey(word) {
  return word.replaceAll("rz", "ż").replaceAll("ch", "h").replaceAll("ó", "u")
    .replaceAll("ł", "l").normalize("NFD").replace(/\p{M}/gu, "");
}

export function isDictationAttempt(word, typed) {
  const a = spellingKey(word);
  const b = spellingKey(typed);
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;

  // Jedna litera dopisana, pominięta, zmieniona lub zamieniona miejscami z sąsiednią.
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

export function storySlots(id, items) {
  return stories.find(s => s.id === id)?.sentences
    .filter(s => s.targetId && items[s.targetId])
    .map(({ targetId }) => ({ targetId, role: "reading" }));
}

export function chooseStory(data, random) {
  const counts = id => data.rounds.filter(r => r.storyId === id).length;
  const eligible = stories.filter(s => storySlots(s.id, data.items).length >= 4);
  const min = Math.min(...eligible.map(s => counts(s.id)));
  const options = eligible.filter(s => counts(s.id) === min);
  return options[Math.floor(random() * options.length)]?.id;
}
