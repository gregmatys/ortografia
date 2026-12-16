import base64
import hashlib
import json
import os
import posixpath
import stat
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from uuid import uuid4

import paramiko


def required(name):
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"Brakuje ustawienia {name} w GitHub Actions.")
    return value


def document_root(sftp, name):
    path = PurePosixPath(name)
    directory = sftp.normalize('.')
    for part in path.parts:
        directory = posixpath.join(directory, part)
        if not stat.S_ISDIR(sftp.lstat(directory).st_mode):
            raise SystemExit(f"{name} musi wskazywać istniejący katalog Multisite bez dowiązań.")
    return directory


def upload(sftp, source, destination):
    folder = posixpath.dirname(destination)
    temporary = posixpath.join(folder, f'.ortolama-upload-{uuid4().hex}')
    try:
        attributes = sftp.put(str(source), temporary)
        sftp.chmod(temporary, 0o644)
        sftp.posix_rename(temporary, destination)
        return attributes
    except Exception:
        try:
            sftp.remove(temporary)
        except OSError:
            pass
        raise


def sha256(file):
    digest = hashlib.sha256()
    while chunk := file.read(64 * 1024):
        digest.update(chunk)
    return digest.hexdigest()


def read_manifest(sftp, path):
    try:
        if stat.S_ISREG(sftp.lstat(path).st_mode):
            with sftp.open(path, 'rb') as file:
                manifest = json.load(file)
            if isinstance(manifest, dict):
                return manifest
    except (FileNotFoundError, ValueError):
        pass
    return {}


def matches(sftp, path, attributes, cached, size, digest):
    if attributes is None or attributes.st_size != size:
        return False
    if not stat.S_ISREG(attributes.st_mode) or stat.S_IMODE(attributes.st_mode) != 0o644:
        return False
    if (isinstance(cached, dict) and attributes.st_mtime is not None
            and cached.get('size') == size and cached.get('mtime') == attributes.st_mtime):
        return cached.get('sha256') == digest
    # Przy pierwszym wdrożeniu lub po przerwaniu wysyłki porównaj istniejący plik.
    with sftp.open(path, 'rb') as remote:
        if size <= 1024 * 1024:
            remote.prefetch(size)
        return sha256(remote) == digest


def publish_files(sftp, files, web_root):
    manifest_path = posixpath.join(web_root, '.ortolama-deploy-manifest.json')
    previous = read_manifest(sftp, manifest_path)
    hosting_root = posixpath.dirname(web_root)
    directories = {}
    current = {}
    pending = []

    for source, target in files:
        directory, name = posixpath.split(target)
        if directory not in directories:
            directories[directory] = {entry.filename: entry for entry in sftp.listdir_attr(directory)}
        attributes = directories[directory].get(name)
        key = posixpath.relpath(target, hosting_root)
        size = source.stat().st_size
        with source.open('rb') as file:
            digest = sha256(file)
        if matches(sftp, target, attributes, previous.get(key), size, digest):
            current[key] = {'sha256': digest, 'size': size, 'mtime': attributes.st_mtime}
        else:
            pending.append((source, target, key, size, digest))

    if pending:
        # Unieważnij poprzedni manifest przed zmianą plików. Ponowienie po przerwanym
        # wdrożeniu zweryfikuje pliki na serwerze, również przy wycofaniu wersji.
        try:
            sftp.remove(manifest_path)
        except FileNotFoundError:
            pass
        for source, target, key, size, digest in pending:
            attributes = upload(sftp, source, target)
            current[key] = {'sha256': digest, 'size': size, 'mtime': attributes.st_mtime}

    if pending or current != previous:
        with TemporaryDirectory() as work:
            manifest = Path(work) / 'manifest.json'
            manifest.write_text(json.dumps(current, sort_keys=True) + '\n', encoding='utf-8')
            upload(sftp, manifest, manifest_path)

    print(f'Wysłano {len(pending)} plików. Pominięto {len(files) - len(pending)} bez zmian.', flush=True)


def publish(sftp):
    web_root = document_root(sftp, 'ortolama')
    redirect_roots = [
        document_root(sftp, name)
        for name in ('ortolama-www', 'ortografia-edu', 'ortografia-edu-www')
    ]

    build = Path('dist')
    for path in ('.htaccess', 'index.html', 'build-info.json', 'deployment.json', 'quiz/app.js', 'api/pomiar.php'):
        if not (build / path).is_file():
            raise SystemExit(f'Brakuje pliku dist/{path}.')

    files = sorted(build.rglob('*'))
    if any(path.is_symlink() for path in files):
        raise SystemExit('Katalog dist zawiera dowiązania symboliczne.')

    for path in files:
        if not path.is_dir():
            continue
        directory = posixpath.join(web_root, path.relative_to(build).as_posix())
        try:
            mode = sftp.lstat(directory).st_mode
        except FileNotFoundError:
            sftp.mkdir(directory, 0o755)
        else:
            if not stat.S_ISDIR(mode):
                raise SystemExit(f'Ścieżka {path} na OVH nie jest katalogiem.')

    # Najpierw ochrona katalogu i zasoby. Dokument startowy publikujemy na końcu.
    release = [(build / '.htaccess', posixpath.join(web_root, '.htaccess'))]
    worker = build / 'ortolama-sw.js'
    published_separately = {build / name for name in ('.htaccess', 'index.html', 'deployment.json')} | {worker}
    for path in files:
        if path.is_file() and path not in published_separately:
            release.append((path, posixpath.join(web_root, path.relative_to(build).as_posix())))
    release.append((build / 'index.html', posixpath.join(web_root, 'index.html')))
    # Nowy pakiet offline pobiera stronę dopiero po publikacji wszystkich zasobów.
    if worker.is_file():
        release.append((worker, posixpath.join(web_root, worker.name)))
    redirect = Path('deploy/ovh/redirect.htaccess')
    for redirect_root in redirect_roots:
        release.append((redirect, posixpath.join(redirect_root, '.htaccess')))
    release.append((build / 'deployment.json', posixpath.join(web_root, 'deployment.json')))
    publish_files(sftp, release, web_root)


def main():
    host = required('OVH_SFTP_HOST')
    port = int(os.environ.get('OVH_SFTP_PORT') or '22')
    host_key = paramiko.Ed25519Key(data=base64.b64decode(required('OVH_SFTP_HOST_KEY'), validate=True))
    with paramiko.SSHClient() as ssh:
        ssh.get_host_keys().add(host if port == 22 else f'[{host}]:{port}', host_key.get_name(), host_key)
        ssh.connect(host, port=port, username=required('OVH_SFTP_USER'),
                    password=required('OVH_SFTP_PASSWORD'), look_for_keys=False,
                    allow_agent=False, timeout=15, banner_timeout=15, auth_timeout=15)
        with ssh.open_sftp() as sftp:
            sftp.get_channel().settimeout(30)
            publish(sftp)


if __name__ == '__main__':
    main()
