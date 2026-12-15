"""Uruchom rzeczywistą aplikację na dostępnym iPhonie i iPadzie. Bez podpisywania."""
import json, subprocess, time
from pathlib import Path

def run(*args):
    return subprocess.check_output(args, text=True).strip()

devices = json.loads(run('xcrun', 'simctl', 'list', 'devices', 'available', '--json'))['devices']
choices = [device for runtime, entries in devices.items() if 'iOS' in runtime for device in entries]
output = Path('test-results/native')
output.mkdir(parents=True, exist_ok=True)
results = []
for family in ('iPhone', 'iPad'):
    device = next((d for d in choices if d['name'].startswith(family)), None)
    if device is None:
        raise RuntimeError(f'Brak symulatora {family}. Zainstaluj runtime iOS w Xcode.')
    udid = device['udid']
    if device['state'] != 'Booted': run('xcrun','simctl','boot',udid)
    run('xcrun','simctl','bootstatus',udid,'-b')
    run('xcrun','simctl','install',udid,'ios/DerivedData/Build/Products/Release-iphonesimulator/App.app')
    launch = run('xcrun','simctl','launch',udid,'pl.ortolama.app')
    time.sleep(8)
    run('xcrun','simctl','io',udid,'screenshot',str(output / f'{family}.png'))
    results.append({'device':device['name'],'launch':launch,'scope':'launch and screenshot; gameplay requires device QA'})
    run('xcrun','simctl','terminate',udid,'pl.ortolama.app')
    run('xcrun','simctl','shutdown',udid)
(output/'results.json').write_text(json.dumps(results,indent=2)+'\n')
print(json.dumps(results,indent=2))
