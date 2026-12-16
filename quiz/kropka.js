const praise = ["Brawo!", "Świetnie!", "Doskonale!", "Udało się!", "Tak trzymać!", "Świetna robota!"];

// Dwa różne nagrania na rundę. Liczymy trafienia, także te po wcześniejszej pomyłce.
export function praisePlan() {
  const first = Math.floor(Math.random() * praise.length);
  const second = (first + 1 + Math.floor(Math.random() * (praise.length - 1))) % praise.length;
  return new Map([
    [2 + Math.floor(Math.random() * 3), first],
    [7 + Math.floor(Math.random() * 3), second],
  ]);
}

export function kropkaReaction(round, correct) {
  if (!correct) {
    const faces = ["surprise", "think", "kind"];
    return { face: faces[(round.mistakes.length - 1) % faces.length] };
  }
  const recovered = round.currentIndex > 0 && round.streak === 1;
  const relieved = !round.reliefShown && (round.hintUsed || recovered) && Math.random() < .5;
  if (relieved) round.reliefShown = true;
  // Ostatnią odpowiedź za chwilę skomentuje już Kropka w podsumowaniu.
  const index = round.praise.get(round.score);
  if (index !== undefined && round.currentIndex < round.questions.length - 1) {
    return { face: relieved ? "sweat" : "laugh", praise: { id: `praise-${index + 1}`, text: praise[index] } };
  }
  if (relieved) return { face: "sweat" };
  return { face: round.score % 2 ? "wink" : "laugh" };
}

// Zapis w luce może zależeć od tematu, np. „o[rz]ech” i „orze[ch]”.
// Wskazówki są niezależne od wyjaśnień i nagrań po odpowiedzi.
const exchanges = {
  "o-to-o": { stół: "stoły", wóz: "wozy", ołówek: "ołowiany", lód: "lody", dziób: "dzioby", łódź: "łodzie" },
  "a-to-e": { trąbka: "trębacz", grządka: "grzęda", dąb: "dęby", książka: "księga" },
  "z-to-g": { śnieżka: "śnieg", książka: "księga" },
  "ch-to-sz": { dach: "daszek", ucho: "uszko", orzech: "orzeszek", fartuch: "fartuszek", mucha: "muszka", cicho: "ciszej" },
};

const examples = {
  "ó": "król", "u": "but", "rz": "rzeka", "ż": "żaba", "ch": "chleb", "h": "hamak",
};

export function kropkaHint({ pair, sound, word, rule, before, answer }) {
  if (pair) return `Powtórz oba słowa powoli. W którym po „${sound}” słyszysz od razu „i”?`;
  if (rule?.startsWith("soft-")) {
    if (rule.endsWith("-end")) return "Na końcu tego słowa przyda się kreska nad literą.";
    if (rule.endsWith("-before")) return "Po luce jest spółgłoska. Wybierz zapis z kreską.";
    if (rule.endsWith("-vowel")) return "Po luce jest samogłoska. Który zapis zawiera zmiękczające „i”?";
    return "Słyszysz „i” zaraz po miękkiej głosce? Zapisz je także w słowie.";
  }
  if (rule === "rz-after") return `Przed luką jest „${before[before.length - 1]}”. Przypomnij sobie zasadę o „rz” po spółgłoskach.`;
  if (rule === "u-start") return "Na początku wyrazu częściej spotkasz literę bez kreski.";
  const related = exchanges[rule]?.[word];
  if (related) return `Porównaj z wyrazem „${related}”. Co zmienia się w miejscu luki?`;
  if (answer === "ą" || answer === "ę") return "Tutaj wystarczy jedna litera z ogonkiem.";
  if (word === "żaglówka" && answer === "ó") return "Przypomnij sobie końcówkę słowa „lodówka”.";
  if (word === "królik") return "W tym słowie schował się król w koronie.";
  if (word === "król") return "Jak zapiszesz początek słowa „królowa”?";
  if (word === "żaba") return "Nad pierwszą literą siedzi mała kropka.";
  if (word === "rzeka") return "Pomyśl o małej rzeczce. Zaczyna się tak samo.";
  if (word === "orzech" && answer === "rz") return "W słowie „orzeszek” między „o” i „e” są dwie litery.";
  if (word === "morze") return "Pomyśl o słowie „morski”. Co słychać po „mo”?";
  if (word === "łańcuch") return "Powiedz „łańcuszek”. Co zmieniło się w „sz”?";
  if (word === "druh") return "Końcówkę podpowie Ci „druhna”.";
  if (word === "chleb") return "Zaczyna się tak samo jak „chmura”.";
  if (word === "hamak") return "Zaczyna się tak samo jak „hak”.";
  if (word === "but") return "Spójrz na początek słowa „bucik”.";
  if (["on", "om", "en", "em"].includes(answer)) {
    return "W luce są dwie litery. Powiedz słowo powoli. Słyszysz „m” czy „n”?";
  }
  return examples[answer] ? `Ten dźwięk zapiszesz tak jak w słowie „${examples[answer]}”.`
    : "Powiedz słowo powoli i posłuchaj, co słychać obok luki.";
}
