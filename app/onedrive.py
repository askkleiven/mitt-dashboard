"""OneDrive: leser den lokale OneDrive-mappen som Windows synkroniserer.

Ingen innlogging trengs. Programmet leser bare filnavn, størrelse og dato (ikke innholdet),
og kan åpne en fil/mappe med standardprogrammet i Windows. Ingenting lastes opp eller slettes.
"""
import os
import subprocess
import sys
import threading
import time

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "$RECYCLE.BIN", ".tmp.driveupload", ".849C9593-D756-4E56-8D6E-42412F2A707B"}
SKIP_FILES = {"desktop.ini", "thumbs.db", ".ds_store"}
MAX_ENTRIES = 40000
# Windows-attributter: filen ligger bare i skyen (Files On-Demand) / alltid på PC-en
ATTR_OFFLINE = 0x1000
ATTR_RECALL_OPEN = 0x40000
ATTR_RECALL_DATA = 0x400000
ATTR_PINNED = 0x80000

KINDS = {
    "doc": {".doc", ".docx", ".odt", ".rtf", ".txt", ".md", ".pages"},
    "pdf": {".pdf"},
    "sheet": {".xls", ".xlsx", ".csv", ".ods", ".numbers"},
    "slides": {".ppt", ".pptx", ".odp", ".key"},
    "image": {".png", ".jpg", ".jpeg", ".gif", ".webp", ".heic", ".bmp", ".svg"},
    "video": {".mp4", ".mov", ".avi", ".mkv", ".webm"},
    "audio": {".mp3", ".wav", ".m4a", ".flac", ".ogg"},
    "code": {".py", ".js", ".ts", ".tsx", ".html", ".css", ".json", ".java", ".c", ".cpp", ".cs", ".bat"},
    "archive": {".zip", ".rar", ".7z", ".tar", ".gz"},
}

cache = {"ts": 0, "data": None, "busy": False}
lock = threading.Lock()


def roots():
    """Finner OneDrive-mappene (privat og skole/jobb)."""
    found = []
    for var, label in (("OneDriveConsumer", "Personal"), ("OneDriveCommercial", "Work or school"), ("OneDrive", "OneDrive")):
        p = os.environ.get(var)
        if p and os.path.isdir(p) and os.path.normcase(os.path.abspath(p)) not in [os.path.normcase(r["sti"]) for r in found]:
            found.append({"sti": os.path.abspath(p), "navn": os.path.basename(p) or label, "type": label})
    home = os.path.expanduser("~")
    try:
        for n in sorted(os.listdir(home)):
            p = os.path.join(home, n)
            if n.lower().startswith("onedrive") and os.path.isdir(p) and os.path.normcase(p) not in [os.path.normcase(r["sti"]) for r in found]:
                found.append({"sti": p, "navn": n, "type": "Work or school" if " - " in n else "Personal"})
    except OSError:
        pass
    extra = os.environ.get("DASH_ONEDRIVE")  # for testing
    if extra and os.path.isdir(extra):
        found.append({"sti": os.path.abspath(extra), "navn": os.path.basename(extra), "type": "OneDrive"})
    return found


def kind(name):
    ext = os.path.splitext(name)[1].lower()
    for k, s in KINDS.items():
        if ext in s:
            return k
    return "other"


def scan():
    rs = roots()
    files, folders, total, count, entries = [], [], 0, 0, 0
    by_kind = {}
    cloud_only = 0
    for r in rs:
        try:
            for n in sorted(os.listdir(r["sti"])):
                p = os.path.join(r["sti"], n)
                if os.path.isdir(p) and not n.startswith(".") and n not in SKIP_DIRS:
                    try:
                        folders.append({"navn": n, "sti": p, "rot": r["navn"], "endret": os.stat(p).st_mtime})
                    except OSError:
                        pass
        except OSError:
            continue
        for dirpath, dirnames, filenames in os.walk(r["sti"]):
            dirnames[:] = [d for d in dirnames if not d.startswith(".") and d not in SKIP_DIRS]
            for f in filenames:
                entries += 1
                if entries > MAX_ENTRIES:
                    break
                if f.lower() in SKIP_FILES or f.startswith("~$") or f.startswith("."):
                    continue
                p = os.path.join(dirpath, f)
                try:
                    st = os.stat(p)
                except OSError:
                    continue
                attrs = getattr(st, "st_file_attributes", 0)
                cloud = bool(attrs & (ATTR_OFFLINE | ATTR_RECALL_OPEN | ATTR_RECALL_DATA))
                cloud_only += cloud
                k = kind(f)
                by_kind[k] = by_kind.get(k, 0) + 1
                count += 1
                total += st.st_size
                files.append({"navn": f, "sti": p, "mappe": os.path.relpath(dirpath, r["sti"]).replace("\\", "/"),
                              "rot": r["navn"], "storrelse": st.st_size, "endret": st.st_mtime, "type": k,
                              "sky": cloud, "festet": bool(attrs & ATTR_PINNED)})
            if entries > MAX_ENTRIES:
                break
    files.sort(key=lambda x: x["endret"], reverse=True)
    folders.sort(key=lambda x: x["endret"], reverse=True)
    return {"hentet": time.time(), "rotter": rs, "nyeste": files[:60], "mapper": folders[:40], "antall": count,
            "storrelse": total, "typer": by_kind, "bareSky": cloud_only, "avkortet": entries > MAX_ENTRIES}


def get(force=False):
    if not force and cache["data"] and time.time() - cache["ts"] < 60:
        return cache["data"]
    with lock:
        if cache["busy"] and cache["data"]:
            return cache["data"]
        cache["busy"] = True
    try:
        cache["data"] = scan()
        cache["ts"] = time.time()
    finally:
        cache["busy"] = False
    return cache["data"]


def inside_roots(path):
    try:
        p = os.path.normcase(os.path.realpath(path))
    except (OSError, ValueError):
        return False
    for r in roots():
        base = os.path.normcase(os.path.realpath(r["sti"]))
        if p == base or p.startswith(base + os.sep):
            return True
    return False


RISKY = {".exe", ".bat", ".cmd", ".com", ".ps1", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".msi", ".scr", ".lnk", ".hta", ".reg", ".pif", ".cpl"}


def open_path(path, reveal=False):
    """Åpner en fil/mappe i OneDrive med standardprogrammet (bare innenfor OneDrive-mappene)."""
    if not path or not inside_roots(path) or not os.path.exists(path):
        raise ValueError("Fant ikke filen i OneDrive-mappen.")
    if os.environ.get("DASH_NO_OPEN"):
        return
    if os.path.splitext(path)[1].lower() in RISKY:
        reveal = True  # programmer/skript startes aldri direkte, bare vises i mappen
    if sys.platform == "win32":
        if reveal:
            subprocess.Popen(["explorer", "/select,", os.path.normpath(path)])
        else:
            os.startfile(os.path.normpath(path))  # noqa: S606 - åpner brukerens egen fil
    else:
        subprocess.Popen(["xdg-open", os.path.dirname(path) if reveal else path])
