# OrtoLama · program dydaktyczny v1

## Podgląd i publikacja

Po `npm ci` uruchom `npm run preview:education` w Node 24. [Ekran główny](http://127.0.0.1:4192/) prowadzi do proponowanej rundy. **Tematy** otwierają swobodną grę. Na [test.ortolama.pl](https://test.ortolama.pl/) i lokalnie parametr `?lekcja=N` uruchamia pojedynczą lekcję bez zapisywania postępów. Po odświeżeniu taka próba zaczyna się od nowa. **×** lub **Dalej** przywraca własną ścieżkę. Do sprawdzenia zapisu użyj adresu bez parametru. Można uruchomić pusty profil na innym porcie przez `npm run preview:education -- 4193`.

Pakiet `ORTOLAMA_TARGET=test npm run build` zawiera program i zasoby offline. Kompilacja z `ORTOLAMA_EDUCATION=0` zachowuje dotychczasowy wariant testowy. Na serwerze testowym nie ma API, kont, łączenia urządzeń ani pomiarów. Pakiety WWW dla produkcji i Capacitor dla iOS zachowują dotychczasowy interfejs. Oba korzystają z nowej długości rundy i wspólnego kodu postępów.

Po wysłaniu do `test` sprawdź oba przebiegi GitHub Actions. Publikacja wymaga `ORTOLAMA_TEST_DEPLOY=1` i skonfigurowanego środowiska `ovh-test`. Potwierdzeniem jest zgodność pola `source` w [deployment.json](https://test.ortolama.pl/deployment.json) z identyfikatorem wysłanego commitu oraz zgodność plików na serwerze. Pakiet z GitHuba można sprawdzić niezależnie od dostępności hostingu.

## Pierwsza wizyta i mapa

Kropka pyta o imię i klasę. Oba pytania można pominąć. Imię lub pseudonim jest używane tylko w powitaniu na ekranie wyboru klasy. Klasa wpływa na kolejność początkowych słów. Postępy są zapisywane lokalnie. Po wyjściu z lekcji karta na ekranie głównym otwiera mapę rozdziału. Na mapie można przejrzeć sześć rozdziałów, wyniki i odłożone historyjki.

Logo OrtoLamy z ikoną informacji otwiera okno **O grze** na powitaniu, ekranie głównym i w postępach. Znajdują się tam dedykacja, informacje o twórcach i nagraniach oraz link do zasad prywatności.

W grze „Znajdź błąd” dziecko wskazuje wyraz, a następnie poprawia jego pisownię. Oba kroki tworzą jedno zadanie. Wynik uwzględnia pierwszą próbę.

## Lekcje i skróty w wersji testowej

[Lista wszystkich lekcji na telefonie](https://test.ortolama.pl/lekcje) otwiera podgląd bez zapisu. Przyciski **×** i **Do listy lekcji** pozwalają wrócić do spisu. Bezpośrednie linki z tabeli nadal prowadzą po zamknięciu do gry.

Numer w tabeli oznacza miejsce w programie. Dodatkowe powtórki, odkładanie historyjek i wcześniejsza gra w pilota mogą zmienić numer rundy na mapie.

| Lekcja | Zagadnienie i cel | Zadanie |
| --- | --- | --- |
| [1](https://test.ortolama.pl/?lekcja=1) | Pierwsze słowa z ó i u | Uzupełnianie |
| [2](https://test.ortolama.pl/?lekcja=2) | Stół – stoły, wóz – wozy | Wymiana ó na o |
| [3](https://test.ortolama.pl/?lekcja=3) | Ó wymienne | Łączenie w pary |
| [4](https://test.ortolama.pl/?lekcja=4) | Ó do zapamiętania | Uzupełnianie |
| [5](https://test.ortolama.pl/?lekcja=5) | Utrwalenie ó/u | Znajdź błąd |
| [6](https://test.ortolama.pl/?lekcja=6) | Pierwsze słowa z ch i h | Uzupełnianie |
| [7](https://test.ortolama.pl/?lekcja=7) | Mucha – muszka, ucho – uszy | Wymiana ch na sz |
| [8](https://test.ortolama.pl/?lekcja=8) | Sprawdzenie ch/h | Znajdź błąd |
| [9](https://test.ortolama.pl/?lekcja=9) | Pierwszy miks ó/u i ch/h | Uzupełnianie |
| [10](https://test.ortolama.pl/?lekcja=10) | Pierwsze słowa z rz i ż | Uzupełnianie |
| [11](https://test.ortolama.pl/?lekcja=11) | Morze – morski, orzeł – orła | Wymiana rz na r |
| [12](https://test.ortolama.pl/?lekcja=12) | Rz i ż do zapamiętania | Uzupełnianie |
| [13](https://test.ortolama.pl/?lekcja=13) | Miks trzech zagadnień | Uzupełnianie |
| [14](https://test.ortolama.pl/?lekcja=14) | Historyjka z Kropką | Czytanie z lukami |
| [15](https://test.ortolama.pl/?lekcja=15) | Końcówka -ówka | Uzupełnianie |
| [16](https://test.ortolama.pl/?lekcja=16) | Zasuwka, wsuwka i skuwka na tle reguły | Uzupełnianie |
| [17](https://test.ortolama.pl/?lekcja=17) | Znane słowa i indywidualne trudności | Powtórka |
| [18](https://test.ortolama.pl/?lekcja=18) | Kolejna historyjka | Wpisywanie całych słów |
| [19](https://test.ortolama.pl/?lekcja=19) | Ń czy ni? | Uzupełnianie |
| [20](https://test.ortolama.pl/?lekcja=20) | Ć czy ci? | Uzupełnianie |
| [21](https://test.ortolama.pl/?lekcja=21) | Ś czy si? | Uzupełnianie |
| [22](https://test.ortolama.pl/?lekcja=22) | Ź czy zi? | Uzupełnianie |
| [23](https://test.ortolama.pl/?lekcja=23) | Dź czy dzi? | Uzupełnianie |
| [24](https://test.ortolama.pl/?lekcja=24) | Ą, om czy on? | Uzupełnianie |
| [25](https://test.ortolama.pl/?lekcja=25) | Ę, em czy en? | Uzupełnianie |

## Postępy i adaptacja

* `education/catalog.js` rozdziela mechanikę, kategorie i cel. Nowe reguły mają przykłady, kontrasty i sprawdzenie na nowym wyrazie. Zakończenie wprowadzenia zależy od gracza. `futureTopics` rezerwuje cztery pary dla ubezdźwięcznień poza aktywnym bankiem.
* `education/planner.js` uwzględnia poznane luki, termin i słabsze reguły. Zwykła runda ma 10 zadań. Próg awansu w dotychczasowym systemie poziomów wynosi 8/10, a dla starszych wyników 9/12. Po błędzie możliwa jest korekta po 2–4 innych zadaniach. Historia zachowuje kolejność zdań.
* Przy wyniku poniżej połowy gra proponuje jedną krótką powtórkę z pięcioma zadaniami. Przy pojedynczym błędzie dziecko może samo wybrać powtórkę. W rundzie par dopiero wybranie słowa pomocniczego kończy próbę.
* `education/skills.js` odtwarza z dziennika wyniki dla słów, zagadnień i mechanik. Korzysta ze wspólnych reguł historii, priorytetów, terminów i osiągnięć. Zaznaczenie klasy wpływa tylko na kolejność pierwszych przykładów. Pomoc, korekta i rozpoznanie poprawnej formy nie potwierdzają samodzielnego zapisu. Kolejne terminy przypadają po 1, 3, 7, 14 i 30 dniach.
* Po pierwszym przejściu programu `mixShare` steruje udziałem miksów w powtórkach. Propozycja pilotażowa to 20%, 40%, 70% i 90%. Kalibracja uwzględnia pierwsze próby z ostatnich ośmiu rund i opanowanie zasad. Automatyczne pomijanie nowych lekcji pozostaje wyłączone.
* `education/progress.js` zapisuje w `ortolama-education-v1` ukończone lekcje, plan, aktywne i odłożone zadania. Zachowuje ID i rozpoczęte luki z wersji 2026.12.1. Wyniki ręcznych rund pozostają pod dotychczasowymi kluczami. Zmiany w innej karcie lub nieznana wersja blokują nadpisanie. Szkic słowa jest lokalny i znika po ocenie.

## Decyzje redakcyjne

Podstawą jest [norma RJP od 1.01.2026](https://rjp.pan.pl/zasady-pisowni-i-interpunkcji-polskiej-2/), w szczególności [§ 2.2.1, 3.5 i 3.6](https://rjp.pan.pl/app/uploads/2026/02/2_zalacznik-do-komunikatu-Zasady-pisowni-07-10-2024.pdf#page=10). Uczymy tylko wybranych wymian w formach tego samego słowa i wyrazach pokrewnych. Góra i król wymagają zapamiętania. Przyrostek -ówka odróżniamy od wyrazów z u pochodzącym od czasowników. Ćwiczymy trzy z kilku wyjątków, w tym [skuwkę w znaczeniu zatyczki](https://wsjp.pl/haslo/podglad/77472/skuwka/5197061/zatyczka). Opis przy morzu rozróżnia „morze” i „może” także bez ilustracji i głosu. Każde powiązanie z regułą wprowadza redaktor. Całość czeka na przegląd nauczyciela, w tym dobór kontrastów, nowych luk, przykładów i trudności.

## Materiały i zakres przeglądu

W programie jest **91 celów w 87 słowach**. Brakuje ilustracji i nagrań słów „dworzec”, „zasuwka” i „wsuwka”. Zamiast nich gra wyświetla krótkie opisy. Pozostałe 84 słowa mają ilustrację i nagranie. Wprowadzenia korzystają z nagrań słów podstawowych. Siedem wprowadzeń i trzy historyjki mają nagrania offline.

Historyjki o drzemce, pikniku i koncercie mają po pięć możliwych luk. Gra ocenia 4–5 wcześniej spotkanych trudności. W lekcji 14 widać cały tekst. W dyktandzie (lekcja 18) historia rośnie zdanie po zdaniu. Gdy dźwięk jest włączony, gra czyta nowe zdanie. Głośnik pozwala je powtórzyć, a dotknięcie obrazka odtwarza brakujące słowo.

Dziecko wpisuje słowo bezpośrednio w zdanie i wybiera **Sprawdź**. W każdej luce pierwsze zupełnie inne słowo można poprawić bez utraty punktu. Gra zaznacza wpis i przy włączonym dźwięku powtarza słowo. Przycisk **Sprawdź** uaktywnia się ponownie po edycji. Drugie nietrafione słowo liczy się jako jeden błąd, a prawidłowa odpowiedź daje pełny punkt. Odłożenie dyktanda i odświeżenie strony zachowują stan tej próby w zapisanej lekcji. Przy rozpoznawaniu próby uwzględnia zamiany ó/u, rz/ż, ch/h, brak polskich znaków i pojedyncze literówki. Do zaliczenia odpowiedzi nadal potrzeba poprawnej pisowni. Po ocenie gra pokazuje poprawne słowo. Po wybraniu **Dalej** tekst przewija się do nowej luki. Wcześniejsze zdania można odszukać i ponownie odsłuchać. Po ostatnim słowie pojawia się też zakończenie, jeśli zawiera zdania bez luk.

W **Opcjach dyktanda** (•••) można posłuchać całości, sprawdzić, jak wpisać polskie litery, przełączyć dźwięk lub wybrać **Na później**. **Dokończ historyjkę** przywraca wcześniejsze zdania i szkic odpowiedzi. Podgląd bez zapisu nie oferuje odkładania. Statystyki rozróżniają czytanie i samodzielne wpisywanie.

Plik `boards.js` zawiera 22 ręcznie dobrane błędne formy. Porównano je z polskim słownikiem Hunspell `dictionary-pl` 2.0.0 i bankiem gry. Wykluczono m.in. „lud”, „może” i nazwę „Chełm”. Przed szerszym użyciem nauczyciel powinien ocenić kontrasty, czytelność objaśnień, wzorce z -ówka, zrozumiałość historyjek, moment wycofania pomocy i trudność samodzielnego pisania.

## Sprawdzenie wersji

Wykonaj kolejno `npm run build`, `npm test`, `npm run build:ios`, `npm run test:mobile` i `npm run test:browser`. Testy WebKit obejmują całą ścieżkę, odtworzenie pary, odłożenie historyjki, wpisanie słowa offline i izolację podglądu. Testy natywne w GitHub Actions sprawdzają pakiet iOS. W nim nie włączamy jeszcze pilota.

## Audyt z 18 grudnia 2026

Gałąź robocza `feature/education-0-2` łączy lokalnie `origin/test` (c2dbe54) z `origin/main` (1cbd0cf). Osobny katalog zachowuje otwarte zmiany na `feature/learning-path`. W konflikcie w `build.mjs` zachowano obsługę parowania dla produkcji i wykluczono ją z testu, także z listy offline. Nie odnaleziono osobnego pliku planu.

* Gra to HTML, CSS i moduły JS bez frameworka. Node 24 składa WWW, zapis lokalny obsługuje `appStorage`. Wspólne źródła mają też osobny pakiet Capacitor. Dotychczasowy start prowadzi do adaptacyjnego miksu, wznowienia lub wyboru tematu. Nauka, Gra i Na czas używają maksymalnie 12 różnych słów. Pytanie ma lukę, kontekst, ilustrację, odczyt, przyciski i pomoc Kropki. Po odpowiedzi są reakcja i korekta, na końcu komentarz, procent, seria, monety i powrót na trasę. Zachowujemy te elementy.
* `quiz-topics.js` ma 354 aktywne luki w 307 słowach i 12 osobnych par słuchowych. 47 dodatkowych wystąpień wynika z różnych celów. Identyfikatory luk są unikalne. W trzech wybranych tematach jest 38, 33 i 38 luk odpowiednio dla ó/u, ch/h, rz/ż. Dla 307 słów sprawdzono obecność ilustracji WebP i adresowanych plików MP3. Klucz luki to istniejący `taskKey` zgodny z `idZadania` (temat i wzorzec z nawiasami). Slug bez znaków diakrytycznych służy wyłącznie do wyszukania pliku.
* WWW zapisuje rundy, aktywną grę, osiągnięcia i odtwarzalną historię nauki lokalnie. Produkcyjny build dodaje pomiary PHP/SQLite oraz opcjonalną synchronizację rodzica. Dotychczasowe statystyki, poziomy i metryki pozostają przy starych rundach. Osobny, wersjonowany zapis pilota na tym samym adapterze pozwala wrócić do gry bez konwersji wyników 12-pytaniowych czy przypisywania dawnym odpowiedziom znajomości nowych lekcji. Na WWW jeden lokalny gracz ma losowy identyfikator. Nie zapisujemy jego imienia.
* `main` publikuje na OVH. `test` buduje statyczne `dist-test` bez API, analityki i kont. Publikacja wymaga osobnego środowiska oraz włączonej zmiennej wdrożeniowej. HTTPS test.ortolama.pl pokazał pusty indeks katalogu, a [ostatni przebieg](https://github.com/gregmatys/ortografia/actions/runs/50052421057) pominął publikację. Nie potwierdzono działającej izolowanej instalacji. Pozostajemy przy lokalnym serwerze testowym. Flaga edukacji działa tylko w pakiecie testowym.
* Zastane kontrole to budowanie katalogu, testy Node (w tym PHP CGI, jsdom, materiały głosowe, historia i statystyki), pakiet mobilny i Playwright/WebKit. Brak osobnych poleceń lint i typecheck.
