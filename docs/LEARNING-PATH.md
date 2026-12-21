# Ścieżka Kropki

## Uruchomienie

Z katalogu projektu uruchom `npm run build`, potem `node scripts/preview.mjs 4177`. Otwórz [lokalną grę](http://127.0.0.1:4177/). Podgląd nie wymaga PHP i pomija zapisywanie statystyk. Adres z innym portem ma osobną historię.

W WWW pierwsze pobranie materiałów wymaga połączenia. Po instalacji service workera gra otwiera się także bez sieci. Nowy pakiet zastępuje stary po pobraniu wszystkich zasobów i zamknięciu poprzednich kart. Pamięć offline obejmuje grę, stronę prywatności i jej arkusz stylów. Żądania do API oraz dane panelu pozostają poza pamięcią podręczną. Pełny pakiet iOS zawiera materiały już w chwili instalacji.

## Nawigacja i gracze

**Zaczynajmy** i **Graj dalej** od razu rozpoczynają grę z Kropką. **Wybierz temat** otwiera dotychczasowe trzy tryby oraz 12 kafelków. Po przerwaniu rozpoczętej gry można wybrać **Wznów**. Uruchomienie kolejnej gry zastępuje zapamiętaną rundę gracza. Odpowiedzi i zdobyte monety zostają.

Każda ukończona zwykła runda przesuwa Kropkę o jeden punkt, również w trybie ręcznym. Natychmiastowa poprawka zaznacza powtórkę przy poprzednim punkcie. Co piąty krok automatyczny proponuje trzy trafienia z rzędu. Gracz idzie dalej niezależnie od wyniku. Dotknięcie ukończonego punktu w „Moich postępach” pokazuje wynik i odznaki.

Przycisk **×** w trakcie rundy prowadzi do ekranu głównego lub do wyboru tematów, zależnie od tego, skąd gracz rozpoczął rundę. Na iOS przejście do innej aplikacji zatrzymuje zegar. Po powrocie gra wznawia się automatycznie. Jeśli gracz zamknął rundę przyciskiem **×**, sam wybiera **Wznów**.

Na iPhonie odpowiedzi są przy dolnej krawędzi, nad paskiem systemowym. Otwarcie podpowiedzi pozostawia Kropkę i przyciski w tym samym miejscu. Poziom trudności wpływa na dobór pytań i jest widoczny w szczegółach postępów.

Po rundzie Kropka automatycznie komentuje wynik, jeśli dźwięk jest włączony. Po krótkiej pauzie czyta wskazówkę, o ile gracz nie słyszał jej przy ostatniej odpowiedzi. Przycisk głośnika na ekranie wyniku pozwala odsłuchać całość również po wyciszeniu automatycznych komentarzy.

Liczniki pokazują procent poprawnych odpowiedzi i najdłuższą serię trafień. W trybie **Gra** zdobyte monety trafiają na saldo automatycznie. W trybie **Na czas** obok wyniku widać czas. Jeśli gracz popełnił błędy, widzi od razu do trzech poprawnie zapisanych słów i jedną wskazówkę. W historii pozostaje dokładna liczba trafień i pytań.

Przycisk **Dalej** prowadzi do ekranu głównego, gdzie Kropka przeskakuje na punkt kolejnej rundy. Po powtórce błędów zostaje na miejscu. Przy włączonym ograniczeniu ruchu od razu widać wynik i docelowe położenie Kropki. Na starcie gracz wybiera **Graj dalej** albo **Wybierz temat**. Po rundzie z pomyłkami na ekranie wyboru tematu dostępna jest opcja **Poćwicz błędy**. Odznaki, trasa i rekordy są w „Moich postępach”.

Na WWW gra rozpoczyna się bez formularza. Opcjonalny pseudonim ustawia się i zmienia w „Moich postępach”. Jego zmiana zachowuje historię.

Przy pierwszym uruchomieniu na iOS Kropka pyta o imię. Wystarczy pseudonim. Aplikacja zapamiętuje gracza na urządzeniu. Dotknięcie sylwetki lub imienia otwiera listę utworzonych profili i pozwala dodać kolejnego gracza. Każdy nowy gracz zaczyna od pierwszej rundy.

Jeśli na urządzeniu są wyniki z wcześniejszej wersji, przy pierwszym nadaniu imienia można zachować postępy z ostatnio używanego profilu. Pozostałe zapisy są dostępne przez „Przywróć postępy” na liście graczy. Puste profile z wcześniejszej wersji nie pojawiają się w aplikacji.

Saldo monet pozostaje wspólne na urządzeniu, jak w poprzedniej wersji. Rekordy, awanse, historia nauki, trasa i odznaki należą do gracza.

## Dobór pytań

Pierwsza automatyczna runda obejmuje 10 łatwych słów z ó/u. Pełny [program dydaktyczny v1](EDUCATION.md) działa w wariancie testowym WWW. Pary słuchowe pozostają w wyborze ręcznym. Walidator PHP traktuje je jako osobną kategorię.

| Cel w kolejnych rundach | Liczba | Kryterium |
|---|---:|---|
| Trudności | 4 | Najpierw do trzech trudnych luk, jeden nowy przykład słabszej zasady, reszta z kolejki trudności |
| Utrwalenie | 3 | Najpierw zadania po terminie, później słowa na pierwszym etapie nauki |
| Odkrywanie | 2 | Nieznane luki, z preferencją dla nowych reguł i odblokowanych trudniejszych słów |
| Łatwy początek | 1 | Krótkie słowo bez aktywnej trudności |

W razie braków pierwszeństwo mają zaległe powtórki i nowe słowa. Algorytm unika duplikatów wyrazów, ogranicza liczbę pytań z jednego tematu i rozsuwa podobne odpowiedzi. Poziom określa istniejąca funkcja `topicLevel` dla miksu. Dwie ukończone rundy w trybie Gra lub Na czas z wynikiem co najmniej 8/10 (w historycznych rundach 9/12) na danym poziomie dają awans. Dla każdej kategorii licznik pozostaje oddzielny. Miks ma własny poziom, nie odblokowuje automatycznie pozostałych tematów. Limit trudniejszych pytań wynosi 0, 4 i 8. Na serwer trafia zwykły miks bez dodatkowych pól.

## Powtórki, zapis i odznaki

Prawidłowa odpowiedź bez pomocy w terminie lub później przesuwa powtórkę o 1, 3, 7, 14 i wreszcie 30 lokalnych dni kalendarzowych. Wcześniejsza odpowiedź zwiększa serię, ale nie przyspiesza przejścia między etapami. Błąd zeruje serię i udostępnia zadanie od razu. Odpowiedź z pomocą cofa o jeden etap, daje częściowy postęp i wyznacza powrót najpóźniej jutro. Bezpośrednia poprawka nie wydłuża interwału. Nie ma kary za przerwę.

Pięć odznak upamiętnia pierwszą rundę, rundę bez błędu, pierwszą opanowaną zasadę, pięć różnych samodzielnie poprawionych słów i dziesiątą rundę. Opanowanie zasady wymaga pięciu kolejnych poprawnych odpowiedzi bez pomocy, co najmniej trzech różnych słów i powrotu po przerwie. Zaliczone osiągnięcia pozostają mimo późniejszych pomyłek.

- `learning-history.js` odtwarza stan luk i reguł z prób. Klucz luki uwzględnia temat oraz pozycję nawiasu, np. „ci[ę]żar” i „cię[ż]ar”. Pytania bez oznaczonej reguły są grupowane według tematu i pisowni. Takie grupy nie przyznają odznaki za zasadę.
- `player-progress.js` utrzymuje dotychczasowe klucze rund, wersję danych, identyfikator i czas modyfikacji. Próby z tej samej rundy rozróżnia ich indeks. Tę samą rundę można zapisać wielokrotnie. Stare zapisy zachowują wyniki bez dopisywania domniemanych prób. Podsumowanie `ortolama-learning-v1:` jest odtwarzalne i przeliczane po zmianie wersji rund. Na WWW sekcja „Dla rodzica” synchronizuje podsumowania rund ukończonych po połączeniu urządzenia. Dziennik prób i pseudonim pozostają lokalne.
- `adaptive-round.js` przyjmuje czas i generator liczb losowych, dzięki czemu testy mogą odtwarzać historie. `achievements.js` oraz `learning-path.js` odpowiadają za odznaki i rysowanie trasy.
- `tests/learning-path.test.mjs` symuluje po 60 rund czterech typów graczy. `tests/browser/path.spec.mjs` sprawdza pakiet offline, zmianę gracza, podpowiedzi, awanse, wznowienie, wyzwanie i ponowne otwarcie.

## Główny przycisk

Gdy na ekranie jest jeden najważniejszy następny krok, jego aktywny przycisk wyróżniamy delikatnym, zapętlonym błyskiem po animacji wejścia. Po rundzie wyróżnienie przechodzi na krótką powtórkę, jeśli to ona jest zalecana. Równorzędne odpowiedzi i wyłączone przyciski pozostają bez błysku. Respektujemy systemowe ograniczenie ruchu.

## Materiały Kropki

Gdy Kropka stoi na czterech nogach, żółty plecak spoczywa na grzbiecie. W tej pozie pomijamy widoczne szelki i dodatkową łapkę trzymającą pasek. Fioletowa chustka z białym „ó” pozostaje na szyi.

Wykorzystano dotychczasowe pozy, mimikę, nagrania słów, reakcji, reguł i podsumowań. Pieczątki i trasę rysują SVG i CSS. Nie ma brakujących ilustracji. Nowe kwestie są tekstowe, podobnie jak dotychczasowe powitania. Jeśli Kropka ma je również wypowiadać, do nagrania w ElevenLabs głosem Magdaleny są następujące kwestie.

1. Pamiętasz jeszcze te słówka?
2. Wróćmy do kilku słówek!
3. Odkryjmy nowe słowa!
4. Mam dla Ciebie nowe słówka!
5. Mam dla Ciebie wyzwanie!
6. Spróbujemy trafić trzy z rzędu?
7. To słowo już świetnie znasz!
8. Udało się! Teraz już pasuje!
9. Coraz lepiej idzie Ci z „rz”! Analogiczne warianty dla pozostałych zapisów można zastąpić wspólnym „Coraz lepiej Ci idzie!”.
