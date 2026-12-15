import openai
from openai import OpenAI
from config import BASE_URL, API_KEY

_client = None


def get_client():
    global _client
    if not BASE_URL or not API_KEY:
        raise RuntimeError("Set FREELLM_BASE_URL and FREELLM_API_KEY in your .env file, then restart.")
    if _client is None:   # max_retries=0: fail fast instead of silently retrying for minutes (the gateway already has its own fallback chain)
        _client = OpenAI(base_url=BASE_URL, api_key=API_KEY, max_retries=0, timeout=180)
    return _client


def list_models():
    return sorted(m.id for m in get_client().models.list().data)


def _est(msgs):
    return sum(len(str(m.get("content", ""))) for m in msgs) // 4


def stream(model, system, messages, on_delta=None, cancelled=lambda: False, info=None, timeout=None):
    """Stream a reply. Returns (text, tokens_in, tokens_out). timeout (seconds) makes quick helper calls fail fast."""
    msgs = [{"role": "system", "content": system}] + messages
    c = get_client()
    if timeout:
        c = c.with_options(timeout=timeout)
    try:
        s = c.chat.completions.create(model=model, messages=msgs, stream=True, stream_options={"include_usage": True})
    except openai.BadRequestError:       # some gateways do not know stream_options: retry once without it
        s = c.chat.completions.create(model=model, messages=msgs, stream=True)
    text, usage = "", None
    for ch in s:
        if info is not None and getattr(ch, "model", None):
            info["model"] = ch.model      # the model the gateway says it really used
        if cancelled():
            try: s.close()
            except Exception: pass
            break
        if getattr(ch, "usage", None):
            usage = ch.usage
        if ch.choices and ch.choices[0].delta and ch.choices[0].delta.content:
            d = ch.choices[0].delta.content
            text += d
            if on_delta: on_delta(d)
    tin = usage.prompt_tokens if usage else _est(msgs)
    tout = usage.completion_tokens if usage else len(text) // 4
    return text, tin, tout


def gateway():
    """(base_url, auth headers) for raw HTTP calls such as image and video generation."""
    if not BASE_URL or not API_KEY:
        raise RuntimeError("Set FREELLM_BASE_URL and FREELLM_API_KEY in your .env file, then restart.")
    return BASE_URL.rstrip("/"), {"Authorization": f"Bearer {API_KEY}"}
