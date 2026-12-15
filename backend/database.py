import json, os, sqlite3, time
from config import ROOT

DB = os.path.join(ROOT, "arvix.db")


def _c():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c


def init():
    with _c() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS conversations(id TEXT PRIMARY KEY, title TEXT, project_id INTEGER, updated REAL);
        CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, conv TEXT, role TEXT, content TEXT,
            agents TEXT DEFAULT '', files TEXT DEFAULT '[]', tokens INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, ts REAL);
        CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, instructions TEXT DEFAULT '');
        CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
        CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, enabled INTEGER DEFAULT 1, chars INTEGER, added REAL);
        CREATE TABLE IF NOT EXISTS chunks(id INTEGER PRIMARY KEY AUTOINCREMENT, doc_id INTEGER, idx INTEGER, text TEXT);
        """)
        for col in ("model", "req"):      # upgrade older databases
            try:
                c.execute(f"ALTER TABLE messages ADD COLUMN {col} TEXT DEFAULT ''")
            except sqlite3.OperationalError:
                pass


def _rows(q, a=()):
    with _c() as c:
        return [dict(r) for r in c.execute(q, a).fetchall()]


def _run(q, a=()):
    with _c() as c:
        return c.execute(q, a).lastrowid


def add(conv, role, content, agents="", files="[]", tokens=0, ms=0, model="", req=""):
    _run("INSERT OR IGNORE INTO conversations(id,title,updated) VALUES(?,?,?)", (conv, content[:40], time.time()))
    _run("INSERT INTO messages(conv,role,content,agents,files,tokens,ms,model,req,ts) VALUES(?,?,?,?,?,?,?,?,?,?)",
         (conv, role, content, agents, files, tokens, ms, model, req, time.time()))
    _run("UPDATE conversations SET updated=? WHERE id=?", (time.time(), conv))


def history(conv):
    return _rows("SELECT id,role,content,agents,files,tokens,ms,model,req FROM messages WHERE conv=? ORDER BY id", (conv,))


def pop_last_assistant(conv):
    r = _rows("SELECT id,role FROM messages WHERE conv=? ORDER BY id DESC LIMIT 1", (conv,))
    if r and r[0]["role"] == "assistant":
        _run("DELETE FROM messages WHERE id=?", (r[0]["id"],))


def conversations():
    return _rows("SELECT id,title,project_id FROM conversations WHERE id NOT LIKE 'lab:%' ORDER BY updated DESC LIMIT 200")


def conv_project(conv):
    r = _rows("SELECT p.* FROM conversations c JOIN projects p ON p.id=c.project_id WHERE c.id=?", (conv,))
    return r[0] if r else None


def update_conv(conv, title=None, project_id="__keep__"):
    if title is not None:
        _run("UPDATE conversations SET title=? WHERE id=?", (title[:80], conv))
    if project_id != "__keep__":
        _run("UPDATE conversations SET project_id=? WHERE id=?", (project_id, conv))


def delete_conv(conv):
    _run("DELETE FROM messages WHERE conv=?", (conv,))
    _run("DELETE FROM conversations WHERE id=?", (conv,))


def projects():
    return _rows("SELECT * FROM projects ORDER BY id")


def add_project(name, instructions=""):
    return _run("INSERT INTO projects(name,instructions) VALUES(?,?)", (name, instructions))


def update_project(pid, name, instructions):
    _run("UPDATE projects SET name=?, instructions=? WHERE id=?", (name, instructions, pid))


def delete_project(pid):
    _run("UPDATE conversations SET project_id=NULL WHERE project_id=?", (pid,))
    _run("DELETE FROM projects WHERE id=?", (pid,))


def settings():
    return {r["k"]: r["v"] for r in _rows("SELECT * FROM settings")}


def set_settings(d):
    for k, v in d.items():
        _run("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (k, str(v)))


def usage():
    r = _rows("SELECT COUNT(*) n, COALESCE(SUM(tokens),0) t, COALESCE(AVG(NULLIF(ms,0)),0) a FROM messages WHERE role='assistant'")[0]
    day = time.time() - 86400
    d = _rows("SELECT COUNT(*) n, COALESCE(SUM(tokens),0) t FROM messages WHERE role='assistant' AND ts>?", (day,))[0]
    by_model = _rows("SELECT model, COUNT(*) n, COALESCE(SUM(tokens),0) t FROM messages WHERE role='assistant' AND model!='' GROUP BY model ORDER BY n DESC LIMIT 8")
    by_agent = {a: s["requests"] for a, s in agent_stats().items()}
    return {"requests": r["n"], "tokens": r["t"], "avg_ms": int(r["a"]), "requests_24h": d["n"], "tokens_24h": d["t"], "by_model": by_model, "by_agent": by_agent}


# ---- knowledge base (documents + chunks) ----
def kb_docs():
    return _rows("SELECT d.id,d.name,d.enabled,d.chars,(SELECT COUNT(*) FROM chunks c WHERE c.doc_id=d.id) n FROM documents d ORDER BY d.id")


def kb_put(name, chars, chunks, doc_id=None):
    """Add a document, or replace its content if doc_id is given or a document with the same name exists. Returns (id, replaced)."""
    with _c() as c:
        if doc_id is None:
            r = c.execute("SELECT id FROM documents WHERE name=?", (name,)).fetchone()
            doc_id = r["id"] if r else None
        replaced = doc_id is not None
        if replaced:
            c.execute("DELETE FROM chunks WHERE doc_id=?", (doc_id,))
            c.execute("UPDATE documents SET chars=?, added=? WHERE id=?", (chars, time.time(), doc_id))
        else:
            doc_id = c.execute("INSERT INTO documents(name,chars,added) VALUES(?,?,?)", (name, chars, time.time())).lastrowid
        c.executemany("INSERT INTO chunks(doc_id,idx,text) VALUES(?,?,?)", [(doc_id, i, t) for i, t in enumerate(chunks)])
    return doc_id, replaced


def kb_enable(doc_id, enabled):
    _run("UPDATE documents SET enabled=? WHERE id=?", (1 if enabled else 0, doc_id))


def kb_delete(doc_id):
    _run("DELETE FROM chunks WHERE doc_id=?", (doc_id,))
    _run("DELETE FROM documents WHERE id=?", (doc_id,))


def kb_chunks():
    return _rows("SELECT c.idx, c.text, d.name FROM chunks c JOIN documents d ON d.id=c.doc_id WHERE d.enabled=1")


# ---- data for the studio pages (all real data from your own history) ----
def media_items(limit=400):
    """Every file Arvix has made (images, videos, documents), newest first."""
    out = []
    for r in _rows("SELECT conv, files, ts FROM messages WHERE role='assistant' AND files!='[]' ORDER BY id DESC LIMIT ?", (limit,)):
        try:
            for f in json.loads(r["files"]):
                out.append({**f, "conv": r["conv"], "ts": r["ts"]})
        except ValueError:
            pass
    return out


def agent_stats():
    out = {}
    for r in _rows("SELECT agents, ms, ts FROM messages WHERE role='assistant' AND agents!=''"):
        for a in set(x for x in r["agents"].split(",") if x):
            s = out.setdefault(a, {"requests": 0, "ms": 0, "last": 0})
            s["requests"] += 1; s["ms"] += r["ms"] or 0; s["last"] = max(s["last"], r["ts"] or 0)
    return {a: {"requests": s["requests"], "avg_ms": int(s["ms"] / s["requests"]), "last": s["last"]} for a, s in out.items()}


def lab_items(kind, limit=30):
    convs = {}
    for r in reversed(_rows("SELECT conv, role, content, agents, ms, ts FROM messages WHERE conv LIKE ? ORDER BY id DESC LIMIT 120", (f"lab:{kind}:%",))):
        convs.setdefault(r["conv"], {})[r["role"]] = r
    out = [{"conv": c, "question": v.get("user", {}).get("content", ""), "answer": v["assistant"]["content"], "ms": v["assistant"]["ms"],
            "ts": v["assistant"]["ts"], "agents": v["assistant"]["agents"]} for c, v in convs.items() if "assistant" in v]
    return sorted(out, key=lambda x: -x["ts"])[:limit]
