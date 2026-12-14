"""Mitt Dashboard - personlig startside som kjører lokalt på PC-en.

Viser klokker (Oslo og New York), egen kalender (lokal + Google Kalender),
YouTube-statistikk, aksjer, nyeste e-poster (Gmail) og en finansside (plassholder).
Kun Python-standardbibliotek. Gjenbruker innloggingen fra ytstats.py.

Alt lagres bare på denne PC-en, i mappen  ~/.betyoucant/
  yt_client.json          OAuth-klienten fra Google Cloud (deles med YouTube-statistikk)
  dash_token.json         innloggingen til dashboardet (YouTube + Gmail + Kalender, kun lesetilgang)
  dash_kalender.json      dine egne avtaler
  dash_innstillinger.json navn, aksjeliste, farge
"""
import datetime as dt
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import ytstats as yt
import claude_chat
import gemini_chat
import onedrive
import updater

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = yt.DATA
TOKEN_FILE = os.path.join(DATA, "dash_token.json")
EVENTS_FILE = os.path.join(DATA, "dash_kalender.json")
SETTINGS_FILE = os.path.join(DATA, "dash_innstillinger.json")

GMAIL_API = os.environ.get("DASH_GMAIL_API", "https://gmail.googleapis.com/gmail/v1")
CAL_API = os.environ.get("DASH_CAL_API", "https://www.googleapis.com/calendar/v3")
YAHOO_API = os.environ.get("DASH_YAHOO_API", "https://query1.finance.yahoo.com/v8/finance/chart")
STOOQ_API = os.environ.get("DASH_STOOQ_API", "https://stooq.com/q/l/")

S_YT = "https://www.googleapis.com/auth/youtube.readonly"
S_GMAIL = "https://www.googleapis.com/auth/gmail.readonly"
S_CAL = "https://www.googleapis.com/auth/calendar.readonly"

# Dashboardet har sin egen innlogging (flere tilganger), men samme OAuth-klient som YouTube-statistikk.
yt.TOKEN_FILE = TOKEN_FILE
yt.LAST_FILE = os.path.join(DATA, "dash_yt_siste.json")
yt.HIST_FILE = os.path.join(DATA, "dash_yt_historikk.csv")
yt.SCOPES = yt.SCOPES + [S_GMAIL, S_CAL]

PORT = 8770
DEFAULT_TICKERS = ["AAPL", "TSLA", "NVDA", "MSFT", "GOOGL", "EQNR.OL"]
NAMES = {"^GSPC": "S&P 500", "^IXIC": "Nasdaq", "OSEBX.OL": "Oslo Børs", "^DJI": "Dow Jones",
         "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "USDNOK=X": "USD/NOK", "EURNOK=X": "EUR/NOK"}

WEB = os.path.join(HERE, "web")
MIME = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2",
        ".woff": "font/woff", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon"}

# Legg til forrige 28 dager, slik at appen kan vise prosentendring.
_orig_fetch_all = yt.fetch_all


def fetch_all_with_prev(full=True):
    out = _orig_fetch_all(full)
    a = out.get("analytics") or {}
    if a.get("tilgjengelig") and "forrige28" not in a:
        prev = yt.load_json(yt.LAST_FILE + ".prev", {}) or {}
        if prev.get("dato") == dt.date.today().isoformat() and prev.get("data"):
            a["forrige28"] = prev["data"]
        else:
            try:
                t = dt.date.today()
                rows = yt.analytics(yt.access_token(), (t - dt.timedelta(days=55)).isoformat(), (t - dt.timedelta(days=28)).isoformat(),
                                    "views,likes,subscribersGained,subscribersLost,estimatedMinutesWatched,averageViewDuration")
                a["forrige28"] = rows[0] if rows else {}
                yt.save_json(yt.LAST_FILE + ".prev", {"dato": t.isoformat(), "data": a["forrige28"]})
            except Exception as e:
                log("forrige 28 dager: " + repr(e))
        yt.save_json(yt.LAST_FILE, out)
    return out


yt.fetch_all = fetch_all_with_prev

cache = {"mail": None, "gcal": None, "stocks": None, "errors": {}, "ts": {}}
busy = {}
lock = threading.Lock()


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def settings():
    s = {"navn": "", "aksjer": DEFAULT_TICKERS, "farge": "rod"}
    s.update(yt.load_json(SETTINGS_FILE, {}) or {})
    return s


def granted():
    tok = yt.load_json(TOKEN_FILE) or {}
    return set((tok.get("scope") or "").split())


def logged_in():
    return os.path.exists(TOKEN_FILE)


# ---------------------------------------------------------------- Google-innlogging (status som vises i Settings)
ACCOUNT_FILE = os.path.join(DATA, "dash_konto.json")
LOGIN = {"status": "idle", "melding": "", "url": "", "tid": 0}
PENDING = {}  # oauth-state -> (verifier, tid). Flere gyldige, så et eldre innloggingsvindu også virker.
SCOPE_NAMES = {S_YT: "YouTube", S_GMAIL: "Gmail", S_CAL: "Google Kalender"}


def start_login():
    url = yt.login_url().replace("prompt=consent", "prompt=select_account+consent")
    now = time.time()
    for k in [k for k, v in PENDING.items() if now - v[1] > 1800]:
        PENDING.pop(k, None)
    PENDING[yt.state["oauth_state"]] = (yt.state["verifier"], now)
    LOGIN.update(status="venter", melding="", url=url, tid=now)
    return url


def login_failed(text):
    if LOGIN["status"] == "venter" or not logged_in():  # en gammel fane skal ikke ødelegge en vellykket innlogging
        LOGIN.update(status="feil", melding=text, tid=time.time())


def account_email():
    """Hvilken Google-konto som er logget inn (via Gmail-profilen). Tom hvis Gmail ikke er tillatt."""
    if S_GMAIL not in granted():
        return ""
    try:
        token = yt.access_token()
        req = urllib.request.Request(GMAIL_API + "/users/me/profile", headers={"Authorization": "Bearer " + token})
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode("utf-8")).get("emailAddress", "")
    except Exception:
        return ""


def login_done():
    g = granted()
    konto = account_email()
    yt.save_json(ACCOUNT_FILE, {"konto": konto})
    missing = [SCOPE_NAMES[s] for s in (S_YT, S_GMAIL, S_CAL) if s not in g]
    if missing:
        LOGIN.update(status="mangler", tid=time.time(),
                     melding="Innlogget, men du ga ikke tilgang til " + " og ".join(missing) +
                     ". Trykk «Log in again» og huk av alle boksene på Google-siden.")
    else:
        LOGIN.update(status="ok", melding="", tid=time.time())


# ---------------------------------------------------------------- Gmail

def fetch_mail():
    token = yt.access_token()
    if not token:
        raise yt.ApiError(401, json.dumps({"error": {"message": "Ikke logget inn.", "errors": [{"reason": "notLoggedIn"}]}}))
    lst = yt.api_get(GMAIL_API, "users/me/messages", {"maxResults": 12, "labelIds": "INBOX"}, token)
    out = []
    for m in lst.get("messages", []) or []:
        q = [("format", "metadata"), ("metadataHeaders", "From"), ("metadataHeaders", "Subject"), ("metadataHeaders", "Date")]
        d = yt.http(f"{GMAIL_API}/users/me/messages/{m['id']}?" + urllib.parse.urlencode(q),
                    headers={"Authorization": "Bearer " + token})
        h = {x["name"].lower(): x["value"] for x in (d.get("payload") or {}).get("headers", [])}
        frm = h.get("from", "")
        name = frm.split("<")[0].strip().strip('"') or frm
        out.append({
            "id": d.get("id"), "traad": d.get("threadId"),
            "fra": name, "adresse": frm, "emne": h.get("subject") or "(uten emne)",
            "utdrag": d.get("snippet", ""),
            "tid": int(d.get("internalDate", "0")) // 1000,
            "ulest": "UNREAD" in (d.get("labelIds") or []),
        })
    unread = None
    try:
        unread = yt.api_get(GMAIL_API, "users/me/labels/INBOX", {}, token).get("messagesUnread")
    except yt.ApiError:
        pass
    return {"hentet": time.time(), "eposter": out, "uleste": unread}


# ---------------------------------------------------------------- Google Kalender

def fetch_gcal():
    token = yt.access_token()
    if not token:
        raise yt.ApiError(401, json.dumps({"error": {"message": "Ikke logget inn.", "errors": [{"reason": "notLoggedIn"}]}}))
    now = dt.datetime.now(dt.timezone.utc)
    p = {"timeMin": (now - dt.timedelta(days=31)).isoformat(), "timeMax": (now + dt.timedelta(days=62)).isoformat(),
         "singleEvents": "true", "orderBy": "startTime", "maxResults": 250}
    r = yt.api_get(CAL_API, "calendars/primary/events", p, token)
    out = []
    for e in r.get("items", []) or []:
        st, en = e.get("start", {}), e.get("end", {})
        out.append({"id": "g_" + e.get("id", ""), "tittel": e.get("summary") or "(uten tittel)",
                    "start": st.get("dateTime") or st.get("date"), "slutt": en.get("dateTime") or en.get("date"),
                    "heldag": "date" in st, "sted": e.get("location", ""), "lenke": e.get("htmlLink", ""),
                    "kilde": "google"})
    return {"hentet": time.time(), "avtaler": out}


# ---------------------------------------------------------------- Aksjer (gratis, uten nøkkel)

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}


def get_url(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def yahoo(sym):
    url = f"{YAHOO_API}/{urllib.parse.quote(sym)}?range=1d&interval=5m&includePrePost=false"
    d = json.loads(get_url(url))
    res = ((d.get("chart") or {}).get("result") or [None])[0]
    if not res:
        raise ValueError(((d.get("chart") or {}).get("error") or {}).get("description") or "ukjent symbol")
    m = res.get("meta", {})
    closes = [c for c in (((res.get("indicators") or {}).get("quote") or [{}])[0].get("close") or []) if c is not None]
    price = m.get("regularMarketPrice") or (closes[-1] if closes else None)
    prev = m.get("chartPreviousClose") or m.get("previousClose")
    return {"symbol": sym, "navn": NAMES.get(sym) or m.get("shortName") or m.get("longName") or sym,
            "pris": price, "forrige": prev, "valuta": m.get("currency", ""),
            "endring": (price - prev) if price is not None and prev else None,
            "prosent": ((price - prev) / prev * 100) if price is not None and prev else None,
            "serie": closes[-80:], "kilde": "Yahoo Finance"}


def stooq(sym):
    s = sym.lower()
    if "." not in s and "^" not in s and "=" not in s and "-" not in s:
        s += ".us"
    txt = get_url(f"{STOOQ_API}?s={urllib.parse.quote(s)}&f=sd2t2ohlcn&h&e=csv")
    lines = [l for l in txt.strip().splitlines() if l]
    vals = lines[1].split(",")
    o, c = float(vals[3]), float(vals[6])
    return {"symbol": sym, "navn": NAMES.get(sym) or vals[7].strip('"') or sym, "pris": c, "forrige": o,
            "valuta": "", "endring": c - o, "prosent": (c - o) / o * 100 if o else None, "serie": [o, c],
            "kilde": "Stooq (endring siden åpning)"}


def fetch_stocks():
    out = []
    for sym in settings()["aksjer"][:20]:
        try:
            out.append(yahoo(sym))
        except Exception as e1:
            try:
                out.append(stooq(sym))
            except Exception:
                out.append({"symbol": sym, "navn": NAMES.get(sym, sym), "feil": str(e1)[:120]})
    if out and all(x.get("feil") for x in out):
        raise RuntimeError("Fikk ikke kontakt med aksjekildene (Yahoo Finance / Stooq). Sjekk internett, eller om skolenettet blokkerer dem.")
    return {"hentet": time.time(), "liste": out}


RANGES = {"1d": ("1d", "5m"), "5d": ("5d", "30m"), "1mo": ("1mo", "1d"), "6mo": ("6mo", "1d"),
          "1y": ("1y", "1d"), "5y": ("5y", "1wk")}
detail_cache = {}


def stock_detail(sym, rng):
    rng = rng if rng in RANGES else "1mo"
    key = (sym, rng)
    hit = detail_cache.get(key)
    if hit and time.time() - hit[0] < 60:
        return hit[1]
    r, iv = RANGES[rng]
    url = f"{YAHOO_API}/{urllib.parse.quote(sym)}?range={r}&interval={iv}&includePrePost=false"
    d = json.loads(get_url(url))
    res = ((d.get("chart") or {}).get("result") or [None])[0]
    if not res:
        raise ValueError(((d.get("chart") or {}).get("error") or {}).get("description") or "Fant ikke symbolet")
    m = res.get("meta", {})
    q = ((res.get("indicators") or {}).get("quote") or [{}])[0]
    ts = res.get("timestamp") or []
    candles = []
    for i, t in enumerate(ts):
        o, h, l, c, v = (q.get(k, [None] * len(ts))[i] for k in ("open", "high", "low", "close", "volume"))
        if None in (o, h, l, c):
            continue
        candles.append({"t": t, "o": o, "h": h, "l": l, "c": c, "v": v or 0})
    out = {"symbol": sym, "navn": NAMES.get(sym) or m.get("longName") or m.get("shortName") or sym,
           "valuta": m.get("currency", ""), "bors": m.get("fullExchangeName") or m.get("exchangeName", ""),
           "pris": m.get("regularMarketPrice"), "forrige": m.get("chartPreviousClose") or m.get("previousClose"),
           "dagHoy": m.get("regularMarketDayHigh"), "dagLav": m.get("regularMarketDayLow"),
           "aarHoy": m.get("fiftyTwoWeekHigh"), "aarLav": m.get("fiftyTwoWeekLow"),
           "volum": m.get("regularMarketVolume"), "tidssone": m.get("exchangeTimezoneName"),
           "range": rng, "candles": candles, "kilde": "Yahoo Finance"}
    detail_cache[key] = (time.time(), out)
    return out


# ---------------------------------------------------------------- henting i bakgrunnen

JOBS = {  # navn: (funksjon, sekunder mellom hver henting, krever scope)
    "stocks": (fetch_stocks, 60, None),
    "mail": (fetch_mail, 120, S_GMAIL),
    "gcal": (fetch_gcal, 300, S_CAL),
}


def err_text(e):
    if isinstance(e, yt.ApiError):
        if e.reason in ("accessNotConfigured", "SERVICE_DISABLED") or "has not been used" in e.message or "is disabled" in e.message:
            return {"melding": "API-et er ikke slått på i Google Cloud-prosjektet ditt (se guiden, steg 1).", "grunn": "api_av"}
        if e.reason in ("insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT") or e.status == 403:
            return {"melding": "Mangler tilgang. Logg inn på nytt og huk av for alle tilgangene.", "grunn": "tilgang"}
        return {"melding": e.message or str(e), "grunn": e.reason}
    return {"melding": str(e), "grunn": type(e).__name__}


def run_job(name):
    with lock:
        if busy.get(name):
            return
        busy[name] = True
    cache["ts"][name] = time.time()
    try:
        cache[name] = JOBS[name][0]()
        cache["errors"].pop(name, None)
    except Exception as e:
        cache["errors"][name] = err_text(e)
        log(f"{name}: {e!r}")
    finally:
        busy[name] = False


def can_run(name):
    need = JOBS[name][2]
    if need is None:
        return True
    return yt.client() and logged_in() and need in granted()


def refresh_all():
    for n in JOBS:
        if can_run(n):
            threading.Thread(target=run_job, args=(n,), daemon=True).start()
    if yt.client() and logged_in() and S_YT in granted():
        threading.Thread(target=yt.refresh, args=(True,), daemon=True).start()


def poller():
    while True:
        try:
            now = time.time()
            for n, (_, every, _) in JOBS.items():
                if can_run(n) and not busy.get(n) and now - cache["ts"].get(n, 0) >= every:
                    threading.Thread(target=run_job, args=(n,), daemon=True).start()
            if yt.client() and logged_in() and S_YT in granted() and not yt.state["busy"]:
                if now - (yt.state["last_try"] or 0) >= 60:
                    threading.Thread(target=yt.refresh, daemon=True).start()
        except Exception:
            traceback.print_exc()
        time.sleep(3)


# ---------------------------------------------------------------- egen kalender

def events():
    return yt.load_json(EVENTS_FILE, []) or []


def add_event(d):
    dato = str(d.get("dato", ""))[:10]
    dt.date.fromisoformat(dato)
    tid = str(d.get("tid") or "")[:5]
    if tid:
        dt.time.fromisoformat(tid)
    ev = {"id": uuid.uuid4().hex[:10], "dato": dato, "tid": tid, "tittel": str(d.get("tittel") or "Avtale")[:120],
          "notat": str(d.get("notat") or "")[:500], "farge": str(d.get("farge") or "rod")[:12]}
    lst = events() + [ev]
    lst.sort(key=lambda e: (e["dato"], e["tid"] or "00:00"))
    yt.save_json(EVENTS_FILE, lst)
    return ev


# ---------------------------------------------------------------- webserver

PAGE_DONE = """<!doctype html><meta charset=utf-8><title>Innlogget</title>
<body style="font-family:'Segoe UI',system-ui;background:linear-gradient(135deg,#3a1414,#8a3b32);color:#fff;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center;background:rgba(255,255,255,.12);padding:40px 60px;border-radius:28px;backdrop-filter:blur(20px)">
<h1>{title}</h1><p>{text}</p><p style="opacity:.8">Du kan lukke denne fanen og gå tilbake til dashboardet.</p></div></body>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False)
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if not (extra or {}).get("Cache-Control"):
            self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def host_ok(self):
        return (self.headers.get("Host") or "").split(":")[0] in ("127.0.0.1", "localhost")

    def origin_ok(self):
        """Stopper andre nettsider fra å sende POST hit (bare dashboardet selv får lov)."""
        o = self.headers.get("Origin")
        if not o:
            return True
        try:
            u = urllib.parse.urlparse(o)
        except ValueError:
            return False
        return u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost") and u.port == self.server.server_address[1]

    def state(self):
        g = granted()
        return {
            "klient": bool(yt.client()), "innlogget": logged_in(),
            "innlogging": dict(LOGIN), "konto": (yt.load_json(ACCOUNT_FILE) or {}).get("konto", "") if logged_in() else "",
            "tilgang": {"youtube": S_YT in g, "gmail": S_GMAIL in g, "kalender": S_CAL in g},
            "youtube": {"data": yt.load_json(yt.LAST_FILE), "feil": yt.state["error"], "opptatt": yt.state["busy"],
                        "historikk": yt.read_history()[-200:]},
            "epost": cache["mail"], "gkal": cache["gcal"], "aksjer": cache["stocks"],
            "feil": cache["errors"], "kalender": events(), "innstillinger": settings(),
            "redirect_uri": yt.redirect_uri(), "datamappe": DATA, "claude": brain_status(), "oppdatering": updater.status(),
        }

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, {"error": "host"})
        u = urllib.parse.urlparse(self.path)
        if u.path == "/":
            with open(os.path.join(WEB, "index.html"), "rb") as f:
                return self.send(200, f.read(), "text/html; charset=utf-8")
        if u.path.startswith("/assets/"):
            name = os.path.basename(u.path)
            full = os.path.join(WEB, "assets", name)
            if name and os.path.isfile(full):
                with open(full, "rb") as f:
                    return self.send(200, f.read(), MIME.get(os.path.splitext(name)[1], "application/octet-stream"),
                                     {"Cache-Control": "max-age=31536000"})
        if u.path in ("/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"):
            full = os.path.join(WEB, u.path[1:])
            if os.path.isfile(full):
                with open(full, "rb") as f:
                    ctype = "application/manifest+json" if u.path.endswith(".webmanifest") else "image/png"
                    return self.send(200, f.read(), ctype)
        if u.path == "/api/state":
            return self.send(200, self.state())
        if u.path == "/api/update":
            q = urllib.parse.parse_qs(u.query)
            return self.send(200, updater.check(force=q.get("force", ["0"])[0] == "1"))
        if u.path == "/api/onedrive":
            q = urllib.parse.parse_qs(u.query)
            try:
                return self.send(200, onedrive.get(force=q.get("refresh", ["0"])[0] == "1"))
            except Exception as e:
                return self.send(500, {"error": str(e)[:200]})
        if u.path == "/api/stock":
            q = urllib.parse.parse_qs(u.query)
            sym = (q.get("symbol", [""])[0] or "").strip().upper()[:20]
            if not sym:
                return self.send(400, {"error": "mangler symbol"})
            try:
                return self.send(200, stock_detail(sym, q.get("range", ["1mo"])[0]))
            except Exception as e:
                return self.send(502, {"error": "Fikk ikke hentet kursen: " + str(e)[:200]})
        if u.path == "/login":
            if not yt.client():
                return self.send(302, "", extra={"Location": "/"})
            return self.send(302, "", extra={"Location": LOGIN["url"] if LOGIN["status"] == "venter" and LOGIN["url"] else start_login()})
        if u.path == "/oauth2callback":
            q = urllib.parse.parse_qs(u.query)
            html = "text/html; charset=utf-8"
            if q.get("error"):
                e = q["error"][0]
                text = ("Du trykket Avbryt, eller kontoen er ikke lagt til som testbruker i Google Cloud (OAuth consent screen → Test users)."
                        if e == "access_denied" else "Google svarte: " + e)
                login_failed(text)
                return self.send(200, PAGE_DONE.format(title="Innlogging avbrutt", text=text), html)
            pend = PENDING.pop(q.get("state", [""])[0], None)
            if not pend:
                login_failed("Innloggingen kom fra et gammelt vindu. Trykk «Log in with Google» på nytt.")
                return self.send(400, PAGE_DONE.format(title="Gammel innlogging", text="Denne fanen var fra et tidligere forsøk. Trykk «Log in with Google» i dashboardet på nytt."), html)
            yt.state["verifier"] = pend[0]
            try:
                yt.exchange_code(q.get("code", [""])[0])
            except yt.ApiError as e:
                login_failed("Google godtok ikke innloggingen: " + str(e)[:300])
                return self.send(200, PAGE_DONE.format(title="Innlogging feilet", text=str(e)), html)
            except Exception as e:
                login_failed("Fikk ikke kontakt med Google: " + str(e)[:200])
                return self.send(200, PAGE_DONE.format(title="Innlogging feilet", text=str(e)[:200]), html)
            yt.state["oauth_state"] = None
            yt.state["error"] = None
            cache["errors"].clear()
            cache["ts"].clear()
            login_done()
            refresh_all()
            return self.send(200, PAGE_DONE.format(title="Du er logget inn ✨", text="Dashboardet henter tallene dine nå."), html)
        return self.send(404, {"error": "ikke funnet"})

    def do_POST(self):
        if not self.host_ok() or not self.origin_ok():
            return self.send(403, {"error": "host"})
        n = int(self.headers.get("Content-Length") or 0)
        if n > 250 * 1024 * 1024:
            return self.send(413, {"error": "for stor"})
        body = self.rfile.read(n) if n else b""
        p = self.path
        if p == "/api/update/upload":
            try:
                updater.install_bytes(body)
            except Exception as e:
                return self.send(400, {"error": "Kunne ikke bruke fila: " + str(e)[:200]})
            return self.send(200, {"ok": True, "omstart": updater.restart_later(DATA)})
        try:
            d = json.loads(body.decode("utf-8-sig") or "{}") if p != "/api/client" else None
            if not isinstance(d, dict) and p != "/api/client":
                d = {}
        except ValueError:
            return self.send(400, {"error": "ugyldig"})
        if p == "/api/client":
            try:
                raw = json.loads(body.decode("utf-8-sig"))
                c = raw.get("installed") or raw.get("web")
                if not c or not c.get("client_id"):
                    raise ValueError
                if raw.get("web"):
                    return self.send(400, {"error": "Dette er en «Nettapplikasjon»-klient. Lag en OAuth-klient av typen «Skrivebordsapp» (Desktop app)."})
            except Exception:
                return self.send(400, {"error": "Fant ikke client_id i filen. Velg JSON-filen du lastet ned fra Google Cloud (client_secret_....json)."})
            yt.save_json(yt.CLIENT_FILE, raw)
            return self.send(200, {"ok": True})
        if p == "/api/login":
            if not yt.client():
                return self.send(400, {"error": "Last opp nøkkelfilen først."})
            url = start_login()
            webbrowser.open(url)
            return self.send(200, {"ok": True, "url": url})
        if p == "/api/refresh":
            refresh_all()
            threading.Thread(target=run_job, args=("stocks",), daemon=True).start()
            return self.send(200, {"ok": True})
        if p == "/api/event":
            try:
                return self.send(200, add_event(d))
            except (ValueError, TypeError):
                return self.send(400, {"error": "Ugyldig dato eller klokkeslett."})
        if p == "/api/event/delete":
            yt.save_json(EVENTS_FILE, [e for e in events() if e["id"] != d.get("id")])
            return self.send(200, {"ok": True})
        if p == "/api/settings":
            s = settings()
            if "navn" in d:
                s["navn"] = str(d["navn"])[:40]
            if "farge" in d:
                s["farge"] = str(d["farge"])[:12]
            if "aksjer" in d:
                lst = [str(x).strip().upper() for x in d["aksjer"] if str(x).strip()]
                s["aksjer"] = list(dict.fromkeys(lst))[:20] or DEFAULT_TICKERS
                cache["ts"].pop("stocks", None)
            yt.save_json(SETTINGS_FILE, s)
            return self.send(200, s)
        if p == "/api/claude/key":
            try:
                claude_chat.set_key(DATA, d.get("key"))
                return self.send(200, brain_status())
            except ValueError as e:
                return self.send(400, {"error": str(e)})
        if p == "/api/claude/model":
            try:
                claude_chat.set_model(DATA, d.get("model"))
                return self.send(200, brain_status())
            except ValueError as e:
                return self.send(400, {"error": str(e)})
        if p == "/api/onedrive/open":
            try:
                onedrive.open_path(str(d.get("path") or ""), bool(d.get("reveal")))
                return self.send(200, {"ok": True})
            except ValueError as e:
                return self.send(400, {"error": str(e)})
            except OSError as e:
                return self.send(500, {"error": "Kunne ikke åpne: " + str(e)[:200]})
        if p == "/api/claude/persona":
            claude_chat.set_persona(DATA, d.get("persona"), d.get("name"), bool(d.get("reset")))
            return self.send(200, brain_status())
        if p == "/api/claude/forget":
            claude_chat.forget(DATA)
            return self.send(200, brain_status())
        if p == "/api/gemini/key":
            try:
                gemini_chat.set_key(DATA, d.get("key"))
                return self.send(200, brain_status())
            except ValueError as e:
                return self.send(400, {"error": str(e)})
        if p == "/api/gemini/model":
            try:
                gemini_chat.set_model(DATA, str(d.get("model") or ""))
                return self.send(200, brain_status())
            except ValueError as e:
                return self.send(400, {"error": str(e)})
        if p == "/api/gemini/test":
            return self.send(200, gemini_chat.test(DATA))
        if p == "/api/gemini/forget":
            gemini_chat.forget(DATA)
            return self.send(200, brain_status())
        if p == "/api/shutdown":
            self.send(200, {"ok": True})
            threading.Thread(target=lambda: (time.sleep(0.3), os._exit(0)), daemon=True).start()
            return
        if p == "/api/update/install":
            try:
                updater.install_latest()
            except Exception as e:
                return self.send(400, {"error": str(e)[:300]})
            return self.send(200, {"ok": True, "omstart": updater.restart_later(DATA)})
        if p == "/api/brain":
            try:
                set_brain(str(d.get("brain") or ""))
                return self.send(200, brain_status())
            except ValueError as e:
                return self.send(400, {"error": str(e)})
        if p == "/api/claude/reset":
            gemini_chat.reset(str(d.get("id", "")))
            claude_chat.reset(str(d.get("id", "")))
            return self.send(200, {"ok": True})
        if p == "/api/claude/chat":
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()

            def emit(obj):
                try:
                    self.wfile.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
                    self.wfile.flush()
                except OSError:
                    pass
            brain = gemini_chat if active_brain() == "gemini" else claude_chat
            brain.chat(DATA, str(d.get("id", ""))[:64], d.get("message"), d.get("snapshot") if d.get("share", True) else None, emit,
                       voice=bool(d.get("voice")))
            self.close_connection = True
            return
        if p == "/api/logout":
            yt.logout()
            if os.path.exists(ACCOUNT_FILE):
                os.remove(ACCOUNT_FILE)
            LOGIN.update(status="idle", melding="", url="", tid=0)
            for k in ("mail", "gcal"):
                cache[k] = None
            cache["errors"].clear()
            yt.state["error"] = None
            return self.send(200, {"ok": True})
        return self.send(404, {"error": "ikke funnet"})


# ---------------------------------------------------------------- JARVIS-hjerne (Claude eller Gemini)

BRAINS = ("auto", "claude", "gemini")


def active_brain():
    """auto = Claude hvis Claude-nøkkel finnes, ellers Gemini."""
    choice = claude_chat.load(DATA).get("brain", "auto")
    if choice in ("claude", "gemini"):
        return choice
    return "claude" if claude_chat.status(DATA)["nokkel"] and claude_chat.anthropic is not None else "gemini"


def brain_status():
    st = claude_chat.status(DATA)
    st["hjerne"] = claude_chat.load(DATA).get("brain", "auto")
    st["aktiv"] = active_brain()
    st["gemini"] = gemini_chat.status(DATA)
    return st


def set_brain(choice):
    if choice not in BRAINS:
        raise ValueError("Ukjent valg.")
    d = claude_chat.load(DATA)
    d["brain"] = choice
    claude_chat.save(DATA, d)


# ---------------------------------------------------------------- oppstart

LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # aldri proxy for 127.0.0.1


def running_version(port):
    """Versjonen til et dashboard som allerede kjorer pa porten (0 = eldre versjon uten nummer), ellers None."""
    try:
        with LOCAL.open(f"http://127.0.0.1:{port}/api/state", timeout=1.5) as r:
            st = json.loads(r.read().decode("utf-8"))
    except Exception:
        return None
    if "claude" not in st:
        return None
    return int((st.get("oppdatering") or {}).get("versjon") or 0)


def port_free(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if os.name != "nt":
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def stop_old(port):
    """Stopper en eldre dashboard-versjon som holder porten, sa den nye kan ta over (samme port = innstillingene beholdes)."""
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/shutdown", data=b"{}", method="POST",
                                     headers={"Content-Type": "application/json"})
        LOCAL.open(req, timeout=2).read()
    except Exception:
        pass
    for _ in range(10):
        time.sleep(0.4)
        if port_free(port):
            return True
    if os.name == "nt":  # eldre versjoner uten /api/shutdown: finn prosessen som lytter pa porten
        try:
            out = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True, timeout=10,
                                 creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
            pids = {ln.split()[-1] for ln in out.splitlines()
                    if f"127.0.0.1:{port} " in ln and "LISTENING" in ln.upper() and ln.split()[-1].isdigit()}
            for pid in pids:
                if int(pid) != os.getpid():
                    subprocess.run(["taskkill", "/PID", pid, "/F"], capture_output=True, timeout=10,
                                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except Exception:
            pass
        for _ in range(15):
            time.sleep(0.4)
            if port_free(port):
                return True
    return port_free(port)


def free_port(preferred):
    for p in [preferred] + list(range(preferred + 1, preferred + 30)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if os.name != "nt":
                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return 0


def open_window(url):
    """Åpner dashboardet som et eget app-vindu (Edge/Chrome uten adresselinje), ellers vanlig nettleser."""
    if os.name == "nt":
        cands = []
        for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
            if base:
                cands += [os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
                          os.path.join(base, "Google", "Chrome", "Application", "chrome.exe")]
        cands += [shutil.which("msedge") or "", shutil.which("chrome") or ""]
        for exe in cands:
            if exe and os.path.exists(exe):
                try:
                    subprocess.Popen([exe, f"--app={url}", "--window-size=1500,940"])
                    return
                except OSError:
                    pass
    webbrowser.open(url)


def main():
    try:
        sys.stdout.reconfigure(errors="replace")
    except Exception:
        pass
    yt.ensure_dir()
    want = int(os.environ.get("DASH_PORT", PORT))
    other = running_version(want)
    mine = updater.current_version()
    if other is not None and other >= mine:
        print("Dashboardet kjorer allerede - apner vinduet pa nytt.", flush=True)
        if not os.environ.get("DASH_NO_BROWSER"):
            open_window(f"http://127.0.0.1:{want}/")
        return
    if other is not None:
        print(f"En eldre versjon ({other or 'gammel'}) kjorer - bytter til versjon {mine}...", flush=True)
        stop_old(want)
    port = free_port(want)
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    yt.state["port"] = srv.server_address[1]
    url = f"http://127.0.0.1:{yt.state['port']}/"
    print("=" * 60)
    print(" MITT DASHBOARD")
    print(" Åpner", url)
    print(" La dette vinduet stå åpent (du kan minimere det).")
    print(" Lukk vinduet for å avslutte.")
    print("=" * 60, flush=True)
    threading.Thread(target=poller, daemon=True).start()
    threading.Thread(target=updater.auto_check_loop, daemon=True).start()
    if not os.environ.get("DASH_NO_BROWSER"):
        threading.Timer(0.8, lambda: open_window(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
