"""Bet You Can't - YouTube-statistikk.

Lokalt dashboard som henter kanaltall fra YouTube Data API og YouTube Analytics API:
abonnenter, visninger, likes, kommentarer, videoliste og (når kanalen er i
partnerprogrammet) inntekter. Kun Python-standardbibliotek, ingen installasjon.

Alt lagres bare på denne PC-en, i mappen  ~/.betyoucant/
  yt_client.json    OAuth-klienten du lastet ned fra Google Cloud
  yt_token.json     innloggingen (kan slettes med "Logg ut")
  yt_historikk.csv  ett målepunkt per henting (abonnenter, visninger ...)
  yt_siste.json     siste hentede tall
"""
import base64
import csv
import datetime as dt
import hashlib
import json
import os
import re
import secrets
import socket
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("YTSTATS_DIR") or os.path.join(os.path.expanduser("~"), ".betyoucant")
CLIENT_FILE = os.path.join(DATA, "yt_client.json")
TOKEN_FILE = os.path.join(DATA, "yt_token.json")
HIST_FILE = os.path.join(DATA, "yt_historikk.csv")
LAST_FILE = os.path.join(DATA, "yt_siste.json")
SETTINGS_FILE = os.path.join(DATA, "yt_innstillinger.json")

# Kan overstyres for testing mot en falsk server.
AUTH_URL = os.environ.get("YT_AUTH_URL", "https://accounts.google.com/o/oauth2/v2/auth")
TOKEN_URL = os.environ.get("YT_TOKEN_URL", "https://oauth2.googleapis.com/token")
REVOKE_URL = os.environ.get("YT_REVOKE_URL", "https://oauth2.googleapis.com/revoke")
DATA_API = os.environ.get("YT_DATA_API", "https://www.googleapis.com/youtube/v3")
ANALYTICS_API = os.environ.get("YT_ANALYTICS_API", "https://youtubeanalytics.googleapis.com/v2")

SCOPES = [
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/yt-analytics.readonly",
    "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
]
HIST_COLS = ["tidspunkt", "abonnenter", "visninger_totalt", "videoer", "likes_totalt", "inntekt_28d"]

PORT = 8766
state = {"port": PORT, "oauth_state": None, "verifier": None, "busy": False,
         "error": None, "last_try": None}
lock = threading.Lock()


# ---------------------------------------------------------------- filer

def ensure_dir():
    os.makedirs(DATA, exist_ok=True)


def load_json(path, default=None):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, obj):
    ensure_dir()
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def settings():
    s = {"interval_min": 1}
    s.update(load_json(SETTINGS_FILE, {}) or {})
    return s


def client():
    raw = load_json(CLIENT_FILE)
    if not raw:
        return None
    c = raw.get("installed") or raw.get("web") or raw
    if not c.get("client_id"):
        return None
    return c


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


# ---------------------------------------------------------------- HTTP-hjelpere

class ApiError(Exception):
    def __init__(self, status, body):
        self.status = status
        self.body = body
        reason, message = "", ""
        try:
            err = json.loads(body).get("error", {})
            if isinstance(err, dict):
                message = err.get("message", "")
                errs = err.get("errors") or []
                reason = (errs[0].get("reason") if errs else "") or err.get("status", "")
            else:
                reason = str(err)
                message = json.loads(body).get("error_description", "")
        except Exception:
            message = body[:300]
        self.reason = reason
        self.message = message
        super().__init__(f"{status} {reason}: {message}")


def http(url, data=None, headers=None, method=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        raise ApiError(e.code, e.read().decode("utf-8", "replace"))


def post_form(url, fields):
    return http(url, urllib.parse.urlencode(fields).encode(),
                {"Content-Type": "application/x-www-form-urlencoded"})


# ---------------------------------------------------------------- OAuth

def redirect_uri():
    return f"http://127.0.0.1:{state['port']}/oauth2callback"


def login_url():
    c = client()
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state["verifier"] = verifier
    state["oauth_state"] = secrets.token_urlsafe(24)
    q = {
        "client_id": c["client_id"],
        "redirect_uri": redirect_uri(),
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state["oauth_state"],
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    return AUTH_URL + "?" + urllib.parse.urlencode(q)


def exchange_code(code):
    c = client()
    fields = {
        "code": code,
        "client_id": c["client_id"],
        "redirect_uri": redirect_uri(),
        "grant_type": "authorization_code",
        "code_verifier": state["verifier"],
    }
    if c.get("client_secret"):
        fields["client_secret"] = c["client_secret"]
    tok = post_form(TOKEN_URL, fields)
    tok["expires_at"] = time.time() + int(tok.get("expires_in", 3600)) - 60
    save_json(TOKEN_FILE, tok)
    return tok


def access_token():
    tok = load_json(TOKEN_FILE)
    if not tok:
        return None
    if tok.get("expires_at", 0) > time.time() and tok.get("access_token"):
        return tok["access_token"]
    if not tok.get("refresh_token"):
        return None
    c = client()
    fields = {"client_id": c["client_id"], "refresh_token": tok["refresh_token"],
              "grant_type": "refresh_token"}
    if c.get("client_secret"):
        fields["client_secret"] = c["client_secret"]
    try:
        new = post_form(TOKEN_URL, fields)
    except ApiError as e:
        if e.status in (400, 401) and "invalid_grant" in e.body:
            # Innloggingen er utløpt (vanlig etter 7 dager når appen står i "Testing").
            os.remove(TOKEN_FILE)
            raise ApiError(401, json.dumps({"error": {"message": "Innloggingen er utløpt. Trykk «Logg inn med Google» igjen.", "errors": [{"reason": "loginExpired"}]}}))
        raise
    tok.update(new)
    tok["expires_at"] = time.time() + int(new.get("expires_in", 3600)) - 60
    save_json(TOKEN_FILE, tok)
    return tok["access_token"]


def logout():
    tok = load_json(TOKEN_FILE)
    if tok and tok.get("refresh_token"):
        try:
            post_form(REVOKE_URL, {"token": tok["refresh_token"]})
        except Exception:
            pass
    for p in (TOKEN_FILE, LAST_FILE):
        if os.path.exists(p):
            os.remove(p)


# ---------------------------------------------------------------- YouTube

def api_get(base, path, params, token):
    url = f"{base}/{path}?" + urllib.parse.urlencode(params)
    return http(url, headers={"Authorization": "Bearer " + token})


def iso_duration(s):
    m = re.match(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", s or "")
    if not m:
        return 0
    d, h, mi, se = (int(x or 0) for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + se


def num(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        try:
            return float(x)
        except (TypeError, ValueError):
            return None


def rows_to_dicts(rep):
    cols = [h["name"] for h in rep.get("columnHeaders", [])]
    return [dict(zip(cols, r)) for r in rep.get("rows", []) or []]


def analytics(token, start, end, metrics, dimensions=None, sort=None):
    p = {"ids": "channel==MINE", "startDate": start, "endDate": end, "metrics": metrics}
    if dimensions:
        p["dimensions"] = dimensions
    if sort:
        p["sort"] = sort
    return rows_to_dicts(api_get(ANALYTICS_API, "reports", p, token))


ANALYTICS_EVERY = 30 * 60  # Analytics oppdateres av YouTube bare 1-3 ganger i døgnet


def fetch_all(full=True):
    token = access_token()
    if not token:
        raise ApiError(401, json.dumps({"error": {"message": "Ikke logget inn.", "errors": [{"reason": "notLoggedIn"}]}}))
    out = {"hentet": dt.datetime.now().isoformat(timespec="seconds"), "advarsler": []}

    # 1) Kanalen (Data API): abonnenter, totale visninger, antall videoer.
    ch = api_get(DATA_API, "channels", {"part": "snippet,statistics,contentDetails", "mine": "true"}, token)
    items = ch.get("items") or []
    if not items:
        raise ApiError(404, json.dumps({"error": {"message": "Google-kontoen du logget inn med har ingen YouTube-kanal. Logg ut og velg kontoen/kanalen som eier Bet You Can't.", "errors": [{"reason": "noChannel"}]}}))
    c = items[0]
    st = c.get("statistics", {})
    out["kanal"] = {
        "id": c["id"],
        "navn": c["snippet"].get("title"),
        "bilde": ((c["snippet"].get("thumbnails") or {}).get("default") or {}).get("url"),
        "opprettet": c["snippet"].get("publishedAt", "")[:10],
        "abonnenter": None if st.get("hiddenSubscriberCount") else num(st.get("subscriberCount")),
        "visninger": num(st.get("viewCount")),
        "videoer": num(st.get("videoCount")),
    }

    # 2) De siste 50 videoene med tall.
    vids = []
    uploads = (c.get("contentDetails", {}).get("relatedPlaylists") or {}).get("uploads")
    if uploads:
        try:
            pl = api_get(DATA_API, "playlistItems", {"part": "contentDetails", "playlistId": uploads, "maxResults": 50}, token)
            ids = [i["contentDetails"]["videoId"] for i in pl.get("items", [])]
            if ids:
                vr = api_get(DATA_API, "videos", {"part": "snippet,statistics,contentDetails", "id": ",".join(ids)}, token)
                for v in vr.get("items", []):
                    s = v.get("statistics", {})
                    sec = iso_duration(v.get("contentDetails", {}).get("duration"))
                    vids.append({
                        "id": v["id"],
                        "tittel": v["snippet"].get("title"),
                        "publisert": v["snippet"].get("publishedAt", "")[:10],
                        "sekunder": sec,
                        "type": "Short" if 0 < sec <= 180 else "Lang",
                        "visninger": num(s.get("viewCount")) or 0,
                        "likes": num(s.get("likeCount")) or 0,
                        "kommentarer": num(s.get("commentCount")) or 0,
                    })
        except ApiError as e:
            if e.status != 404:  # 404 = tom opplastingsliste på helt nye kanaler
                out["advarsler"].append("Videolisten kunne ikke hentes: " + e.message)
    vids.sort(key=lambda v: v["publisert"], reverse=True)
    out["videoer"] = vids

    prev = load_json(LAST_FILE) or {}
    if not full and prev.get("analytics") and prev.get("inntekter") and time.time() - prev.get("_analytics_ts", 0) < ANALYTICS_EVERY:
        out["analytics"], out["inntekter"], out["_analytics_ts"] = prev["analytics"], prev["inntekter"], prev["_analytics_ts"]
        out["advarsler"] += [w for w in prev.get("advarsler", []) if "nalytics" in w]
        save_json(LAST_FILE, out)
        append_history(out, prev)
        return out
    out["_analytics_ts"] = time.time()

    # 3) YouTube Analytics: siste 28 dager + hele levetiden.
    today = dt.date.today()
    end = today.isoformat()
    start28 = (today - dt.timedelta(days=27)).isoformat()
    born = out["kanal"]["opprettet"] or "2005-04-23"
    a = {"tilgjengelig": True}
    try:
        base = "views,likes,comments,shares,subscribersGained,subscribersLost,estimatedMinutesWatched,averageViewDuration"
        try:
            tot = analytics(token, start28, end, "engagedViews," + base)
        except ApiError as e:
            if e.status != 400:
                raise
            tot = analytics(token, start28, end, base)
        a["siste28"] = tot[0] if tot else {}
        a["daglig"] = analytics(token, start28, end, "views,likes,subscribersGained,subscribersLost", "day", "day")
        life = analytics(token, born, end, "views,likes,comments,subscribersGained,subscribersLost")
        a["levetid"] = life[0] if life else {}
        try:
            a["innholdstype"] = analytics(token, start28, end, "views,likes", "creatorContentType")
        except ApiError:
            a["innholdstype"] = []
    except ApiError as e:
        a = {"tilgjengelig": False, "feil": e.message, "grunn": e.reason}
        if e.reason in ("accessNotConfigured", "SERVICE_DISABLED") or "has not been used" in e.message:
            out["advarsler"].append("YouTube Analytics API er ikke slått på i Google Cloud-prosjektet ditt. Se steg 3 i guiden.")
        else:
            out["advarsler"].append("Analytics-tall kunne ikke hentes: " + e.message)
    out["analytics"] = a

    # 4) Inntekter. Gir 403 til kanalen er med i YouTube-partnerprogrammet (YPP).
    r = {"status": "ok"}
    try:
        tot = analytics(token, start28, end, "estimatedRevenue,estimatedAdRevenue,grossRevenue,playbackBasedCpm")
        r["siste28"] = tot[0] if tot else {}
        r["daglig"] = analytics(token, start28, end, "estimatedRevenue", "day", "day")
        life = analytics(token, born, end, "estimatedRevenue")
        r["levetid"] = life[0] if life else {}
    except ApiError as e:
        if e.status == 403:
            r = {"status": "ikke_ypp", "melding": "Inntekter vises når kanalen er godkjent i YouTube-partnerprogrammet. Til da svarer YouTube «ingen tilgang» på inntektstall."}
        else:
            r = {"status": "feil", "melding": e.message}
    out["inntekter"] = r

    save_json(LAST_FILE, out)
    append_history(out, prev)
    return out


def append_history(d, prev=None):
    """Lagrer et målepunkt når noe har endret seg, og ellers minst hvert 30. minutt."""
    ensure_dir()
    if prev and prev.get("kanal") and prev.get("hentet"):
        same = all(prev["kanal"].get(k) == d["kanal"].get(k) for k in ("abonnenter", "visninger", "videoer"))
        last = read_history()
        if same and last:
            try:
                if (dt.datetime.fromisoformat(d["hentet"]) - dt.datetime.fromisoformat(last[-1]["tidspunkt"])).total_seconds() < 1800:
                    return
            except ValueError:
                pass
    new = not os.path.exists(HIST_FILE)
    lev = d.get("analytics", {}).get("levetid") or {}
    rev = (d.get("inntekter") or {}).get("siste28") or {}
    row = [d["hentet"], d["kanal"].get("abonnenter"), d["kanal"].get("visninger"),
           d["kanal"].get("videoer"), lev.get("likes"), rev.get("estimatedRevenue")]
    with open(HIST_FILE, "a", newline="", encoding="utf-8-sig" if new else "utf-8") as f:
        w = csv.writer(f, delimiter=";")
        if new:
            w.writerow(HIST_COLS)
        w.writerow(["" if x is None else x for x in row])


def read_history():
    try:
        with open(HIST_FILE, "r", encoding="utf-8-sig") as f:
            return list(csv.DictReader(f, delimiter=";"))
    except OSError:
        return []


def refresh(full=False):
    with lock:
        if state["busy"]:
            return
        state["busy"] = True
    state["last_try"] = time.time()
    try:
        fetch_all(full)
        state["error"] = None
        log("Hentet nye tall fra YouTube.")
    except ApiError as e:
        state["error"] = {"status": e.status, "grunn": e.reason, "melding": e.message}
        log("Feil: " + str(e))
    except Exception as e:  # nettverksfeil o.l.
        state["error"] = {"status": 0, "grunn": type(e).__name__, "melding": str(e)}
        log("Feil: " + repr(e))
        traceback.print_exc()
    finally:
        state["busy"] = False


def poller():
    """Henter tall automatisk så lenge det svarte vinduet er åpent."""
    while True:
        try:
            iv = max(1, int(settings().get("interval_min", 1))) * 60
            if client() and os.path.exists(TOKEN_FILE) and not state["busy"]:
                last = state["last_try"] or 0
                if time.time() - last >= iv:
                    refresh()
        except Exception:
            traceback.print_exc()
        time.sleep(5)


# ---------------------------------------------------------------- webserver

PAGE_DONE = """<!doctype html><meta charset=utf-8><title>Innlogget</title>
<body style="font-family:system-ui;background:#14123a;color:#fff;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h1 style="color:#ffd60a">{title}</h1><p>{text}</p>
<p><a style="color:#3df5ff" href="/">Til statistikken</a></p></div>
<script>setTimeout(function(){{location.href='/'}},{wait})</script></body>"""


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
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("127.0.0.1", "localhost")

    def status(self):
        return {
            "klient": bool(client()),
            "innlogget": os.path.exists(TOKEN_FILE),
            "opptatt": state["busy"],
            "feil": state["error"],
            "data": load_json(LAST_FILE),
            "historikk": read_history(),
            "innstillinger": settings(),
            "redirect_uri": redirect_uri(),
            "datamappe": DATA,
        }

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, {"error": "host"})
        u = urllib.parse.urlparse(self.path)
        if u.path == "/":
            with open(os.path.join(HERE, "ytstats.html"), "rb") as f:
                return self.send(200, f.read(), "text/html; charset=utf-8")
        if u.path == "/api/status":
            return self.send(200, self.status())
        if u.path == "/login":
            if not client():
                return self.send(302, "", extra={"Location": "/"})
            return self.send(302, "", extra={"Location": login_url()})
        if u.path == "/oauth2callback":
            q = urllib.parse.parse_qs(u.query)
            if q.get("error"):
                return self.send(200, PAGE_DONE.format(title="Innlogging avbrutt", text="Google svarte: " + q["error"][0], wait=4000), "text/html; charset=utf-8")
            if not state["oauth_state"] or q.get("state", [""])[0] != state["oauth_state"]:
                return self.send(400, PAGE_DONE.format(title="Ugyldig innlogging", text="Prøv å logge inn på nytt.", wait=4000), "text/html; charset=utf-8")
            try:
                exchange_code(q.get("code", [""])[0])
            except ApiError as e:
                return self.send(200, PAGE_DONE.format(title="Innlogging feilet", text=str(e), wait=8000), "text/html; charset=utf-8")
            state["oauth_state"] = None
            state["error"] = None
            threading.Thread(target=refresh, args=(True,), daemon=True).start()
            return self.send(200, PAGE_DONE.format(title="Du er logget inn ⚡", text="Henter tallene dine nå ...", wait=1500), "text/html; charset=utf-8")
        if u.path == "/api/historikk.csv":
            try:
                with open(HIST_FILE, "rb") as f:
                    return self.send(200, f.read(), "text/csv; charset=utf-8",
                                     {"Content-Disposition": 'attachment; filename="youtube_historikk.csv"'})
            except OSError:
                return self.send(404, {"error": "ingen historikk ennå"})
        return self.send(404, {"error": "ikke funnet"})

    def do_POST(self):
        if not self.host_ok():
            return self.send(403, {"error": "host"})
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else b""
        if self.path == "/api/client":
            try:
                raw = json.loads(body.decode("utf-8-sig"))
                c = raw.get("installed") or raw.get("web")
                if not c or not c.get("client_id"):
                    raise ValueError
                if raw.get("web"):
                    return self.send(400, {"error": "Dette er en «Nettapplikasjon»-klient. Lag en ny OAuth-klient av typen «Skrivebordsapp» (Desktop app), se steg 5 i guiden."})
            except Exception:
                return self.send(400, {"error": "Fant ikke client_id i filen. Velg JSON-filen du lastet ned fra Google Cloud (client_secret_....json)."})
            save_json(CLIENT_FILE, raw)
            return self.send(200, {"ok": True})
        if self.path == "/api/refresh":
            threading.Thread(target=refresh, args=(True,), daemon=True).start()
            return self.send(200, {"ok": True})
        if self.path == "/api/settings":
            try:
                d = json.loads(body or b"{}")
                s = settings()
                if "interval_min" in d:
                    s["interval_min"] = max(1, min(1440, int(d["interval_min"])))
                save_json(SETTINGS_FILE, s)
                return self.send(200, s)
            except Exception:
                return self.send(400, {"error": "ugyldig"})
        if self.path == "/api/logout":
            logout()
            state["error"] = None
            return self.send(200, {"ok": True})
        if self.path == "/api/reset":
            logout()
            if os.path.exists(CLIENT_FILE):
                os.remove(CLIENT_FILE)
            return self.send(200, {"ok": True})
        return self.send(404, {"error": "ikke funnet"})


def free_port(preferred):
    for p in [preferred] + list(range(preferred + 1, preferred + 30)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return 0


def main():
    try:
        sys.stdout.reconfigure(errors="replace")
    except Exception:
        pass
    ensure_dir()
    port = free_port(int(os.environ.get("YTSTATS_PORT", PORT)))
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    state["port"] = srv.server_address[1]
    url = f"http://127.0.0.1:{state['port']}/"
    print("=" * 60)
    print(" BET YOU CAN'T - YOUTUBE-STATISTIKK")
    print(" Åpner", url)
    print(" La dette vinduet stå åpent: tallene hentes automatisk.")
    print(" Lukk vinduet for å avslutte.")
    print("=" * 60, flush=True)
    threading.Thread(target=poller, daemon=True).start()
    if not os.environ.get("YTSTATS_NO_BROWSER"):
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
