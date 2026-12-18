// Nawiasy kwadratowe wskazują fragment do uzupełnienia, np. „ko[ń]”.
export function gap(pattern, { explanation = "", context = "", rule } = {}) {
  const [, before, answer, after] = pattern.match(/^(.*?)\[([^\]]+)\](.*)$/u);
  return { before, answer, after, word: before + answer + after, explanation, context, rule };
}

const softConsonants = { ni: "ń", ci: "ć", si: "ś", zi: "ź", dzi: "dź" };
const followingSpellings = { śnieg: "ni", naleśnik: "ni", bliźnięta: "ni", gwoździe: "dzi", gwóźdź: "dź", tańczyć: "cz" };

function softGap(pattern, { following, ...details } = {}) {
  const question = gap(pattern, details);
  const { after, answer, word } = question;
  const next = after[0];
  const beforeVowel = Boolean(next) && "aąeęioóuy".includes(next);
  const consonant = softConsonants[answer] ?? answer;
  const position = answer.endsWith("i") && !beforeVowel ? "i" : !next ? "end" : beforeVowel ? "vowel" : "before";
  question.rule = `soft-${consonant}-${position}`;

  if (position === "i") {
    question.explanation = `W słowie „${word}” słychać „${consonant}” i zaraz po nim „i”. Ten fragment zapisujemy jako „${answer}”.`;
  } else if (position === "end") {
    question.explanation = `Słowo „${word}” kończy się na „${answer}” z kreską.`;
  } else if (position === "vowel") {
    question.explanation = `W słowie „${word}” przed „${next}” piszemy „${answer}”. Litera „i” zmiękcza poprzednią spółgłoskę.`;
  } else {
    const nextSpelling = following ?? followingSpellings[word] ?? next;
    question.explanation = `W słowie „${word}” przed „${nextSpelling}” zapisz „${answer}” z kreską.`;
  }

  return question;
}

// Każdy temat ma własne odpowiedzi i pytania. Dla innych reguł gap()
// przyjmuje wyjaśnienie i opcjonalny kontekst wyrazu, np. przy homofonach.
const topicBank = [
  {
    id: "n-czy-ni",
    title: "Ń czy ni?",
    options: ["ń", "ni"],
    shortcuts: ["ń", "i"],
    harderWords: ["nietoperz", "dłonie", "łańcuch", "tańczyć", "dzień", "świątynia", "uczeń", "dźwignia", "ćwiczenie"],
    levelQuestions: {
      2: [
        softGap("kamie[ń]"),
        softGap("jele[ń]"),
        softGap("kuch[ni]a"),
        softGap("latar[ni]a", { context: "Wieża ze światłem, które wskazuje drogę statkom." }),
      ],
      3: [
        softGap("pierście[ń]"),
        softGap("po[ń]czocha"),
        softGap("pie[ni]ądze"),
        softGap("skrzy[ni]a", { context: "Duże drewniane pudło z pokrywą." }),
      ],
    },
    extraQuestions: [
      softGap("[ni]tka"),
      softGap("[ni]ski"),
      softGap("ś[ni]eg"),
      softGap("źre[ni]ca"),
      softGap("dźwig[ni]a"),
      softGap("ćwicze[ni]e"),
    ],
    questions: [
      softGap("ko[ń]"),
      softGap("[ni]ebo"),
      softGap("ba[ń]ka"),
      softGap("[ni]etoperz"),
      softGap("sło[ń]ce"),
      softGap("dło[ń]"),
      softGap("[ni]ania"),
      softGap("pie[ń]"),
      softGap("jesie[ń]"),
      softGap("ko[ni]e"),
      softGap("sło[ni]e"),
      softGap("dło[ni]e"),
      softGap("dy[ni]a"),
      softGap("li[ni]a"),
      softGap("ła[ń]cuch"),
      softGap("ta[ń]czyć"),
      softGap("dzie[ń]"),
      softGap("cie[ń]"),
      softGap("świąty[ni]a"),
      softGap("ucze[ń]"),
    ],
  },
  {
    id: "c-czy-ci",
    title: "Ć czy ci?",
    options: ["ć", "ci"],
    shortcuts: ["ć", "i"],
    harderWords: ["jeść", "paproć", "ćwiczenie", "zaćmienie", "ciężarówka", "łokieć", "ciężar", "ziewnąć", "dzięcioł"],
    levelQuestions: {
      2: [
        softGap("skaka[ć]"),
        softGap("klei[ć]"),
        softGap("kap[ci]e"),
        softGap("[ci]elę"),
      ],
      3: [
        softGap("[ć]wiartka", { context: "Jedna z czterech równych części." }),
        softGap("przecią[ć]"),
        softGap("śmie[ci]arka"),
        softGap("wy[ci]eraczka", { context: "Mata do wycierania butów przed wejściem." }),
      ],
    },
    extraQuestions: [
      softGap("[ci]sza"),
      softGap("[ci]cho"),
      softGap("ziewną[ć]"),
      softGap("tańczy[ć]"),
      softGap("dzię[ci]oł"),
    ],
    questions: [
      softGap("[ć]ma"),
      softGap("[ci]asto"),
      softGap("spa[ć]"),
      softGap("bo[ci]an"),
      softGap("pi[ć]"),
      softGap("po[ci]ąg"),
      softGap("my[ć]"),
      softGap("ko[ci]ak"),
      softGap("jeś[ć]"),
      softGap("bab[ci]a"),
      softGap("pię[ć]"),
      softGap("liś[ci]e"),
      softGap("papro[ć]"),
      softGap("[ci]eń"),
      softGap("[ć]wiczenie"),
      softGap("[ci]ocia"),
      softGap("za[ć]mienie"),
      softGap("[ci]ężarówka"),
      softGap("łokie[ć]"),
      softGap("[ci]ężar"),
    ],
  },
  {
    id: "s-czy-si",
    title: "Ś czy si?",
    options: ["ś", "si"],
    shortcuts: ["ś", "i"],
    harderWords: ["świeca", "huśtawka", "nasiona", "naleśnik", "usiądź", "roślina", "gąsienica", "święty", "śnieżka"],
    levelQuestions: {
      2: [
        softGap("[ś]ruba"),
        softGap("[ś]liwka"),
        softGap("o[si]oł"),
        softGap("[si]korka"),
      ],
      3: [
        softGap("o[ś]miornica"),
        softGap("ple[ś]ń"),
        softGap("[si]erść", { context: "Włosy pokrywające ciało zwierzęcia." }),
        softGap("gro[si]k", { context: "Moneta o wartości jednego grosza." }),
      ],
    },
    extraQuestions: [
      softGap("[si]wy"),
      softGap("[si]to"),
      softGap("[si]ła"),
      softGap("[ś]więty"),
      softGap("[ś]nieżka"),
      softGap("dzi[ś]"),
      softGap("[ś]ledź"),
    ],
    questions: [
      softGap("mi[ś]"),
      softGap("[si]atka"),
      softGap("[ś]limak"),
      softGap("[si]ano"),
      softGap("gę[ś]"),
      softGap("[si]ostra"),
      softGap("[ś]nieg"),
      softGap("[si]edem"),
      softGap("ry[ś]"),
      softGap("o[si]em"),
      softGap("[ś]wieca"),
      softGap("[si]odło"),
      softGap("hu[ś]tawka"),
      softGap("na[si]ona"),
      softGap("nale[ś]nik"),
      softGap("pro[si]ak"),
      softGap("ło[ś]"),
      softGap("u[si]ądź"),
      softGap("ro[ś]lina"),
      softGap("gą[si]enica"),
    ],
  },
  {
    id: "z-czy-zi",
    title: "Ź czy zi?",
    options: ["ź", "zi"],
    shortcuts: ["ź", "i"],
    harderWords: ["koźlę", "źródło", "bliźnięta", "rzeźba", "gwoździe", "ziemniak", "ziewnąć", "gwóźdź"],
    levelQuestions: {
      2: [
        softGap("mro[ź]ny", { context: "Taki, podczas którego jest bardzo zimno." }),
        softGap("ku[ź]nia", { context: "Warsztat, w którym kowal kuje metal." }),
        softGap("ba[zi]e"),
        softGap("[zi]ęba"),
      ],
      3: [
        softGap("[ź]dźbło", { context: "Jedna łodyżka trawy.", following: "dź" }),
        softGap("go[ź]dzik", { context: "Kwiat o postrzępionych płatkach.", following: "dzi" }),
        softGap("po[zi]omica", { context: "Narzędzie do sprawdzania, czy coś jest poziomo." }),
        softGap("[zi]morodek", { context: "Ptak o niebieskim grzbiecie, który łowi ryby." }),
      ],
    },
    extraQuestions: [
      softGap("[zi]ma"),
      softGap("[zi]mno"),
      softGap("gu[zi]k"),
      softGap("gwó[ź]dź"),
    ],
    questions: [
      softGap("gałą[ź]"),
      softGap("[zi]arno"),
      softGap("[ź]rebak"),
      softGap("je[zi]oro"),
      softGap("ko[ź]lę"),
      softGap("[zi]emia"),
      softGap("[ź]ródło"),
      softGap("[zi]oła"),
      softGap("bli[ź]nięta"),
      softGap("po[zi]omka"),
      softGap("rze[ź]ba"),
      softGap("ła[zi]enka"),
      softGap("gwo[ź]dzie"),
      softGap("[zi]emniak"),
      softGap("gro[ź]ny"),
      softGap("bu[zi]a"),
      softGap("wo[ź]ny"),
      softGap("[zi]elony"),
      softGap("[ź]renica"),
      softGap("[zi]ewnąć"),
    ],
  },
  {
    id: "dz-czy-dzi",
    title: "Dź czy dzi?",
    options: ["dź", "dzi"],
    shortcuts: ["ź", "i"],
    harderWords: ["dźwignia", "dziewczynka", "niedźwiedź", "żołądź", "gwóźdź", "wiedźma", "łabędzie", "gwoździe", "usiądź"],
    levelQuestions: {
      2: [
        softGap("je[dź]", { context: "Tak powiesz komuś, kto ma ruszyć na rowerze." }),
        softGap("cho[dź]", { context: "Tak zawołasz kogoś, żeby podszedł." }),
        softGap("ro[dzi]na"),
        softGap("[dzi]ałka", { context: "Kawałek ziemi, na którym można mieć ogródek." }),
      ],
      3: [
        softGap("powó[dź]", { context: "Woda występuje z rzeki i zalewa okolicę." }),
        softGap("krawę[dź]", { context: "Brzeg stołu albo innej powierzchni." }),
        softGap("[dzi]ąsło", { context: "Różowa tkanka wokół zębów." }),
        softGap("sa[dzi]ć", { context: "Wkładać roślinę do ziemi, żeby rosła." }),
      ],
    },
    extraQuestions: [
      softGap("[dzi]ś"),
      softGap("[dzi]wny"),
      softGap("usią[dź]"),
      softGap("gwoź[dzi]e"),
      softGap("[dzi]eń"),
    ],
    questions: [
      softGap("[dź]wig"),
      softGap("[dzi]ecko"),
      softGap("[dź]wignia"),
      softGap("[dzi]ewczynka"),
      softGap("[dź]więk"),
      softGap("[dzi]adek"),
      softGap("niedźwie[dź]"),
      softGap("[dzi]ura"),
      softGap("łabę[dź]"),
      softGap("[dzi]ób"),
      softGap("łó[dź]"),
      softGap("[dzi]obak"),
      softGap("śle[dź]"),
      softGap("[dzi]ęcioł"),
      softGap("żołą[dź]"),
      softGap("[dzi]k"),
      softGap("gwóź[dź]"),
      softGap("bu[dzi]k"),
      softGap("wie[dź]ma"),
      softGap("łabę[dzi]e"),
    ],
  },
  {
    id: "o-czy-u",
    title: "Ó czy u?",
    options: ["ó", "u"],
    shortcuts: ["ó", "u"],
    harderWords: ["ogórek", "ołówek", "piórko", "róża", "tulipan", "papuga", "guzik", "łódź", "żaglówka"],
    levelQuestions: {
      2: [
        gap("wr[ó]bel", { explanation: "W „wróblu” piszemy „ó”. Porównaj „wróbel” i „wróbelek”." }),
        gap("p[ó]łka", { explanation: "W „półce” piszemy „ó”, tak jak w „półeczce”." }),
        gap("k[ó]łko", { rule: "o-to-o", explanation: "Porównaj „kółko” i „koło”. W słowie „koło” w tym miejscu pojawia się „o”." }),
        gap("t[u]nel", { explanation: "W słowach „tunel” i „tunele” po „t” piszemy „u” otwarte." }),
        gap("b[u]dyń", { explanation: "W słowach „budyń” i „budyniowy” po „b” piszemy „u” otwarte." }),
      ],
      3: [
        gap("sz[ó]stka", { explanation: "Porównaj „szóstkę” i „sześć”. W słowie „sześć” w tym miejscu jest „e”.", context: "Cyfra między piątką a siódemką." }),
        gap("jask[ó]łka", { explanation: "W „jaskółce” piszemy „ó”. Tak samo jest w słowie „jaskółki”." }),
        gap("sk[u]wka", { explanation: "„Skuwka” pochodzi od „skuwać”. W obu słowach piszemy „u” otwarte.", context: "Zatyczka do pióra albo długopisu." }),
        gap("kuk[u]rydza", { explanation: "W „kukurydzy” po pierwszym „k” piszemy „u”. Drugie „u” też jest otwarte." }),
      ],
    },
    extraQuestions: [
      gap("mi[ó]d", { rule: "o-to-o", explanation: "Porównaj „miód” i „miody”. W słowie „miody” zamiast „ó” pojawia się „o”." }),
      gap("[u]lica", { rule: "u-start", explanation: "Słowa „ulica” i „uliczka” zaczynają się od „u” otwartego." }),
      gap("[u]lewa", { rule: "u-start", explanation: "Na początku słowa „ulewa” piszemy „u” otwarte.", context: "Bardzo mocny deszcz." }),
      gap("dzi[ó]b", { rule: "o-to-o", explanation: "Porównaj „dziób” i „dzioby”. W liczbie mnogiej „ó” zmienia się w „o”." }),
      gap("ł[ó]dź", { rule: "o-to-o", explanation: "Powiedz „łódź”, a potem „łodzie”. W drugim słowie „ó” zmienia się w „o”.", context: "Można nią pływać po wodzie." }),
      gap("[u]czeń", { rule: "u-start", explanation: "„Uczeń” i „uczennica” zaczynają się od „u” otwartego." }),
      gap("b[u]dzik", { explanation: "Słowa „budzik” i „budzić” zapisujemy przez „u” otwarte." }),
      gap("chm[u]ra", { explanation: "W słowach „chmura” i „chmurka” po „m” piszemy „u” otwarte." }),
      gap("żagl[ó]wka", { explanation: "Na końcu słowa „żaglówka” piszemy „-ówka” z „ó” z kreską." }),
    ],
    questions: [
      gap("kr[ó]l", { explanation: "Zapamiętaj „ó” z kreską w słowie „król”. Ta sama litera jest w „królowej”." }),
      gap("[u]cho", { rule: "u-start", explanation: "Słowo „ucho” zaczyna się od „u” otwartego, tak jak „uszy”." }),
      gap("g[ó]ra", { explanation: "W „górze” piszemy „ó” z kreską, tak samo jak w słowie „górka”." }),
      gap("k[u]bek", { explanation: "Zapamiętaj „u” otwarte. Znajdziesz je w słowach „kubek” i „kubeczek”." }),
      gap("st[ó]ł", { rule: "o-to-o", explanation: "Powiedz „stoły”. Słyszysz „o”? W słowie „stół” w tym miejscu piszemy „ó”." }),
      gap("b[u]t", { explanation: "W słowie „but” i w słowie „bucik” piszemy „u” otwarte." }),
      gap("w[ó]z", { rule: "o-to-o", explanation: "Porównaj „wóz” i „wozy”. W słowie „wozy” zamiast „ó” pojawia się „o”." }),
      gap("[u]l", { rule: "u-start", explanation: "„Ul” zaczyna się od „u” otwartego. Tak samo zapisz początek słowa „ule”." }),
      gap("r[ó]ża", { explanation: "W słowach „róża” i „róże” potrzebujesz „ó” z kreską." }),
      gap("b[u]łka", { explanation: "Zapisz „bułkę” z „u” otwartym. „Bułeczka” ma w tym miejscu tę samą literę." }),
      gap("kr[ó]lik", { explanation: "„Królik” ma „ó” z kreską. W słowie „króliczek” pisownia się nie zmienia." }),
      gap("[u]sta", { rule: "u-start", explanation: "Na początku słowa „usta” piszemy „u” otwarte, jak w „ustach”." }),
      gap("og[ó]rek", { explanation: "„Ogórek” i „ogóreczek” mają w środku „ó” z kreską." }),
      gap("k[u]ra", { explanation: "Pisz „kura” z „u” otwartym. „Kurka” i „kury” mają to samo „u”." }),
      gap("oł[ó]wek", { rule: "o-to-o", explanation: "Porównaj „ołówek” i „ołowiany”. W miejscu „ó” w słowie „ołowiany” pojawia się „o”." }),
      gap("t[u]lipan", { explanation: "W słowie „tulipan” po „t” zapisz „u” otwarte. Tak samo jest w słowie „tulipany”." }),
      gap("pi[ó]rko", { explanation: "Porównaj „piórko” i „pierze”. „Ó” w pierwszym słowie odpowiada „e” w drugim." }),
      gap("g[u]zik", { explanation: "W słowach „guzik” i „guziczek” po „g” piszemy „u” otwarte." }),
      gap("l[ó]d", { rule: "o-to-o", explanation: "Pomyśl o „lodach”. Słyszysz „o”? W słowie „lód” w tym miejscu piszemy „ó”.", context: "Zamarznięta woda." }),
      gap("pap[u]ga", { explanation: "W słowie „papuga” piszemy „u” otwarte, tak samo jak w słowie „papużka”." }),
    ],
  },
  {
    id: "z-dot-czy-rz",
    title: "Ż czy rz?",
    options: ["ż", "rz"],
    shortcuts: ["ż", "r"],
    harderWords: ["rzodkiewka", "żaglówka", "brzoza", "śnieżka", "przyczepa", "książka", "morze", "nietoperz", "żołądź"],
    levelQuestions: {
      2: [
        gap("je[ż]", { explanation: "Na końcu słowa „jeż” piszemy „ż”. Słychać je wyraźniej w słowie „jeże”." }),
        gap("kału[ż]a", { explanation: "W „kałuży” i „kałużach” po „u” piszemy „ż” z kropką." }),
        gap("o[rz]eł", { explanation: "Powiedz „orzeł” i „orły”. W słowie „orły” w miejscu „rz” pojawia się „r”." }),
        gap("b[rz]uch", { explanation: "W „brzuchu” po „b” piszemy „rz”, tak jak w „brzuszku”.", rule: "rz-after" }),
        gap("b[rz]oskwinia", { rule: "rz-after", explanation: "W słowie „brzoskwinia” po „b” piszemy „rz”." }),
      ],
      3: [
        gap("wstą[ż]ka", { explanation: "Porównaj „wstążkę” i „wstęgę”. W „wstędze” w miejscu „ż” pojawia się „g”.", rule: "z-to-g" }),
        gap("[ż]onkil", { explanation: "„Żonkil” i „żonkile” zaczynają się od „ż” z kropką.", context: "Żółty wiosenny kwiat z trąbką pośrodku." }),
        gap("wie[rz]ba", { explanation: "W „wierzbie” i „wierzbach” tuż przed „b” piszemy „rz”." }),
        gap("wachla[rz]", { explanation: "Słowo „wachlarz” kończy się na „rz”. Słychać je wyraźniej w słowie „wachlarze”." }),
        gap("g[rz]echotka", { rule: "rz-after", explanation: "W słowie „grzechotka” po „g” piszemy „rz”. Tak samo zaczyna się „grzechotać”." }),
      ],
    },
    extraQuestions: [
      gap("gara[ż]", { explanation: "Garaż i garaże piszemy przez „ż” z kropką." }),
      gap("ły[ż]wy", { explanation: "W słowach „łyżwy” i „łyżwiarz” po „y” piszemy „ż” z kropką." }),
      gap("nietope[rz]", { explanation: "Słowo „nietoperz” kończy się na „rz”. W słowie „nietoperze” też piszemy „rz”." }),
      gap("g[rz]ądka", { rule: "rz-after", explanation: "W słowie „grządka” po „g” wpisz „rz”, tak jak w „grzędzie”." }),
      gap("[rz]eźba", { explanation: "Na początku słów „rzeźba” i „rzeźbiarz” piszemy „rz”." }),
      gap("cię[ż]ar", { explanation: "„Ciężar” i „ciężarek” mają „ż” z kropką po „ę”." }),
      gap("[ż]ołądź", { explanation: "Początek słowa „żołądź” zapisz przez „ż” z kropką. Tak samo w słowie „żołędzie”." }),
      gap("ró[ż]a", { explanation: "W słowach „róża” i „różyczka” po „ó” piszemy „ż” z kropką." }),
    ],
    questions: [
      gap("[ż]aba", { explanation: "Na początku słów „żaba” i „żabka” piszemy „ż” z kropką." }),
      gap("[rz]eka", { explanation: "Zapamiętaj początek słowa „rzeka”. „Rzeczka” też zaczyna się od „rz”." }),
      gap("[ż]ółw", { explanation: "„Żółw” zaczyna się od „ż” z kropką. Tak samo „żółwik”." }),
      gap("[rz]odkiewka", { explanation: "W słowach „rzodkiewka” i „rzodkiew” na początku piszemy „rz”." }),
      gap("[ż]uk", { explanation: "Na początku słowa „żuk” zapisz „ż” z kropką. „Żuczek” też ma tę literę." }),
      gap("k[rz]esło", { rule: "rz-after", explanation: "W słowie „krzesło” po „k” zapisz „rz”. Tak samo zaczyna się „krzesełko”." }),
      gap("[ż]yrafa", { explanation: "Zapamiętaj „ż” z kropką na początku słów „żyrafa” i „żyrafka”." }),
      gap("d[rz]ewo", { rule: "rz-after", explanation: "W „drzewie” po „d” piszemy „rz”, tak jak w słowie „drzewko”." }),
      gap("[ż]aglówka", { explanation: "Zapisz „żaglówka” przez „ż” z kropką. „Żagiel” zaczyna się tak samo." }),
      gap("g[rz]yb", { rule: "rz-after", explanation: "W słowie „grzyb” po „g” zapisz „rz”. Znajdziesz je też w słowie „grzybek”." }),
      gap("[ż]arówka", { explanation: "„Żarówka” zaczyna się od „ż” z kropką, tak jak „żar”." }),
      gap("t[rz]y", { rule: "rz-after", explanation: "W słowie „trzy” po „t” piszemy „rz”. Tak samo zaczyna się słowo „trzysta”." }),
      gap("[ż]elazko", { explanation: "Słowa „żelazko” i „żelazo” zaczynają się od „ż” z kropką." }),
      gap("b[rz]oza", { rule: "rz-after", explanation: "W słowie „brzoza” po „b” zapisz „rz”, tak samo jak w słowie „brzózka”." }),
      gap("śnie[ż]ka", { rule: "z-to-g", explanation: "Porównaj „śnieżkę” i „śnieg”. Gdy w słowie pokrewnym pojawia się „g”, pomaga Ci to zapamiętać „ż”." }),
      gap("p[rz]yczepa", { rule: "rz-after", explanation: "W słowie „przyczepa” tuż po „p” piszemy „rz”. Tak samo jest w słowie „przyczepka”." }),
      gap("ły[ż]ka", { explanation: "W słowie „łyżka” po „y” jest „ż” z kropką. Tak samo piszemy „łyżki”." }),
      gap("o[rz]ech", { explanation: "W środku słowa „orzech” zapisz „rz”. „Orzeszek” też ma „rz”." }),
      gap("ksią[ż]ka", { rule: "z-to-g", explanation: "Porównaj „książkę” i „księgę”. W „księdze” w miejscu „ż” pojawia się „g”." }),
      gap("mo[rz]e", { explanation: "Pomyśl o słowie „morski”. Tam jest „r”, a w słowie „morze” piszemy „rz”.", context: "Słona woda przy plaży." }),
    ],
  },
  {
    id: "h-czy-ch",
    title: "H czy ch?",
    options: ["h", "ch"],
    shortcuts: ["h", "c"],
    harderWords: ["łańcuch", "herbata", "helikopter", "hipopotam", "harmonijka", "schody", "fartuch", "druh"],
    levelQuestions: {
      2: [
        gap("[h]arfa", { explanation: "„Harfa” i „harfistka” zaczynają się literą „h”." }),
        gap("[h]iena", { explanation: "Na początku słów „hiena” i „hieny” piszemy „h”." }),
        gap("[ch]ata", { explanation: "W słowach „chata” i „chatka” na początku piszemy „ch”." }),
        gap("mar[ch]ew", { explanation: "W słowie „marchew” po „r” piszemy „ch”, tak jak w „marchewce”." }),
        gap("uśmie[ch]", { rule: "ch-to-sz", explanation: "Porównaj „uśmiech” i „uśmieszek”. W słowie „uśmieszek” w miejscu „ch” pojawia się „sz”." }),
      ],
      3: [
        gap("wa[h]adło", { explanation: "W „wahadle” i „wahaniach” po „wa” piszemy „h”.", context: "Ciężarek, który kołysze się w przód i w tył." }),
        gap("bo[h]ater", { explanation: "„Bohater” ma „h” po „o”. „Bohaterka” ma w tym miejscu tę samą literę." }),
        gap("p[ch]ła", { explanation: "W słowach „pchła” i „pchły” po „p” piszemy „ch”." }),
        gap("s[ch]ronisko", { explanation: "„Schronisko” ma „ch” tuż po „s”, tak jak „schron”.", context: "Miejsce, w którym opiekuje się bezdomnymi zwierzętami." }),
        gap("[h]uba", { explanation: "Huba i huby zaczynają się literą „h”.", context: "Grzyb, który rośnie na pniu drzewa." }),
      ],
    },
    extraQuestions: [
      gap("[h]ełm", { explanation: "Hełm i hełmy zaczynają się literą „h”.", context: "Twarde nakrycie chroniące głowę." }),
      gap("gro[ch]", { rule: "ch-to-sz", explanation: "Porównaj „groch” i „groszek”. Końcowe „ch” w słowie „groch” zmienia się w „sz” w słowie „groszek”." }),
      gap("ci[ch]o", { rule: "ch-to-sz", explanation: "Porównaj „cicho” i „ciszej”. W słowie „ciszej” zamiast „ch” pojawia się „sz”." }),
    ],
    questions: [
      gap("[h]uśtawka", { explanation: "Kiedy się huśtasz, siadasz na huśtawce. Oba słowa zaczynają się od „h”." }),
      gap("da[ch]", { rule: "ch-to-sz", explanation: "Porównaj „dach” i „daszek”. W „daszku” zamiast „ch” pojawia się „sz”." }),
      gap("[h]amak", { explanation: "Na początku słowa „hamak” zapisz „h”. Tak samo zaczyna się słowo „hamaki”." }),
      gap("łańcu[ch]", { explanation: "„Łańcuch” kończy się na „ch”. W słowie „łańcuszek” w tym miejscu zobaczysz „sz”." }),
      gap("[h]erbata", { explanation: "„Herbata” i „herbatka” zaczynają się od „h”." }),
      gap("u[ch]o", { rule: "ch-to-sz", explanation: "Pomyśl o słowie „uszko”. W nim słyszysz „sz”, a w słowie „ucho” piszesz „ch”." }),
      gap("[h]elikopter", { explanation: "W słowach „helikopter” i „helikoptery” na początku piszemy „h”." }),
      gap("orze[ch]", { rule: "ch-to-sz", explanation: "Porównaj „orzech” i „orzeszek”. Końcowe „ch” w słowie „orzech” odpowiada „sz” w słowie „orzeszek”." }),
      gap("[h]ipopotam", { explanation: "„Hipopotam” zaczyna się od „h”. Tak samo zapisz „hipopotamy”." }),
      gap("[ch]leb", { explanation: "Na początku słowa „chleb” zapisz „ch”, tak samo jak w słowie „chlebek”." }),
      gap("[h]ulajnoga", { explanation: "Zapamiętaj „h” na początku słów „hulajnoga” i „hulajnogi”." }),
      gap("[ch]mura", { explanation: "„Chmura” zaczyna się od „ch”, podobnie jak „chmurka”." }),
      gap("[h]ak", { explanation: "W słowach „hak” i „haczyk” na początku piszemy „h”.", context: "Metalowy zaczep." }),
      gap("[ch]omik", { explanation: "Zacznij słowo „chomik” od „ch”. „Chomiki” zapisujemy tak samo na początku." }),
      gap("[h]armonijka", { explanation: "„Harmonijka” zaczyna się od „h”, tak samo jak „harmonia”." }),
      gap("s[ch]ody", { explanation: "W słowie „schody” tuż po „s” zapisz „ch”. Tak samo piszemy „schodki”." }),
      gap("[h]okej", { explanation: "„Hokej” i „hokeista” mają na początku „h”.", context: "Gra na lodzie z kijem i krążkiem." }),
      gap("fartu[ch]", { rule: "ch-to-sz", explanation: "Z „fartucha” robi się „fartuszek”. Zobacz, jak „ch” zmienia się w „sz”." }),
      gap("dru[h]", { explanation: "W słowie „druh” na końcu piszemy „h”. Zapamiętaj też pokrewne słowo „drużyna”.", context: "Kolega z harcerstwa." }),
      gap("mu[ch]a", { rule: "ch-to-sz", explanation: "Porównaj „muchę” i „muszkę”. W „muszce” miejsce „ch” zajmuje „sz”." }),
    ],
  },
  {
    id: "a-nosowe",
    title: "Ą, om czy on?",
    options: ["ą", "om", "on"],
    shortcuts: ["ą", "m", "n"],
    harderWords: ["kontakt", "konduktor", "koncert", "pompon", "kontrabas", "grządka", "kontener", "harmonijka", "gąsienica", "poziomka"],
    levelQuestions: {
      2: [
        gap("m[ą]ka", { explanation: "Powiedz „mąka”, a potem „mączny”. W obu słowach piszemy „ą”.", context: "Zmielone ziarno, z którego robi się ciasto." }),
        gap("w[ą]sy", { explanation: "W słowach „wąsy” i „wąsik” po „w” piszemy „ą”." }),
        gap("k[om]in", { explanation: "W słowach „komin” i „kominy” po „k” piszemy „om”." }),
        gap("p[om]idor", { explanation: "W „pomidorze” i „pomidorach” tuż po „p” piszemy „om”." }),
        gap("bal[on]", { explanation: "„Balon” kończy się na „on”. W „baloniku” ten fragment też wygląda tak samo." }),
        gap("st[on]ka", { explanation: "W „stonce” po „st” piszemy „on”, tak jak w „stonkach”.", context: "Chrząszcz w paski, który żywi się liśćmi ziemniaka." }),
      ],
      3: [
        gap("b[ą]bel", { explanation: "W słowie „bąbel” przed drugim „b” słychać „om”, a piszemy „ą”.", context: "Pęcherzyk powietrza, np. zrobiony z mydła.", rule: "a-as-om" }),
        gap("wielbł[ą]d", { explanation: "W „wielbłądzie” i „wielbłądach” przed „d” piszemy „ą”." }),
        gap("k[om]bajn", { explanation: "W słowach „kombajn” i „kombajny” przed „b” piszemy „om”." }),
        gap("pl[om]ba", { explanation: "W „plombie” i „plombach” przed „b” piszemy „om”.", context: "Wypełnienie ubytku w zębie." }),
        gap("k[on]serwa", { explanation: "Na początku słów „konserwa” i „konserwy” po „k” piszemy „on”.", context: "Jedzenie zamknięte w metalowej puszce." }),
        gap("bomb[on]ierka", { explanation: "W „bombonierce” po drugim „b” piszemy „on”. Na początku jest „om”.", context: "Pudełko z czekoladkami." }),
      ],
    },
    extraQuestions: [
      gap("poci[ą]g", { explanation: "W słowach „pociąg” i „pociągi” tuż przed „g” piszemy „ą”." }),
      gap("ch[om]ik", { explanation: "W słowie „chomik” po „ch” zapisujemy „om”. Tak samo zaczyna się „chomiczek”." }),
      gap("harm[on]ijka", { explanation: "W słowach „harmonijka” i „harmonia” w tym miejscu piszemy „on”." }),
      gap("ksi[ą]żka", { rule: "a-to-e", explanation: "Porównaj „książkę” i „księgę”. W pierwszym słowie jest „ą”, a w drugim „ę”." }),
      gap("g[ą]sienica", { explanation: "„Gąsienica” i „gąsienice” mają na początku „gą”." }),
      gap("pozi[om]ka", { explanation: "Uzupełnij „poziomkę” literami „om”. W „poziomkach” ten fragment wygląda tak samo." }),
      gap("nasi[on]a", { explanation: "W słowach „nasiona” i „nasionko” piszemy „on”." }),
    ],
    questions: [
      gap("z[ą]b", { rule: "a-as-om", explanation: "Posłuchaj słowa „ząb”. Przed „b” słychać „om”, a w zapisie jest „ą”." }),
      gap("b[om]bka", { explanation: "W słowie „bombka” przed drugim „b” zapisz „om”. W słowie „bombki” ten fragment wygląda tak samo.", context: "Ozdoba na choinkę." }),
      gap("f[on]tanna", { explanation: "W „fontannie” przed „t” wpisz „on”." }),
      gap("g[ą]bka", { rule: "a-as-om", explanation: "Przed „b” w słowie „gąbka” słyszysz „om”, a piszesz „ą”." }),
      gap("k[om]pas", { explanation: "„Kompas” ma „om” przed „p”." }),
      gap("k[on]takt", { explanation: "W słowie „kontakt” przed pierwszym „t” zapisz „on”.", context: "Gniazdko, do którego wkładamy wtyczkę." }),
      gap("tr[ą]bka", { rule: "a-to-e", explanation: "Porównaj „trąbkę” i „trębacza”. W pierwszym słowie piszemy „ą”, a w drugim „ę”." }),
      gap("k[om]puter", { explanation: "W „komputerze” przed „p” piszemy „om”. Tak samo w słowie „komputery”." }),
      gap("k[on]duktor", { explanation: "W słowie „konduktor” zaraz przed „d” piszemy „on”.", context: "Sprawdza bilety w pociągu." }),
      gap("k[ą]t", { explanation: "W słowie „kąt” przed „t” słychać „on”. W zapisie użyj „ą”, tak jak w „kąciku”.", context: "Miejsce, w którym spotykają się dwie ściany." }),
      gap("p[om]pa", { explanation: "W słowach „pompa” i „pompka” między dwoma „p” piszemy „om”.", context: "Pompuje powietrze." }),
      gap("k[on]cert", { explanation: "Słowo „koncert” zaczyna się od „kon”. Tuż przed „c” wpisz „on”.", context: "Występ muzyczny." }),
      gap("p[ą]czek", { explanation: "„Pączek” i „pączki” mają „ą” tuż przed „cz”.", context: "Słodkie ciastko z nadzieniem." }),
      gap("p[om]pon", { explanation: "W słowie „pompon” w pierwszej sylabie piszemy „om”. Na końcu jest „on”." }),
      gap("k[on]trabas", { explanation: "W słowie „kontrabas” przed „t” zapisz „on”, tak jak w słowie „kontrabasista”.", context: "Duży instrument smyczkowy. Podczas gry opiera się o podłogę." }),
      gap("grz[ą]dka", { rule: "a-to-e", explanation: "Porównaj „grządkę” i „grzędę”. W „grządce” piszemy „ą”, a w „grzędzie” „ę”." }),
      gap("k[om]pot", { explanation: "W słowie „kompot” przed „p” piszemy „om”. „Kompoty” też mają tam „om”.", context: "Napój z gotowanych owoców." }),
      gap("k[on]tener", { explanation: "W „kontenerze” przed „t” wpisz „on”.", context: "Duża metalowa skrzynia do przewożenia towarów." }),
      gap("zaj[ą]c", { explanation: "W słowie „zając” tuż przed „c” zapisz „ą”. „Zajączek” w tym miejscu też ma ogonek." }),
      gap("d[ą]b", { rule: "a-to-e", explanation: "Powiedz „dąb”, a potem „dęby”. W pierwszym słowie piszemy „ą”, a w drugim „ę”." }),
    ],
  },
  {
    id: "e-nosowe",
    title: "Ę, em czy en?",
    options: ["ę", "em", "en"],
    shortcuts: ["ę", "m", "n"],
    harderWords: ["temperówka", "encyklopedia", "kemping", "kentaur", "emblemat", "wentylator", "temblak", "dźwięk", "święty", "kontener"],
    levelQuestions: {
      2: [
        gap("r[ę]ka", { explanation: "Porównaj „rękę” i „rączkę”. W „ręce” piszemy „ę”, a w „rączce” „ą”." }),
        gap("w[ę]zeł", { explanation: "W słowach „węzeł” i „węzły” przed „z” piszemy „ę”." }),
        gap("kr[em]", { explanation: "W słowie „krem” na końcu piszemy „em”, tak jak w „kremie”.", context: "Kosmetyk do smarowania skóry." }),
        gap("s[em]afor", { explanation: "W „semaforze” i „semaforach” po „s” piszemy „em”.", context: "Sygnalizator świetlny przy torach kolejowych." }),
        gap("t[en]is", { explanation: "W słowach „tenis” i „tenisista” po „t” piszemy „en”." }),
        gap("r[en]ifer", { explanation: "W „reniferze” i „reniferach” po „r” piszemy „en”." }),
      ],
      3: [
        gap("obr[ę]cz", { explanation: "W słowach „obręcz” i „obręcze” przed „cz” zapisujemy „ę”.", context: "Sztywny pierścień, na przykład hula-hoop.", rule: "e-as-en" }),
        gap("ksi[ę]życ", { explanation: "W słowach „księżyc” i „księżycowy” przed „ż” piszemy „ę”." }),
        gap("c[em]ent", { explanation: "W „cemencie” po „c” piszemy „em”, tak jak w „cementowym”.", context: "Szary proszek potrzebny do zrobienia betonu." }),
        gap("r[em]iza", { explanation: "W słowach „remiza” i „remizy” po „r” piszemy „em”.", context: "Budynek, w którym stoi wóz strażacki." }),
        gap("m[en]ażka", { explanation: "W słowach „menażka” i „menażki” po „m” piszemy „en”.", context: "Metalowe naczynie do jedzenia na biwaku." }),
        gap("b[en]zyna", { explanation: "W słowach „benzyna” i „benzynowy” po „b” piszemy „en”.", context: "Paliwo do niektórych samochodów." }),
      ],
    },
    extraQuestions: [
      gap("dźwi[ę]k", { explanation: "W słowach „dźwięk” i „dźwięki” przed „k” piszemy „ę”." }),
      gap("świ[ę]ty", { rule: "e-as-en", explanation: "Przed „t” w słowie „święty” słychać „en”, a piszemy „ę”." }),
      gap("ci[ę]żar", { explanation: "W słowach „ciężar” i „ciężarek” przed „ż” wpisz „ę”." }),
      gap("zi[em]ia", { explanation: "„Ziemia” i „ziemianin” mają „em” po „zi”." }),
      gap("osi[em]", { explanation: "Na końcu słowa „osiem” zapisz „em”, tak jak w słowie „osiemnaście”." }),
      gap("źr[en]ica", { explanation: "W słowach „źrenica” i „źrenice” po „r” piszemy „en”." }),
      gap("kont[en]er", { explanation: "W słowie „kontener” tuż po „t” piszemy „en”.", context: "Duża metalowa skrzynia do przewożenia towarów." }),
    ],
    questions: [
      gap("z[ę]by", { rule: "e-as-em", explanation: "Przed „b” w słowie „zęby” słyszysz „em”. W zapisie użyj „ę”." }),
      gap("st[em]pel", { explanation: "W słowie „stempel” przed „p” piszemy „em”, tak samo jak w słowie „stemplować”." }),
      gap("d[en]tysta", { explanation: "W słowie „dentysta” przed pierwszym „t” wpisz „en”." }),
      gap("b[ę]ben", { rule: "e-as-em", explanation: "Powiedz „bęben”. Przed drugim „b” słychać „em”, a piszemy „ę”." }),
      gap("t[em]perówka", { explanation: "W „temperówce” przed „p” zapisz „em”, tak samo jak w słowie „temperować”." }),
      gap("[en]cyklopedia", { explanation: "„Encyklopedia” zaczyna się od „en”. „Encyklopedie” też.", context: "Książka, w której szukamy wyjaśnień różnych haseł." }),
      gap("s[ę]p", { rule: "e-as-em", explanation: "W słowie „sęp” przed „p” słyszysz „em”, a piszesz „ę”. „Sępy” mają ten sam zapis." }),
      gap("k[em]ping", { explanation: "W słowie „kemping” przed „p” zapisujemy „em”.", context: "Miejsce, w którym można rozbić namiot." }),
      gap("k[en]taur", { explanation: "W słowie „kentaur” przed „t” wpisz „en”. Tak samo piszemy początek słowa „kentaury”.", context: "Postać z mitów, która ma końskie nogi i ludzki tułów." }),
      gap("p[ę]dzel", { rule: "e-as-en", explanation: "W słowie „pędzel” przed „dz” słychać dźwięk podobny do „en”. Zapisz tam „ę”." }),
      gap("[em]blemat", { explanation: "Na początku słowa „emblemat” tuż przed „b” piszemy „em”.", context: "Znak, po którym rozpoznajemy drużynę." }),
      gap("w[en]tylator", { explanation: "W „wentylatorze” przed „t” zapisz „en”." }),
      gap("w[ę]dka", { explanation: "W słowach „wędka” i „wędkarz” tuż przed „d” piszemy „ę”." }),
      gap("t[em]blak", { explanation: "W słowie „temblak” przed „b” jest „em”.", context: "Chusta, która podtrzymuje chorą rękę." }),
      gap("ag[en]t", { explanation: "W słowie „agent” przed „t” zapisz „en”, tak jak w słowie „agentka”.", context: "Osoba na tajnej misji." }),
      gap("pi[ę]ta", { rule: "e-as-en", explanation: "W słowie „pięta” przed „t” słyszysz „en”. Piszemy tam „ę”, tak samo jak w „piętce”.", context: "Tylna część stopy." }),
      gap("dż[em]", { explanation: "W słowie „dżem” na końcu zapisujemy „em”. Słychać je też w słowie „dżemy”." }),
      gap("c[en]tymetr", { explanation: "W słowie „centymetr” przed pierwszym „t” zapisz „en”.", context: "Jedna setna metra. Na szkolnej linijce tyle dzieli 0 od 1." }),
      gap("t[ę]cza", { rule: "e-as-en", explanation: "W słowie „tęcza” przed „cz” słychać coś podobnego do „en”. Zapisz tam „ę”." }),
      gap("mi[ę]ta", { explanation: "W słowie „mięta” przed „t” piszemy „ę”, tak samo jak w słowie „miętowy”.", context: "Pachnące listki, które można dodać do lemoniady." }),
    ],
  },
];

export const topics = topicBank.map(({ harderWords, extraQuestions, levelQuestions, ...topic }) => {
  const challengeQuestions = Object.entries(levelQuestions).flatMap(([level, questions]) =>
    questions.map(question => ({ ...question, minimumLevel: Number(level) }))
  );
  return {
    ...topic,
    questions: [...topic.questions, ...extraQuestions, ...challengeQuestions].map((question, index) => ({
      ...question,
      topicId: topic.id,
      options: topic.options,
      shortcuts: topic.shortcuts,
      extra: index >= topic.questions.length,
      challenging: "minimumLevel" in question || harderWords.includes(question.word),
    })),
  };
});

const retiredPatterns = {
  "n-czy-ni": ["ko[ni]ec", "pa[ń]stwo"],
  "c-czy-ci": ["[ci]epło"],
  "z-czy-zi": ["[ź]le", "pó[ź]no", "we[ź]", "wię[ź]"],
};

export const mixedTopic = {
  id: "miks",
  title: "Miks tematów",
  questions: topics.flatMap(topic => topic.questions),
};

const listeningPairsId = "pary";

function listeningPair(sound, withoutI, withI, explanation = "") {
  const first = gap(withoutI);
  const second = gap(withI);
  return {
    topicId: listeningPairsId,
    sound,
    word: `${first.word} / ${second.word}`,
    options: [first.word, second.word],
    answer: second.word,
    prompt: `W którym słowie tuż po „${sound}” słychać „i”?`,
    pair: [first, second],
    explanation,
  };
}

export const listeningPairs = {
  id: listeningPairsId,
  title: "Posłuchaj par",
  questions: [
    listeningPair("ś", "[ś]więty", "[si]wy", "W słowie „siwy” zaraz po miękkim „ś” słychać „i”. W słowie „święty” następna jest spółgłoska."),
    listeningPair("ś", "[ś]nieg", "[si]to", "Posłuchaj początku słowa „sito”. Tu po „ś” słychać „i”. W słowie „śnieg” po „ś” jest spółgłoska."),
    listeningPair("ś", "[ś]limak", "[si]ła", "„Siła” zaczyna się od miękkiego „ś” i samogłoski „i”. W słowie „ślimak” po „ś” słychać „l”."),
    listeningPair("ń", "ba[ń]ka", "[ni]tka", "W słowie „nitka” od razu po miękkim „ń” słychać „i”. W słowie „bańka” po „ń” jest „k”."),
    listeningPair("ń", "sło[ń]ce", "[ni]ski", "W słowie „niski” po miękkim „ń” słychać „i”. W słowie „słońce” po „ń” jest „c”."),
    listeningPair("ć", "[ć]ma", "[ci]sza", "Na początku „ciszy” po „ć” słychać „i”. W słowie „ćma” po „ć” od razu słychać „m”."),
    listeningPair("ć", "za[ć]mienie", "[ci]cho", "W słowie „cicho” tuż po „ć” słychać „i”. W słowie „zaćmienie” tuż po „ć” jest „m”."),
    listeningPair("ź", "[ź]rebak", "[zi]ma", "Posłuchaj słowa „zima”. Zaraz po „ź” słychać „i”, a w słowie „źrebak” po „ź” słychać „r”."),
    listeningPair("ź", "[ź]ródło", "[zi]mno", "W słowie „zimno” po miękkim „ź” słychać „i”. W słowie „źródło” po „ź” słychać „r”."),
    listeningPair("dź", "[dź]wig", "[dzi]k", "W słowie „dzik” po „dź” słychać „i”. W słowie „dźwig” następną głoską jest spółgłoska."),
    listeningPair("dź", "[dź]wignia", "[dzi]ś", "W słowie „dziś” zaraz po „dź” słyszysz „i”. W słowie „dźwignia” po „dź” jest spółgłoska."),
    listeningPair("dź", "[dź]więk", "[dzi]wny", "Posłuchaj początku słowa „dziwny”. Po „dź” słychać „i”. W słowie „dźwięk” po „dź” jest spółgłoska."),
  ],
};

// Pozwala zapisać wyniki rund rozpoczętych przed wymianą słów i par.
export const retiredQuestions = [
  ...topics.flatMap(({ id, options }) =>
    (retiredPatterns[id] ?? []).map(pattern => ({ ...gap(pattern), topicId: id, options }))
  ),
  listeningPair("ś", "[si]atka", "[si]ła"),
  listeningPair("ń", "[ni]ania", "[ni]tka"),
  listeningPair("ń", "[ni]ebo", "[ni]ski"),
  listeningPair("ć", "[ci]asto", "[ci]cho"),
  listeningPair("ź", "[zi]arno", "[zi]mno"),
  listeningPair("dź", "[dzi]ecko", "[dzi]ś"),
];

export const quizModes = [...topics, mixedTopic, listeningPairs];
