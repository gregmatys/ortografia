# Galeria ekranów OrtoLamy

## Po wdrożeniu na test.ortolama.pl

W [przebiegach wersji testowej](https://github.com/gregmatys/ortografia/actions/workflows/deploy-test-ovh.yml) otwórz wdrożenie i pobierz artefakt **OrtoLama-ekrany**. Po rozpakowaniu otwórz `index.html`. Zachowaj obok pliku wszystkie trzy katalogi ze zrzutami. GitHub przechowuje archiwum przez 7 dni. Plik `manifest.json` wystarczy zachować do porównań z przyszłymi wersjami.

Zadanie `visual` startuje po udanej publikacji i kontroli HTTPS w zadaniu `deploy`. Działa na oddzielnej maszynie, bez danych SFTP. Porównuje identyfikator wdrożenia, stronę główną, spis lekcji oraz plik `ortolama-sw.js` z manifestem i skrótem zawartości pakietu. Następnie odtwarza tę samą wersję z lokalnego serwera HTTP, z polityką CSP pakietu i wyłączoną pamięcią podręczną service workera. Galeria pozostaje w artefaktach GitHuba. Zadanie nie przesyła plików do OVH, nie zmienia produkcji ani danych uczniów i nie cofa wdrożenia po wykryciu problemu.

## Przeglądanie

- **Po kolei** pokazuje ten sam krok na telefonie, tablecie i desktopie. Strzałki zmieniają krok. Po kliknięciu obrazu możesz wybrać skalę 1 ∶ 1, a klawisz Escape przywraca galerię.
- **Siatka** pokazuje wszystkie widoki wybranej sekcji. Wyszukiwanie obejmuje cały raport. Lista sekcji podaje liczbę pasujących widoków.
- **Przewijanie** znajduje strony dłuższe od okna przeglądarki. W miniaturze można przewijać stronę. **Uwagi** wskazują możliwe przycięcia i niekompletne zestawy. **Błąd** oznacza reakcję na odpowiedź ucznia.
- **Porównaj wersje** przyjmuje `manifest.json` poprzedniego raportu. **Różne pliki** porównuje skróty JPEG. **Widoczne zmiany** stosują dodatkowo przybliżony test jasności w siatce 32 × 32 i koloru w siatce 8 × 8. Filtr wykrywa różnicę przekraczającą 12 poziomów w dowolnej próbce lub średni błąd kwadratowy powyżej 1. Może przeoczyć drobny szczegół. Porównuj przede wszystkim raporty z tego samego środowiska. Zmiany treści, systemu lub przeglądarki mogą wpływać na wynik.

## Uruchomienie lokalne

W katalogu projektu użyj Node 24.

```sh
npm ci
npx playwright install chromium
npm run test:visual
```

Skrypt podaje lokalizację galerii w `visual-report/`. Każdy przebieg dostaje osobny katalog. `VISUAL_OUT` ustawia własną ścieżkę. `VISUAL_CHANNEL=chrome` wybiera zainstalowany Chrome. Na macOS jest on również używany automatycznie, jeśli brakuje Chromium z Playwright. `VISUAL_DEPLOYED=1` włącza kontrolę zgodności z publiczną wersją testową. Przy uruchomieniu lokalnym z tą flagą HEAD powinien wskazywać wdrożony commit.

## Zakres

Test pobiera lekcje z katalogu i liczbę zadań z faktycznie uruchomionych rund. Dla każdej lekcji przechodzi przez mapę, dostępne wprowadzenie, zadania, podpowiedzi, ocenę, wyniki, postępy i krótką powtórkę. Oddzielny profil przywraca zapis tuż przed próbą, żeby pokazać błąd bez zmiany następnego słowa. W historyjkach sprawdzane są czytanie, pisanie, odłożenie, wznowienie i warianty z czterema oraz pięcioma lukami. Dodatkowe zapisy i imię są syntetyczne. Poza ścieżką raport pokazuje wybór tematów, pierwsze zadanie każdego tematu w trzech trybach oraz przykłady ocen, wyników i historii.

Dłuższa historia gier zawiera po dwie rundy z każdego tematu. Test sprawdza pierwszą i ostatnią część ścieżki, szczegóły wybranej rundy, 10 ostatnich wyników, rekordy oraz poziomy trudności.

Chromium emuluje okna 390 × 844, 768 × 1024 i 1440 × 900 pikseli CSS. Pierwsze dwa mają włączony dotyk. Test ogranicza animacje i ustala czas oraz losowanie. Nie obejmuje natywnej klawiatury, animacji w ruchu, paneli administracyjnych, wszystkich możliwych historii odpowiedzi ani wszystkich losowań.

Każdy widok powinien mieścić się w oknie. Jeżeli strona jest wyższa od okna, test zaznacza ją w filtrach **Przewijanie** i **Uwagi** oraz podaje liczbę nadmiarowych pikseli. W spisie lekcji sprawdza też wysokość pól dotykowych, a w postępach szerokość kolumny z wynikami i powrót ze szczegółów do podsumowania.

Brak kroku, niedostępne zasoby, błąd skryptu, różne treści zadań między urządzeniami, brak celu dydaktycznego lub przewijanie strony w pionie albo w poziomie przerywają zaliczenie testu. Po błędzie scenariusza raport zachowuje dostępne widoki i opis awarii. Dodając nową mechanikę lub osobny ekran, uzupełnij `tests/visual/scenarios.mjs` i kontrole w `tests/visual/plan.mjs`. Nowe lekcje istniejących typów wchodzą do pętli automatycznie.
