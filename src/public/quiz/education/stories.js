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
