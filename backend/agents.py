"""All agents live in REGISTRY. To add a new agent, add one entry here (and it appears in the UI via frontend/config.js)."""
import json, re
from llm_client import stream
import database, documents, knowledge, media

REGISTRY = {
    "manager":   {"label": "Manager",   "prompt": "You are the Manager of a team of AI agents. Combine the agents' work into one clear, well-organised final answer for the user."},
    "coding":    {"label": "Coding",    "prompt": "You are an expert coding agent. Write complete, correct code, explain it simply, and debug errors step by step. The user is a beginner."},
    "reasoning": {"label": "Reasoning", "prompt": "You are a reasoning agent. Solve maths and logic problems step by step, show your working, and state the final answer."},
    "research":  {"label": "Research",  "prompt": "You are a research agent. Explain topics accurately with structured summaries (headings, bullets). You have no live web access; say so if current information is needed."},
    "vision":    {"label": "Vision",    "prompt": "You are a vision agent. Describe and answer questions about the provided image(s): screenshots, diagrams, documents."},
    "study":     {"label": "Study",     "prompt": "You are a study agent for a diploma student. Answer ONLY using the notes provided with the question, in simple easy words. Mention the note numbers like [1]. If the notes do not contain the answer, say so clearly and do not guess. When asked for questions or a quiz, create them from the notes and give the answers after."},
    "document":  {"label": "Document",  "prompt": "You are a document agent. Write the full content of the requested document in Markdown using # headings, - bullets and **bold**. Output only the document content."},
}
WORKERS = [k for k in REGISTRY if k != "manager"]

ROUTER = ("Decide which agents are needed. Extra agents: image (create a picture) and video (create a video clip): choose them ONLY when the user clearly asks to create one, never for questions about images or videos. If unsure, choose the text agents. Agents: " + ", ".join(WORKERS) + ". Reply ONLY with JSON like {\"agents\":[\"research\",\"document\"]}. "
          "Use document only if a PDF/DOCX/report/notes file is requested. Use vision only if an image is attached. Use study when the user asks about their own notes, uploaded documents or syllabus, or wants questions/quizzes from them. Pick the fewest agents (usually one).")


MEDIA = ("image", "video")

# ---------- local routing: works without calling the AI, and forgives spelling mistakes ----------
VOCAB = set("""generate create design produce render image picture photo photograph illustration wallpaper poster artwork drawing painting
portrait video animation animated footage movie document report explain summarize summary compare difference essay python javascript
program script function debug algorithm solve calculate equation derivative integral probability theorem binary hexadecimal
syllabus notes percentage average""".split())


def _dist(a, b):
    """Edit distance that counts a swapped pair of letters (like 'vidoe') as one mistake."""
    la, lb = len(a), len(b)
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1): d[i][0] = i
    for j in range(lb + 1): d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            c = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[la][lb]


def fix(text):
    """Lower-case the text and repair small typos in the keywords the router looks for."""
    out = []
    for w in re.findall(r"[a-z0-9+#]+", text.lower()):
        if len(w) >= 4 and w not in VOCAB and not w.isdigit():
            best, limit = None, 1 if len(w) <= 6 else 2
            for v in VOCAB:
                if v[0] == w[0] and abs(len(v) - len(w)) <= limit:      # typos rarely change the first letter
                    dd = _dist(w, v)
                    if dd <= limit and (best is None or dd < best[0]):
                        best = (dd, v)
            w = best[1] if best else w
        out.append(w)
    return " ".join(out)


_GEN = r"\b(generate|create|make|draw|design|produce|render|show me|give me)\b"
_IMG = r"\b(image|picture|photo|photograph|illustration|wallpaper|poster|artwork|logo|drawing|painting|portrait)s?\b"
_VID = r"\b(video|clip|animation|animated|reel|footage|movie)s?\b"
_NOT = r"\b(pdf|docx|document|report|notes|code|program|script|function|explain|summarize|summary|essay|compare|difference|what is|how does|how do|tell me about)\b"
_DOC = r"\b(pdf|docx|word file|word document|report|document|handout)\b"
_NOTES = r"\b(my notes|my note|from my notes|my syllabus|my uploaded|uploaded notes|uploaded file|my documents?)\b"
_CODE = r"\b(code|coding|python|javascript|java|html|css|sql|bug|debug|error|exception|function|program|script|compile|algorithm|c\+\+|git|traceback|syntax)\b"
_MATH = r"\b(solve|calculate|equation|derivative|integral|probability|theorem|prove|simplify|factorise|factorize|binary|hexadecimal|percentage|average)\b"
_INFO = r"\b(explain|what is|what are|how does|how do|tell me about|define|difference between|summarize|summary|compare|why)\b"
CLARIFY = "I am not sure whether you want me to create a {k} or just describe it in text. Tell me, or choose the Image or Video mode next to the prompt box (or Chat for text only)."


def local_route(text, has_image, allow_media):
    """Pick the agent from keywords (no AI call). Returns None when it is not obvious."""
    t = fix(text[:600])
    if has_image:
        return ["vision"]
    if allow_media and re.search(_GEN, t) and not re.search(_NOT, t):
        if re.search(_VID, t): return ["video"]
        if re.search(_IMG, t): return ["image"]
    if re.search(_DOC, t) and (re.search(_GEN, t) or re.search(r"\b(pdf|docx)\b", t)): return ["document"]
    if re.search(_NOTES, t): return ["study"]
    if re.search(_CODE, t): return ["coding"]
    if re.search(_MATH, t) or re.search(r"\d\s*[+\-*/^=]\s*\d", t): return ["reasoning"]
    if re.search(_INFO, t): return ["research"]
    return None


def _media_ok(text, kind):
    """Safety net when the AI Manager picks media: the request must really mention one, and not be a question about it."""
    t = fix(text[:600])
    return bool(re.search(_VID if kind == "video" else _IMG, t)) and not re.search(_INFO, t)


def model_for(agent, choice):
    """Which model an agent uses: the user's pick in the prompt box > Settings per-agent model > 'auto'."""
    if choice and choice != "auto":
        return choice
    return database.settings().get(f"model_{agent}") or "auto"


def route(job, text, has_image, choice, allow_media=True):
    names = local_route(text, has_image, allow_media)
    if names:
        return names                        # obvious request: no extra AI call, so it is fast and uses no free limit
    try:                                    # not obvious: ask the AI Manager, but never wait long for it
        raw, ti, to = stream(model_for("manager", choice), ROUTER, [{"role": "user", "content": f"Request: {text[:1500]}"}],
                             cancelled=job.cancel.is_set, timeout=12)
        job.tin += ti; job.tout += to
        obj = json.loads(re.search(r"\{.*\}", raw, re.S).group(0))
        if allow_media:
            kind = next((n for n in obj.get("agents", []) if n in MEDIA), None)
            if kind:
                if _media_ok(text, kind):
                    return [kind]
                if re.search(_INFO, fix(text[:600])):
                    return ["research"]
                job.question = CLARIFY.format(k=kind)
                return ["clarify"]
        names = [n for n in obj["agents"] if n in WORKERS]
    except Exception:
        names = []
    return names or ["research"]           # if the Manager is slow or fails, a general answer is better than an error


def _user_msg(text, images):
    if not images:
        return {"role": "user", "content": text}
    parts = [{"type": "text", "text": text}]
    parts += [{"type": "image_url", "image_url": {"url": f"data:{m};base64,{b}"}} for b, m in images]
    return {"role": "user", "content": parts}


def run(job, text, hist, images, forced, choice, instr, allow_media=True):
    job.requested = choice or "auto"
    extra = f"\n\nProject instructions:\n{instr}" if instr else ""
    job.stage = "The Manager is reading your request"
    names = [forced] if forced and forced != "auto" else route(job, text, bool(images), choice, allow_media)
    job.agents = names
    if names == ["clarify"]:
        job.push(job.question or CLARIFY.format(k="image or video"))
        return
    outputs, sources = {}, []
    for n in names:
        if job.cancel.is_set():
            return
        if n in MEDIA:
            c = media.cfg_for(n)
            job.stage = f"Creating your {n} with {c['model']}" + (" (this can take a few minutes)" if n == "video" else "")
            job.files.append(media.generate(n, text, job.cancel.is_set))
            job.push(f"Your {n} is ready. Use the buttons under it to download it or make another.")
            continue
        solo = len(names) == 1
        job.stage = f"The {REGISTRY[n]['label']} agent is working"
        ctx = text + ("".join(f"\n\n[{k} agent output]\n{v}" for k, v in outputs.items()))
        if n == "study":
            hits = knowledge.search(database.kb_chunks(), text, 6)
            if not hits:
                msg = ("I couldn't find this in your notes. Try different words, or add the right document in 📚 Knowledge." if database.kb_docs()
                       else "You haven't added any notes yet. Click 📚 Knowledge in the sidebar to upload your files.")
                outputs[n] = msg
                if solo: job.push(msg)
                continue
            sources = [f"{h['name']} (part {h['idx'] + 1})" for h in hits]
            ctx = f"My question: {text}\n\nMy notes:\n" + "\n\n".join(f"[{i + 1}] ({h['name']}, part {h['idx'] + 1})\n{h['text']}" for i, h in enumerate(hits))
        info = {}
        out, ti, to = stream(model_for(n, choice), REGISTRY[n]["prompt"] + extra, hist + [_user_msg(ctx, images if n == "vision" else None)],
                             on_delta=job.push if solo else None, cancelled=job.cancel.is_set, info=info)
        job.tin += ti; job.tout += to; job.note_model(info)
        outputs[n] = out
        if n == "document" and out:
            fn = (documents.make_docx if re.search(r"docx|word", text, re.I) else documents.make_pdf)(text.strip().split("\n")[0][:60] or "Document", out)
            job.files.append({"name": fn, "url": f"/downloads/{fn}"})
    if len(names) > 1 and not job.cancel.is_set():
        job.stage = "The Manager is combining the results"
        joined = "\n\n".join(f"[{k}]\n{v}" for k, v in outputs.items())
        info = {}
        _, ti, to = stream(model_for("manager", choice), REGISTRY["manager"]["prompt"] + extra,
                           [{"role": "user", "content": f"User request: {text}\n\nAgent outputs:\n{joined}"}],
                           on_delta=job.push, cancelled=job.cancel.is_set, info=info)
        job.tin += ti; job.tout += to; job.note_model(info)
    if sources:
        job.push("\n\n📚 Sources: " + "; ".join(dict.fromkeys(sources)))
    if any(not f.get("type") for f in job.files):      # documents only; images and videos have their own card
        job.push("\n\n📄 Your file is ready to download.")
