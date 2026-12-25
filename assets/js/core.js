// orchard · shared: live data, formatting, the clock, the terminal
export const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
export const CFG = window.ORCHARD_CONFIG || {};
export const OZ_G = 31.1034768, SUPPLY = 1e9, XAUT0 = "AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P";
const cache = {};
export async function api(a, p){ const qs = new URLSearchParams(Object.assign({ a }, p || {})).toString(), k = qs;
  if (cache[k] && Date.now() - cache[k].t < 8000) return cache[k].v;
  const r = await fetch("/api/orchard?" + qs, { headers: { accept: "application/json" } }); const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error((j && j.error) || "unavailable right now"); cache[k] = { t: Date.now(), v: j }; return j; }
export const D = "—";
export const fmt = {
  usd: (v, d) => v == null || !isFinite(v) ? D : "$" + (+v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }),
  short: v => { if (v == null || !isFinite(v)) return D; const a = Math.abs(v); return "$" + (a >= 1e9 ? (v / 1e9).toFixed(2) + "B" : a >= 1e6 ? (v / 1e6).toFixed(2) + "M" : a >= 1e3 ? (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K" : v.toFixed(2)); },
  num: (v, d) => v == null || !isFinite(v) ? D : (+v).toLocaleString("en-US", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }),
  pct: v => v == null || !isFinite(v) ? D : (v > 0 ? "+" : "") + v.toFixed(2) + "%",
  g: v => v == null || !isFinite(v) ? D : v >= 100 ? v.toFixed(0) + " g" : v >= 1 ? v.toFixed(2) + " g" : v >= .01 ? v.toFixed(3) + " g" : (v * 1000).toFixed(2) + " mg",
  short4: a => a ? a.slice(0, 4) + "…" + a.slice(-4) : D };
export const cls = (el, v) => { if (!el) return; el.classList.remove("up", "dn"); if (v > 0) el.classList.add("up"); else if (v < 0) el.classList.add("dn"); };
export const set = (id, v) => { const e = typeof id === "string" ? document.getElementById(id) : id; if (e) e.textContent = v; return e; };

export function clock(){ const u = $("#utc"), c = $("#cd"); const tick = () => { const d = new Date(); if (u) u.textContent = d.toISOString().slice(11, 19);
    if (c) { const left = 3600 - (d.getUTCMinutes() * 60 + d.getUTCSeconds()); c.textContent = String(Math.floor(left / 60) % 60).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0"); } };
  tick(); setInterval(tick, 1000); }
export function navSolid(){ const n = $("#nav"); if (!n) return; const f = () => n.classList.toggle("solid", scrollY > 30); f(); addEventListener("scroll", f, { passive: true }); }
let tt; export function toast(m){ const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600); }
export async function sha256(s){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return new Uint8Array(b); }
export const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
export const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function randomWallet(){ const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(44)); for (let i = 0; i < 44; i++) s += A[r[i] % 58]; return s; }
export async function connect(){ const p = (window.phantom && window.phantom.solana) || window.solflare || window.backpack || window.solana;
  if (!p || !p.connect) throw new Error("no Solana wallet found in this browser"); const r = await p.connect(); const k = (r && r.publicKey) || p.publicKey; return k.toString(); }
export function reveal(){ const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" }); $$(".rv").forEach(e => io.observe(e)); }

// the terminal: / opens it anywhere
export const term = { cmds: {}, hist: [], hi: 0,
  add(name, help, fn){ this.cmds[name] = { help, fn }; },
  print(s){ const o = $("#tout"); if (!o) return; o.insertAdjacentHTML("beforeend", s + "\n"); o.scrollTop = o.scrollHeight; },
  esc: s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])),
  open(){ const t = $("#term"); t.classList.add("on"); setTimeout(() => $("#tin").focus(), 30); },
  close(){ $("#term").classList.remove("on"); $("#tin").blur(); },
  async run(line, quiet){ line = String(line || "").trim(); if (!line) return; if (!quiet) this.print("<b>›</b> <i>" + this.esc(line) + "</i>"); this.hist.push(line); this.hi = this.hist.length;
    const [c, ...a] = line.split(/\s+/), k = this.cmds[c.toLowerCase()]; if (!k) return this.print("not a command. type help");
    try { const r = await k.fn(a); if (r) this.print(r); } catch (e) { this.print("error: " + this.esc(e.message || e)); } },
  init(){ const f = $("#tf"), i = $("#tin"); if (!f) return;
    this.add("help", "list commands", () => Object.entries(this.cmds).map(([n, c]) => "  <i>" + n.padEnd(10) + "</i>" + c.help).join("\n"));
    this.add("clear", "clear the screen", () => { $("#tout").innerHTML = ""; });
    this.add("goto", "goto <section>", a => { const s = document.getElementById(a[0] || ""); if (!s) return "sections: " + $$("main section[id]").map(s => s.id).join(", "); s.scrollIntoView({ behavior: "smooth" }); this.close(); });
    this.add("time", "UTC time and the next harvest", () => { const d = new Date(), left = 3600 - (d.getUTCMinutes() * 60 + d.getUTCSeconds()); return d.toISOString().slice(11, 19) + " UTC · next :00 in " + Math.floor(left / 60) + "m " + left % 60 + "s"; });
    f.addEventListener("submit", e => { e.preventDefault(); const v = i.value; i.value = ""; this.run(v); });
    i.addEventListener("keydown", e => { if (e.key === "ArrowUp") { this.hi = Math.max(0, this.hi - 1); i.value = this.hist[this.hi] || ""; e.preventDefault(); } if (e.key === "ArrowDown") { this.hi = Math.min(this.hist.length, this.hi + 1); i.value = this.hist[this.hi] || ""; }
      if (e.key === "Tab") { e.preventDefault(); const m = Object.keys(this.cmds).filter(n => n.startsWith(i.value)); if (m.length === 1) i.value = m[0] + " "; else if (m.length) this.print(m.join("  ")); } if (e.key === "Escape") this.close(); });
    addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); this.open(); } if (e.key === "Escape") this.close(); });
    const b = $("#tbtn"); if (b) b.addEventListener("click", () => this.open());
    this.print("<b>orchard</b> keeper console. type <i>help</i>. press esc to close."); } };
