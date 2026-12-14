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

conversations = {}  # id -> liste med Gemini "contents"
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
    answer, finish, usage = [], None, {}
    try:
        emit({"type": "start", "model": model})
        r = _request(key, f"/models/{urllib.parse.quote(model)}:streamGenerateContent?alt=sse", body, stream=True, timeout=120,
                     auth=cfg.get("auth", "header"))
        with r:
            for raw in r:
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                try:
                    j = json.loads(line[5:].strip())
                except ValueError:
                    continue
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
        if not answer and finish in ("SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION"):
            with lock:
                if history and history[-1]["role"] == "user":
                    history.pop()
            emit({"type": "refusal", "message": "Gemini valgte å ikke svare på dette."})
            return
        with lock:
            history.append({"role": "model", "parts": [{"text": "".join(answer)}]})
        emit({"type": "done", "model": model, "stop_reason": finish,
              "usage": {"input": usage.get("promptTokenCount"), "output": usage.get("candidatesTokenCount")}})
    except Exception as e:
        with lock:
            if history and history[-1]["role"] == "user":
                history.pop()
        emit({"type": "error", "message": friendly(e)})
