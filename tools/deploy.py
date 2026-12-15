#!/usr/bin/env python3
"""Pull the public website from GitHub. Default: validate only; --apply publishes."""
import argparse
import hashlib
import io
import os
import pathlib
import tempfile
import urllib.request
import zipfile
import fcntl

URL = "https://codeload.github.com/neo11134/berger-global/zip/refs/heads/main"
EXPECTED = {"index.html", "expo.html", "robots.txt", "sitemap.xml",
            "assets/style.css", "assets/site.js", "assets/data.js",
            "assets/expo-immersive.js",
            "assets/logo.svg", "assets/favicon.svg", "assets/earth.webp",
            "assets/founder.webp"}
EXPECTED |= {"assets/sector-%s.webp" % i for i in range(16)}
EXPECTED |= {"demo/%s.html" % n for n in (
    "DENTAL_PROFIT", "DENTAL_CONTROL", "AUTO_CONTROL", "AUTO_DESIGN",
    "BUSINESS_CONTROL", "TENDER", "TRADE", "BUILD_PRO", "OFFICE", "EXPO_SYSTEM")}
LIMIT = 16 * 1024 * 1024

def load(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        prefix = "berger-global-main/"
        infos = {i.filename: i for i in z.infolist()}
        missing = [n for n in sorted(EXPECTED) if prefix + n not in infos]
        if missing:
            raise RuntimeError("Missing website files: " + ", ".join(missing))
        if sum(infos[prefix+n].file_size for n in EXPECTED) > LIMIT:
            raise RuntimeError("Website exceeds safety size limit")
        result = {n: z.read(prefix+n) for n in EXPECTED}
    for n, data in result.items():
        if not data:
            raise RuntimeError("Empty file: " + n)
        if n.endswith(".webp") and not (data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            raise RuntimeError("Invalid image: " + n)
        if n.endswith(".html") and b"<html" not in data.lower():
            raise RuntimeError("Invalid HTML: " + n)
    return result

def write_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".berger-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def publish(root, private, files, apply):
    if not root.is_dir():
        raise RuntimeError("Site directory not found")
    if private == root or root in private.parents:
        raise RuntimeError("Backup must be outside public site directory")
    changed = {}
    for n, data in files.items():
        p = root / n
        if p.is_symlink() or any(q.is_symlink() for q in p.parents if q != root and root in q.parents):
            raise RuntimeError("Unexpected symbolic link: " + n)
        if p.exists() and not p.is_file():
            raise RuntimeError("Not a regular file: " + n)
        old = p.read_bytes() if p.exists() else None
        if old != data:
            changed[n] = old
    print("Validated %d public files. Changes: %d." % (len(files), len(changed)))
    if not apply or not changed:
        return
    private.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(private, 0o700)
    order = sorted(changed, key=lambda n: (n == "index.html", n))
    backup_tmp = private / "previous.tmp.zip"
    with zipfile.ZipFile(backup_tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for n, old in changed.items():
            if old is not None:
                z.writestr(n, old)
        z.writestr("_new_files.txt", "\n".join(n for n, old in changed.items() if old is None))
    os.chmod(backup_tmp, 0o600)
    os.replace(backup_tmp, private / "previous.zip")
    written = []
    try:
        for n in order:
            write_atomic(root/n, files[n])
            written.append(n)
    except Exception:
        for n in reversed(written):
            old = changed[n]
            if old is None:
                (root/n).unlink()
            else:
                write_atomic(root/n, old)
        raise
    print("Published. Previous changed files backed up outside web root.")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=pathlib.Path)
    parser.add_argument("--state", required=True, type=pathlib.Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    root, private = args.root.resolve(), args.state.resolve()
    if private == root or root in private.parents:
        raise RuntimeError("State directory must be outside web root")
    private.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(private, 0o700)
    with (private / "deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with urllib.request.urlopen(URL, timeout=60) as response:
            raw = response.read(LIMIT+1)
        if len(raw) > LIMIT:
            raise RuntimeError("Repository archive too large")
        files = load(raw)
        publish(root, private, files, args.apply)

if __name__ == "__main__":
    main()
