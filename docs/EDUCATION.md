# OrtoLama · pilotaż edukacyjny WWW

## Audyt z 18 grudnia 2026

Gałąź robocza `feature/education-0-2` łączy lokalnie `origin/test` (c2dbe54) z `origin/main` (1cbd0cf). Osobny katalog zachowuje otwarte zmiany na `feature/learning-path`. W konflikcie w `build.mjs` zachowano obsługę parowania dla produkcji i wykluczono ją z testu, także z listy offline. Nie odnaleziono osobnego pliku planu.

* Gra to HTML, CSS i moduły JS bez frameworka. Node 24 składa WWW, zapis lokalny obsługuje `appStorage`. Wspólne źródła mają też osobny pakiet Capacitor. Dotychczasowy start prowadzi do adaptacyjnego miksu, wznowienia lub wyboru tematu. Nauka, Gra i Na czas używają maksymalnie 12 różnych słów. Pytanie ma lukę, kontekst, ilustrację, odczyt, przyciski i pomoc Kropki. Po odpowiedzi są reakcja i korekta, na końcu komentarz, procent, seria, monety i powrót na trasę. Zachowujemy te elementy.
* `quiz-topics.js` ma 354 aktywne luki w 307 słowach i 12 osobnych par słuchowych. 47 dodatkowych wystąpień wynika z różnych celów. Identyfikatory luk są unikalne. W trzech wybranych tematach jest 38, 33 i 38 luk odpowiednio dla ó/u, ch/h, rz/ż. Dla 307 słów sprawdzono obecność ilustracji WebP i adresowanych plików MP3. Klucz luki to istniejący `taskKey` zgodny z `idZadania` (temat i wzorzec z nawiasami). Slug bez znaków diakrytycznych służy wyłącznie do wyszukania pliku.
* WWW zapisuje rundy, aktywną grę, osiągnięcia i odtwarzalną historię nauki lokalnie. Produkcyjny build dodaje pomiary PHP/SQLite oraz opcjonalną synchronizację rodzica. Dotychczasowe statystyki, poziomy i metryki pozostają przy starych rundach. Osobny, wersjonowany zapis pilota na tym samym adapterze pozwala wrócić do gry bez konwersji wyników 12-pytaniowych czy przypisywania dawnym odpowiedziom znajomości nowych lekcji. Na WWW jeden lokalny gracz ma losowy identyfikator. Nie zapisujemy jego imienia.
* `main` publikuje na OVH. `test` buduje statyczne `dist-test` bez API, analityki i kont. Publikacja wymaga osobnego środowiska oraz włączonej zmiennej wdrożeniowej. HTTPS test.ortolama.pl pokazał pusty indeks katalogu, a [ostatni przebieg](https://github.com/gregmatys/ortografia/actions/runs/50052421057) pominął publikację. Nie potwierdzono działającej izolowanej instalacji. Pozostajemy przy lokalnym serwerze testowym. Flaga edukacji działa tylko w pakiecie testowym.
* Zastane kontrole to budowanie katalogu, testy Node (w tym PHP CGI, jsdom, materiały głosowe, historia i statystyki), pakiet mobilny i Playwright/WebKit. Brak osobnych poleceń lint i typecheck.

## Decyzje redakcyjne

Podstawą jest [norma RJP od 1.01.2026](https://rjp.pan.pl/zasady-pisowni-i-interpunkcji-polskiej-2/), w szczególności [§ 2.2.1, 3.5 i 3.6](https://rjp.pan.pl/app/uploads/2026/02/2_zalacznik-do-komunikatu-Zasady-pisowni-07-10-2024.pdf#page=10). Uczymy tylko wybranych wymian w formach tego samego słowa i wyrazach pokrewnych. Góra i król wymagają zapamiętania. Przyrostek -ówka odróżniamy od wyrazów z u pochodzącym od czasowników. Ćwiczymy trzy z kilku wyjątków, w tym [skuwkę w znaczeniu zatyczki](https://wsjp.pl/haslo/podglad/77472/skuwka/5197061/zatyczka). Opis przy morzu rozróżnia „morze” i „może” także bez ilustracji i głosu. Każde powiązanie z regułą wprowadza redaktor. Całość czeka na przegląd nauczyciela, w tym dobór kontrastów, nowych luk, przykładów i trudności.

## Uruchomienie i powrót

W lokalnym podglądzie kliknij **Lekcje** w górnym pasku. Na liście możesz wybrać dowolną lekcję, również w trakcie rundy. Możesz też otworzyć bezpośrednio [lekcję 13 o wyjątkach](http://127.0.0.1:4192/?lekcja=13) i zmienić numer w adresie na dowolny od 1 do 14. Taki podgląd rusza od początku lekcji, także po odświeżeniu. Wyniki i monety z podglądu nie zmieniają postępów. Po wyjściu przez **×** lub **Dalej** wrócisz do własnej ścieżki. Przerwaną lekcję przywróci **Wznów**.

W katalogu roboczym użyj Node 24. Przy pierwszym pobraniu zainstaluj zależności przez `npm ci`. Polecenie `npm run preview:education` składa statyczny test w nowym katalogu tymczasowym i uruchamia [podgląd lokalny](http://127.0.0.1:4192/). Nowy port, np. `npm run preview:education -- 4193`, daje osobny, pusty profil bez kasowania dotychczasowych danych. Po zmianie źródeł zatrzymaj podgląd, zamknij jego karty i uruchom ponownie. Pakiet offline zmienia się po zamknięciu starych kart.

Do zbudowania samych plików służy `ORTOLAMA_TARGET=test ORTOLAMA_EDUCATION=1 npm run build`. Wskaż pusty katalog przez `OUTPUT`, jeśli `dist-test/` już istnieje. Flaga działa wyłącznie w tym wariancie. Bez niej `ORTOLAMA_TARGET=test npm run build` daje dawny start. Zwykłe `npm run build` oraz `npm run build:ios` pomijają katalog modułów lekcji nawet przy ustawionej fladze. Nie zmieniano workflow ani konfiguracji serwera.

W grze **Wybierz temat → Miks tematów** otwiera poprzednią grę od razu. **×** w lekcji zachowuje plan, a **Wznów** na stronie głównej go przywraca. Odświeżenie w trakcie lekcji automatycznie otwiera bieżące pytanie albo następne po już zatwierdzonym. Jeżeli trwało wprowadzenie, wraca do niego. Runda swobodna ma osobny przycisk wznowienia z tytułem tematu. Ponowne włączenie pilota w tej samej przeglądarce pod tym samym adresem i portem przywraca jego postęp.

## Co zawiera wersja 2026.12.1

| Runda | Cel | Przykłady lub zakres |
| --- | --- | --- |
| 1 | Pierwsze ó/u | ul, but, kubek, król, góra, róża |
| 2 | ó → o | stół–stoły, wóz–wozy, kółko–koło, na koniec lód |
| 3 | Zapamiętaj ó | wróbel, król, królik, ogórek |
| 4 | Utrwal ó/u | znane luki oraz miód, dziób i guzik |
| 5 | Pierwsze ch/h | hak, hamak, herbata, chleb, chomik, chmura |
| 6 | ch → sz | mucha–muszka, ucho–uszy, dach–daszek, na koniec orzech |
| 7 | Miks | poznane ó/u i ch/h |
| 8 | Pierwsze rz/ż | m.in. żaba, żuk, rzeka, orzech, żyrafa |
| 9 | rz → r | morze–morski, orzeł–orła, na koniec dworzec |
| 10 | Zapamiętaj rz/ż | rzeźba, jeż, nietoperz, róża |
| 11 | Miks | poznane luki ze wszystkich trzech par |
| 12 | -ówka | żaglówka, żarówka, ciężarówka, na koniec temperówka |
| 13 | Wyjątki | zasuwka, skuwka, wsuwka w kontraście do -ówki |
| 14 i kolejne | Powtórka | cała poznana pula, w tym wyjątki |

**47 słów, 49 luk.** Róża i orzech mają po dwa odrębne cele. 43 luki pochodzą bez zmian lokalizacji z katalogu. W żarówce, ciężarówce i temperówce dodano drugi cel do znanego wyrazu. **Dworzec, wsuwka i zasuwka** to 3 nowe zadania tekstowe z opisem. Brakuje dla nich 3 ilustracji i 3 nagrań wymowy. Nie ma fikcyjnych ścieżek do plików ani przycisku odczytu bez materiału. Krótkie nowe wprowadzenia i objaśnienia są tekstowe. Nagrania pochwał i komentarzy do wyniku są wspólne z dotychczasową grą.

Wybrano „but” zamiast „buty” zgodnie z katalogiem. Kółko, ucho i dach trafiają do lekcji wymian. Hamak, żyrafa, orzeł i znane nazwy na -ówka zastępują m.in. hotel, ryż, lekarza, lodówkę i pocztówkę. Pozwala to użyć istniejących materiałów. Słowo „orzech” w rundzie 8 bada inną lukę niż w rundzie 6. Nowość w próbie zastosowania dotyczy historii ścieżki, bez wnioskowania o znajomości słów spoza niej.

## Kontrakt i decyzje techniczne

* `src/public/quiz/education/catalog.js` odwołuje się do `topics` i `gap` z `quiz-topics.js`. Słowo ma ID z polskiej pisowni w NFC, trudność, zasoby i status. Cel to odrębne ID luki, początek, długość, pytanie z obiema opcjami, strategia i ewentualna wymiana. Cały dwuznak jest jedną odpowiedzią. Obiekty reguł zawierają normę, przykłady, kontrasty, zależności i wyjątki. Lekcje wskazują pule celów i poprzedniki. Ukończenie jest jedynym progiem. Dodatkowe luki nie rozszerzają statystyk PHP.
* `planner.js` dobiera zwykle 10 zadań, próbuje osiągnąć proporcje 3 nowe, 5 utrwalających i 2 problematyczne. Pierwszeństwo mają zakres lekcji, kontrasty, przerwy i ostatni nowy przykład. Miksy i dobrowolne powtórki biorą tylko wcześniej ćwiczone luki. Pozycje przycisków w danej parze są stałe. Kolejność zadań jest losowana z ograniczeniami, najwyżej dwa trafienia po tej samej stronie pod rząd. Brak sensownego układu udostępnia wybór zwykłej gry.
* Po błędzie plan próbuje wstawić powrót po 2–4 innych zadaniach bez wydłużenia rundy. Przy braku miejsca pierwszeństwo ma błąd w kolejnej zgodnej puli lub opcjonalna powtórka pięciu pytań. Nie wstawiamy np. ó/u do lekcji ch/h. Ponowna próba po błędzie nie wydłuża odstępu. Po samodzielnym sukcesie w terminie przerwa wynosi 1, 3, 7 lub 14 lokalnych dni. Nie ma deklaracji opanowania ani automatycznej kalibracji.
* `progress.js` utrzymuje `ortolama-education-v1` z wersją schematu i treści, lokalnym ID, historią, terminami i aktywnym planem. Runda ma ID, lekcję, typ i daty. Każde miejsce ma stałe ID w rundzie. Próba zawiera cel, etap, wybór, poprawność, czas, termin i osobne pola pierwszego wystąpienia, pomocy, poprawki i samodzielności. Zapisywany jest cały stan po każdej zmianie, przed animacją. Ponowne zatwierdzenie tego samego ID niczego nie dodaje. Przy braku miejsca, nieznanej wersji lub zmianie zapisu w innej karcie gra może działać w pamięci bez nadpisywania nowszych danych.
* `view.js`, `view.css`, `app.js` i `learning-path.js` wykorzystują dotychczasowy ekran gry, obsługę klawiatury, animację Kropki, mapę, statystyki rundy, monety i ograniczenie ruchu. Dodano jeden wspólny dialog przed wybranymi lekcjami. Wyniki widać w „Moich postępach” po dotknięciu ukończonego punktu. Dotychczasowe rekordy, odznaki i poziomy dotyczą dawnej gry. Licznik monet w pilocie uwzględnia też trafienia z lekcji. `build.mjs` dodaje moduły i zasoby do istniejącej listy offline wyłącznie dla pilota.

## Kontrola odbiorowa · 18 grudnia 2026

Obie kompilacje przeszły. `npm test` zaliczyło 48/48 testów, `npm run test:mobile` 5/5, a `npm run test:browser` 21/21. Nowe scenariusze są w `tests/education*.test.mjs`, `tests/browser/education.spec.mjs` i `tests/test-site.test.mjs`. Pełne przejście obejmuje 140 pytań. Test zgodności tworzy prawdziwy zapis częściowo rozegranego miksu, uruchamia lekcję i powtórkę, sprawdza niezmieniony zapis, a następnie kończy miks. Kontrola budowy potwierdza brak modułów w zwykłym WWW i iOS oraz obecność plików pilota w pakiecie offline testu.

Obejrzano ekrany w WebKit 1280 × 800, 390 × 844 i 375 × 667, w tym wszystkie wprowadzenia, długie wyrazy, zadania tekstowe, wynik oraz mapę. Sprawdzono dotyk i klawiaturę, ograniczenie ruchu, dźwięk i wyciszenie, spowolnienie obrazków i MP3, wznowienie po odświeżeniu oraz grę bez sieci po zapisaniu pakietu. Odtwarzanie wymowy i komentarza potwierdził rosnący czas nagrania. Przejrzano ilustracje i odsłuchano wymowę wszystkich 44 słów z mediami. To kontrola w przeglądarce i emulacji wymiarów telefonu. Nie sprawdzano fizycznego iPhone’a, osobnej aplikacji Safari ani natywnej kompilacji Xcode. Nie wykonywano publikacji.

### Krótki test dla Grega

1. Kliknij **Zaczynajmy**, raz użyj podpowiedzi i raz wybierz błędną literę. Sprawdź poprawny zapis i wskazówkę. Odśwież stronę po zatwierdzeniu odpowiedzi.
2. Dokończ rundę, posłuchaj komentarza i wybierz **Dalej**. Zobacz, jak Kropka przeskakuje na drugi punkt. Możesz wykonać krótką powtórkę bez przesuwania trasy.
3. Uruchom drugą lekcję. Sprawdź podświetlenia stół–stoły i wóz–wozy. Kliknij **Ćwiczymy**. Po przykładzie z pomocą poszukaj samodzielnych zadań i słowa „lód” na końcu.
4. Wyjdź przez **×**, wybierz zwykły miks, wróć do lekcji. W „Moich postępach” dotknij ukończonego punktu. W rundach 12–13 sprawdź najpierw -ówkę, potem wyjątki.
5. Następne zadania do rozważenia to przegląd nauczycielski, uzupełnienie trzech kompletów mediów i krótka obserwacja zrozumiałości ćwiczeń. Udostępnienie zdalne wymaga osobnego potwierdzenia konfiguracji testu.
