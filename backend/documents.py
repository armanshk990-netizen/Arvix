import os, re, uuid
from xml.sax.saxutils import escape
from config import GEN_DIR


def _name(ext):
    os.makedirs(GEN_DIR, exist_ok=True)
    return f"arvix_{uuid.uuid4().hex[:8]}.{ext}"


def make_pdf(title, markdown):
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    st = getSampleStyleSheet()
    fn = _name("pdf")
    story = [Paragraph(escape(title), st["Title"]), Spacer(1, 12)]
    for line in markdown.splitlines():
        t = line.strip()
        if not t:
            story.append(Spacer(1, 6)); continue
        m = re.match(r"^(#{1,3})\s+(.*)", t)
        if m:
            story.append(Paragraph(escape(m.group(2)), st["Heading%d" % len(m.group(1))]))
        else:
            bullet = t[:2] in ("- ", "* ")
            body = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escape(t[2:] if bullet else t))
            story.append(Paragraph(("• " if bullet else "") + body, st["BodyText"]))
    SimpleDocTemplate(os.path.join(GEN_DIR, fn)).build(story)
    return fn


def make_docx(title, markdown):
    from docx import Document
    d = Document()
    d.add_heading(title, 0)
    for line in markdown.splitlines():
        t = line.strip()
        if not t:
            continue
        m = re.match(r"^(#{1,3})\s+(.*)", t)
        if m:
            d.add_heading(m.group(2), len(m.group(1)))
        elif t[:2] in ("- ", "* "):
            d.add_paragraph(t[2:].replace("**", ""), style="List Bullet")
        else:
            d.add_paragraph(t.replace("**", ""))
    fn = _name("docx")
    d.save(os.path.join(GEN_DIR, fn))
    return fn
