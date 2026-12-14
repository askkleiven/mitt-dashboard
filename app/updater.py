"""Innebygd oppdaterer for Mitt Dashboard.

Sjekker siste versjon (GitHub Releases), laster ned oppdateringspakken, pakker den ut i
<Dashboard>\\_update\\ og starter appen på nytt. "Start Dashboard.bat" kopierer _update over
programmet FØR Python starter, så ingen filer er låst. Innstillinger og nøkler ligger i
~/.betyoucant og blir aldri rørt. Mappen "python" blir heller aldri byttet ut.
"""
import io
import json
import os
import shutil
import ssl
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STAGE = os.path.join(ROOT, "_update")
CONF = os.path.join(HERE, "update.json")
MAX_BYTES = 200 * 1024 * 1024

state = {"sjekket": 0, "siste": None, "feil": None, "status": "idle", "fremdrift": 0}
lock = threading.Lock()


def _conf():
    try:
        with open(CONF, "r", encoding="utf-8") as f:
            c = json.load(f)
    except (OSError, ValueError):
        c = {}
    c.setdefault("repo", "askkleiven/mitt-dashboard")
    c.setdefault("branch", "main")
    test = os.environ.get("DASH_UPDATE_API")
    c.setdefault("raw", test + "/raw" if test else "https://raw.githubusercontent.com")
    c.setdefault("zip", test + "/zip" if test else "https://codeload.github.com")
    return c


def current_version():
    try:
        with open(os.path.join(HERE, "version.txt"), "r", encoding="utf-8") as f:
            return int(f.read().strip())
    except (OSError, ValueError):
        return 0


def _num(tag):
    digits = "".join(ch for ch in str(tag) if ch.isdigit() or ch == ".").strip(".")
    try:
        return int(digits.split(".")[0])
    except ValueError:
        return 0


def _ctx():
    try:
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except Exception:
        return ssl.create_default_context()


def _get(url, accept="application/vnd.github+json", timeout=20):
    req = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "mitt-dashboard-updater"})
    return urllib.request.urlopen(req, timeout=timeout, context=_ctx())


def check(force=False):
    """Leser app/release.json fra GitHub-repoet (versjon + notater). Bufres i 30 min."""
    with lock:
        if not force and state["siste"] is not None and time.time() - state["sjekket"] < 1800:
            return status()
    c = _conf()
    try:
        with _get(f"{c['raw']}/{c['repo']}/{c['branch']}/app/release.json?t={int(time.time())}", accept="application/json") as r:
            rel = json.loads(r.read().decode("utf-8-sig"))
        info = {"versjon": _num(rel.get("version")), "navn": rel.get("name") or f"Versjon {rel.get('version')}",
                "notater": str(rel.get("notes") or "")[:4000],
                "url": f"{c['zip']}/{c['repo']}/zip/refs/heads/{c['branch']}", "storrelse": None}
        with lock:
            state.update(siste=info, sjekket=time.time(), feil=None)
    except Exception as e:
        msg = str(e)
        if "404" in msg:
            msg = "Fant ingen publisert versjon (er repoet offentlig?)."
        elif "urlopen error" in msg or isinstance(e, OSError):
            msg = "Fikk ikke kontakt med GitHub (sjekk internett)."
        with lock:
            state.update(feil=msg, sjekket=time.time())
    return status()


def status():
    cur = current_version()
    s = state.get("siste") or {}
    return {"versjon": cur, "siste": s.get("versjon"), "navn": s.get("navn"), "notater": s.get("notater"),
            "tilgjengelig": bool(s.get("url")) and (s.get("versjon") or 0) > cur,
            "feil": state["feil"], "status": state["status"], "fremdrift": state["fremdrift"],
            "kanStarteOmIgjen": os.name == "nt"}


def _safe_extract(zf, dest):
    """Pakker ut uten å tillate stier utenfor dest. Godtar pakker med eller uten 'Dashboard/' øverst."""
    names = [n for n in zf.namelist() if not n.endswith("/")]
    prefix = ""
    first = names[0].split("/")[0] + "/" if names and "/" in names[0] else ""
    if first and all(n.startswith(first) for n in names) and (first + "app/dashboard.py") in names:
        prefix = first  # f.eks. "Dashboard/" eller "mitt-dashboard-main/" fra GitHub
    if not any(n == prefix + "app/dashboard.py" for n in names):
        raise ValueError("Dette ser ikke ut som en oppdatering til Mitt Dashboard.")
    total = sum(i.file_size for i in zf.infolist())
    if total > MAX_BYTES:
        raise ValueError("Oppdateringen er for stor.")
    if os.path.isdir(dest):
        shutil.rmtree(dest, ignore_errors=True)
    os.makedirs(dest, exist_ok=True)
    root = os.path.realpath(dest)
    for n in names:
        rel = n[len(prefix):]
        if not rel or rel.startswith("python/") or rel.lower() in ("start dashboard.bat", "readme.md", ".gitignore"):
            continue  # Python-mappen og selve start-fila byttes aldri ut
        target = os.path.realpath(os.path.join(dest, rel))
        if not target.startswith(root + os.sep):
            raise ValueError("Ugyldig fil i oppdateringen.")
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with zf.open(n) as src, open(target, "wb") as out:
            shutil.copyfileobj(src, out)


def install_bytes(data):
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        _safe_extract(zf, STAGE)


def install_latest():
    st = check(force=True)
    info = state.get("siste") or {}
    if not st["tilgjengelig"]:
        raise ValueError(st["feil"] or "Du har allerede nyeste versjon.")
    with lock:
        state.update(status="laster", fremdrift=0)
    try:
        buf = io.BytesIO()
        with _get(info["url"], accept="application/octet-stream", timeout=60) as r:
            size = int(r.headers.get("Content-Length") or info.get("storrelse") or 0)
            while True:
                chunk = r.read(256 * 1024)
                if not chunk:
                    break
                buf.write(chunk)
                if buf.tell() > MAX_BYTES:
                    raise ValueError("Oppdateringen er for stor.")
                if size:
                    state["fremdrift"] = min(99, int(buf.tell() * 100 / size))
        with lock:
            state.update(status="pakker", fremdrift=100)
        install_bytes(buf.getvalue())
        with lock:
            state.update(status="klar")
    except Exception:
        with lock:
            state.update(status="idle", fremdrift=0)
        raise


def restart_later(data_dir, delay=0.8):
    """Starter "Start Dashboard.bat" på nytt i et nytt vindu og avslutter denne prosessen.
    Nettsiden som allerede er åpen laster seg selv på nytt, så vi åpner ikke et nytt vindu."""
    if os.name != "nt" or os.environ.get("DASH_NO_RESTART"):
        return False
    bat = os.path.join(ROOT, "Start Dashboard.bat")
    helper = os.path.join(data_dir, "restart-dashboard.cmd")
    with open(helper, "w", encoding="mbcs" if os.name == "nt" else "utf-8", newline="\r\n") as f:
        f.write("@echo off\n")
        f.write("ping -n 4 127.0.0.1 >nul\n")
        f.write("set DASH_NO_BROWSER=1\n")
        f.write(f'cd /d "{ROOT}"\n')
        f.write(f'start "Mitt Dashboard" "{bat}"\n')
        f.write("exit\n")
    subprocess.Popen(["cmd", "/c", helper], creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0), close_fds=True)

    def bye():
        time.sleep(delay)
        os._exit(0)
    threading.Thread(target=bye, daemon=True).start()
    return True


def auto_check_loop():
    time.sleep(20)
    while True:
        try:
            check(force=True)
        except Exception:
            pass
        time.sleep(6 * 3600)
