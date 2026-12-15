"""Background jobs: each request runs in its own thread, so chats keep working when you switch between them."""
import json, threading, time, uuid
import openai
import agents, database
from media import MediaError


class Job:
    def __init__(self, conv):
        self.id, self.conv = uuid.uuid4().hex[:10], conv
        self.status, self.stage, self.text = "running", "Starting", ""
        self.started, self.ended = time.time(), None
        self.tin = self.tout = 0
        self.agents, self.files, self.error = [], [], ""
        self.served, self.requested, self.question = [], "auto", ""
        self.cancel = threading.Event()
        self.lock, self.done = threading.Lock(), False

    def note_model(self, info):
        m = info.get("model")
        if m and m not in self.served:
            self.served.append(m)

    def push(self, d):
        if not self.done:
            self.text += d

    def view(self):
        end = self.ended or time.time()
        return {"id": self.id, "conv": self.conv, "status": self.status, "stage": self.stage, "text": self.text,
                "elapsed_ms": int((end - self.started) * 1000), "tokens_in": self.tin, "tokens_out": self.tout,
                "agents": self.agents, "files": self.files, "error": self.error, "served": self.served}


JOBS = {}


def friendly(e):
    """Turn technical errors into short messages a beginner can act on."""
    if isinstance(e, MediaError) or isinstance(e, RuntimeError):
        return str(e)
    msg = str(e)
    if isinstance(e, openai.APITimeoutError):
        return "The model took too long to answer. Try again, or pick another model in the options (gear) menu."
    if isinstance(e, openai.APIConnectionError):
        return "Cannot reach FreeLLMAPI. Make sure the FreeLLMAPI app is running, then press Retry."
    if isinstance(e, openai.AuthenticationError):
        return "FreeLLMAPI rejected the API key. Check FREELLM_API_KEY in your .env file."
    if isinstance(e, openai.RateLimitError):
        return "The free models are busy or a usage limit was reached (a key can pause for about 10 minutes). Wait a little, then press Retry."
    if isinstance(e, openai.NotFoundError):
        return "That model was not found. Open the options (gear) menu and choose Auto or another model."
    if isinstance(e, openai.InternalServerError) or "503" in msg:
        return "No provider could answer right now. Choose Auto in the model options, or wait a few minutes and press Retry."
    return f"{type(e).__name__}: {msg[:200]}"


def finish(job, final):
    """Save the answer and mark the job finished. It only ever runs once, so Stop can end a job instantly."""
    with job.lock:
        if job.done:
            return
        job.done = True
    job.ended = time.time()
    ms = int((job.ended - job.started) * 1000)
    body = job.text
    if final == "stopped":
        body = (body + "\n\n*(stopped by you)*") if body else "*(stopped by you)*"
    elif final == "error":
        body = (body + "\n\n⚠️ " + job.error) if body else "⚠️ " + job.error
    database.add(job.conv, "assistant", body or "(no answer)", ",".join(job.agents), json.dumps(job.files), job.tin + job.tout, ms,
                 ", ".join(job.served), job.requested)
    job.status = final          # only after saving, so the page never loads too early


def start(conv, text, hist, images, forced, choice, instr, allow_media=True):
    job = Job(conv)
    JOBS[job.id] = job
    threading.Thread(target=_work, args=(job, text, hist, images, forced, choice, instr, allow_media), daemon=True).start()
    return job


def _work(job, *a):
    try:
        agents.run(job, *a)
        final = "stopped" if job.cancel.is_set() else "done"
    except Exception as e:
        job.error = friendly(e)
        final = "stopped" if job.cancel.is_set() else "error"
    finish(job, final)


def stop(jid):
    job = JOBS.get(jid)
    if not job:
        return False
    job.cancel.set()
    finish(job, "stopped")      # finish right now; the slow model call is simply ignored when it returns
    return True


def active():
    return {j.conv: j.id for j in JOBS.values() if j.status == "running"}
