# OrtoLama — WWW i iOS

[Program v1 · 25 lekcji](docs/EDUCATION.md) uruchomisz lokalnie przez `npm run preview:education`. Lekcje są domyślnie dostępne w wariancie testowym WWW.

Wspólne źródła gry są w `src/`. `npm run build` przygotowuje WWW w `dist/`, a `npm run ios:sync` przygotowuje lokalny pakiet iOS i projekt `ios/`. Instrukcja urządzeń i TestFlight: [docs/IOS.md](docs/IOS.md). Audyt prywatności: [docs/PRIVACY-IOS.md](docs/PRIVACY-IOS.md). Projekt iOS nigdy nie trafia do publicznego katalogu OVH.

Ta wersja zawiera grę i panel pod `/admin/`. Korzysta z PHP 8.3, PDO i domyślnie SQLite. Przeglądarka wysyła wyniki do `/api/pomiar.php` na tym samym serwerze. Nie ma połączenia z GA4, usługami reklamowymi ani bazą starego quizu.

## Pliki wdrożeniowe

- Do katalogu przypisanego do `ortolama.pl` trafia wyłącznie zawartość `dist/`, razem ze wszystkimi plikami `.htaccess`. Nie zmieniaj przy tej operacji innych domen ani przekierowań. Publikuj pliki JS i PHP przed dokumentem `index.html`.
- Prywatny katalog `.ortolama/` umieść obok katalogu publicznego. Dla przykładowego katalogu WWW `ortolama/` właściwa ścieżka to `ortolama/../.ortolama/config.php`. Plik zawiera skrót hasła i tajny klucz. Trzymaj tę konfigurację poza Git, paczkami WWW i kopiami publicznymi. PHP potrzebuje odczytu pliku i zapisu do katalogu prywatnego. Alternatywną ścieżkę do pliku ustawia zmienna `ORTOLAMA_CONFIG`.
- Przy pierwszym wdrożeniu prześlij istniejący prywatny plik konfiguracyjny osobno. Kolejne wdrożenia mają zachować konfigurację i bazę. Nigdy nie przesyłaj pliku z hasłem ani całego katalogu projektu. Wersja bez konfiguracji odmawia logowania i zapisu, ale można grać.
- Jeśli instalacja nie ma jeszcze konfiguracji, uruchom lokalnie `node setup-admin.mjs` poza katalogiem WWW. Skrypt wygeneruje `.ortolama/config.php` i osobno `private/haslo-panelu.txt` z prawami 0600. Nie zastępuje istniejącej konfiguracji. Przenieś hasło do prywatnego menedżera haseł. W archiwum dystrybucyjnym nie ma danych dostępowych.
- Hasło weryfikuje PHP. Panel wymaga HTTPS i dokładnie adresu zapisanego w konfiguracji. Przed logowaniem sprawdź ważność certyfikatu domeny. Ważność sesji wynosi 30 minut od ostatniego żądania. Dla konta autora po dziesięciu próbach z tego samego adresu obowiązuje ograniczenie do końca dziesięciominutowego okna.
- PDO SQLite tworzy bazę w katalogu prywatnym. Przed użyciem na hostingu sprawdź obsługę SQLite oraz blokad zapisu. Na współdzielonym dysku sieciowym wybierz MySQL z InnoDB. W tym celu przed wygenerowaniem konfiguracji podaj `ORTOLAMA_DSN` w formacie `mysql:host=HOST;dbname=BAZA;charset=utf8mb4`, `ORTOLAMA_DB_USER` i `ORTOLAMA_DB_PASSWORD`. Zmiana sterownika po rozpoczęciu pomiarów wymaga przeniesienia danych. Testy lokalne obejmują SQLite.
- Weryfikacja publikacji obejmuje działanie gry, odmowę odczytu `/admin/?dane=7` bez sesji (401), logowanie, odpowiedź 204 po udzieleniu odpowiedzi, wzrost liczników w widoku dzisiejszym po włączeniu małych prób i ponowną odmowę odczytu po wylogowaniu. Sprawdź również, że publiczne żądanie `/api/katalog.json` kończy się odmową.

## Rozwój

[Galeria ekranów kursu](docs/VISUAL.md) opisuje test telefonu, tabletu i desktopu po wdrożeniu na test.ortolama.pl. Lokalnie uruchom `npm run test:visual`.

`node build.mjs` buduje wariant WWW ze wspólnych źródeł `src/app/quiz.html` i `src/public/quiz/`. Archiwum OVH może odtworzyć pozostałe zasoby z `dist/quiz`; pełne repozytorium zawiera wszystkie źródła. `QUIZ_ROOT` pozostaje opcjonalnym wejściem dla starszego procesu WWW. Docelowo edytuj wspólne `src/`, żeby WWW i iOS otrzymywały te same zmiany. Przy zmianie punktów integracji build zatrzymuje się z błędem. Wariant OVH przechowuje imię i postępy lokalnie, zachowuje powitania i reakcje Kropki. WWW nie wysyła historii gracza do `/api/wyniki`.

`npm run ios:watch` obserwuje źródła i synchronizuje pakiet iOS. Workflow GitHub Actions sprawdza WWW, pakiet offline oraz kompilację iOS po zmianie repozytorium. Nie publikuje strony ani aplikacji.

Workflow `Deploy OrtoLama to OVH` buduje i publikuje WWW przez SFTP po pushu na `main`. Środowisko GitHub Actions `ovh-production` dopuszcza wdrożenia tylko z `main`. Przechowuje zmienne `OVH_SFTP_HOST`, `OVH_SFTP_HOST_KEY` (zweryfikowany klucz Ed25519 hosta w Base64), `OVH_SFTP_USER` i opcjonalnie `OVH_SFTP_PORT` (domyślnie 22) oraz sekret `OVH_SFTP_PASSWORD`. Skrypt publikuje grę w katalogu `ortolama` i reguły przekierowań w katalogach `ortolama-www`, `ortografia-edu` i `ortografia-edu-www`. Workflow porównuje opublikowaną stronę z buildem oraz sprawdza przekierowania HTTP i HTTPS.

Do testów potrzebne są Node.js 24, PHP 8.3 CLI i CGI, PDO SQLite oraz zależność deweloperska jsdom. W katalogu z przygotowanym `dist/` wystarczy `npm install --ignore-scripts` oraz `npm test`. Ścieżki do obu programów PHP można ustawić przez `PHP` i `PHP_CGI`. Testy uruchamiają własne tymczasowe bazy. Polecenie `npm run demo` generuje demonstrację z danymi syntetycznymi w `demo/`. Podgląd nie jest częścią produkcji.

### Dla rodzica

Sekcja WWW pod `/rodzic.html` wysyła przez PHP `mail()` wiadomość z przyciskiem „Zaloguj się”. Na ekranie logowania można też poprosić o osobną wiadomość z sześciocyfrowym kodem logowania. Link i kod są jednorazowe i ważne przez 10 minut. Link otwiera panel jednym kliknięciem w przeglądarce, w której rozpoczęto logowanie. Po otwarciu linku na innym urządzeniu użytkownik porównuje czterocyfrowy numer próby na obu ekranach i potwierdza logowanie, gdy numery są zgodne. Sesję otrzymuje przeglądarka, w której rozpoczęto logowanie.

Adres nadawcy domyślnie używa nazwy `powiadomienia` w domenie z ustawienia `origin`. Ustawienie `parent_mail_from` w prywatnej konfiguracji pozwala wskazać inny adres z tej samej domeny. Sprawdź dostarczenie wiadomości do rzeczywistej skrzynki po zmianie ustawień poczty hostingu.

Po zalogowaniu i wyrażeniu zgody rodzic otrzymuje sześciocyfrowy kod połączenia oraz kod QR, ważne przez 10 minut. Przeglądarka dziecka wysyła prośbę o połączenie po wpisaniu kodu albo po otwarciu i potwierdzeniu linku z kodu QR. Synchronizacja zaczyna się po zatwierdzeniu prośby w panelu rodzica. Obejmuje podsumowania rund ukończonych po powiązaniu konkretnej przeglądarki. Dane są przypisane do zweryfikowanego konta rodzica i są niezależne od statystyk autora. Rodzic odłącza przeglądarkę oraz usuwa jej historię online w tym samym panelu.

## Jak odczytywać raport

- Ranking rozdziela słowo, pozycję luki i zagadnienie. Pary słuchowe tworzą odrębne zadania. Zwykła próba to jedna odpowiedź poza rundą powtórkową. Dotyczy to także gry gościa i przerwanych rund. Brak identyfikatorów graczy oznacza, że kolejne zwykłe rundy tej samej osoby wchodzą do statystyk.
- Trudność to błędy podzielone przez liczbę odpowiedzi. Każdy wiersz od 100 prób w wybranym zakresie może wejść do rankingu. Mniejsze próby są dostępne po zaznaczeniu opcji nad tabelą. Kolory rozróżniają poniżej 15%, od 15% do mniej niż 30% oraz od 30% błędów. Poziomy i tryby wybieraj osobno, ponieważ ich uczestnicy i zestawy pytań się różnią.
- Przy kliknięciu słowa panel pokazuje rozkład wyborów, błędy z pomocą i bez pomocy, średnią, medianę oraz liczbę poprawnych powtórek. Otwarcie i zamknięcie podpowiedzi nadal liczy się jako skorzystanie z niej. Pomijamy czas powyżej dwóch minut i czas pytań z ukrytej karty. Nie pomijamy samych odpowiedzi. Czas mediany pochodzi z histogramu o kroku 100 ms.
- Otwarcie to jedno załadowanie gry. Aktywne otwarcie to takie, w którym padła co najmniej jedna odpowiedź. Ukończenie oznacza ostatnią odpowiedź w rundzie. Dni wyznacza zegar serwera w strefie Europe/Warsaw. Zakresy 7, 30 i 90 dni obejmują dzień bieżący.
- Opcja `networks` w konfiguracji steruje dziennym oszacowaniem różnych adresów połączeń z aktywnych otwarć. Serwer wyznacza pozycję bitu z daty i adresu za pomocą HMAC, po czym aktualizuje tylko zbiorczą bitmapę. Raport nie udostępnia bitmapy ani adresów. Wynik może zaniżać frekwencję w szkołach i zawyżać ją przy zmianach sieci. Przy zmianie tej opcji lub zasad pomiaru uaktualnij informację w `prywatnosc.html`.
- Źródła i wartości UTM są ograniczone do list w `pomiar.js`. Przykładowy link dla nauczycieli to `https://ortolama.pl/?utm_source=szkola&utm_medium=referral&utm_campaign=nauczyciele`. Nieznane nazwy trafiają do grupy „Inne”. Bez informacji o źródle ruch jest oznaczony jako „Brak informacji”. W adresach kampanii nie umieszczaj danych osób. Panel nie pobiera zapytań z Google Search Console.
- Zdarzenia otrzymują niezależne, losowe kody na potrzeby deduplikacji. Ponowienia w ciągu 30 minut są pomijane. Sumy dzienne pozostają do ok. roku. Czyszczenie starych sum i wygasłych wpisów następuje w trakcie ruchu. Przy braku sieci część zdarzeń może nie dotrzeć. Serwer nie tworzy historii odpowiedzi poszczególnych dzieci. Logi hostingu są osobnym zbiorem.
