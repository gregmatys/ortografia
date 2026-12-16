import { normalizePlayerName } from "./quiz-rules.js?v=nowe-slowa";

const messages = {
  review: [
    "Udało się! Ani jednej pomyłki.",
    "Brawo! Tym razem wszystko poszło bezbłędnie.",
    "Świetna robota! Każda odpowiedź trafiona.",
    "Doskonale! Jest co świętować.",
  ],
  almost: [
    "Świetnie! Do kompletu już blisko.",
    "Tak trzymać! Zostało niewiele do przećwiczenia.",
    "Brawo! Sprawdźmy jeszcze jedno słowo.",
    "Świetna robota! Zerknij jeszcze na tę wskazówkę.",
  ],
  again: [
    "Daj sobie chwilę. Spróbuj jeszcze raz, w swoim tempie.",
    "Dobra próba! Zobacz, co warto powtórzyć.",
    "Nie poddawaj się. Następna próba to kolejna szansa.",
    "Dobrze, że ćwiczysz. Spróbuj jeszcze raz, w swoim tempie.",
  ],
  perfect: [
    "Brawo, masz komplet dobrych odpowiedzi!",
    "Komplet punktów! Świetnie Ci poszło.",
    "Udało się! Cała runda bez błędu.",
    "Wspaniale! Za każdą odpowiedź masz punkt.",
    "Bezbłędna runda! Jest co świętować.",
    "Wszystkie odpowiedzi poprawne. Brawo za skupienie!",
    "Świetna robota! Ani jednej pomyłki.",
    "Ale wynik! Każda odpowiedź trafiona.",
    "I już! Komplet od pierwszego pytania do ostatniego.",
    "Świetnie! Tym razem wszystko poszło bezbłędnie.",
    "Brawo! Taka runda to powód do dumy.",
    "Doskonale! Wszystko od początku do końca poprawnie.",
  ],
  strong: [
    "Dobra robota! Większość odpowiedzi jest poprawna.",
    "Świetnie Ci poszło. Zobaczmy, co jeszcze warto powtórzyć.",
    "Brawo za tę rundę! Do kompletu już blisko.",
    "To naprawdę dobry wynik. Wróćmy na chwilę do trudniejszej pisowni.",
    "Masz sporo dobrych odpowiedzi! Przyda Ci się jeszcze jedna podpowiedź.",
    "Dużo dobrych odpowiedzi. Jest się z czego cieszyć!",
    "Świetnie sobie radzisz! Sprawdźmy jeszcze jedno słowo.",
    "Brawo! Z większością pytań świetnie sobie radzisz.",
    "Dobrze Ci poszło. Zostało niewiele do przećwiczenia.",
    "Poszło Ci naprawdę dobrze. Zerknij jeszcze na tę wskazówkę.",
    "Masz dobry wynik! Jedna krótka powtórka i możesz próbować dalej.",
    "Tak trzymać! W tej rundzie masz dużo trafnych odpowiedzi.",
  ],
  steady: [
    "Dobry początek! Teraz przećwiczmy jedno trudniejsze słowo.",
    "Dobrze, że ćwiczysz. Pisownię zapamiętuje się z czasem.",
    "Runda za Tobą! Zobacz, co warto powtórzyć.",
    "Pierwsze punkty już są!",
    "Część odpowiedzi się zgadza. Zobacz, co ułatwi Ci następną rundę.",
    "Brawo za wytrwałość! Możesz wrócić do słów, które sprawiły trudność.",
    "Są już dobre odpowiedzi. Weźmy teraz na spokojnie jedno trudniejsze słowo.",
    "Za każdym razem uczysz się czegoś nowego. Dziś zacznij od tej wskazówki.",
    "Zostań chwilę przy tym przykładzie. Przyda się w kolejnej rundzie.",
    "Dobra próba! Pokażę Ci, jak zapamiętać jedno z trudniejszych słów.",
    "Daj sobie czas. Wybierz na początek jedno słowo do powtórki.",
    "Jest od czego zacząć! Podpowiem Ci, co możesz poćwiczyć.",
  ],
  retry: [
    "Tym razem było trudno. Spróbuj jeszcze raz, w swoim tempie.",
    "Spokojnie, od pomyłek też się uczymy. Weźmy jedno słowo na początek.",
    "Masz za sobą trudną rundę. Zobacz, co może Ci pomóc następnym razem.",
    "Tych słów można się nauczyć krok po kroku. Zacznijmy od jednego.",
    "Nie poddawaj się. Jedna podpowiedź wystarczy na początek.",
    "Trudno zapamiętać wszystkie słowa od razu. Wróćmy do jednego z nich.",
    "Daj sobie chwilę. Potem możesz jeszcze raz posłuchać trudnego słowa.",
    "Ta runda mogła zaskoczyć. Na początek przyda Ci się krótka wskazówka.",
    "Każdy czasem trafia na trudne słowa. Spróbujmy je oswoić po kolei.",
    "Spróbuj od jednego przykładu. Potem możesz ułożyć to słowo jeszcze raz.",
    "Możesz wrócić do tej rundy, kiedy zechcesz. Na razie zapamiętaj jeden przykład.",
    "Zacznijmy od spokojnej powtórki. Następna próba to kolejna szansa.",
  ],
  progress: [
    "Idzie Ci coraz lepiej! Tym razem masz więcej dobrych odpowiedzi.",
    "Brawo, masz lepszy wynik niż ostatnio!",
    "Widać postęp! W tej rundzie poszło Ci lepiej.",
    "Świetnie, masz więcej punktów niż poprzednio!",
    "Dobra robota! Poprawiasz swój wynik.",
    "Gratulacje! Kolejny krok do bezbłędnej rundy.",
    "Widzisz różnicę? Tym razem więcej odpowiedzi się zgadza.",
    "Tak trzymać. Z każdą dobrą odpowiedzią nabierasz wprawy.",
    "Brawo! Tym razem udało Ci się rozwiązać więcej pytań.",
    "Wspaniale, ćwiczenie daje efekty! Twój wynik jest lepszy.",
    "Robisz postępy. Warto zapamiętać, co Ci pomogło.",
    "Brawo za postęp! Zostańmy na chwilę przy tym, co jeszcze sprawia trudność.",
  ],
};

// Wspólne wskazówki dotyczą kilku pytań. Pozostałe odnoszą się do konkretnego słowa lub pary.
export const commonHints = {
  "rz-after": "Po „p”, „b”, „t”, „d”, „k” i „g” zwykle piszemy „rz”. Tak jest w słowach „przyczepa” i „grzyb”.",
  "u-start": "Na początku słowa najczęściej piszemy „u” otwarte. Tak jest w słowie „ucho”. Wyjątkiem jest na przykład „ósmy”.",
  "o-to-o": "Porównaj „stół” i „stoły”. Gdy w innej formie w tym miejscu pojawia się „o”, to podpowiedź, żeby zapisać „ó”.",
  "z-to-g": "Porównaj słowa „książka” i „księga”. „G” w słowie „księga” podpowiada, że „książka” ma „ż” z kropką.",
  "ch-to-sz": "Porównaj „dach” i „daszek”. W „daszku” słychać „sz”. To podpowiedź, żeby w słowie „dach” zapisać „ch”.",
  "a-as-om": "W słowach „ząb” i „gąbka” przed „b” słyszysz „om”. W obu zapisujemy „ą”.",
  "e-as-em": "Posłuchaj słów „zęby” i „sęp”. Przed „b” lub „p” słyszysz „em”. W tych słowach piszemy „ę”.",
  "e-as-en": "W słowach „pędzel”, „pięta” i „tęcza” „ę” brzmi podobnie do „en”. W każdym z nich zapisz „ę”.",
  "a-to-e": "Porównaj „dąb” i „dęby”. W słowach z tej samej rodziny „ą” może się zmienić w „ę”.",
  "soft-ń-end": "Na końcu słowa ten miękki dźwięk zapisujemy jako „ń” z kreską, tak jak w słowie „koń”.",
  "soft-ń-before": "Przed spółgłoską zapisz „ń” z kreską, tak jak w słowie „bańka”.",
  "soft-ń-vowel": "Przed samogłoską użyj zapisu „ni”, tak jak w słowie „niebo”.",
  "soft-ń-i": "Posłuchaj słowa „nitka”. Po miękkim „ń” słychać samogłoskę „i”. Dlatego zapisujemy „ni”.",
  "soft-ć-end": "Na końcu słowa ten miękki dźwięk zapisujemy jako „ć” z kreską, tak jak w słowie „pić”.",
  "soft-ć-before": "Przed spółgłoską zapisz „ć” z kreską, tak jak w słowie „ćma”.",
  "soft-ć-vowel": "Przed samogłoską użyj zapisu „ci”, tak jak w słowie „ciasto”.",
  "soft-ć-i": "Posłuchaj słowa „cicho”. Po miękkim „ć” słychać samogłoskę „i”. Dlatego zapisujemy „ci”.",
  "soft-ś-end": "Na końcu słowa ten miękki dźwięk zapisujemy jako „ś” z kreską, tak jak w słowie „miś”.",
  "soft-ś-before": "Przed spółgłoską zapisz „ś” z kreską, tak jak w słowie „ślimak”.",
  "soft-ś-vowel": "Przed samogłoską użyj zapisu „si”, tak jak w słowie „siatka”.",
  "soft-ś-i": "Posłuchaj słowa „siła”. Po miękkim „ś” słychać samogłoskę „i”. Dlatego zapisujemy „si”.",
  "soft-ź-end": "Zapamiętaj końcówkę słowa „gałąź”. W zapisie na końcu jest „ź” z kreską.",
  "soft-ź-before": "Przed spółgłoską zapisz „ź” z kreską, tak jak w słowie „źrebak”.",
  "soft-ź-vowel": "Przed samogłoską użyj zapisu „zi”, tak jak w słowie „ziarno”.",
  "soft-ź-i": "Posłuchaj słowa „zima”. Po miękkim „ź” słychać samogłoskę „i”. Dlatego zapisujemy „zi”.",
  "soft-dź-end": "Zapamiętaj końcówkę słowa „łódź”. W zapisie na końcu jest „dź” z kreską.",
  "soft-dź-before": "Przed spółgłoską zapisz „dź” z kreską, tak jak w słowie „dźwig”.",
  "soft-dź-vowel": "Przed samogłoską użyj zapisu „dzi”, tak jak w słowie „dziecko”.",
  "soft-dź-i": "Posłuchaj słowa „dzik”. Po miękkim „dź” słychać samogłoskę „i”. Dlatego zapisujemy „dzi”.",
};

function mostFrequentHint(mistakes) {
  const counts = new Map();
  for (const question of mistakes) {
    if (!question.explanation) continue;
    const key = question.rule ?? `${question.topicId}:${question.sound ?? question.answer}`;
    const entry = counts.get(key) ?? { question, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  // Przy remisie wybieramy zasadę z pierwszej napotkanej pomyłki.
  let mostFrequent = null;
  for (const entry of counts.values()) {
    if (!mostFrequent || entry.count > mostFrequent.count) mostFrequent = entry;
  }
  return mostFrequent?.question ?? null;
}

function clipsFor(group) {
  return messages[group].map((text, index) => ({
    id: group === "steady" && index === 3 ? "first-points" : `${group}-${index + 1}`,
    text,
  }));
}

export function summaryClips() {
  return Object.keys(messages).flatMap(clipsFor);
}

// Zachowujemy numery nagrań, ale w podsumowaniu pomijamy zapowiedzi kolejnej gry.
const feedbackIds = {
  almost: ["almost-1", "almost-2"],
  strong: ["strong-1", "strong-3", "strong-6", "strong-8", "strong-12"],
  steady: ["steady-2", "steady-3", "first-points"],
  again: ["again-2", "steady-2"],
  retry: ["retry-1", "steady-2", "again-2"],
  progress: ["progress-1", "progress-2", "progress-3", "progress-4", "progress-5", "progress-7", "progress-9", "progress-10"],
};
const feedback = summaryClips();

export function previousRound(round, history) {
  // Powtórki tej samej długości mogą zawierać zupełnie inne słowa.
  if (round.isMistakeRound) return null;
  const player = normalizePlayerName(round.name).toLocaleLowerCase("pl");
  return history.find(result =>
    !result.review && result.topicId === round.topic.id && result.total === round.questions.length &&
    (result.mode ?? "game") === round.mode && (result.target ?? null) === round.target &&
    (result.level ?? 1) === (round.level ?? 1) &&
    normalizePlayerName(result.playerName).toLocaleLowerCase("pl") === player);
}

export function explanationFor(question) {
  const rule = question && commonHints[question.rule] ? question.rule : null;
  return {
    hint: rule ? commonHints[rule] : question?.explanation ?? "",
    rule,
    mistake: rule ? null : question,
  };
}

export function roundSummary(round, previous, recent = []) {
  const total = round.questions.length;
  const correct = round.score;
  let group = "steady";
  let title;
  let pose = "smile";
  if (correct === total) {
    group = round.isMistakeRound ? "review" : "perfect";
    title = round.isMistakeRound ? "Wszystko poprawione!" : "Komplet punktów!";
    pose = "cup";
  } else if (correct === 0) {
    group = round.isMistakeRound || total === 1 ? "again" : "retry";
    pose = "think";
  } else if (!round.isMistakeRound && previous && correct > previous.score) {
    const more = correct - previous.score;
    const points = more === 1 ? "punkt" : more <= 4 ? "punkty" : "punktów";
    group = "progress";
    title = `O ${more} ${points} więcej!`;
    pose = "run";
  } else if (total >= 5 && correct === total - 1) {
    group = "almost";
    title = round.questions[0].pair ? "Jeszcze jedna para!" : "Jeszcze jedno słowo!";
    pose = "run";
  } else if (correct / total >= .75) {
    group = "strong";
  } else if (correct / total <= .25) {
    group = "again";
  }
  if (!title && round.streak >= 3) {
    title = `Na koniec ${round.streak} z rzędu!`;
    pose = "run";
  }

  const options = feedbackIds[group] ? feedback.filter(clip => feedbackIds[group].includes(clip.id)) : clipsFor(group);
  const unused = options.filter(option => !recent.includes(option.id));
  const message = unused.length
    ? unused[Math.floor(Math.random() * unused.length)]
    : options.reduce((oldest, option) =>
      recent.lastIndexOf(option.id) < recent.lastIndexOf(oldest.id) ? option : oldest);
  return { title: title ?? "Runda za Tobą!", pose, message, ...explanationFor(mostFrequentHint(round.mistakes)) };
}
