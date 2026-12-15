# Ścieżka Kropki

## Uruchomienie

Z katalogu projektu uruchom `npm run build`, potem `node scripts/preview.mjs 4177`. Otwórz [lokalną grę](http://127.0.0.1:4177/). Podgląd nie wymaga PHP i pomija zapisywanie statystyk. Adres z innym portem ma osobną historię.

W WWW pierwsze pobranie materiałów wymaga połączenia. Po instalacji service workera gra otwiera się także bez sieci. Nowy pakiet zastępuje stary po pobraniu wszystkich zasobów i zamknięciu poprzednich kart. Pamięć offline obejmuje grę, stronę prywatności i jej arkusz stylów. Żądania do API oraz dane panelu pozostają poza pamięcią podręczną. Pełny pakiet iOS zawiera materiały już w chwili instalacji.

## Nawigacja i gracze

**Zaczynajmy** i **Graj dalej** od razu rozpoczynają grę z Kropką. **Wybierz temat** otwiera dotychczasowe trzy tryby oraz 12 kafelków. Po przerwaniu rozpoczętej gry można wybrać **Wznów**. Uruchomienie kolejnej gry zastępuje zapamiętaną rundę gracza. Odpowiedzi i zdobyte monety zostają.

Każda ukończona zwykła runda przesuwa Kropkę o jeden punkt, również w trybie ręcznym. Natychmiastowa poprawka zaznacza powtórkę przy poprzednim punkcie. Co piąty krok automatyczny proponuje trzy trafienia z rzędu. Gracz idzie dalej niezależnie od wyniku. Dotknięcie ukończonego punktu w „Moich postępach” pokazuje wynik i odznaki.

WWW rozpoznaje wpisane imię lub pseudonim bez rozróżniania wielkości liter. Pamięta ostatni wybór lokalnie. Pseudonim wpisany po grze gościa przejmuje jego wyniki. Na iOS są cztery lokalne profile bez imion. Domyślne Słońce zachowuje dotychczasową historię. Saldo monet pozostaje wspólne na urządzeniu, jak w poprzedniej wersji. Rekordy, awanse, historia nauki, trasa i odznaki należą do gracza.

## Dobór pytań

Pierwszy miks obejmuje 12 łatwych słów do pięciu liter, bez dodatkowego kontekstu, ze wszystkich dziesięciu tematów pisowni. Pary słuchowe pozostają w wyborze ręcznym. Walidator PHP traktuje je jako osobną kategorię.

| Cel w kolejnych rundach | Liczba | Kryterium |
|---|---:|---|
| Trudności | 5 | Najpierw do trzech trudnych luk, do dwóch nowych przykładów słabszej zasady, reszta z kolejki trudności |
| Utrwalenie | 4 | Najpierw zadania po terminie, później słowa na pierwszym etapie nauki |
| Odkrywanie | 2 | Nieznane luki, z preferencją dla nowych reguł i odblokowanych trudniejszych słów |
| Łatwy początek | 1 | Krótkie słowo bez aktywnej trudności |

W razie braków pierwszeństwo mają zaległe powtórki i nowe słowa. Algorytm unika duplikatów wyrazów, ogranicza liczbę pytań z jednego tematu i rozsuwa podobne odpowiedzi. Poziom określa istniejąca funkcja `topicLevel` dla miksu. Dwie ukończone rundy w trybie Gra lub Na czas z wynikiem co najmniej 9/12 na danym poziomie dają awans. Dla każdej kategorii licznik pozostaje oddzielny. Miks ma własny poziom, nie odblokowuje automatycznie pozostałych tematów. Limit trudniejszych pytań wynosi 0, 4 i 8. Na serwer trafia zwykły miks bez dodatkowych pól.

## Powtórki, zapis i odznaki

Prawidłowa odpowiedź bez pomocy w terminie lub później przesuwa powtórkę o 1, 3, 7, 14 i wreszcie 30 lokalnych dni kalendarzowych. Wcześniejsza odpowiedź zwiększa serię, ale nie przyspiesza przejścia między etapami. Błąd zeruje serię i udostępnia zadanie od razu. Odpowiedź z pomocą cofa o jeden etap, daje częściowy postęp i wyznacza powrót najpóźniej jutro. Bezpośrednia poprawka nie wydłuża interwału. Nie ma kary za przerwę.

Pięć odznak upamiętnia pierwszą rundę, rundę bez błędu, pierwszą opanowaną zasadę, pięć różnych samodzielnie poprawionych słów i dziesiątą rundę. Opanowanie zasady wymaga pięciu kolejnych poprawnych odpowiedzi bez pomocy, co najmniej trzech różnych słów i powrotu po przerwie. Zaliczone osiągnięcia pozostają mimo późniejszych pomyłek.

- `learning-history.js` odtwarza stan luk i reguł z prób. Klucz luki uwzględnia temat oraz pozycję nawiasu, np. „ci[ę]żar” i „cię[ż]ar”. Pytania bez oznaczonej reguły są grupowane według tematu i pisowni. Takie grupy nie przyznają odznaki za zasadę.
- `player-progress.js` utrzymuje dotychczasowe klucze rund, wersję danych, identyfikator i czas modyfikacji. Próby z tej samej rundy rozróżnia ich indeks. Tę samą rundę można zapisać wielokrotnie. Stare zapisy zachowują wyniki bez dopisywania domniemanych prób. Podsumowanie `ortolama-learning-v1:` jest odtwarzalne i przeliczane po zmianie wersji rund. W przyszłości można synchronizować rundy po identyfikatorach. Dziś wszystkie dane pozostają w `appStorage`.
- `adaptive-round.js` przyjmuje czas i generator liczb losowych, dzięki czemu testy mogą odtwarzać historie. `achievements.js` oraz `learning-path.js` odpowiadają za odznaki i rysowanie trasy.
- `tests/learning-path.test.mjs` symuluje po 60 rund czterech typów graczy. `tests/browser/path.spec.mjs` sprawdza pakiet offline, zmianę gracza, podpowiedzi, awanse, wznowienie, wyzwanie i ponowne otwarcie.

## Materiały Kropki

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
