"""Study knowledge base (RAG): split documents into chunks, then find the best chunks for a question with BM25 keyword search.
No extra API key needed. To switch to embeddings later, only replace search()."""
import io, math, re
from collections import Counter

STOP = set("a an the is are was were be been of to in on for and or with as by at from that this it its what which who how why when do does did can could should would explain define give me my about into than then also".split())


def tok(s):
    return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in STOP and len(w) > 1]


def extract(name, data):
    n = name.lower()
    if n.endswith(".pdf"):
        from pypdf import PdfReader
        return "\n\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages)
    if n.endswith(".docx"):
        from docx import Document
        return "\n\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)
    return data.decode("utf-8", errors="ignore")


def chunk(text, size=900, overlap=150):
    paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    out, cur = [], ""
    for p in paras:
        while len(p) > size:
            cut = p.rfind(". ", 0, size)
            cut = cut + 1 if cut > size * 0.4 else size
            if cur:
                out.append(cur); cur = ""
            out.append(p[:cut].strip()); p = p[cut:].strip()
        if not p:
            continue
        if len(cur) + len(p) + 2 <= size:
            cur = (cur + "\n\n" + p).strip()
        else:
            if cur: out.append(cur)
            cur = p
    if cur:
        out.append(cur)
    return [(out[i - 1][-overlap:] + " " + c) if i and overlap else c for i, c in enumerate(out)]


def search(rows, query, k=6):
    """rows: [{'text':..}, ...]. Returns the k best rows (BM25), only those that match at least one word."""
    q = set(tok(query))
    if not q or not rows:
        return []
    docs = [tok(r["text"]) for r in rows]
    N, avg = len(docs), (sum(map(len, docs)) / len(docs)) or 1
    sets = [set(d) for d in docs]
    idf = {t: math.log(1 + (N - df + .5) / (df + .5)) for t in q if (df := sum(1 for s in sets if t in s))}
    scored = []
    for r, d, s in zip(rows, docs, sets):
        if not (q & s):
            continue
        tf, sc = Counter(d), 0.0
        for t in q & s:
            sc += idf.get(t, 0) * tf[t] * 2.5 / (tf[t] + 1.5 * (0.25 + 0.75 * len(d) / avg))
        scored.append((sc, r))
    scored.sort(key=lambda x: -x[0])
    return [r for _, r in scored[:k]]
