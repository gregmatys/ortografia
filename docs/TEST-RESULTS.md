# Wyniki weryfikacji — 15 grudnia 2026

## Wykonane

| Kontrola | Wynik |
| --- | --- |
| Produkcyjny build WWW | Przeszedł; 354 zadania |
| Pakiet offline iOS i `cap sync ios` | Przeszły; lokalny pakiet bez zdalnego `server.url` |
| Testy istniejącej gry/panelu PHP | 11/11 przeszło |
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

## Niepotwierdzone

Na lokalnym Macu jest macOS 26.6.2 i Command Line Tools, ale nie ma pełnego Xcode ani symulatora. `npm run ios:build` zatrzymał się na sprawdzeniu tego wymagania. Nie jest to udana kompilacja Swift. Wolne miejsce podczas pierwszej kontroli wynosiło około 6,6 GB.

Nie wykonano lokalnego uruchomienia natywnego, podpisania, archiwum, walidacji App Store Connect ani wysyłki do TestFlight. Fizyczne wibracje, polski AVSpeechSynthesizer offline, bramka UIKit, rzeczywiste safe areas i aktualizacja instalacji wymagają testów z Xcode/urządzeniem. Lista znajduje się w [IOS.md](IOS.md).

Przygotowano workflow GitHub Actions z kompilacją Release i uruchomieniem na symulatorach iPhone/iPad. Jego faktyczny wynik trzeba odnotować po uruchomieniu. Pierwszy push został zatrzymany przez automatyczną kontrolę uprawnień, ponieważ repozytorium jest publiczne; oczekuje na jednoznaczną zgodę użytkownika.

Zrzuty i raport WebKit są lokalnie w `test-results/` oraz `playwright-report/` (ignorowane w Git). Testowy most natywny jest wyłącznie w `tests/browser/`; nie należy do pakietu aplikacji.

Równoległe zmiany panelu WWW (m.in. logowanie passkey) pozostają pracą osobnej sesji. Końcowy commit iOS obejmuje wyłącznie poprawkę odtwarzania rundy, testy mobilne i ten raport.
