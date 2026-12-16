import base64
import os
import posixpath
import stat
from pathlib import Path, PurePosixPath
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
        sftp.put(str(source), temporary)
        sftp.chmod(temporary, 0o644)
        sftp.posix_rename(temporary, destination)
    except Exception:
        try:
            sftp.remove(temporary)
        except OSError:
            pass
        raise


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
    upload(sftp, build / '.htaccess', posixpath.join(web_root, '.htaccess'))
    worker = build / 'ortolama-sw.js'
    published_separately = {build / name for name in ('.htaccess', 'index.html', 'deployment.json')} | {worker}
    for path in files:
        if path.is_file() and path not in published_separately:
            upload(sftp, path, posixpath.join(web_root, path.relative_to(build).as_posix()))
    upload(sftp, build / 'index.html', posixpath.join(web_root, 'index.html'))
    # Nowy pakiet offline pobiera stronę dopiero po publikacji wszystkich zasobów.
    if worker.is_file():
        upload(sftp, worker, posixpath.join(web_root, worker.name))
    redirect = Path('deploy/ovh/redirect.htaccess')
    for redirect_root in redirect_roots:
        upload(sftp, redirect, posixpath.join(redirect_root, '.htaccess'))
    upload(sftp, build / 'deployment.json', posixpath.join(web_root, 'deployment.json'))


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
