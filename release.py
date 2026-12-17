"""Pakuj tylko pliki z listy dystrybucyjnej. Bez konfiguracji i danych użytkowników."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json, tempfile, hashlib
root = Path(__file__).resolve().parent
output = root / 'demo'
output.mkdir(exist_ok=True)
project = root / 'src' if (root / 'src').is_dir() else root.parent / '.sites-checkout'
def files():
    for path in ('README.md','configure.php','setup-admin.mjs','build.mjs','pomiar.js','prywatnosc.html','.gitignore','.htaccess','release.py',
                 'rodzic.html','tests/cgi.mjs','tests/demo.mjs','tests/stats.test.mjs','tests/integration.test.mjs',
                 'tests/family.test.mjs'):
        yield root/path, path
    for folder in ('admin','api','family','dist'):
        for file in sorted((root/folder).rglob('*')):
            if file.is_file():
                yield file, str(file.relative_to(root))
    # Pliki bazowe zmieniane w kompilacji. Pozostałe źródła odtwarza się z katalogu quiz.
    for path in ('app/quiz.html','public/quiz/app.js','public/quiz/recording.js','public/quiz/manifest.webmanifest'):
        yield project/path,'src/'+path
    for name in ('og-image.jpg','favicon.ico','apple-touch-icon.png'):
        if (root/'dist'/name).is_file():
            yield root/'dist'/name,'src/public/'+name

secrets = [f.read_bytes().strip() for f in [root/'private/haslo-panelu.txt'] if f.exists()]
config = root/'.ortolama/config.php'
if config.exists():
    import re
    secrets += re.findall(rb"'(?:hash|key|password)' => '([^']+)'",config.read_bytes())
archive=output/'OrtoLama-panel-OVH.zip'
with tempfile.TemporaryDirectory() as work:
    stage = Path(work)/'build.zip'
    with ZipFile(stage,'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
        # Osobna paczka WWW korzysta tylko z zależności potrzebnych do testu quizu i panelu.
        package = json.loads((root/'package.json').read_text())
        web = {k:package[k] for k in ('name','private','type','engines','version') if k in package}
        web['scripts'] = {k:package['scripts'][k] for k in ('build','test','demo')}
        web['dependencies'] = {'qrcode-generator':package['dependencies']['qrcode-generator']}
        web['devDependencies'] = {'jsdom':package['devDependencies']['jsdom']}
        z.writestr('package.json',json.dumps(web,indent=2)+'\n')
        for path,name in files():
            assert not path.is_symlink() and not any(part in ('private','.ortolama','.git','config.php','node_modules','.DS_Store') for part in Path(name).parts)
            assert not name.endswith(('.sqlite','.log','.env','.pem','.key'))
            if path.suffix not in ('.mp3','.webp','.ttf','.woff2'):
                content = path.read_bytes()
                assert not any(key in content for key in secrets),name
            z.write(path,name)
    with ZipFile(stage) as z:
        assert z.testzip() is None
        assert all('dist/'+name in z.namelist() for name in ['index.html','admin/index.php','api/pomiar.php','api/katalog.json','quiz/pomiar.js','.htaccess','admin/.htaccess','api/.htaccess'])
        print(len(z.namelist()),'plików,', len(json.loads(z.read('dist/api/katalog.json'))['tasks']),'zadań')
    archive.write_bytes(stage.read_bytes())
print(archive.name, archive.stat().st_size, hashlib.sha256(archive.read_bytes()).hexdigest())
