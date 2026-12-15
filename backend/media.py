"""Image and video generation through the FreeLLMAPI gateway (same base URL and key as chat).
Images: POST /images/generations -> JSON with b64_json.   Videos: POST /videos/generations -> raw MP4 bytes.
Both also accept the other common shapes (JSON with b64_json or url, or raw bytes), so a gateway change will not break Arvix."""
import base64, binascii, json, os, re, time, uuid
import httpx
import config, database, llm_client


class MediaError(Exception):
    """A problem with a friendly message that is safe to show to the user."""


def cfg_for(kind):
    st = database.settings()
    if kind == "image":
        size = st.get("image_size") or config.IMAGE_SIZE
        if not re.fullmatch(r"\d{3,4}x\d{3,4}", size):
            size = config.IMAGE_SIZE
        return {"model": st.get("image_model") or config.IMAGE_MODEL, "size": size, "timeout": config.IMAGE_TIMEOUT,
                "max": config.IMAGE_MAX_MB * 1048576, "dir": config.IMG_DIR, "path": "images", "prefix": "img"}
    return {"model": st.get("video_model") or config.VIDEO_MODEL, "timeout": config.VIDEO_TIMEOUT,
            "max": config.VIDEO_MAX_MB * 1048576, "dir": config.VID_DIR, "path": "videos", "prefix": "vid"}


def clean_prompt(text):
    p = re.sub(r"[\x00-\x08\x0b-\x1f]", " ", text or "").strip()
    if not p:
        raise MediaError("Please describe what you want to create.")
    if len(p) > 2000:
        raise MediaError("Your prompt is too long (maximum 2000 characters). Please shorten it.")
    return p


def _safe(msg):
    """Never show the API key, and keep messages short."""
    if config.API_KEY:
        msg = msg.replace(config.API_KEY, "***")
    return re.sub(r"\s+", " ", msg)[:300]


def _http_error(code, body, model):
    detail = ""
    try:
        j = json.loads(body)
        e = j.get("error", j) if isinstance(j, dict) else {}
        detail = e.get("message", "") if isinstance(e, dict) else str(e)
    except Exception:
        detail = body[:200].decode("utf-8", "ignore") if isinstance(body, bytes) else ""
    if code in (401, 403):
        return "FreeLLMAPI rejected the API key. Check FREELLM_API_KEY in your .env file."
    if code == 404:
        return f"The model or endpoint was not found ({model}). Check the model name in Settings and in the FreeLLMAPI Models page."
    if code == 429:
        return "A rate limit was reached. Wait a few minutes and try again. " + _safe(detail)
    if code in (502, 503):
        return f"No provider could serve '{model}' right now. " + _safe(detail)
    return f"FreeLLMAPI returned error {code}. " + _safe(detail)


def _request(kind, payload, c, cancelled):
    base, headers = llm_client.gateway()
    url = f"{base}/{c['path']}/generations"
    try:
        timeout = httpx.Timeout(connect=10, read=c["timeout"], write=30, pool=10)
        with httpx.Client(timeout=timeout) as cl, cl.stream("POST", url, json=payload, headers=headers) as r:
            if r.status_code >= 400:
                raise MediaError(_http_error(r.status_code, r.read()[:2000], c["model"]))
            buf = bytearray()
            for chunk in r.iter_bytes():
                if cancelled():
                    raise MediaError("Stopped.")
                buf += chunk
                if len(buf) > c["max"]:
                    raise MediaError(f"The result was larger than {c['max'] // 1048576} MB, so it was rejected.")
            return bytes(buf), r.headers.get("content-type", "").lower()
    except MediaError:
        raise
    except httpx.ConnectError:
        raise MediaError(f"Cannot reach FreeLLMAPI at {base}. Make sure the FreeLLMAPI app is running, then try again.")
    except httpx.TimeoutException:
        raise MediaError(f"The {kind} took longer than {int(c['timeout'])} seconds, so Arvix stopped waiting. Try a simpler prompt, or raise "
                         f"{kind.upper()}_TIMEOUT in your .env file.")
    except httpx.HTTPError as e:
        raise MediaError(f"Network problem while talking to FreeLLMAPI ({type(e).__name__}).")


def _download(url, c):
    if not re.match(r"^https?://", url or ""):
        raise MediaError("The gateway returned a link I will not open.")
    try:
        with httpx.Client(timeout=httpx.Timeout(connect=10, read=c["timeout"], write=30, pool=10), follow_redirects=True) as cl:
            r = cl.get(url)
            r.raise_for_status()
            if len(r.content) > c["max"]:
                raise MediaError("The downloaded file was too large.")
            return r.content
    except httpx.HTTPError:
        raise MediaError("Could not download the file the gateway pointed to.")


def _sniff(kind, b):
    if kind == "image":
        if b[:8] == b"\x89PNG\r\n\x1a\n": return "png"
        if b[:3] == b"\xff\xd8\xff": return "jpg"
        if b[:4] == b"RIFF" and b[8:12] == b"WEBP": return "webp"
    else:
        if b[4:8] == b"ftyp": return "mp4"
        if b[:4] == b"\x1a\x45\xdf\xa3": return "webm"
    return None


def _extract(kind, data, ctype, c):
    """Turn the gateway response into (file bytes, model name reported by the gateway)."""
    model = None
    if data[:1] in (b"{", b"[") or "json" in ctype:
        try:
            obj = json.loads(data)
            item = (obj.get("data") or [None])[0] if isinstance(obj, dict) else None
            model = obj.get("model") if isinstance(obj, dict) else None
            if not isinstance(item, dict):
                raise ValueError
        except ValueError:
            raise MediaError(f"The gateway answered, but the response contained no {kind} data.")
        b64 = item.get("b64_json") or item.get("b64")
        if b64:
            try:
                data = base64.b64decode(re.sub(r"^data:[^,]*,", "", b64), validate=False)
            except (binascii.Error, ValueError):
                raise MediaError(f"The {kind} data could not be decoded.")
        elif item.get("url"):
            data = _download(item["url"], c)
        else:
            raise MediaError(f"The gateway answered, but the response contained no {kind} data.")
    return data, (model if isinstance(model, str) else None)


def generate(kind, text, cancelled=lambda: False):
    """kind is 'image' or 'video'. Returns a dict describing the saved file."""
    prompt, c = clean_prompt(text), cfg_for(kind)
    payload = {"model": c["model"], "prompt": prompt}
    if kind == "image":
        payload["size"] = c["size"]
    raw, ctype = _request(kind, payload, c, cancelled)
    data, model = _extract(kind, raw, ctype, c)
    ext = _sniff(kind, data)
    if not ext:
        raise MediaError(f"The file I received is not a valid {kind}. The gateway may have returned an error message instead.")
    name = f"{c['prefix']}_{time.strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}.{ext}"   # unique, never user-controlled
    try:
        os.makedirs(c["dir"], exist_ok=True)
        path = os.path.join(c["dir"], name)
        with open(path + ".part", "wb") as f:
            f.write(data)
        os.replace(path + ".part", path)
    except OSError as e:
        raise MediaError("The file was created but could not be saved on your computer: " + _safe(e.strerror or "disk error"))
    return {"name": name, "url": f"/downloads/{c['path']}/{name}", "type": kind, "model": model or c["model"], "prompt": prompt[:300]}
