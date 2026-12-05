"use strict";
const $ = id => document.getElementById(id);
const SEV_COLOR = {Critical: "#ff2e63", High: "#ff9f1c", Medium: "#facc15", Low: "#34d399"};
const SEV_ORDER = {Critical: 0, High: 1, Medium: 2, Low: 3};
const POLL_MS = 30000;
const state = {items: [], q: "", cat: "", sev: ""};

// Ikony inline SVG. Każda kategoria i krytyczność ma ikonę automatycznie (nieznana kategoria -> Incident).
const ICONS = {
  "Data Breach": '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3M12 15v3"/>',
  "Phishing": '<rect x="3" y="4" width="15" height="10" rx="2"/><path d="M3 6l7.5 5L18 6M20 12v6a3 3 0 1 1-6 0"/>',
  "Vulnerability": '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16.5v.01"/>',
  "Ransomware": '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v3"/>',
  "Incident": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/>',
  summary: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 19h4"/>',
  rec: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  Critical: '<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/>',
  High: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  Medium: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16v.01"/>',
  Low: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
};

// Defang: hxxp[:]//, [.] w domenach/IP/URL (idempotentne)
const defang = v => String(v)
  .replace(/https?(?::|\[:\])\/\//gi, m => (/s/i.test(m[4]) ? "hxxps" : "hxxp") + "[:]//")
  .replace(/\[\.\]|\./g, "[.]");
const iocText = i => (["domain", "ip", "url"].includes(i.type) ? defang(i.value) : String(i.value));

// Tylko https; reszta -> zwykły tekst (bez klikalnego linku)
const safeUrl = u => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };
const srcName = s => (typeof s === "string" ? s : s.name || "źródło");

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function icon(name, cls = "ico") {
  const t = document.createElement("template");
  t.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.Incident}</svg>`;
  return t.content.firstChild;
}

function lbl(text, ic) {
  const d = el("div", "lbl");
  d.append(icon(ic), text);
  return d;
}

function tag(cls, ic, text) {
  const s = el("span", "tag " + cls);
  s.append(icon(ic, "ico sm"), text);
  return s;
}

function btn(text, onClick) {
  const b = el("button", "btn");
  b.type = "button";
  b.append(icon("copy"), text);
  b.addEventListener("click", onClick);
  return b;
}

function srcEl(s) {
  const url = typeof s === "string" ? null : safeUrl(s.url);
  if (!url) return el("span", "src", srcName(s));
  const a = el("a", "src", srcName(s));
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer nofollow";
  a.append(icon("ext"));
  return a;
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.id);
  toast.id = setTimeout(() => t.classList.remove("show"), 1600);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = el("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast("Skopiowano zneutralizowane IoC");
}

function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "n/a";
  const opts = String(iso).length <= 10 ? {dateStyle: "medium"} : {dateStyle: "medium", timeStyle: "short"};
  return d.toLocaleString("pl-PL", {...opts, timeZone: "Europe/Warsaw"});
}

function card(n) {
  const c = el("article", "card");
  c.style.setProperty("--sev", SEV_COLOR[n.severity] || "#a855f7");

  const head = el("div", "head");
  head.append(icon(n.category, "ico big"), el("h2", "", n.title));

  const okSt = String(n.status).startsWith("Confirmed");
  const tags = el("div", "row");
  tags.append(
    tag(okSt ? "ok" : "pend", okSt ? "ok" : "warn", n.status),
    el("span", "tag", n.category),
    tag("sev", n.severity, n.severity)
  );
  c.append(head, tags, el("p", "sevnote", n.severityNote));

  const info = el("div", "info");
  info.append(icon("clock"), fmtDate(n.published));
  const srcs = el("div", "srcs");
  srcs.append(icon("link"));
  (n.sources || []).forEach(s => srcs.append(srcEl(s)));
  c.append(info, srcs);

  c.append(lbl("Summary", "summary"), el("p", "", n.summary));
  c.append(lbl("Recommendation", "rec"), el("p", "rec", n.recommendation));

  if (n.iocs && n.iocs.length) {
    const box = el("div", "iocs");
    box.append(lbl("IoC (defanged)", "copy"));
    n.iocs.forEach(i => {
      const txt = iocText(i);
      const r = el("div", "ioc");
      r.append(el("small", "", i.type), el("code", "", txt), btn("kopiuj", () => copy(txt)));
      box.append(r);
    });
    if (n.iocs.length > 1) box.append(btn("kopiuj wszystkie", () => copy(n.iocs.map(iocText).join("\n"))));
    c.append(box);
  }
  return c;
}

function render() {
  const q = state.q.trim().toLowerCase();
  const list = state.items.filter(n =>
    (!state.cat || n.category === state.cat) &&
    (!state.sev || n.severity === state.sev) &&
    (!q || [n.title, n.summary, n.recommendation, n.category, (n.sources || []).map(srcName).join(" "), (n.iocs || []).map(i => i.value).join(" ")]
      .join(" ").toLowerCase().includes(q))
  ).sort((a, b) => new Date(b.published) - new Date(a.published) || SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

  $("grid").replaceChildren(...list.map(card));
  $("count").textContent = list.length;
  $("empty").hidden = list.length > 0;
}

const keyOf = n => n.id || n.title + n.published;

async function load(first) {
  try {
    const res = await fetch(`news.json?t=${Date.now()}`, {cache: "no-store"});
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const items = Array.isArray(data) ? data : data.items || [];
    const known = new Set(state.items.map(keyOf));
    if (first || items.some(n => !known.has(keyOf(n)))) {
      state.items = items;
      render();
    }
  } catch (err) {
    if (first) {
      $("empty").textContent = "Nie można wczytać news.json (uruchom przez http://localhost, nie file://).";
      $("empty").hidden = false;
    }
  }
}

function init() {
  $("q").addEventListener("input", e => { state.q = e.target.value; render(); });
  $("cat").addEventListener("change", e => { state.cat = e.target.value; render(); });
  $("sev").addEventListener("change", e => { state.sev = e.target.value; render(); });
  const tick = () => ($("clock").textContent = new Date().toLocaleTimeString("pl-PL", {timeZone: "Europe/Warsaw"}));
  tick();
  setInterval(tick, 1000);
  load(true);
  setInterval(load, POLL_MS);
}
init();
