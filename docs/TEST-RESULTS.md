# Wyniki weryfikacji — 15 grudnia 2026

## Wykonane

| Kontrola | Wynik |
| --- | --- |
| Produkcyjny build WWW | Przeszedł; 354 zadania |
| Pakiet offline iOS i `cap sync ios` | Przeszły; lokalny pakiet bez zdalnego `server.url` |
| Testy istniejącej gry i panelu PHP | 12/12 przeszło po dodaniu przypadku „król” i „królik” |
| Testy magazynu, zasobów i zgodności | 5/5 przeszło |
| Testy WebKit | 9/9 przeszło w końcowym przebiegu (28,5 s); interakcje dotykowe |
| Układ | 320×568, 393×852, 852×393, 768×1024, 1024×768; brak poziomego przepełnienia |
| Offline | Sieć w kontekście testowym wyłączona, pliki tylko z pakietu lokalnego; brak zewnętrznych żądań w przetestowanych przebiegach |
| Nagrania | Wszystkie słowa, obie kolejności par i ilustracje obecne; faktyczne odtwarzanie MP3 w WebKit |
| Trwałość zapisu | Odtworzenie po przeładowaniu i w nowym kontekście z tym samym testowym magazynem; kolejność zapisów, awaria i ponowienie |
| Uśpienie | Timer zatrzymuje się; rozpoczęta runda odtwarza się po zimnym starcie i można ją ukończyć z reakcjami Kropki; wznowienie przez przycisk |
| Haptyka | Wywołania mostu po odpowiedzi oraz ich wyłączenie sprawdzone z adapterem testowym |
| WWW — wygląd | Identyczne piksele ekranu startowego i pytania przy 393×852 względem kopii sprzed zmian |
| Powtarzalność | Dwa kolejne buildy iOS: 1261 identycznych plików |
| Prywatność | Audyt źródeł SDK, manifest aplikacji, CSP, brak `pomiar.js`, API i PHP w pakiecie iOS |
| npm audit | 0 zgłoszonych podatności po aktualizacji zależności |
| Swift Package Manager | Zależności 8.7.1 rozwiązane i pobrane; `Package.resolved` zapisany |
| Plist/projekt Xcode | Poprawne według `plutil`; pliki Swift przeszły analizę składni |
| Ikona | PNG 1024×1024, RGB bez kanału alfa; dotychczasowy znak WWW |

## GitHub Actions

W [pierwszym przebiegu dla 388e45d](https://github.com/gregmatys/ortografia/actions/runs/49605491480) udało się zbudować WWW, wykonać wszystkie 25 testów na Ubuntu oraz skompilować aplikację Release w Xcode 26.6 dla symulatora iOS. Pierwszy zrzut pokazał wyłącznie tło startowe. Kolejny push przerwał ten przebieg przed końcem testów urządzeń.

[Aktualne testy dla main](https://github.com/gregmatys/ortografia/actions/workflows/validate.yml?query=branch%3Amain) sprawdzają zapis historii powitań w Preferences oraz jej odczyt przez grę po ponownej instalacji tego samego buildu bez usuwania danych. Zrzuty z obu uruchomień i wynik dla każdego symulatora są przechowywane przez siedem dni w `native-simulator-screenshots`. Test dotyczy wspólnej warstwy zapisu. Nie sprawdza przeniesienia ukończonej rundy między różnymi wersjami aplikacji.

Kontrola kontrastu środkowej części ekranu odrzuciła pusty zrzut z pierwszego przebiegu i zaakceptowała pięć prawidłowych ekranów z WebKit. Układ i czytelność wymagają osobnej oceny wizualnej.

[Test integracyjny WWW](https://github.com/gregmatys/ortografia/actions/runs/49609015694/job/152772872108) wykazał błędne założenie o jednym wyniku dla losowo wybranego słowa. Wyszukiwarka obsługuje fragmenty wyrazów. Test sprawdza teraz pełną listę dopasowań, a osobny przypadek obejmuje zapytanie „KROL” dla słów „król”, „królik” i „ul”. Zachowanie panelu pozostało bez zmian.

## Do sprawdzenia na urządzeniu

Na lokalnym Macu są tylko Command Line Tools. Do lokalnej kompilacji i podpisania potrzebny jest pełny Xcode. Nie utworzono archiwum, nie wykonano walidacji App Store Connect ani wysyłki do TestFlight.

Fizyczne wibracje, polski AVSpeechSynthesizer offline, bramka UIKit, obie orientacje z obszarami bezpiecznymi oraz aktualizacja do nowszej wersji wymagają dalszych testów. Lista znajduje się w [IOS.md](IOS.md).

Zrzuty i raport WebKit są lokalnie w `test-results/` oraz `playwright-report/` (ignorowane w Git). Testowy most natywny jest wyłącznie w `tests/browser/` i nie należy do pakietu aplikacji.
