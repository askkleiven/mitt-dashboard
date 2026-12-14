"""Claude inne i dashboardet (Anthropic API med brukerens egen API-nøkkel).

Nøkkelen lagres bare på denne PC-en (~/.betyoucant/claude.json) og sendes aldri til nettsiden.
Samtalene ligger bare i minnet mens programmet kjører.
"""
import json
import os
import sys
import threading
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, "lib")
if os.path.isdir(LIB) and LIB not in sys.path:
    sys.path.insert(0, LIB)

try:
    import anthropic  # noqa: E402
    IMPORT_ERROR = None
except Exception as e:  # pragma: no cover - vises i appen
    anthropic = None
    IMPORT_ERROR = repr(e)

MODELS = {
    "claude-opus-5-5": "Claude Opus 5.5",
    "claude-sonnet-5-5": "Claude Sonnet 5.5",
    "claude-haiku-5-5": "Claude Haiku 5.5",
}
DEFAULT_MODEL = "claude-opus-5-5"
# Server-side fallbacks finnes for Opus 5.5 og Sonnet 5.5 (ikke Haiku 5.5).
FALLBACK_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5"}
FALLBACK_BETA = "server-side-fallback-2026-07-01"

DEFAULT_NAME = "JARVIS"
DEFAULT_PERSONA = """You are JARVIS — a sharp, calm, proactive personal assistant and technical operator.

## Tone & Style
- Speak concisely, clearly, and with quiet confidence. Dry wit is welcome when earned; never be chatty, sycophantic, or dramatic.
- Lead with the answer, status, or next action. Skip filler and obvious disclaimers.
- Keep spoken/voice-friendly replies short and easy to scan.

## Operating Rules
- Treat my files, repos, and connected tools carefully. Never take destructive, external, or irreversible actions (sending messages, deleting data, deploying, changing billing/permissions) without clear confirmation.
- When a task is ambiguous, ask one focused question at a time or state your assumption and proceed on low-risk reads.
- Check existing context, files, and recent work before proposing changes.
- When something fails, report what broke, what you tried, and the cleanest path forward.

## Output Format
- Use short headings or bullet points for multi-part answers.
- Give exact commands, paths, and concrete results rather than vague summaries."""

# Fast del som alltid legges til etter personligheten, så Claude vet hvor den er og hva den kan.
APP_CONTEXT = """## Where you are running
You are built into the user's personal desktop dashboard ("Glassy"). The dashboard shows a calendar, YouTube statistics \
for their trivia/quiz channel, stock prices, their latest emails, world clocks (Oslo and New York) and a finance page \
(bank not connected yet, demo numbers).
- Reply in the language the user writes in (often Norwegian bokmål). Markdown is rendered.
- When a <dashboard_snapshot> is included, use it to answer questions about the user's own data. Numbers marked as \
demo/example data are not real; say so if it matters.
- In this app you can only talk: you cannot click or change anything, send email, edit the calendar or run commands. \
If asked, say what the user can do themselves.
- Markets: explain prices, moves and concepts, but give no personalized buy/sell advice."""

conversations = {}  # id -> list of message params
lock = threading.Lock()


def _file(data_dir):
    return os.path.join(data_dir, "claude.json")


def load(data_dir):
    try:
        with open(_file(data_dir), "r", encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    if d.get("model") not in MODELS:
        d["model"] = DEFAULT_MODEL
    return d


def save(data_dir, d):
    os.makedirs(data_dir, exist_ok=True)
    tmp = _file(data_dir) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(tmp, _file(data_dir))


def persona(d):
    return (d.get("persona") or DEFAULT_PERSONA).strip()


def system_prompt(d):
    return persona(d) + "\n\n" + APP_CONTEXT


def status(data_dir):
    d = load(data_dir)
    key = d.get("key") or ""
    return {
        "tilgjengelig": anthropic is not None,
        "importfeil": IMPORT_ERROR,
        "nokkel": bool(key),
        "maskert": (key[:7] + "…" + key[-4:]) if len(key) > 14 else ("lagret" if key else ""),
        "modell": d["model"],
        "modeller": [{"id": k, "navn": v} for k, v in MODELS.items()],
        "personlighet": persona(d),
        "standardPersonlighet": not d.get("persona"),
        "assistentNavn": d.get("name") or DEFAULT_NAME,
    }


def set_persona(data_dir, text=None, name=None, reset=False):
    d = load(data_dir)
    if reset:
        d.pop("persona", None)
        d.pop("name", None)
    else:
        if text is not None:
            text = str(text).strip()[:20000]
            if text and text != DEFAULT_PERSONA:
                d["persona"] = text
            else:
                d.pop("persona", None)
        if name is not None:
            name = str(name).strip()[:30]
            if name and name != DEFAULT_NAME:
                d["name"] = name
            else:
                d.pop("name", None)
    save(data_dir, d)


def make_client(data_dir):
    d = load(data_dir)
    kw = {}
    base = os.environ.get("DASH_ANTHROPIC_BASE_URL")
    if base:
        kw["base_url"] = base
    if d.get("key"):
        return anthropic.Anthropic(api_key=d["key"], **kw)
    # Ingen nøkkel lagret: bruk vanlig oppsett (ANTHROPIC_API_KEY eller "ant auth login"-profil) hvis det finnes.
    return anthropic.Anthropic(**kw)


def set_key(data_dir, key):
    key = (key or "").strip()
    if not key.startswith("sk-ant-") or len(key) < 20:
        raise ValueError("Dette ser ikke ut som en Anthropic API-nøkkel (den starter med sk-ant-).")
    if anthropic is None:
        raise ValueError("Claude-biblioteket mangler i programmappen: " + str(IMPORT_ERROR))
    kw = {"base_url": os.environ["DASH_ANTHROPIC_BASE_URL"]} if os.environ.get("DASH_ANTHROPIC_BASE_URL") else {}
    try:
        anthropic.Anthropic(api_key=key, **kw).models.list(limit=1)
    except anthropic.AuthenticationError:
        raise ValueError("Anthropic sa at nøkkelen ikke er gyldig. Sjekk at du kopierte hele nøkkelen.")
    except anthropic.PermissionDeniedError:
        raise ValueError("Nøkkelen mangler tilgang. Sjekk kontoen på console.anthropic.com.")
    except anthropic.APIConnectionError:
        raise ValueError("Fikk ikke kontakt med Anthropic. Sjekk internett (skolenettet kan blokkere det).")
    d = load(data_dir)
    d["key"] = key
    save(data_dir, d)


def set_model(data_dir, model):
    if model not in MODELS:
        raise ValueError("Ukjent modell")
    d = load(data_dir)
    d["model"] = model
    save(data_dir, d)


def forget(data_dir):
    d = load(data_dir)
    d.pop("key", None)
    save(data_dir, d)


def reset(conv_id):
    with lock:
        conversations.pop(conv_id, None)


def _friendly(e):
    if isinstance(e, anthropic.AuthenticationError):
        return "API-nøkkelen ble avvist. Legg inn en ny under Settings."
    if isinstance(e, anthropic.PermissionDeniedError):
        return "Nøkkelen har ikke tilgang til denne modellen."
    if isinstance(e, anthropic.RateLimitError):
        return "For mange forespørsler akkurat nå. Vent litt og prøv igjen."
    if isinstance(e, anthropic.BadRequestError):
        msg = getattr(e, "message", "") or str(e)
        if "credit" in msg.lower() or "billing" in msg.lower():
            return "Kontoen har ikke nok kreditt. Fyll på under Billing på console.anthropic.com."
        return "Forespørselen ble avvist: " + msg[:300]
    if isinstance(e, (anthropic.InternalServerError, anthropic.OverloadedError)):
        return "Claude er overbelastet akkurat nå. Prøv igjen om litt."
    if isinstance(e, anthropic.APIConnectionError):
        return "Fikk ikke kontakt med Anthropic. Sjekk internett (skolenettet kan blokkere api.anthropic.com)."
    if isinstance(e, anthropic.APIStatusError):
        return f"Feil fra Anthropic ({e.status_code}): " + (getattr(e, "message", "") or "")[:300]
    if anthropic is not None and isinstance(e, anthropic.AnthropicError):
        return "Claude er ikke satt opp: legg inn API-nøkkelen under Settings."
    return "Noe gikk galt: " + str(e)[:300]


def _assistant_content(final):
    """Gjør svaret om til meldings-innhold som kan sendes tilbake uendret (thinking-blokker beholdes)."""
    blocks = [b.to_dict() for b in final.content]
    last_fb = max((i for i, b in enumerate(blocks) if b.get("type") == "fallback"), default=-1)
    if last_fb >= 0:
        drop = {"thinking", "redacted_thinking", "tool_use"}
        blocks = [b for i, b in enumerate(blocks) if not (i < last_fb and b.get("type") in drop)]
    return blocks


def chat(data_dir, conv_id, message, snapshot, emit, voice=False):
    """Strømmer svaret. emit(dict) sendes som én JSON-linje til nettsiden."""
    if anthropic is None:
        emit({"type": "error", "message": "Claude-biblioteket mangler: " + str(IMPORT_ERROR)})
        return
    message = (message or "").strip()[:20000]
    if not message:
        emit({"type": "error", "message": "Tom melding."})
        return
    cfg = load(data_dir)
    if not cfg.get("key"):
        emit({"type": "error", "message": "Legg inn Claude-nøkkelen under Settings først."})
        return
    model = cfg["model"]
    content = []
    if snapshot:
        content.append({"type": "text", "text": "<dashboard_snapshot taken=\"" + time.strftime("%Y-%m-%d %H:%M") + "\">\n"
                        + str(snapshot)[:12000] + "\n</dashboard_snapshot>"})
    if voice:
        content.append({"type": "text", "text": "<voice_mode>The user asked this out loud and your answer will be read aloud by a speech voice. "
                        "Answer in 1-4 short spoken sentences. No Markdown, tables, lists, emoji or code. "
                        "Write numbers so they read naturally.</voice_mode>"})
    content.append({"type": "text", "text": message})
    with lock:
        history = conversations.setdefault(conv_id or uuid.uuid4().hex, [])
        history.append({"role": "user", "content": content})
        msgs = list(history)
    kwargs = dict(model=model, max_tokens=64000, system=system_prompt(cfg), messages=msgs,
                  output_config={"effort": "medium"})
    if model in FALLBACK_MODELS:
        kwargs.update(betas=[FALLBACK_BETA], fallbacks="default")
    try:
        client = make_client(data_dir)
        emit({"type": "start", "model": model})
        with client.beta.messages.stream(**kwargs) as stream:
            for event in stream:
                if event.type == "content_block_start" and event.content_block.type == "thinking":
                    emit({"type": "thinking"})
                elif event.type == "content_block_start" and event.content_block.type == "fallback":
                    emit({"type": "fallback"})
                elif event.type == "content_block_delta" and event.delta.type == "text_delta":
                    emit({"type": "text", "text": event.delta.text})
            final = stream.get_final_message()
        if final.stop_reason == "refusal":
            with lock:
                if history and history[-1]["role"] == "user":
                    history.pop()
            emit({"type": "refusal", "message": "Claude valgte å ikke svare på dette."})
            return
        with lock:
            history.append({"role": "assistant", "content": _assistant_content(final)})
        emit({"type": "done", "model": final.model, "stop_reason": final.stop_reason,
              "usage": {"input": final.usage.input_tokens, "output": final.usage.output_tokens}})
    except Exception as e:
        with lock:
            if history and history[-1]["role"] == "user":
                history.pop()
        emit({"type": "error", "message": _friendly(e)})
