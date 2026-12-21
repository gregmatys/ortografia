# OrtoLama — iPhone, iPad i TestFlight

Jedna baza kodu: `src/app/quiz.html` oraz `src/public/quiz/`. WWW buduje się do `dist/`, iOS do `dist-ios/`. W aplikacji nie ma zdalnej strony jako głównej zawartości. `ios/` jest wersjonowanym projektem istniejącego repozytorium `gregmatys/ortografia`.

## Konfiguracja

- Nazwa: OrtoLama; Bundle ID: **pl.ortolama.app**.
- Wersja marketingowa: **1.0.0**, build **1**.
- Język: polski; iPhone i iPad; obie orientacje, multitasking iPada.
- Capacitor **8.7.1**, Swift Package Manager, iOS/iPadOS **15.0+**, Node **22+** (testy: Node 24).
- Capacitor 8 pozostaje w maintenance do 30 maja 2027. Wybrano go dla iPadów z iPadOS 15; Capacitor 9 wymaga iOS 16 oraz Xcode 27. Termin wsparcia sprawdzać przed kolejnym wydaniem.
- Apple wymaga obecnie Xcode 26+ i SDK iOS 26+ do App Store Connect. Wyższe SDK nie podnosi minimalnej wersji systemu aplikacji.

Źródła: [Capacitor 8 — wsparcie](https://capacitorjs.com/docs/v8/main/reference/support-policy), [wymagania Apple](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a).

## Uruchomienie lokalne

```sh
npm ci
npm run ios:sync
npm run ios:open
```

Wymagany jest **pełny Xcode 26 lub nowszy**, uruchomiony przynajmniej raz, z zaakceptowaną licencją oraz pobranym iOS SDK i runtime symulatora. W Xcode → Settings → Locations wybierz odpowiednie Command Line Tools. Sam `/Library/Developer/CommandLineTools` nie wystarcza. Przed instalacją zwolnij miejsce na Xcode, runtime i DerivedData.

`npm run ios:run` synchronizuje zasoby i pozwala wybrać urządzenie. `npm run ios:build` wykonuje unsigned Release build na symulator. `npm run ios:watch` obserwuje wspólne źródła i ponawia synchronizację po zmianach; kończy się przez Ctrl+C. Nie przesyła nic do Apple ani na OVH.

Na fizycznym iPhonie: podłącz urządzenie, zaakceptuj zaufanie, włącz Developer Mode. W target App → Signing & Capabilities wybierz **właściwy Team** z kontem użytkownika, pozostaw automatyczne podpisywanie i Bundle ID `pl.ortolama.app`. Następnie wybierz urządzenie i Run. Projekt celowo nie narzuca zespołu deweloperskiego.

## Start aplikacji

Systemowy `LaunchScreen.storyboard` składa się z doliny wypełniającej ekran i znaku z Kropką, który zachowuje proporcje w pionie, poziomie i w oknie iPada. Aplikacja używa tego samego widoku do czasu odczytania profilu. Gra wywołuje `finishLaunch` także w razie błędu, żeby odsłonić przycisk ponowienia. Przy włączonej opcji „Ogranicz ruch” przejście jest natychmiastowe.

Przy pierwszym uruchomieniu Kropka prosi o imię lub pseudonim. Kolejne uruchomienia zachowują wybrany profil i trwającą rundę. Tło formularza pochodzi z tego samego pliku co ekran startowy. Sprawdź również start bez sieci, otwarcie klawiatury oraz zmianę orientacji przed wpisaniem imienia.

## Pierwszy TestFlight

1. Potwierdź gotowy rekord aplikacji w App Store Connect dla `pl.ortolama.app` oraz uprawnienia właściwego zespołu. Formalności są prowadzone osobno.
2. Wykonaj `npm ci`, `npm run build`, `npm test`, `npm run ios:sync`, `npm run test:mobile`, `npm run test:browser`. Dla Playwright jednorazowo `npx playwright install webkit`.
3. Otwórz `ios/App/App.xcodeproj`. Zweryfikuj Team, Version **1.0.0** i Build **1**. Przy kolejnych wysyłkach zwiększ `CURRENT_PROJECT_VERSION` w obu konfiguracjach projektu; zmianę wersji marketingowej uzgodnij także z `package.json` i tekstem prywatności.
4. Zakończ testy urządzeniowe z listy poniżej. Zapisuj ich rzeczywiste wyniki.
5. Wybierz **Any iOS Device (arm64)** → Product → Archive. W Organizer użyj Validate App, sprawdź raport prywatności, potem Distribute App → App Store Connect → Upload.
6. Po przetworzeniu buildu w App Store Connect przypisz go do wewnętrznych testerów TestFlight. Testy zewnętrzne mogą wymagać Beta App Review. **Nie wybieraj publikacji w App Store.**

Do opisu testów: darmowa polska gra ortograficzna dla klas 1–3, działa offline, bez kont, reklam, zakupów i śledzenia. Nagrania są lokalne. Wyniki automatycznie zapisują się na urządzeniu. Linki poza aplikację wymagają bramki rodzicielskiej. W App Privacy deklaracja „Data Not Collected” odpowiada obecnemu kodowi aplikacji; potwierdzić ją ponownie po każdej zmianie SDK. Publiczny URL polityki dla wersji iOS trzeba uzgodnić w sesji App Store Connect — obecna strona prywatności WWW opisuje również statystyki WWW.

## Testy wymagające Xcode lub urządzenia

- iPhone z Dynamic Island i mały iPhone; iPad w pionie, poziomie i Split View; safe areas, dolny pasek, duży tekst, VoiceOver, Reduce Motion.
- Pierwsze uruchomienie w trybie samolotowym; wszystkie tematy, Nauka/Gra/Na czas, pary, podpowiedzi, awanse, monety i powtórki.
- Odtwarzanie MP3 po kliknięciu, automatyczne wypowiedzi, przełącznik dźwięku, wyciszenie systemowe, słuchawki, przerwanie rozmową telefoniczną.
- Na fizycznym iPhonie sprawdź delikatny impuls po każdej odpowiedzi, także po wyciszeniu dźwięku. Wibracje są domyślnie włączone. W stopce nie ma przełącznika.
- Głos polski zainstalowany w systemie: awaryjna synteza offline. Bez tego głosu pozostają nagrania; brak głosu nie może blokować gry.
- Tło i blokada ekranu w trakcie pytania/odpowiedzi, wznowienie bez naliczania czasu tła, zabicie procesu, ponowny start. Zachowanie stanu przy ostatniej odpowiedzi i na ekranie wyniku.
- Aktualizacja przez instalację kolejnego buildu z tym samym Bundle ID **bez odinstalowania**: wyniki, poziomy, monety i ustawienia zostają. Usunięcie aplikacji usuwa dane.
- Rodzic: anulowanie bramki, błędna odpowiedź, poprawna odpowiedź, link przez `window.open`; żaden link nie otwiera się automatycznie.
- Instruments/Network lub proxy: zero zewnętrznych żądań w grze. Safari otwarte świadomie przez rodzica jest oddzielnym procesem.

## Granice weryfikacji

Testy WebKit uruchamiają faktyczny pakiet JS z zasobami odczytywanymi wyłącznie z dysku, przy wyłączonej sieci. Preferences, Haptics, App i wtyczka natywna są w tych testach zastąpione adapterami. Testują logikę, układ, media, brak zdalnych żądań i kontrakt natywny; nie stanowią dowodu wykonania Swift, fizycznych wibracji, systemowej syntezy ani instalacji aktualizacji iOS.

Workflow GitHub Actions `WWW and iOS` buduje obie wersje po push/PR. Job iOS kompiluje Release i uruchamia aplikację na iPhonie i iPadzie, zapisując zrzuty; ten smoke test nie zastępuje testu rozgrywki na urządzeniu. Nie zawiera danych podpisywania ani kroku publikacji.
