# Audyt prywatności iOS — 15 grudnia 2026

Aplikacja nie wysyła wyników, nazw, identyfikatorów gracza ani zdarzeń. Przy pierwszym uruchomieniu prosi o imię lub pseudonim. Nazwę gracza zapisuje lokalnie w Preferences. W wynikach i przerwanych rundach gracza wskazuje wyłącznie identyfikator profilu. Formularz WWW jest niedostępny w iOS, a moduł `recording.js` zastąpiony lokalną implementacją bez sieci. Nie ma backendu synchronizacji. Losowy identyfikator rundy służy wyłącznie spójności lokalnych rekordów.

## SDK i API

| Składnik | Rola | Required Reason API |
| --- | --- | --- |
| Capacitor Core/iOS 8.7.1, Cordova runtime | Lokalny WKWebView i most | Manifesty SDK deklarują brak śledzenia, zbierania danych i Required Reason API |
| Preferences 8.0.1 | Wyniki i ustawienia w UserDefaults z prefiksem OrtoLama | `NSPrivacyAccessedAPICategoryUserDefaults`: **CA92.1**, dane dostępne wyłącznie aplikacji |
| App 8.1.2 | Cykl życia | Brak dodatkowych Required Reason API w przejrzanym kodzie |
| Haptics 8.0.2 | Lekki impuls przy odpowiedzi | Brak dodatkowych Required Reason API w przejrzanym kodzie |
| OrtoLamaNative | AVSpeechSynthesizer, AVAudioSession, bramka UIKit i UIApplication.open | Brak dodatkowych Required Reason API; brak mikrofonu i rozpoznawania mowy |

Manifest aplikacji jest w `ios/App/App/PrivacyInfo.xcprivacy` i należy do Resources targetu App. `NSPrivacyTracking=false`, puste `NSPrivacyTrackingDomains` i `NSPrivacyCollectedDataTypes`. Nie deklarujemy nieużywanych powodów dostępu do plików, miejsca na dysku ani czasu uruchomienia systemu.

[Preferences — powód CA92.1](https://capacitorjs.com/docs/apis/preferences), [manifest Capacitor](https://capacitorjs.com/docs/v8/ios/privacy-manifest), [zasady aplikacji dla dzieci](https://developer.apple.com/app-store/review/guidelines/#kids-category).

## Sieć i zasoby

`capacitor.config.json` nie ma `server.url`. Treść ładuje się z `capacitor://localhost`. Lokalna baza zawiera 354 zadania wraz z parami. Fonty, ilustracje, maskotka i MP3 są dołączone do pakietu. Brak Google Analytics oraz `pomiar.js`, serwerów PHP, usługi aktualizacji zdalnej, logowania, powiadomień, zakupów i reklam.

CSP: `connect-src 'none'`, obrazy/fonty/media/skrypty tylko lokalne, brak ramek i formularzy sieciowych. Natywny HTTP/Cookies jest wyłączony w konfiguracji; nie jest używany przez grę. Żądania importów modułów i mediów trafiają do lokalnego mechanizmu Capacitor. Zewnętrzną nawigację blokuje również wtyczka natywna. Lista dozwolonych linków obejmuje wyłącznie HTTPS na `ortolama.pl` i `elevenlabs.io`, otwierane w Safari po każdorazowej bramce rodzicielskiej.

Dane lokalne nie są szyfrowane dodatkowo przez aplikację. Korzystają z ochrony systemowej urządzenia; kopie urządzenia podlegają ustawieniom Apple. Odinstalowanie usuwa dane. Przyszła synchronizacja wymaga osobnego projektu prywatności i autoryzacji; obecny kontrakt magazynu, identyfikatory rund oraz `schemaVersion` nie uruchamiają synchronizacji.

Przed wysyłką trzeba jeszcze sprawdzić raport prywatności archiwum Xcode, rzeczywisty ruch na urządzeniu i deklaracje App Store Connect. Audyt kodu nie zastępuje tych kontroli.
