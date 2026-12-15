import base64, html, io, json, os
from typing import List, Optional
from fastapi import FastAPI, Form, File, UploadFile, Body
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
import database, jobs, knowledge, llm_client
from config import GEN_DIR, ROOT

app = FastAPI(title="Arvix")
database.init()
os.makedirs(GEN_DIR, exist_ok=True)


async def read_files(files):
    images, extra, names = [], "", []
    for f in files or []:
        if not f.filename:
            continue
        data, name = await f.read(), f.filename
        names.append(name)
        if (f.content_type or "").startswith("image/"):
            images.append((base64.b64encode(data).decode(), f.content_type))
            continue
        try:
            if name.lower().endswith(".pdf"):
                from pypdf import PdfReader
                body = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages)
            elif name.lower().endswith(".docx"):
                from docx import Document
                body = "\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)
            else:
                body = data.decode("utf-8")
        except Exception:
            body = "(could not read this file)"
        extra += f"\n\n[Attached file: {name}]\n{body[:20000]}"
    return images, extra, names


def llm_history(conv):
    return [{"role": m["role"], "content": m["content"]} for m in database.history(conv)[-12:] if not m["content"].startswith("⚠️")]


def launch(conv, text, hist, images, agent, model, mode="auto"):
    proj = database.conv_project(conv)
    forced, allow_media = (mode, True) if mode in ("image", "video") else (agent, mode != "chat")
    return jobs.start(conv, text, hist, images, forced, model, proj["instructions"] if proj else "", allow_media)


@app.post("/api/send")
async def send(conv: str = Form(...), message: str = Form(...), agent: str = Form("auto"), model: str = Form("auto"), mode: str = Form("auto"),
               files: Optional[List[UploadFile]] = File(None)):
    images, extra, names = await read_files(files)
    hist = llm_history(conv)
    shown = message + ("\n\n📎 " + ", ".join(names) if names else "")
    database.add(conv, "user", shown)
    return {"job": launch(conv, message + extra, hist, images, agent, model, mode).id}


@app.post("/api/retry")
def retry(conv: str = Body(...), agent: str = Body("auto"), model: str = Body("auto"), mode: str = Body("auto")):
    database.pop_last_assistant(conv)
    h = database.history(conv)
    if not h or h[-1]["role"] != "user":
        return JSONResponse({"error": "Nothing to retry"}, 400)
    text = h[-1]["content"].split("\n\n📎")[0]
    return {"job": launch(conv, text, llm_history(conv)[:-1], [], agent, model, mode).id}


@app.get("/api/jobs/{jid}")
def job(jid: str):
    j = jobs.JOBS.get(jid)
    return j.view() if j else JSONResponse({"error": "unknown job"}, 404)


@app.post("/api/jobs/{jid}/stop")
def stop(jid: str):
    jobs.stop(jid)
    return {"ok": True}


@app.get("/api/active")
def active():
    return jobs.active()


@app.get("/api/models")
def models():
    try:
        return {"models": llm_client.list_models()}
    except Exception as e:
        return {"models": [], "error": f"{type(e).__name__}: {e}"}


@app.get("/api/history/{conv}")
def history(conv: str):
    return database.history(conv)


@app.get("/api/conversations")
def conversations():
    return database.conversations()


@app.patch("/api/conversations/{conv}")
def patch_conv(conv: str, body: dict = Body(...)):
    database.update_conv(conv, body.get("title"), body["project_id"] if "project_id" in body else "__keep__")
    return {"ok": True}


@app.delete("/api/conversations/{conv}")
def del_conv(conv: str):
    database.delete_conv(conv)
    return {"ok": True}


@app.get("/api/projects")
def projects():
    return database.projects()


@app.post("/api/projects")
def new_project(body: dict = Body(...)):
    return {"id": database.add_project(body["name"], body.get("instructions", ""))}


@app.patch("/api/projects/{pid}")
def edit_project(pid: int, body: dict = Body(...)):
    database.update_project(pid, body["name"], body.get("instructions", ""))
    return {"ok": True}


@app.delete("/api/projects/{pid}")
def del_project(pid: int):
    database.delete_project(pid)
    return {"ok": True}


@app.get("/api/settings")
def get_settings():
    return database.settings()


@app.put("/api/settings")
def put_settings(body: dict = Body(...)):
    database.set_settings(body)
    return {"ok": True}


def ingest(name, data, doc_id=None):
    try:
        text = knowledge.extract(name, data)
    except Exception as e:
        return {"name": name, "error": f"Could not read file ({type(e).__name__})"}
    if len(text.strip()) < 20:
        return {"name": name, "error": "No readable text found (scanned PDF? use a text-based file)"}
    _, replaced = database.kb_put(name, len(text), knowledge.chunk(text), doc_id)
    return {"name": name, "updated": replaced}


@app.get("/api/knowledge")
def kb_list():
    return database.kb_docs()


@app.post("/api/knowledge")
async def kb_add(files: List[UploadFile] = File(...)):
    return [ingest(f.filename, await f.read()) for f in files if f.filename]


@app.post("/api/knowledge/{did}/replace")
async def kb_replace(did: int, file: UploadFile = File(...)):
    return ingest(next((d["name"] for d in database.kb_docs() if d["id"] == did), file.filename), await file.read(), did)


@app.patch("/api/knowledge/{did}")
def kb_patch(did: int, body: dict = Body(...)):
    database.kb_enable(did, bool(body.get("enabled")))
    return {"ok": True}


@app.delete("/api/knowledge/{did}")
def kb_del(did: int):
    database.kb_delete(did)
    return {"ok": True}


@app.get("/api/media")
def media_list():
    return database.media_items()


@app.get("/api/agents")
def agents_info():
    working = sorted({a for j in jobs.JOBS.values() if j.status == "running" for a in j.agents})
    return {"stats": database.agent_stats(), "working": working}


@app.get("/api/lab/{kind}")
def lab(kind: str):
    return database.lab_items(kind)


@app.get("/api/usage")
def usage():
    return database.usage()


@app.get("/api/share/{conv}")
def share(conv: str):
    rows = "".join(f"<div class='m {m['role']}'><b>{'You' if m['role']=='user' else 'Arvix'}</b><pre>{html.escape(m['content'])}</pre></div>"
                   for m in database.history(conv))
    page = ("<!doctype html><meta charset=utf-8><title>Arvix chat</title><style>body{background:#0b0e17;color:#e8e4d8;font-family:sans-serif;max-width:800px;margin:30px auto;padding:0 16px}"
            ".m{border:1px solid #3a3320;border-radius:10px;padding:12px;margin:12px 0}.user{border-color:#d9a441}pre{white-space:pre-wrap;font-family:inherit;margin:6px 0 0}</style>"
            f"<h2 style='color:#d9a441'>✦ Arvix conversation</h2>{rows}")
    return HTMLResponse(page, headers={"Content-Disposition": "attachment; filename=arvix-chat.html"})


@app.middleware("http")
async def always_fresh(request, call_next):
    """The page files are re-checked on every load, so an update shows up without a manual refresh."""
    resp = await call_next(request)
    if not request.url.path.startswith(("/api", "/downloads")):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


app.mount("/downloads", StaticFiles(directory=GEN_DIR), name="downloads")
app.mount("/", StaticFiles(directory=os.path.join(ROOT, "frontend"), html=True), name="frontend")
