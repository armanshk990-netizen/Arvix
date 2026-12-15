const $ = id => document.getElementById(id);
const C = window.ARVIX;
const S = { conv: localStorage.arvixConv || newId(), view: "chat", convs: [], projects: [], watch: {}, models: [], modelsErr: "", files: [], msgs: [], q: "", openProj: {}, docFmt: "PDF", resSrc: "research" };

function newId() {
  // crypto.randomUUID only works on https/localhost, so use a fallback for phones on Wi-Fi (http)
  const i = (crypto.randomUUID && crypto.randomUUID()) || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  localStorage.arvixConv = i; return i;
}
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function api(url, opt) { const r = await fetch(url, opt); return r.json(); }
const jsend = (url, method, body) => api(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("show"); setTimeout(() => e.classList.remove("show"), 2800); }
const secs = ms => (ms / 1000).toFixed(1) + "s";
const fsize = b => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
const ago = ts => { const m = Math.round((Date.now() / 1000 - ts) / 60); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };

/* ---------- icons (one place, all the same style) ---------- */
const IC = {
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>', sigma: '<path d="M18 7V4H6l6 8-6 8h12v-3"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>', doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  spark: '<path d="M12 2l2.2 7.3L22 12l-7.8 2.7L12 22l-2.2-7.3L2 12l7.8-2.7z" fill="currentColor" stroke="none"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-5.5A8 8 0 1 1 21 12z"/>',
  attach: '<path d="m21 11-9 9a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.5-8.5"/>', image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  wand: '<path d="m15 4 5 5L8 21l-5-5z"/><path d="M14 7l3 3M18 2v3M16.5 3.5h3M5 3v2M4 4h2"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', chevron: '<path d="m6 9 6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 5v16"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', agents: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M15 14a5 5 0 0 1 6 5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10 5-3v10l-5-3"/>', research: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>', speaker: '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ""}</svg>`;
function hydrateIcons(root = document) { root.querySelectorAll("[data-ic]:not([data-ic-done])").forEach(e => { e.insertAdjacentHTML("afterbegin", ic(e.dataset.ic)); e.dataset.icDone = 1; }); }

/* ---------- readable answers: small, safe Markdown + code colours ---------- */
const KW = new Set("def class return if elif else for while in not and or is import from as try except finally with lambda yield pass break continue raise None True False print function const let var new this typeof null undefined true false async await export default switch case do int float double char void public private static include using namespace struct enum SELECT FROM WHERE INSERT UPDATE DELETE CREATE TABLE JOIN ON GROUP BY ORDER LIMIT".split(" "));
function hl(code) {
  const re = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|--[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)(?=\s*\()|(\b[A-Za-z_]\w*\b)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index)); last = re.lastIndex;
    if (m[1]) out += `<span class="tk-c">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="tk-s">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="tk-n">${m[3]}</span>`;
    else if (m[4]) out += KW.has(m[4]) ? `<span class="tk-k">${m[4]}</span>` : `<span class="tk-f">${m[4]}</span>`;
    else out += KW.has(m[5]) ? `<span class="tk-k">${m[5]}</span>` : m[5];
  }
  return out + esc(code.slice(last));
}
function inline(s) {
  return s.replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(t) {
  const blocks = [];
  t = t.replace(/```(\w*)\n?([\s\S]*?)(```|$)/g, (_, l, c) => {
    blocks.push(`<div class="code"><div class="ch"><span>${esc(l || "code")}</span><button class="cc">Copy</button></div><pre><code>${hl(c)}</code></pre></div>`);
    return `\n\u0000${blocks.length - 1}\u0000\n`;
  });
  const L = t.split("\n"), out = []; let i = 0;
  const isBlock = l => /^\u0000\d+\u0000$/.test(l.trim()) || /^#{1,4}\s/.test(l) || /^\s*([-*•]|\d+[.)])\s+/.test(l) || /^>\s?/.test(l) || /^(-{3,}|\*{3,})$/.test(l.trim());
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    if (/^\u0000\d+\u0000$/.test(l.trim())) { out.push(l.trim()); i++; continue; }
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { out.push(`<h${m[1].length + 1}>${inline(esc(m[2]))}</h${m[1].length + 1}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})$/.test(l.trim())) { out.push("<hr>"); i++; continue; }
    if (l.includes("|") && i + 1 < L.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(L[i + 1])) {
      const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => inline(esc(c.trim())));
      let h = "<table><thead><tr>" + cells(l).map(c => `<th>${c}</th>`).join("") + "</tr></thead><tbody>"; i += 2;
      while (i < L.length && L[i].includes("|") && L[i].trim()) { h += "<tr>" + cells(L[i]).map(c => `<td>${c}</td>`).join("") + "</tr>"; i++; }
      out.push(h + "</tbody></table>"); continue;
    }
    if (/^\s*([-*•])\s+/.test(l)) { let h = "<ul>"; while (i < L.length && /^\s*([-*•])\s+/.test(L[i])) { h += `<li>${inline(esc(L[i].replace(/^\s*[-*•]\s+/, "")))}</li>`; i++; } out.push(h + "</ul>"); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { let h = "<ol>"; while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i])) { h += `<li>${inline(esc(L[i].replace(/^\s*\d+[.)]\s+/, "")))}</li>`; i++; } out.push(h + "</ol>"); continue; }
    if (/^>\s?/.test(l)) { let h = []; while (i < L.length && /^>\s?/.test(L[i])) { h.push(inline(esc(L[i].replace(/^>\s?/, "")))); i++; } out.push(`<blockquote>${h.join("<br>")}</blockquote>`); continue; }
    const p = []; while (i < L.length && L[i].trim() && !isBlock(L[i])) { p.push(inline(esc(L[i]))); i++; }
    if (p.length) out.push(`<p>${p.join("<br>")}</p>`); else i++;
  }
  return out.join("").replace(/\u0000(\d+)\u0000/g, (_, k) => blocks[k]);
}

/* ---------- menus & modals ---------- */
function menu(e, items) {
  e.stopPropagation();
  const m = $("menu");
  m.innerHTML = items.map((it, i) => `<button class="${it.danger ? "danger" : ""}" data-i="${i}">${it.label}</button>`).join("");
  m.style.display = "block";
  m.style.left = Math.max(8, Math.min(e.clientX, innerWidth - 210)) + "px"; m.style.top = Math.max(8, Math.min(e.clientY, innerHeight - 44 * items.length - 20)) + "px";
  m.onclick = ev => { const b = ev.target.closest("button"); if (b) { m.style.display = "none"; items[b.dataset.i].fn(); } };
}
document.addEventListener("click", e => { $("menu").style.display = "none"; if (!e.target.closest("#opts,#optBtn")) $("opts").classList.remove("show"); });
document.addEventListener("keydown", e => { if (e.key === "Escape") { $("menu").style.display = "none"; $("opts").classList.remove("show"); closeModal(); } });
function modal(title, html, buttons) {
  $("modal").innerHTML = `<h3>${title}</h3>${html}<div class="row" id="mbtns"></div>`;
  const row = $("mbtns");
  buttons.forEach(b => { const x = document.createElement("button"); x.className = b.gold ? "gold-btn" : "ghost"; x.textContent = b.label; x.onclick = async () => { if (!b.fn || (await b.fn()) !== false) closeModal(); }; row.appendChild(x); });
  $("modalBack").classList.add("show");
}
const closeModal = () => $("modalBack").classList.remove("show");
$("modalBack").onclick = e => { if (e.target.id === "modalBack") closeModal(); };
const confirmBox = (t, p, fn) => modal(t, `<p style="color:var(--tx2)">${p}</p>`, [{ label: "Cancel" }, { label: "Delete", gold: 1, fn }]);

/* ---------- navigation: one chat view and eight pages ---------- */
const VIEWS = {
  agents: { icon: "agents", title: "Agent Hub", sub: "Your council of specialists, and what each one is doing" },
  images: { icon: "image", title: "Image Lab", sub: "Turn words into pictures" },
  videos: { icon: "video", title: "Video Studio", sub: "Turn ideas into short videos" },
  documents: { icon: "doc", title: "Document Studio", sub: "Create, preview and export documents" },
  research: { icon: "research", title: "Research Lab", sub: "Explore a topic, from general knowledge or your own notes" },
  knowledge: { icon: "book", title: "Knowledge", sub: "Your notes, syllabus and textbooks" },
  usage: { icon: "chart", title: "Usage", sub: "How much Arvix has worked for you" },
  settings: { icon: "sliders", title: "Settings", sub: "Models, media and connection" },
};
const head = v => `<div class="ph"><div class="phi">${ic(VIEWS[v].icon)}</div><div><h2>${VIEWS[v].title}</h2><p>${VIEWS[v].sub}</p></div></div>`;
const dim = () => document.body.classList.toggle("dim", S.view !== "chat" || S.msgs.length > 0 || !!S.watch[S.conv]);
function go(v) {
  S.view = v;
  $("viewChat").classList.toggle("hidden", v !== "chat"); $("page").classList.toggle("hidden", v === "chat");
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  if (v === "chat") { const c = S.convs.find(x => x.id === S.conv); $("title").textContent = c ? c.title : ""; renderSide(); } else { $("title").textContent = VIEWS[v].title; $("page").scrollTop = 0; renderPage(v); }
  dim(); if (innerWidth <= 900) side(false);
}
document.addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (b) go(b.dataset.view); });

/* ---------- sidebar ---------- */
async function loadSide() { [S.convs, S.projects] = await Promise.all([api("/api/conversations"), api("/api/projects")]); renderSide(); }
function renderSide() {
  const q = S.q.toLowerCase();
  const list = S.convs.filter(c => !q || (c.title || "").toLowerCase().includes(q));
  if (!S.convs.find(c => c.id === S.conv) && !q) list.unshift({ id: S.conv, title: "New chat" });
  const item = c => { const on = c.id === S.conv && S.view === "chat"; return `<div class="item ${on ? "active" : ""}" data-id="${c.id}">${ic(on ? "chat" : "clock")}<span class="t">${esc(c.title || "New chat")}</span>${S.watch[c.id] ? '<span class="spin" title="Working…"></span>' : ""}<button class="dots" data-id="${c.id}">⋯</button></div>`; };
  let h = `<div class="sec">Projects <button id="addProj" title="New project">${ic("plus")}</button></div>`;
  S.projects.forEach(p => {
    const cs = list.filter(c => c.project_id === p.id);
    h += `<div class="item" data-proj="${p.id}"><span class="t">${S.openProj[p.id] ? "▾" : "▸"} ${esc(p.name)}</span><button class="dots" data-pdots="${p.id}">⋯</button></div>`;
    if (S.openProj[p.id]) h += `<div class="proj">${cs.map(item).join("") || '<div class="item"><span class="t">empty</span></div>'}</div>`;
  });
  h += `<div class="sec">Chats</div>` + list.filter(c => !c.project_id).map(item).join("");
  $("sideList").innerHTML = h;
}
$("sideList").onclick = e => {
  if (e.target.closest("#addProj")) return projectModal();
  const pd = e.target.closest("[data-pdots]");
  if (pd) { const p = S.projects.find(x => x.id == pd.dataset.pdots); return menu(e, [{ label: "✎ Edit project", fn: () => projectModal(p) }, { label: "🗑 Delete project", danger: 1, fn: () => confirmBox("Delete project?", "Chats inside are kept.", async () => { await api("/api/projects/" + p.id, { method: "DELETE" }); loadSide(); }) }]); }
  const d = e.target.closest(".dots");
  if (d) return chatMenu(e, d.dataset.id);
  const pr = e.target.closest("[data-proj]");
  if (pr) { S.openProj[pr.dataset.proj] = !S.openProj[pr.dataset.proj]; return renderSide(); }
  const it = e.target.closest("[data-id]");
  if (it) openChat(it.dataset.id);
};
function chatMenu(e, id) {
  menu(e, [
    { label: "✎ Rename", fn: () => { const c = S.convs.find(x => x.id === id); modal("Rename chat", `<input id="rn" class="field" value="${esc(c ? c.title : "")}">`, [{ label: "Cancel" }, { label: "Save", gold: 1, fn: async () => { await jsend("/api/conversations/" + id, "PATCH", { title: $("rn").value }); await loadSide(); if (id === S.conv) go("chat"); } }]); } },
    { label: "📁 Move to project", fn: () => modal("Move to project", `<select id="mv" class="field"><option value="">— No project —</option>${S.projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select>`, [{ label: "Cancel" }, { label: "Move", gold: 1, fn: async () => { await jsend("/api/conversations/" + id, "PATCH", { project_id: $("mv").value ? +$("mv").value : null }); loadSide(); } }]) },
    { label: "⇪ Share", fn: () => shareModal(id) },
    { label: "🗑 Delete", danger: 1, fn: () => confirmBox("Delete this chat?", "This cannot be undone.", async () => { await api("/api/conversations/" + id, { method: "DELETE" }); if (id === S.conv) { S.conv = newId(); await loadChat(); } loadSide(); }) },
  ]);
}
function projectModal(p) {
  modal(p ? "Edit project" : "New project", `<label>Name</label><input id="pn" class="field" value="${p ? esc(p.name) : ""}"><label>Instructions (every chat in this project follows these)</label><textarea id="pi" class="field" rows="5">${p ? esc(p.instructions) : ""}</textarea>`,
    [{ label: "Cancel" }, { label: "Save", gold: 1, fn: async () => { const b = { name: $("pn").value || "Project", instructions: $("pi").value }; p ? await jsend("/api/projects/" + p.id, "PATCH", b) : await jsend("/api/projects", "POST", b); loadSide(); } }]);
}
function shareModal(id) {
  modal("Share chat", `<p style="color:var(--tx2)">Download the chat as a web page you can send to anyone, or copy it as text.</p>`,
    [{ label: "Copy as text", fn: async () => { const h = await api("/api/history/" + id); await navigator.clipboard.writeText(h.map(m => (m.role === "user" ? "You: " : "Arvix: ") + m.content).join("\n\n")); toast("Copied ✓"); } },
     { label: "Download page", gold: 1, fn: () => { location.href = "/api/share/" + id; } }]);
}

/* ---------- chat view ---------- */
const SKEL = '<div class="col"><div class="skel" style="width:55%;margin-left:auto"></div><div class="skel"></div><div class="skel" style="width:82%"></div><div class="skel" style="width:64%"></div></div>';
function openChat(id) { S.conv = id; localStorage.arvixConv = id; $("messages").innerHTML = SKEL; go("chat"); loadChat(); }
async function loadChat() {
  S.msgs = await api("/api/history/" + S.conv);
  const c = S.convs.find(x => x.id === S.conv);
  if (S.view === "chat") $("title").textContent = c ? c.title : "";
  renderMsgs(); syncState(); renderSide();
}
function mediaHtml(files, i) {
  return files.filter(f => f.type).map((f, k) => {
    const view = f.type === "video" ? `<video controls preload="metadata" playsinline src="${f.url}"></video>` : `<a href="${f.url}" target="_blank" rel="noopener"><img src="${f.url}" alt="Generated image" loading="lazy"></a>`;
    return `<figure class="gi" style="max-width:420px;margin-top:12px">${view}<figcaption><span class="badge">${esc(f.model || f.type)}</span><span></span><a href="${f.url}" download="${esc(f.name)}" title="Download">${ic("download")}</a><button data-again="${i}:${k}" title="Generate another">${ic("refresh")}</button></figcaption></figure>`;
  }).join("");
}
const docCards = files => { const d = files.filter(f => !f.type); return d.length ? `<div class="docs">${d.map(f => `<div class="dcard"><span class="di">${ic("doc")}</span><div><b>${esc(f.name)}</b><small>${f.name.split(".").pop().toUpperCase()} document</small></div><a href="${f.url}" download>Download</a></div>`).join("")}</div>` : ""; };
const sameModel = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); return a.includes(b) || b.includes(a); };
function renderMsgs() {
  const lastBot = S.msgs.map(m => m.role).lastIndexOf("assistant");
  let h = S.msgs.map((m, i) => {
    if (m.role === "user") {
      const [txt, att] = m.content.split("\n\n📎 ");
      return `<div class="msg user"><div class="umsg">${esc(txt)}</div>${att ? `<div class="attach">${att.split(", ").map(n => `<span>${ic("attach")}${esc(n)}</span>`).join("")}</div>` : ""}</div>`;
    }
    const files = JSON.parse(m.files || "[]"), err = m.content.startsWith("⚠️");
    const served = m.model ? (!m.req || m.req === "auto" || sameModel(m.req, m.model) ? `<span class="badge" title="Model reported by the gateway">${esc(m.model)}</span>` : `<span class="badge warn" title="The gateway used a different model than the one you picked">asked ${esc(m.req)}, got ${esc(m.model)}</span>`) : "";
    return `<div class="msg bot ${err ? "err" : ""}"><div class="avatar">${ic("spark")}</div><div style="flex:1;min-width:0"><div class="body">${md(m.content)}</div>${mediaHtml(files, i)}${docCards(files)}<div class="acts">
      ${(m.agents ? m.agents.split(",") : []).map(a => `<span class="badge">${a}</span>`).join("")}${served}${m.ms ? `<span>⏱ ${secs(m.ms)}</span>` : ""}${m.tokens ? `<span>${m.tokens.toLocaleString()} tokens</span>` : ""}
      <button data-copy="${i}">${ic("copy")} Copy</button><button data-speak="${i}">${ic("speaker")} Listen</button>${i === lastBot ? `<button id="retry">${ic("refresh")} Regenerate</button>` : ""}</div></div></div>`;
  }).join("");
  if (S.watch[S.conv]) h += `<div class="msg bot" id="live"><div class="avatar">${ic("spark")}</div><div style="flex:1;min-width:0"><div class="think"><div class="spark">${ic("spark")}</div><div><div class="stage" id="lStage">Thinking…</div><div class="sub" id="lSub"></div></div></div><div class="body" id="lText"></div><div class="acts"><span id="lMeta">⏱ 0.0s</span></div></div></div>`;
  if (!h) h = `<div class="empty"><div class="tw"><h1>${esc(C.name.toUpperCase())}</h1><svg class="swoosh" viewBox="0 0 230 100"><defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#AC96D4" stop-opacity="0"/><stop offset="1" stop-color="#EEEAF3"/></linearGradient></defs><path d="M6 94C60 42 150 8 214 20" fill="none" stroke="url(#sw)" stroke-width="2" stroke-linecap="round"/><path d="M216 4c1 8 3 11 11 13-8 2-10 5-11 13-1-8-3-11-11-13 8-2 10-5 11-13z" fill="#EEEAF3"/></svg></div><div class="tag">${esc(C.tagline)}</div><div class="cards">${C.quickPrompts.map((q, i) => `<button class="card" style="--c:var(${q.color})" data-q="${i}"><span class="ci">${ic(q.icon)}</span><b>${esc(q.title)}</b><span class="go">${ic("arrow")}</span></button>`).join("")}</div></div>`;
  $("messages").innerHTML = `<div class="col">${h}</div>`;
  $("messages").scrollTop = 1e9; dim();
  if (S.watch[S.conv]) tick();            // show the live progress straight away when you come back to a running chat
}
$("messages").onclick = e => {
  const t = e.target.closest("button,[data-q]") || e.target;
  if (t.dataset.copy) { navigator.clipboard.writeText(S.msgs[t.dataset.copy].content); toast("Copied ✓"); }
  else if (t.dataset.speak) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(S.msgs[t.dataset.speak].content.replace(/```[\s\S]*?```/g, " code block "))); }
  else if (t.classList.contains("cc")) { navigator.clipboard.writeText(t.closest(".code").querySelector("code").textContent); t.textContent = "Copied ✓"; setTimeout(() => t.textContent = "Copy", 1200); }
  else if (t.dataset.again) { const [i, k] = t.dataset.again.split(":"); const f = JSON.parse(S.msgs[i].files || "[]").filter(x => x.type)[k]; setMode(f.type); $("input").value = f.prompt || ""; autosize(); $("input").focus(); }
  else if (t.id === "retry") retry();
  else if (t.dataset.q !== undefined) { $("input").value = C.quickPrompts[t.dataset.q].text; autosize(); $("input").focus(); }
};

/* ---------- running jobs (they keep going in the background) ---------- */
let flav = 0, ticking = false;
function syncState() {
  const run = !!S.watch[S.conv];
  $("send").textContent = run ? "■ Stop" : "Send"; $("send").classList.toggle("stop", run);
  const n = Object.keys(S.watch).length;
  $("chip").textContent = n ? `${n} working` : "Ready"; $("chip").className = "chip" + (n ? " busy" : "");
}
async function tick() {
  if (ticking) return; ticking = true;
  try {
    try { const act = await api("/api/active"); for (const [c, j] of Object.entries(act)) if (!S.watch[c] && !c.startsWith("lab:")) S.watch[c] = j; } catch (e) {}
    for (const [conv, jid] of Object.entries(S.watch)) {
      const j = await api("/api/jobs/" + jid);
      if (!j.status) { delete S.watch[conv]; continue; }
      if (j.status !== "running") {
        delete S.watch[conv];
        if (conv === S.conv && S.view === "chat") await loadChat(); else if (conv === S.conv) S.msgs = await api("/api/history/" + conv); else { const c = S.convs.find(x => x.id === conv); toast(`✓ Reply ready in "${c ? c.title : "another chat"}"`); }
        loadSide(); syncState(); dim(); continue;
      }
      if (conv === S.conv && S.view === "chat" && $("live")) {
        const near = $("messages").scrollHeight - $("messages").scrollTop - $("messages").clientHeight < 140;
        $("lStage").textContent = j.stage; $("lText").innerHTML = md(j.text) + (j.text ? '<span class="caret"></span>' : "");
        $("lMeta").textContent = `⏱ ${secs(j.elapsed_ms)} · ${(j.tokens_in + j.tokens_out).toLocaleString()} tokens`;
        if (j.elapsed_ms % 2600 < 700) $("lSub").textContent = C.flavor[flav++ % C.flavor.length];
        if (near) $("messages").scrollTop = 1e9;
      }
    }
  } finally { ticking = false; }
}
setInterval(tick, 600);

async function send() {
  if (S.watch[S.conv]) {                       // Stop: the server ends the job at once
    const jid = S.watch[S.conv]; delete S.watch[S.conv]; syncState(); toast("Stopped");
    await api(`/api/jobs/${jid}/stop`, { method: "POST" });
    await loadChat(); loadSide(); return;
  }
  const text = $("input").value.trim();
  if (!text && !S.files.length) return;
  const fd = new FormData();
  fd.append("conv", S.conv); fd.append("message", text || "Please look at the attached file(s)."); fd.append("agent", $("agentSel").value); fd.append("model", $("modelSel").value); fd.append("mode", $("modeSel").value);
  S.files.forEach(f => fd.append("files", f));
  $("input").value = ""; autosize(); S.files = []; renderFiles();
  const r = await api("/api/send", { method: "POST", body: fd });
  S.watch[S.conv] = r.job;
  await loadChat(); await loadSide();
}
async function retry() {
  const r = await jsend("/api/retry", "POST", { conv: S.conv, agent: $("agentSel").value, model: $("modelSel").value, mode: $("modeSel").value });
  if (r.job) { S.watch[S.conv] = r.job; await loadChat(); } else toast(r.error || "Cannot regenerate");
}

/* ---------- prompt box ---------- */
const autosize = () => { const t = $("input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 180) + "px"; };
$("input").oninput = autosize;
$("input").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
$("send").onclick = send;
$("file").onchange = e => { S.files.push(...e.target.files); e.target.value = ""; renderFiles(); };
function renderFiles() { $("fileRow").innerHTML = S.files.map((f, i) => `<span class="fchip" data-f="${i}">${f.type.startsWith("image/") ? `<img src="${URL.createObjectURL(f)}" alt="">` : `<span class="fi">${ic("doc")}</span>`}<span>${esc(f.name.length > 26 ? f.name.slice(0, 24) + "…" : f.name)}<br><small>${fsize(f.size)} · click to remove</small></span></span>`).join(""); }
$("fileRow").onclick = e => { const c = e.target.closest("[data-f]"); if (c) { S.files.splice(c.dataset.f, 1); renderFiles(); } };
$("composer").ondragover = e => e.preventDefault();
$("composer").ondrop = e => { e.preventDefault(); S.files.push(...e.dataTransfer.files); renderFiles(); };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function setMode(m) { $("modeSel").value = m; applyMode(); }
function applyMode() {
  const m = $("modeSel").value, media = m === "image" || m === "video";
  localStorage.arvixMode = m;
  $("agentSel").disabled = media; $("modelSel").disabled = media; $("imgBtn").classList.toggle("on", m === "image");
  $("optNote").textContent = media ? "Image and Video modes use the models chosen in Settings." : "Auto lets Arvix choose the best agent and model for each task.";
  $("input").placeholder = m === "image" ? "Describe the image you want…" : m === "video" ? "Describe the video you want (it can take a few minutes)…" : "Ask " + C.name + " anything…";
}
$("modeSel").onchange = applyMode;
$("imgBtn").onclick = () => setMode($("modeSel").value === "image" ? "auto" : "image");
$("optBtn").onclick = e => { e.stopPropagation(); $("opts").classList.toggle("show"); };
$("toolBtn").onclick = e => {
  e.stopPropagation(); const r = $("toolBtn").getBoundingClientRect();
  const pick = (mode, agent) => () => { setMode(mode); $("agentSel").value = agent || "auto"; $("input").focus(); };
  menu({ clientX: r.left, clientY: r.top - 6 * 42 - 14, stopPropagation() {} }, [
    { label: "🖼  Create an image", fn: pick("image") }, { label: "🎬  Create a video", fn: pick("video") }, { label: "📚  Ask my notes", fn: pick("chat", "study") },
    { label: "▤  Make a document", fn: pick("chat", "document") }, { label: "⌨  Help with code", fn: pick("chat", "coding") }, { label: "∑  Solve a problem", fn: pick("chat", "reasoning") }]);
};

/* ---------- header and sidebar open/close ---------- */
const side = open => { document.body.classList.toggle("collapsed", !open); localStorage.arvixSide = open ? "" : 1; };
$("toggle").onclick = () => side(document.body.classList.contains("collapsed"));
$("closeSide").onclick = () => side(false);
$("scrim").onclick = () => side(false);
document.addEventListener("keydown", e => { if (e.ctrlKey && e.key.toLowerCase() === "b") { e.preventDefault(); $("toggle").click(); } });
const newChat = () => { S.conv = newId(); S.msgs = []; go("chat"); loadChat(); $("input").focus(); };
$("newChat").onclick = newChat; $("newChat2").onclick = newChat;
$("search").oninput = e => { S.q = e.target.value; renderSide(); };
$("shareBtn").onclick = () => shareModal(S.conv);
$("chatMenuBtn").onclick = e => { const c = S.convs.find(x => x.id === S.conv); const r = e.currentTarget.getBoundingClientRect(); c ? chatMenu({ clientX: r.left, clientY: r.bottom + 6, stopPropagation() { e.stopPropagation(); } }, c.id) : toast("Send a message first, then you can rename, move or share this chat"); };

/* ---------- pages ---------- */
const PAGES = { agents: pgAgents, images: () => pgMedia("image"), videos: () => pgMedia("video"), documents: pgDocs, research: pgResearch, knowledge: pgKnow, usage: pgUsage, settings: pgSettings };
async function renderPage(v) {
  const pg = $("page");
  pg.innerHTML = `<div class="pg">${head(v)}<div class="skel"></div><div class="skel" style="width:72%"></div><div class="skel" style="width:88%"></div></div>`; hydrateIcons(pg);
  let html; try { html = await PAGES[v](); } catch (e) { html = head(v) + `<p class="empty-s">Could not load this page: ${esc(String(e))}</p>`; }
  if (S.view !== v) return;
  pg.innerHTML = `<div class="pg">${html}</div>`;
}
const thinkHtml = (stage, ms, sub) => `<div class="think"><div class="spark">${ic("spark")}</div><div style="text-align:left"><div class="stage">${esc(stage)}</div><div class="sub">⏱ ${secs(ms)}${sub ? " · " + esc(sub) : ""}</div></div></div>`;
async function pollJob(jid, cb) { for (;;) { const j = await api("/api/jobs/" + jid); if (cb) cb(j); if (j.status !== "running") return j; await new Promise(r => setTimeout(r, 600)); } }
async function labRun({ kind, message, agent = "auto", mode = "auto" }, cb) {
  const fd = new FormData(); fd.append("conv", `lab:${kind}:${Date.now().toString(36)}`); fd.append("message", message); fd.append("agent", agent); fd.append("model", "auto"); fd.append("mode", mode);
  const r = await api("/api/send", { method: "POST", body: fd });
  return pollJob(r.job, cb);
}
function pickFile(multi, onFiles) { const i = document.createElement("input"); i.type = "file"; i.multiple = multi; i.accept = ".pdf,.docx,.txt,.md"; i.onchange = () => i.files.length && onFiles([...i.files]); i.click(); }

/* Agent Hub */
async function pgAgents() {
  const [info, st] = await Promise.all([api("/api/agents"), api("/api/settings")]);
  return head("agents") + `<div class="grid3">${C.hub.map(a => {
    const s = info.stats[a.id] || { requests: 0, avg_ms: 0 }, on = info.working.includes(a.id);
    const model = a.id === "image" ? st.image_model || C.media.imageModel : a.id === "video" ? st.video_model || C.media.videoModel : st["model_" + a.id] || "Auto";
    return `<div class="card2 agent" style="--c:var(${a.color})"><div class="ahead"><span class="aico">${ic(a.icon)}</span><div><b>${a.name}</b><span class="state ${on ? "on" : ""}">${on ? "Working" : "Idle"}</span></div></div><p>${a.desc}</p>
      <div class="chips">${a.caps.map(c => `<span>${c}</span>`).join("")}</div><div class="amodel">Model · <b>${esc(model)}</b></div><div class="astat"><span>${s.requests} task${s.requests === 1 ? "" : "s"}</span><span>${s.avg_ms ? secs(s.avg_ms) + " average" : "no tasks yet"}</span></div>
      <button class="ghost" data-act="open" data-id="${a.id}">Open in chat ${ic("arrow")}</button></div>`;
  }).join("")}</div>`;
}
/* Image Lab and Video Studio */
const galHtml = (items, kind) => items.length ? items.map(f => `<figure class="gi">${kind === "video" ? `<video controls preload="metadata" src="${f.url}"></video>` : `<a href="${f.url}" target="_blank" rel="noopener"><img src="${f.url}" loading="lazy" alt=""></a>`}<figcaption><span title="${esc(f.prompt || "")}">${esc((f.prompt || f.name).slice(0, 48))}</span><a href="${f.url}" download="${esc(f.name)}" title="Download">${ic("download")}</a><button data-act="reuse" data-p="${encodeURIComponent(f.prompt || "")}" title="Use this prompt again">${ic("refresh")}</button></figcaption></figure>`).join("") : `<p class="empty-s">Nothing here yet. Your creations will appear here.</p>`;
async function pgMedia(kind) {
  const [st, all] = await Promise.all([api("/api/settings"), api("/api/media")]), items = all.filter(x => x.type === kind), img = kind === "image";
  const SIZES = [["", "Default (the model decides)"], ["1024x1024", "Square · 1024×1024"], ["768x1344", "Portrait · 768×1344"], ["1344x768", "Landscape · 1344×768"]];
  return head(img ? "images" : "videos") + `<div class="lab"><div class="card2 labin"><label class="l">Describe what you want</label>
    <textarea id="labPrompt" placeholder="${img ? "A calm lake under a purple night sky, soft light…" : "A slow flight over a glowing city at dusk…"}"></textarea>
    ${img ? `<label class="l">Size</label><select id="labSize">${SIZES.map(s => `<option value="${s[0]}" ${s[0] === (st.image_size || "") ? "selected" : ""}>${s[1]}</option>`).join("")}</select>` : `<p class="amodel">Videos can take a few minutes. You can leave this page; it keeps working.</p>`}
    <div class="amodel">Model · <b>${esc(img ? st.image_model || C.media.imageModel : st.video_model || C.media.videoModel)}</b></div>
    <button id="labGo" class="gold-btn" data-act="lab" data-kind="${kind}">${ic("spark")} Generate</button></div>
    <div class="card2 labout" id="labOut"><div class="big">${ic(img ? "image" : "video")}</div><p>Your ${kind} will appear here.</p></div></div>
    <h3 class="sh">History</h3><div class="gal" id="gal">${galHtml(items, kind)}</div>`;
}
async function labGenerate(kind) {
  const p = $("labPrompt").value.trim(); if (!p) return toast("Describe what you want first");
  if (kind === "image") await jsend("/api/settings", "PUT", { image_size: $("labSize").value });
  $("labGo").disabled = true;
  const j = await labRun({ kind, message: p, mode: kind }, j => { if ($("labOut") && j.status === "running") $("labOut").innerHTML = thinkHtml(j.stage, j.elapsed_ms, kind === "video" ? "videos can take a few minutes" : ""); });
  if ($("labGo")) $("labGo").disabled = false;
  if (!$("labOut")) return toast(j.status === "done" ? `✓ Your ${kind} is ready in ${VIEWS[kind === "image" ? "images" : "videos"].title}` : "Generation did not finish");
  const f = (j.files || []).find(x => x.type);
  $("labOut").innerHTML = j.status === "done" && f ? (f.type === "video" ? `<video controls src="${f.url}"></video>` : `<img src="${f.url}" alt="">`) + `<div class="rowx"><a class="ghost" href="${f.url}" download="${esc(f.name)}">${ic("download")} Download</a><span class="badge">${esc(f.model)}</span></div>`
    : `<div class="big">${ic("spark")}</div><p>${esc(j.error || j.text || "Something went wrong.")}</p>`;
  const all = await api("/api/media"); if ($("gal")) $("gal").innerHTML = galHtml(all.filter(x => x.type === kind), kind);
}
/* Document Studio */
const libHtml = docs => docs.length ? docs.map(f => `<div class="dcard"><span class="di">${ic("doc")}</span><div><b>${esc(f.name)}</b><small>${f.name.split(".").pop().toUpperCase()} · ${ago(f.ts)}</small></div><div class="btns">${f.name.endsWith(".pdf") ? `<button data-act="preview" data-url="${f.url}">Preview</button>` : ""}<a href="${f.url}" download>Download</a></div></div>`).join("") : `<p class="empty-s">No documents yet. Create your first one on the left.</p>`;
async function pgDocs() {
  const docs = (await api("/api/media")).filter(x => !x.type);
  return head("documents") + `<div class="two"><div class="stack"><div class="card2 labin"><label class="l">What should the document be about?</label><textarea id="docPrompt" placeholder="Study notes on flip-flops, with examples…"></textarea>
    <div class="seg" id="docSeg">${["PDF", "DOCX"].map(f => `<button data-act="fmt" data-f="${f}" class="${S.docFmt === f ? "on" : ""}">${f}</button>`).join("")}</div>
    <button id="docGo" class="gold-btn" data-act="doc">${ic("spark")} Create document</button><div id="docOut"></div></div>
    <div class="drop" id="drop" data-act="kb-add">${`<div class="big">${ic("attach")}</div>`}<b>Add notes to your Knowledge</b><br><small>Drop a PDF, DOCX or TXT here, or click to choose. The Study agent can then answer from it.</small></div></div>
    <div><h3 class="sh" style="margin-top:0">Library</h3><div class="lib" id="lib">${libHtml(docs)}</div><div id="docPrev"></div></div></div>`;
}
async function docGenerate() {
  const p = $("docPrompt").value.trim(); if (!p) return toast("Tell me what the document is about");
  $("docGo").disabled = true;
  const j = await labRun({ kind: "document", message: `${p}\n\nCreate it as a ${S.docFmt}.`, agent: "document", mode: "chat" }, j => { if ($("docOut") && j.status === "running") $("docOut").innerHTML = thinkHtml(j.stage, j.elapsed_ms); });
  if ($("docGo")) $("docGo").disabled = false;
  if (!$("docOut")) return toast(j.status === "done" ? "✓ Your document is ready in Document Studio" : "Document did not finish");
  const f = (j.files || [])[0];
  $("docOut").innerHTML = j.status === "done" && f ? `<div class="docs" style="max-width:none">${docCards([f])}</div>` : `<p class="empty-s">${esc(j.error || "Something went wrong.")}</p>`;
  if (f && f.name.endsWith(".pdf")) $("docPrev").innerHTML = `<iframe class="prev" src="${f.url}"></iframe>`;
  $("lib").innerHTML = libHtml((await api("/api/media")).filter(x => !x.type));
}
/* Research Lab */
const srcCards = text => { const m = text.match(/📚 Sources: (.*)$/m); return m ? `<div class="srcs">${m[1].split("; ").map(s => { const r = s.match(/^(.*) \(part (\d+)\)$/); return `<div class="src">${ic("book")}<div>${esc(r ? r[1] : s)}<small>${r ? "part " + r[2] : ""}</small></div></div>`; }).join("")}</div>` : ""; };
const stripSrc = t => t.replace(/\n*📚 Sources: .*$/m, "");
async function pgResearch() {
  const hist = await api("/api/lab/research");
  return head("research") + `<div class="card2 labin"><label class="l">What do you want to explore?</label><textarea id="resQ" placeholder="How do JK flip-flops avoid the invalid state?"></textarea>
    <div class="rowx"><div class="seg" id="resSeg">${[["research", "General knowledge"], ["study", "My notes"]].map(s => `<button data-act="src" data-s="${s[0]}" class="${S.resSrc === s[0] ? "on" : ""}">${s[1]}</button>`).join("")}</div>
    <button id="resGo" class="gold-btn" data-act="research">${ic("search")} Start research</button></div></div><div id="resOut" style="margin-top:18px"></div>
    <h3 class="sh">Earlier research</h3><div class="hist">${hist.length ? hist.map(h => `<details><summary>${ic("research")} <b>${esc(h.question.slice(0, 80))}</b> · ${ago(h.ts)}</summary><div class="body">${md(stripSrc(h.answer))}</div>${srcCards(h.answer)}</details>`).join("") : `<p class="empty-s">Nothing yet. Your research will be saved here.</p>`}</div>`;
}
async function researchGo() {
  const q = $("resQ").value.trim(); if (!q) return toast("Type a topic first");
  $("resGo").disabled = true; $("resOut").innerHTML = `<div class="card2">${thinkHtml("Starting", 0)}</div>`;
  const j = await labRun({ kind: "research", message: q, agent: S.resSrc, mode: "chat" }, j => { if ($("resOut") && j.status === "running") $("resOut").innerHTML = `<div class="card2">${thinkHtml(j.stage, j.elapsed_ms)}<div class="body" style="margin-top:10px">${md(j.text)}</div></div>`; });
  if ($("resGo")) $("resGo").disabled = false;
  if (!$("resOut")) return toast(j.status === "done" ? "✓ Research finished" : "Research did not finish");
  $("resOut").innerHTML = j.status === "done" ? `<div class="card2"><div class="body">${md(stripSrc(j.text))}</div>${srcCards(j.text)}<div class="acts"><span>⏱ ${secs(j.elapsed_ms)}</span><span class="badge">${(j.agents || []).join(", ")}</span></div></div>` : `<div class="card2"><p>${esc(j.error || "Something went wrong.")}</p></div>`;
}
/* Knowledge */
async function pgKnow() {
  const d = await api("/api/knowledge");
  return head("knowledge") + `<div class="drop" data-act="kb-add"><div class="big">${ic("attach")}</div><b>Add notes</b><br><small>Drop PDF, DOCX, TXT or MD files here, or click to choose. Untick a file to pause it.</small></div>
    <h3 class="sh">Your documents (${d.length})</h3><div class="lib">${d.length ? d.map(x => `<div class="kdoc"><span class="ki">${ic("book")}</span><div><b>${esc(x.name)}</b><small>${x.n} part${x.n === 1 ? "" : "s"} · ${Math.round(x.chars / 1000)}k characters</small></div>
      <label class="toggle" title="Use this file for answers"><input type="checkbox" data-act="kb-on" data-id="${x.id}" ${x.enabled ? "checked" : ""}><i></i></label><div class="btns"><button data-act="kb-rep" data-id="${x.id}">Update</button><button class="del" data-act="kb-del" data-id="${x.id}">Delete</button></div></div>`).join("") : `<p class="empty-s">No notes yet. Add your first file above.</p>`}</div>`;
}
async function kbUpload(files) {
  const fd = new FormData(); files.forEach(f => fd.append("files", f)); toast("Reading your files…");
  const r = await api("/api/knowledge", { method: "POST", body: fd }); const bad = r.filter(x => x.error); toast(bad.length ? `${bad[0].name}: ${bad[0].error}` : "Added ✓");
  if (S.view === "knowledge") renderPage("knowledge");
}
/* Usage */
async function pgUsage() {
  const u = await api("/api/usage"), mx = Math.max(1, ...u.by_model.map(m => m.n)), ag = Object.entries(u.by_agent).sort((a, b) => b[1] - a[1]), ax = Math.max(1, ...ag.map(a => a[1]));
  const bars = (rows, max, fmt) => rows.length ? `<div class="bars">${rows.map(r => `<div class="br"><span title="${esc(r[0])}">${esc(r[0])}</span><i><b style="width:${Math.max(4, r[1] / max * 100)}%"></b></i><span>${fmt(r)}</span></div>`).join("")}</div>` : `<p class="empty-s">Nothing to show yet.</p>`;
  return head("usage") + `<div class="stats"><div class="stat"><small>Total requests</small><b>${u.requests}</b></div><div class="stat"><small>Total tokens</small><b>${u.tokens.toLocaleString()}</b></div><div class="stat"><small>Requests (24h)</small><b>${u.requests_24h}</b></div><div class="stat"><small>Tokens (24h)</small><b>${u.tokens_24h.toLocaleString()}</b></div><div class="stat"><small>Average response</small><b>${secs(u.avg_ms)}</b></div></div>
    <h3 class="sh">Models used</h3><div class="card2">${bars(u.by_model.map(m => [m.model, m.n, m.t]), mx, r => r[1] + " req")}</div>
    <h3 class="sh">Agent activity</h3><div class="card2">${bars(ag, ax, r => r[1] + (r[1] === 1 ? " task" : " tasks"))}</div>
    <p class="empty-s">Tokens come from the provider when reported, otherwise they are estimated. For quotas and billing, check your FreeLLMAPI dashboard.</p>`;
}
/* Settings */
async function pgSettings() {
  const st = await api("/api/settings"), ags = ["manager", ...C.agents.filter(a => a.id !== "auto").map(a => a.id)];
  const opts = sel => `<option value="auto">Auto</option>` + S.models.map(m => `<option ${m === sel ? "selected" : ""}>${esc(m)}</option>`).join("");
  return head("settings") + `<h3 class="sh">Connection</h3><div class="card2 conn"><span class="dot ${S.models.length ? "" : "bad"}"></span><div style="flex:1"><b>${S.models.length ? "Connected to FreeLLMAPI" : "Not connected"}</b><div class="amodel">${S.models.length ? S.models.length + " models available" : esc(S.modelsErr || "Check your .env file and that FreeLLMAPI is running.")}</div></div><button class="ghost" data-act="models">${ic("refresh")} Refresh models</button></div>
    <h3 class="sh">Model for each agent (used when the model menu is on Auto)</h3><div class="card2"><div class="sgrid">${ags.map(a => `<div><label>${a[0].toUpperCase() + a.slice(1)}</label><select data-agent="${a}">${opts(st["model_" + a])}</select></div>`).join("")}</div></div>
    <h3 class="sh">Images and videos</h3><div class="card2"><div class="sgrid"><div><label>Image model</label><input id="imgModel" class="field" placeholder="${C.media.imageModel}" value="${esc(st.image_model || "")}"></div><div><label>Image size</label><input id="imgSize" class="field" placeholder="${C.media.imageSize}" value="${esc(st.image_size || "")}"></div><div><label>Video model</label><input id="vidModel" class="field" placeholder="${C.media.videoModel}" value="${esc(st.video_model || "")}"></div></div><p class="amodel" style="margin:10px 0 0">Leave a box empty to use the default shown in grey.</p></div>
    <div class="rowx" style="margin-top:18px"><button class="gold-btn" data-act="save">Save settings</button></div>`;
}
async function saveSettings() {
  const b = {}; document.querySelectorAll("[data-agent]").forEach(s => b["model_" + s.dataset.agent] = s.value === "auto" ? "" : s.value);
  b.image_model = $("imgModel").value.trim(); b.image_size = $("imgSize").value.trim(); b.video_model = $("vidModel").value.trim();
  await jsend("/api/settings", "PUT", b); toast("Saved ✓");
}
async function loadModels() { const m = await api("/api/models"); S.models = m.models; S.modelsErr = m.error || ""; $("modelSel").innerHTML = `<option value="auto">Auto (best per task)</option>` + m.models.map(x => `<option>${esc(x)}</option>`).join(""); return m; }

$("page").onclick = async e => {
  const t = e.target.closest("[data-act]"); if (!t || t.type === "checkbox") return;
  const a = t.dataset.act;
  if (a === "open") { const id = t.dataset.id; if (id === "image" || id === "video") setMode(id); else { setMode("auto"); $("agentSel").value = ["manager"].includes(id) ? "auto" : id; } go("chat"); $("input").focus(); }
  else if (a === "lab") labGenerate(t.dataset.kind);
  else if (a === "reuse") { $("labPrompt").value = decodeURIComponent(t.dataset.p); $("labPrompt").focus(); window.scrollTo(0, 0); $("page").scrollTop = 0; }
  else if (a === "fmt") { S.docFmt = t.dataset.f; document.querySelectorAll("#docSeg button").forEach(b => b.classList.toggle("on", b === t)); }
  else if (a === "doc") docGenerate();
  else if (a === "preview") $("docPrev").innerHTML = `<iframe class="prev" src="${t.dataset.url}"></iframe>`;
  else if (a === "src") { S.resSrc = t.dataset.s; document.querySelectorAll("#resSeg button").forEach(b => b.classList.toggle("on", b === t)); }
  else if (a === "research") researchGo();
  else if (a === "kb-add") pickFile(true, kbUpload);
  else if (a === "kb-rep") pickFile(false, async fs => { const fd = new FormData(); fd.append("file", fs[0]); toast("Updating…"); const r = await api(`/api/knowledge/${t.dataset.id}/replace`, { method: "POST", body: fd }); toast(r.error || "Updated ✓"); renderPage("knowledge"); });
  else if (a === "kb-del") confirmBox("Delete this document?", "Its content is removed from Arvix. Your original file is not touched.", async () => { await api("/api/knowledge/" + t.dataset.id, { method: "DELETE" }); renderPage("knowledge"); });
  else if (a === "models") { toast("Refreshing…"); await loadModels(); renderPage("settings"); }
  else if (a === "save") saveSettings();
};
$("page").onchange = e => { const t = e.target; if (t.dataset && t.dataset.act === "kb-on") jsend("/api/knowledge/" + t.dataset.id, "PATCH", { enabled: t.checked }); };
$("page").ondragover = e => { const d = e.target.closest(".drop"); if (d) { e.preventDefault(); d.classList.add("over"); } };
$("page").ondragleave = e => { const d = e.target.closest(".drop"); if (d) d.classList.remove("over"); };
$("page").ondrop = e => { const d = e.target.closest(".drop"); if (d) { e.preventDefault(); d.classList.remove("over"); kbUpload([...e.dataTransfer.files]); } };

/* ---------- voice input ---------- */
let rec;
$("mic").onclick = () => {
  if (!SR) return toast("Voice input needs Chrome or Edge");
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.interimResults = false; rec.lang = "en-IN";
  rec.onresult = e => { $("input").value += (e.results[0][0].transcript + " "); autosize(); };
  rec.onend = () => { rec = null; $("mic").classList.remove("on"); };
  rec.start(); $("mic").classList.add("on");
};

/* ---------- start ---------- */
async function init() {
  hydrateIcons(); $("brandName").textContent = C.name.toUpperCase(); document.title = C.name;
  $("modeSel").value = localStorage.arvixMode || "auto"; applyMode();
  $("agentSel").innerHTML = C.agents.map(a => `<option value="${a.id}">${a.label}</option>`).join("");
  if (localStorage.arvixSide || innerWidth <= 900) document.body.classList.add("collapsed");
  $("sideList").innerHTML = '<div class="skel"></div>'.repeat(5); $("messages").innerHTML = SKEL;
  S.watch = await api("/api/active");
  await loadSide(); await loadChat();
  const m = await loadModels();
  if (m.error) toast("Could not load models: check your .env file");
}
init();
