"""Publikacja wyłącznie statycznego wariantu test.ortolama.pl z gałęzi test."""
import base64
import os
import posixpath
import runpy
import stat
from pathlib import Path

import paramiko


# Wspólny transport i manifest. run_path nie uruchamia funkcji main wdrożenia WWW.
helpers = runpy.run_path(str(Path(__file__).with_name('deploy-ovh.py')))
required = helpers['required']
SITE = 'ortolama-test'


def test_package():
    build = Path('dist-test')
    allowed = {'.htaccess', 'index.html', 'prywatnosc.html', 'build-info.json', 'deployment.json',
               'og-image.jpg', 'favicon.ico', 'apple-touch-icon.png', 'ortolama-sw.js', 'quiz'}
    assets = {'.js', '.css', '.mp3', '.webp', '.svg', '.ttf', '.woff2', '.webmanifest', '.txt', '.png', '.jpg'}
    if (build / 'quiz/education/catalog.js').is_file():
        allowed.add('lekcje.html')
    files = sorted(build.rglob('*'))
    if build.is_symlink() or any(path.is_symlink() for path in files):
        raise SystemExit('Niedozwolone dowiązania w wersji testowej.')
    if {p.name for p in build.iterdir()} != allowed:
        raise SystemExit('Nieprawidłowa zawartość katalogu testowego.')
    for file in (build / 'quiz').rglob('*'):
        if file.is_file() and (file.name.startswith('.') or file.suffix.lower() not in assets):
            raise SystemExit(f'Niedozwolony plik testowy {file}.')
    if ((build / 'quiz/pomiar.js').exists() or not (build / 'quiz/app.js').is_file() or
            (build / '.htaccess').read_bytes() != Path('deploy/test/.htaccess').read_bytes() or
            '>TEST<' not in (build / 'index.html').read_text(encoding='utf-8')):
        raise SystemExit('Sprawdź izolację strony testowej.')
    return build, files


def publish_test(sftp, build, files):
    try:
        root = helpers['document_root'](sftp, SITE)
    except FileNotFoundError:
        sftp.mkdir(posixpath.join(sftp.normalize('.'), SITE), 0o755)
        root = helpers['document_root'](sftp, SITE)
    if root != posixpath.join(sftp.normalize('.'), SITE) or sftp.normalize(root) != root:
        raise SystemExit('Błędna lokalizacja witryny testowej.')
    for path in files:
        if path.is_dir():
            directory = posixpath.join(root, path.relative_to(build).as_posix())
            try:
                mode = sftp.lstat(directory).st_mode
            except FileNotFoundError:
                sftp.mkdir(directory, 0o755)
            else:
                if not stat.S_ISDIR(mode):
                    raise SystemExit(f'Niepoprawny katalog testowy {path}.')

    first = build / '.htaccess'
    last = [build / name for name in ('index.html', 'ortolama-sw.js', 'deployment.json')]
    ordered = [first] + [p for p in files if p.is_file() and p != first and p not in last] + last
    release = [(p, posixpath.join(root, p.relative_to(build).as_posix())) for p in ordered]
    helpers['publish_files'](sftp, release, root)


def main():
    if os.environ.get('GITHUB_REF') != 'refs/heads/test':
        raise SystemExit('Publikacja dostępna wyłącznie z gałęzi test.')
    build, files = test_package()
    host = required('OVH_SFTP_HOST')
    port = int(os.environ.get('OVH_SFTP_PORT') or '22')
    key = paramiko.Ed25519Key(data=base64.b64decode(required('OVH_SFTP_HOST_KEY'), validate=True))
    with paramiko.SSHClient() as ssh:
        ssh.get_host_keys().add(host if port == 22 else f'[{host}]:{port}', key.get_name(), key)
        ssh.connect(host, port=port, username=required('OVH_SFTP_USER'),
                    password=required('OVH_SFTP_PASSWORD'), look_for_keys=False,
                    allow_agent=False, timeout=15, banner_timeout=15, auth_timeout=15)
        with ssh.open_sftp() as sftp:
            sftp.get_channel().settimeout(30)
            publish_test(sftp, build, files)


if __name__ == '__main__':
    main()
