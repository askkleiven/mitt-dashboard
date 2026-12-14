"""Google Gemini som "hjerne" for JARVIS. Bare standardbiblioteket (urllib), ingen ekstra pakker.

Nøkkelen lagres bare på denne PC-en (gemini.json i datamappen) og sendes aldri til nettsiden.
Samme personlighet (JARVIS-teksten) og app-kontekst som Claude brukes.
"""
import json
import os
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

import claude_chat

API = os.environ.get("DASH_GEMINI_API", "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
# Foretrukket rekkefølge når vi velger modell automatisk (første som finnes på nøkkelen vinner).
PREFERRED = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash", "gemini-3.5-flash-lite",
             "gemini-3.1-flash-lite", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"]
FALLBACK_MODEL = "gemini-3.8-flash"

STREAM_TIMEOUT = int(os.environ.get("DASH_GEMINI_STREAM_TIMEOUT", "35"))   # sekunder uten data før vi gir opp strømmen
PLAIN_TIMEOUT = 60
conversations = {}  # id -> liste med Gemini "contents"


def log(data_dir, text):
    """Skriver til det svarte vinduet og til jarvis.log (for feilsøking). Aldri nøkler eller meldingstekst."""
    line = time.strftime("%H:%M:%S") + " JARVIS/Gemini: " + str(text)[:400]
    try:
        print(line, flush=True)
    except Exception:
        pass
    try:
        with open(os.path.join(data_dir, "jarvis.log"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d ") + line + "\n")
    except OSError:
        pass


def _is_timeout_or_net(e):
    import socket
    return isinstance(e, (socket.timeout, TimeoutError, ConnectionError, urllib.error.URLError)) or "timed out" in str(e).lower()
lock = threading.Lock()


def _file(data_dir):
    return os.path.join(data_dir, "gemini.json")


def load(data_dir):
    try:
        with open(_file(data_dir), "r", encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    d.setdefault("models", [])
    return d


def save(data_dir, d):
    os.makedirs(data_dir, exist_ok=True)
    tmp = _file(data_dir) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(tmp, _file(data_dir))


def _ctx():
    try:
        import truststore  # bruker Windows sitt sertifikatlager hvis tilgjengelig (skole-/firmanett)
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except Exception:
        return ssl.create_default_context()


class GeminiError(Exception):
    def __init__(self, code, status, message):
        super().__init__(message)
        self.code, self.status, self.message = code, status, message


def _request(key, path, body=None, stream=False, timeout=60, auth="header"):
    url = API + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"}
    if auth == "bearer":
        headers["Authorization"] = "Bearer " + key
    else:
        headers["x-goog-api-key"] = key
    req = urllib.request.Request(url, data=data, method="POST" if data else "GET", headers=headers)
    try:
        r = urllib.request.urlopen(req, timeout=timeout, context=_ctx())
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            err = json.loads(raw).get("error", {})
        except ValueError:
            err = {}
        if isinstance(err, list):
            err = err[0].get("error", {}) if err else {}
        raise GeminiError(e.code, err.get("status", ""), err.get("message", raw[:300]))
    return r if stream else json.loads(r.read().decode("utf-8"))


def friendly(e):
    if isinstance(e, GeminiError):
        m, s, c = (e.message or ""), (e.status or ""), e.code
        low = m.lower()
        if "api key" in low and ("not valid" in low or "invalid" in low) or "API_KEY_INVALID" in m:
            return "Gemini-nøkkelen ble avvist. Sjekk at du limte inn hele nøkkelen fra aistudio.google.com."
        if "location is not supported" in low or s == "FAILED_PRECONDITION":
            return ("Google sier at gratisversjonen ikke er tilgjengelig der du er. Du må koble en betalingskonto til "
                    "prosjektet i Google AI Studio (Billing) for å bruke Gemini herfra.")
        if s == "EMPTY":
            return "Gemini sendte et tomt svar. Prøv igjen, eller velg en annen Gemini-modell under Settings."
        if c == 401 or s == "UNAUTHENTICATED":
            return "Gemini-nøkkelen ble avvist. Sjekk at du limte inn hele nøkkelen fra aistudio.google.com."
        if c == 429 or s == "RESOURCE_EXHAUSTED":
            return "Gemini-grensen er brukt opp for nå (gratiskvoten har tak per minutt og per dag). Vent litt og prøv igjen."
        if c == 404 or s == "NOT_FOUND":
            return "Den valgte Gemini-modellen finnes ikke på nøkkelen din. Velg en annen modell under Settings."
        if c == 403 or s == "PERMISSION_DENIED":
            return "Nøkkelen har ikke tilgang til Gemini API. Lag en ny nøkkel i Google AI Studio."
        if c >= 500:
            return "Gemini er overbelastet akkurat nå. Prøv igjen om litt."
        return f"Feil fra Gemini ({c}): {m[:300]}"
    if _is_timeout_or_net(e) and "timed out" in str(e).lower():
        return ("Gemini svarte ikke i tide. Sjekk internett og prøv igjen. På skolenettet kan Google AI være "
                "blokkert eller tregt: prøv hjemme eller via mobilen (hotspot).")
    if isinstance(e, urllib.error.URLError) or isinstance(e, OSError):
        return "Fikk ikke kontakt med Google. Sjekk internett (skolenettet kan blokkere generativelanguage.googleapis.com)."
    return "Noe gikk galt: " + str(e)[:300]


def list_models(key, auth="header"):
    out = []
    j = _request(key, "/models?pageSize=200", timeout=20, auth=auth)
    for m in j.get("models", []):
        name = m.get("name", "").split("/")[-1]
        if "generateContent" not in (m.get("supportedGenerationMethods") or []):
            continue
        if not name.startswith("gemini") or any(x in name for x in ("tts", "image", "embedding", "live", "transcribe", "audio", "banana", "omni")):
            continue
        out.append({"id": name, "navn": m.get("displayName") or name})
    return out


def pick_default(models):
    ids = [m["id"] for m in models]
    for p in PREFERRED:
        if p in ids:
            return p
    flash = [i for i in ids if "flash" in i and "preview" not in i and "exp" not in i]
    return (flash or ids or [FALLBACK_MODEL])[0]


def status(data_dir):
    d = load(data_dir)
    key = d.get("key") or ""
    models = d.get("models") or []
    return {
        "nokkel": bool(key),
        "maskert": (key[:6] + "…" + key[-4:]) if len(key) > 14 else ("lagret" if key else ""),
        "modell": d.get("model") or (pick_default(models) if models else FALLBACK_MODEL),
        "modeller": models,
    }


def set_key(data_dir, key):
    key = (key or "").strip()
    if not key:
        raise ValueError("Lim inn nøkkelen fra Google AI Studio.")
    if key.startswith("sk-ant-"):
        raise ValueError("Dette er en Claude-nøkkel. Lim den inn under Claude i stedet.")
    if len(key) < 20 or any(ch.isspace() for ch in key):
        raise ValueError("Det ser ikke ut som en hel nøkkel. Kopier den på nytt fra aistudio.google.com/apikey.")
    # Nøkler finnes i flere formater («AIza…» og nyere «AQ.…»). Vi prøver vanlig API-nøkkel-header først,
    # og deretter Bearer, og husker det som virker.
    models, auth, err = None, "header", None
    for mode in ("header", "bearer"):
        try:
            models, auth = list_models(key, mode), mode
            break
        except GeminiError as e:
            err = e
            if e.code not in (400, 401, 403):
                break
        except Exception as e:
            err = e
            break
    if models is None:
        raise ValueError(friendly(err))
    d = load(data_dir)
    d.update(key=key, models=models, auth=auth)
    if d.get("model") not in [m["id"] for m in models]:
        d["model"] = pick_default(models)
    save(data_dir, d)


def set_model(data_dir, model):
    d = load(data_dir)
    if d.get("models") and model not in [m["id"] for m in d["models"]]:
        raise ValueError("Ukjent modell.")
    d["model"] = model
    save(data_dir, d)


def forget(data_dir):
    d = load(data_dir)
    for k in ("key", "models", "model", "auth"):
        d.pop(k, None)
    save(data_dir, d)


def reset(conv_id):
    with lock:
        conversations.pop(conv_id, None)


def chat(data_dir, conv_id, message, snapshot, emit, voice=False):
    """Strømmer svaret som de samme hendelsene som claude_chat.chat (start/text/done/error)."""
    message = (message or "").strip()[:20000]
    if not message:
        emit({"type": "error", "message": "Tom melding."})
        return
    cfg = load(data_dir)
    key = cfg.get("key")
    if not key:
        emit({"type": "error", "message": "Legg inn en Gemini-nøkkel under Settings først."})
        return
    model = status(data_dir)["modell"]
    parts = []
    if snapshot:
        parts.append({"text": "<dashboard_snapshot taken=\"" + time.strftime("%Y-%m-%d %H:%M") + "\">\n"
                      + str(snapshot)[:12000] + "\n</dashboard_snapshot>"})
    if voice:
        parts.append({"text": "<voice_mode>The user asked this out loud and your answer will be read aloud by a speech voice. "
                      "Answer in 1-4 short spoken sentences. No Markdown, tables, lists, emoji or code. "
                      "Write numbers so they read naturally.</voice_mode>"})
    parts.append({"text": message})
    with lock:
        history = conversations.setdefault(conv_id or uuid.uuid4().hex, [])
        history.append({"role": "user", "parts": parts})
        contents = list(history)
    body = {
        "systemInstruction": {"parts": [{"text": claude_chat.system_prompt(claude_chat.load(data_dir))}]},
        "contents": contents,
        "generationConfig": {"maxOutputTokens": 8192},
    }
    auth = cfg.get("auth", "header")
    if model.startswith(("gemini-3", "gemini-4")):
        body["generationConfig"]["thinkingConfig"] = {"thinkingLevel": "low"}  # raskere svar til en assistent
    answer, finish, usage = [], None, {}
    t0 = time.time()

    def handle(j):
        nonlocal finish, usage
        if j.get("error"):
            err = j["error"]
            raise GeminiError(err.get("code", 500), err.get("status", ""), err.get("message", ""))
        for c in j.get("candidates") or []:
            for p in (c.get("content") or {}).get("parts") or []:
                if p.get("thought"):
                    emit({"type": "thinking"})
                elif p.get("text"):
                    answer.append(p["text"])
                    emit({"type": "text", "text": p["text"]})
            finish = c.get("finishReason") or finish
        usage = j.get("usageMetadata") or usage
        if (j.get("promptFeedback") or {}).get("blockReason"):
            finish = "SAFETY"

    def stream_once():
        r = _request(key, f"/models/{urllib.parse.quote(model)}:streamGenerateContent?alt=sse", body, stream=True,
                     timeout=STREAM_TIMEOUT, auth=auth)
        with r:
            for raw in r:
                line = raw.decode("utf-8", "replace").strip()
                if line.startswith("data:"):
                    try:
                        j = json.loads(line[5:].strip())
                    except ValueError:
                        continue
                    handle(j)

    def plain_once():
        handle(_request(key, f"/models/{urllib.parse.quote(model)}:generateContent", body, timeout=PLAIN_TIMEOUT, auth=auth))

    try:
        emit({"type": "start", "model": model})
        try:
            stream_once()
        except GeminiError as e:
            if e.code == 400 and "think" in (e.message or "").lower() and "thinkingConfig" in body["generationConfig"]:
                body["generationConfig"].pop("thinkingConfig")  # modellen støtter ikke thinkingLevel: prøv uten
                stream_once()
            else:
                raise
        except Exception as e:
            if answer or not _is_timeout_or_net(e):
                raise
            log(data_dir, f"strøm feilet ({type(e).__name__}: {e}) - prøver vanlig forespørsel")
            emit({"type": "thinking"})
            plain_once()
        if not answer and finish in ("SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION"):
            with lock:
                if history and history[-1]["role"] == "user":
                    history.pop()
            emit({"type": "refusal", "message": "Gemini valgte å ikke svare på dette."})
            return
        if not answer:
            raise GeminiError(0, "EMPTY", f"Tomt svar (finishReason={finish})")
        with lock:
            history.append({"role": "model", "parts": [{"text": "".join(answer)}]})
        log(data_dir, f"OK {model} {time.time() - t0:.1f}s")
        emit({"type": "done", "model": model, "stop_reason": finish,
              "usage": {"input": usage.get("promptTokenCount"), "output": usage.get("candidatesTokenCount")}})
    except Exception as e:
        with lock:
            if history and history[-1]["role"] == "user":
                history.pop()
        log(data_dir, f"FEIL {model} etter {time.time() - t0:.1f}s: {type(e).__name__}: {e}")
        emit({"type": "error", "message": friendly(e)})


def test(data_dir):
    """Rask test av nøkkel + modell + nett. Returnerer {ok, ms, melding}."""
    cfg = load(data_dir)
    if not cfg.get("key"):
        return {"ok": False, "melding": "Ingen Gemini-nøkkel lagret."}
    model = status(data_dir)["modell"]
    body = {"contents": [{"role": "user", "parts": [{"text": "Reply with the single word OK."}]}],
            "generationConfig": {"maxOutputTokens": 50}}
    t0 = time.time()
    try:
        j = _request(cfg["key"], f"/models/{urllib.parse.quote(model)}:generateContent", body, timeout=PLAIN_TIMEOUT,
                     auth=cfg.get("auth", "header"))
        ms = int((time.time() - t0) * 1000)
        log(data_dir, f"test OK {model} {ms} ms")
        return {"ok": True, "ms": ms, "melding": f"{model} svarte på {ms / 1000:.1f} s ✓"}
    except Exception as e:
        log(data_dir, f"test FEIL {model}: {type(e).__name__}: {e}")
        return {"ok": False, "melding": friendly(e)}
