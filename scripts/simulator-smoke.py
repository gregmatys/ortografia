"""Sprawdź start gry i trwałość zapisu na symulatorach iPhone’a i iPada."""
import json
import os
import plistlib
import subprocess
import time
from pathlib import Path

APP = 'ios/DerivedData/Build/Products/Release-iphonesimulator/App.app'
BUNDLE = 'pl.ortolama.app'
OUTPUT = Path('test-results/native')


def simctl(*args, timeout=90):
    command = ['xcrun', 'simctl', *args]
    if args[0] in ('list', 'get_app_container'):
        return subprocess.check_output(command, text=True, timeout=timeout).strip()
    subprocess.run(command, check=True, timeout=timeout)


def read_history(path):
    try:
        preferences = plistlib.loads(path.read_bytes())
    except FileNotFoundError:
        return []
    return json.loads(preferences.get('OrtoLama.ortografia-powitania', '[]'))


def check_screen(udid, screenshot):
    retried = False
    for attempt in range(6):
        time.sleep(2 if attempt == 0 else 5)
        try:
            simctl('io', udid, 'screenshot', str(screenshot))
        except subprocess.TimeoutExpired:
            if retried:
                raise
            retried = True
            print(f'{screenshot.stem} — upłynął czas zrzutu. Ponawiam raz.', flush=True)
            screenshot.unlink(missing_ok=True)
            simctl('io', udid, 'screenshot', str(screenshot), timeout=120)
        check = subprocess.run(['node', 'scripts/check-simulator-screen.mjs', screenshot], timeout=30)
        if check.returncode != 2:
            check.check_returncode()
            return
    raise RuntimeError('Ekran gry pozostał pusty po uruchomieniu.')


def start_game(udid, prefs, before):
    try:
        simctl('launch', udid, BUNDLE, timeout=180)
    except subprocess.TimeoutExpired:
        # simctl może nie zwrócić PID, choć gra już działa. Nie przerywaj
        # działającej sesji ani nie zmieniaj punktu odniesienia dla Preferences.
        if read_history(prefs) != before:
            print('Brak odpowiedzi simctl, gra zmieniła zapis. Sprawdzam wynik.', flush=True)
            return
        print('Brak odpowiedzi simctl i nowego zapisu. Ponawiam start jeden raz.', flush=True)
        simctl('launch', udid, BUNDLE, timeout=180)


def diagnose_failure(udid, screenshot):
    # Niedostępny symulator nie może przesłonić pierwotnego błędu testu.
    if not screenshot.exists():
        try:
            simctl('io', udid, 'screenshot', str(screenshot), timeout=30)
        except subprocess.SubprocessError as error:
            print(f'Nie udało się zapisać zrzutu ekranu ({type(error).__name__}).', flush=True)
    try:
        simctl('terminate', udid, BUNDLE, timeout=30)
    except subprocess.SubprocessError:
        pass


def launch(udid, screenshot, previous=None):
    print(f'{screenshot.stem} — instalacja', flush=True)
    simctl('install', udid, APP, timeout=300)
    container = Path(simctl('get_app_container', udid, BUNDLE, 'data'))
    prefs = container / 'Library' / 'Preferences' / f'{BUNDLE}.plist'
    before = read_history(prefs)
    if previous is not None and before != previous:
        raise RuntimeError('Historia powitań zniknęła po ponownej instalacji.')
    print(f'{screenshot.stem} — start gry', flush=True)
    try:
        start_game(udid, prefs, before)
        # Gra dopisuje powitanie dopiero po odczytaniu Preferences przez most Capacitor.
        # UserDefaults zapisuje plik asynchronicznie. Nie umieszczaj treści w logach.
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            history = read_history(prefs)
            if history and history != before:
                if history[:-1] != before[-3:]:
                    raise RuntimeError('Gra nie odtworzyła historii z poprzedniego uruchomienia.')
                check_screen(udid, screenshot)
                break
            time.sleep(1)
        else:
            raise RuntimeError('Gra nie zapisała nowego powitania w Preferences.')
    except Exception:
        diagnose_failure(udid, screenshot)
        raise
    simctl('terminate', udid, BUNDLE)
    return history


def main():
    devices = json.loads(simctl('list', 'devices', 'available', '--json'))['devices']
    choices = [(runtime, d) for runtime, entries in devices.items() if 'iOS' in runtime for d in entries]
    preferred = os.getenv('PREFERRED_IOS_RUNTIME', '')
    choices.sort(key=lambda row: (not row[0].endswith(preferred),
                                  row[1]['name'] not in ('iPhone 16', 'iPad (10th generation)')))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    results = []
    for family in ('iPhone', 'iPad'):
        selected = next((row for row in choices if row[1]['name'].startswith(family)), None)
        if selected is None:
            raise RuntimeError(f'Brak symulatora {family}. Zainstaluj runtime iOS w Xcode.')
        runtime, device = selected
        udid = device['udid']
        print(f"Start symulatora {device['name']} ({runtime})", flush=True)
        try:
            simctl('bootstatus', udid, '-b', timeout=720)
            history = launch(udid, OUTPUT / f'{family}.png')
            launch(udid, OUTPUT / f'{family}-relaunch.png', history)
            results.append({'device': device['name'], 'runtime': runtime, 'launch': True,
                            'preferencesAfterReinstall': True})
            (OUTPUT / 'results.json').write_text(json.dumps(results, indent=2) + '\n')
            print(json.dumps(results[-1]), flush=True)
        finally:
            if device['state'] != 'Booted':
                simctl('shutdown', udid)


if __name__ == '__main__':
    main()
