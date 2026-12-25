// orchard · the home page: the world, the intro, the hour, your tree, the numbers, the gold, the ledger
import { World, traits, growthOf, stageOf, STAGES } from "./world.js";
import { Score } from "./sound.js";
import { $, $$, api, fmt, set, cls, clock, navSolid, toast, sha256, hex, B58, randomWallet, connect, reveal, term, CFG, OZ_G, SUPPLY, D } from "./core.js";

const Q = new URLSearchParams(location.search), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const low = Q.has("lowfx") || (navigator.hardwareConcurrency || 8) < 4 || innerWidth <= 700;
const W = new World($("#world"), { low, keep: true }); window.__orchard = W;
const S = new Score(); const live = { gold: null, sol: null, ledger: null, wallet: null, hours: 0 };
clock(); navSolid(); term.init(); reveal();

// ---- sound toggle; the first touch anywhere wakes audio
const sb = $("#snd"); sb.classList.toggle("off", !S.on);
sb.addEventListener("click", () => { const on = S.toggle(); sb.classList.toggle("off", !on); if (on) { S.wake(); S.bed(); } toast(on ? "sound on" : "sound off"); });
const wake = () => { if (S.wake() && !introOn) S.bed(); removeEventListener("pointerdown", wake); removeEventListener("keydown", wake); };
addEventListener("pointerdown", wake); addEventListener("keydown", wake);

// ---- the render loop (paused when the tab is hidden)
let raf = 0; const loop = now => { W.frame(now); raf = requestAnimationFrame(loop); };
document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop); });

// ---- intro: a coin drops, lands, a sprout comes up, its top leaf turns gold, the orchard appears
let introOn = false;
function playIntro(){ const box = $("#intro"), lines = $$("#intro .ln"), dur = 7600; introOn = true; box.hidden = false; document.body.classList.add("intro"); $("#intro .bk").style.opacity = 1;
  const cues = [[.06, "drop"], [.22, "land"], [.32, "grow"], [.6, "gold"]], fired = new Set(); let t0 = null, done = false;
  const finish = () => { if (done) return; done = true; introOn = false; W.intro(null); document.body.classList.remove("intro"); $("#intro .bk").style.opacity = 0; lines.forEach(l => l.classList.remove("on"));
    document.documentElement.classList.remove("i"); setTimeout(() => { box.hidden = true; }, 1400); sessionStorage.setItem("orchard:intro", "1"); if (S.ctx) S.bed(); };
  $("#skip").onclick = finish; $("#tap").onclick = e => { e.stopPropagation(); S.on = true; localStorage.setItem("orchard:snd", "on"); sb.classList.remove("off"); S.wake(); $("#tap").remove(); };
  if (S.ctx) $("#tap").remove();
  const step = now => { if (done) return; if (t0 == null) t0 = now; const t = Math.min(1, (now - t0) / dur); W.intro(t);
    $("#intro .bk").style.opacity = t < .05 ? 1 : Math.max(0, 1 - (t - .05) / .12);
    lines.forEach(l => l.classList.toggle("on", t >= +l.dataset.at && t < +l.dataset.at + .2));
    cues.forEach(([at, n]) => { if (t >= at && !fired.has(n)) { fired.add(n); S.cue(n); } });
    if (t >= 1) return finish(); requestAnimationFrame(step); };
  requestAnimationFrame(step); }

// ---- sections drive the world
const secs = $$("main section[data-s]"), rail = $$("#rail a"), links = $$(".links a");
const hourEl = $("#hour"), grEl = $("#growth"), hsteps = $$("#hsteps .step"), hbar = $$("#hbar b"), gsteps = $$("#gsteps .step"), stg = $$("#stg i");
let lastStep = -1, lastG = -1, cur = "";
const GROW = [0, growthOf(1), growthOf(24), growthOf(168), 1], HOURS = [0, 1, 24, 168, 720];
function prog(el){ const r = el.getBoundingClientRect(); return Math.max(0, Math.min(.9999, -r.top / (r.height - innerHeight))); }
function onScroll(){ const mid = innerHeight * .5; let s = secs[0];
  for (const e of secs) { const r = e.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { s = e; break; } }
  const st = s.dataset.s; if (st !== cur) { cur = st; document.body.dataset.s = st; W.go(st); W.setGrowth(st === "tree" ? 1 : st === "growth" ? W.baseG : .62); }
  const id = s.id; rail.forEach(a => a.classList.toggle("on", a.dataset.for === id || (id === "hood" && a.dataset.for === "rules") || (id === "not" && a.dataset.for === "faq") || (id === "end" && a.dataset.for === "faq")));
  links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + id));
  if (st === "hour") { const p = prog(hourEl) * 6, i = Math.floor(p), f = p - i; W.setHour(i, f);
    hbar.forEach((b, k) => b.style.transform = "scaleX(" + (k < i ? 1 : k === i ? f : 0) + ")");
    if (i !== lastStep) { lastStep = i; hsteps.forEach((e, k) => e.classList.toggle("on", k === i)); S.cue("tick"); } }
  if (st === "growth") { const p = prog(grEl) * 5, i = Math.min(4, Math.floor(p)), f = Math.min(1, (p - i) * 1.6);
    const g = i < 4 ? GROW[i] + (GROW[i + 1] - GROW[i]) * Math.max(0, f - .6) / .4 * (f > .6 ? 1 : 0) : 1; W.setGrowth(g);
    const hrs = Math.round(i < 4 && f > .6 ? HOURS[i] + (HOURS[i + 1] - HOURS[i]) * (f - .6) / .4 : HOURS[i]);
    set("gL", hrs === 0 ? "0" : fmt.num(Math.min(hrs, 720)) + (hrs >= 720 ? "+" : "")); set("gH", hrs === 0 ? "a coin" : (1.7 * W.hero.tr.height * (.3 + .7 * g) * 10).toFixed(1) + " cm");
    if (i !== lastG) { lastG = i; gsteps.forEach((e, k) => e.classList.toggle("on", k === i)); stg.forEach((e, k) => e.classList.toggle("on", k <= i)); if (i > 0) S.cue("leaf"); } } }
addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll);

// ---- the count grid at :01 (a picture of the rule: dim squares are bags under 100,000 or programs)
{ const c = $("#cnt"); let h = ""; for (let i = 0; i < 36; i++) { const out = [3, 8, 11, 17, 22, 26, 31, 34].includes(i); h += `<i class="${out ? "out" : ""}" style="transform:scale(${out ? .7 : .55 + ((i * 37) % 11) / 22})"></i>`; } c.innerHTML = h; }

// ---- your tree
const genes = [["Stem curve", t => (t.curve * 100).toFixed(1)], ["Twist", t => (t.twist * 57.3).toFixed(0) + "°"], ["Leaf size", t => t.leaf.toFixed(2)], ["Leaf angle", t => (t.tilt * 57.3).toFixed(0) + "°"], ["Green", t => Math.round(t.hue * 360) + "°"], ["Height", t => "×" + t.height.toFixed(2)]];
const byte = [0, 2, 3, 4, 5, 7];
async function plant(w, quiet){ w = String(w || "").trim(); if (!B58.test(w)) { toast("that isn't a Solana address"); return; }
  const b = await sha256(w), h = hex(b), t = traits(b); live.wallet = w;
  W.setPlant(t, (w.slice(0, 4) + "…" + w.slice(-4) + " · ORCHARD · ").toUpperCase()); W.setGrowth(cur === "tree" ? 1 : cur === "growth" ? W.baseG : .62);
  $("#ph").innerHTML = "sha256 <b>" + h.slice(0, 16) + "</b>" + h.slice(16, 52) + "…";
  $("#pg").innerHTML = genes.map(([k, f], i) => `<div><div class="k">byte ${String(byte[i]).padStart(2, "0")} · ${k}</div><div class="v">${f(t)}</div></div>`).join("");
  $("#pw").value = w; set("pHours", "…"); set("pStage", "…"); set("pGold", "…");
  try { const r = await api("tree", { w }); live.hours = r.hours || 0; set("pHours", fmt.num(r.hours || 0)); set("pStage", STAGES[stageOf(r.hours || 0)][0]); set("pGold", r.live ? (r.gold ? fmt.g(r.gold * OZ_G) : "0 g") : "0 g · not live yet"); }
  catch (e) { set("pHours", D); set("pStage", D); set("pGold", D); }
  if (!quiet) { history.replaceState(null, "", "?w=" + w + "#tree"); term.print("planted <i>" + fmt.short4(w) + "</i> · sha256 " + h.slice(0, 12) + "…"); S.cue("leaf"); } return t; }
$("#pf").addEventListener("submit", e => { e.preventDefault(); plant($("#pw").value); });
$("#pr").addEventListener("click", () => plant(randomWallet()));
$("#pc").addEventListener("click", async () => { try { plant(await connect()); } catch (e) { toast(e.message); } });
$("#px").addEventListener("click", () => { const w = live.wallet; const txt = w ? `My $ORCHARD tree grows from ${fmt.short4(w)}. Every hour it's paid in gold, it grows a leaf. Money does grow on trees.` : "Money does grow on trees. Every hour $ORCHARD pays holders in gold.";
  open("https://x.com/intent/post?text=" + encodeURIComponent(txt) + "&url=" + encodeURIComponent(location.origin + (w ? "/?w=" + w + "#tree" : "/")), "_blank", "noopener"); });
$("#pdl").addEventListener("click", () => { const shot = new Image(); shot.onload = () => { const c = document.createElement("canvas"); c.width = 1200; c.height = 630; const x = c.getContext("2d");
    x.fillStyle = "#070504"; x.fillRect(0, 0, 1200, 630); const sw = shot.width, sh = shot.height, cw = sh * 1200 / 630 * .62, cx = W.w > 820 ? sw * .7 - cw / 2 : sw / 2 - cw / 2; x.drawImage(shot, Math.max(0, cx), 0, cw, sh, 1200 - 744, 0, 744, 630);
    const g = x.createLinearGradient(380, 0, 620, 0); g.addColorStop(0, "#070504"); g.addColorStop(1, "rgba(7,5,4,0)"); x.fillStyle = g; x.fillRect(380, 0, 240, 630); x.fillStyle = "#070504"; x.fillRect(0, 0, 400, 630);
    x.fillStyle = "#f3ede2"; x.font = "400 74px IS"; x.fillText("orchard", 64, 150); x.fillStyle = "#b3a894"; x.font = "500 22px MR"; x.fillText("Money does grow on trees.", 66, 196);
    x.font = "500 15px JB"; x.fillStyle = "#71685a"; x.fillText("WALLET", 66, 430); x.fillText("HOURS PAID", 66, 500); x.fillStyle = "#f3ede2"; x.font = "500 22px JB"; x.fillText(live.wallet ? fmt.short4(live.wallet) : "—", 66, 460); x.fillText(String(live.hours || 0), 66, 530);
    x.fillStyle = "#e7b860"; x.font = "500 14px JB"; x.fillText("ONE LEAF FOR EVERY HOUR PAID IN GOLD", 66, 584);
    const a = document.createElement("a"); a.download = "orchard-" + (live.wallet ? live.wallet.slice(0, 6) : "tree") + ".png"; a.href = c.toDataURL("image/png"); a.click(); }; shot.src = W.snapshot(); });

// ---- live data
async function pulse(){ try { const p = await api("pulse"); live.sol = p.sol; set("sSol", p.sol ? fmt.usd(p.sol) : D); } catch (e) { set("sSol", D); } }
async function gold(){ try { const g = await api("gold"); live.gold = g; const m = g.market || {}, c = g.chain;
    set("sGold", g.perOz ? fmt.usd(g.perOz, 0) : D); set("gOz", g.perOz ? fmt.usd(g.perOz) : D); set("gG", g.perGram ? fmt.usd(g.perGram) + " per gram" : "— per gram"); set("i3", g.perOz ? fmt.usd(g.perOz, 0) + " / oz" : D); set("cLive", g.perOz ? "gold " + fmt.usd(g.perOz, 0) + " / oz · live" : "gold —");
    cls(set("g24", fmt.pct(m.ch24h)), m.ch24h); cls(set("g1", fmt.pct(m.ch1h)), m.ch1h); set("gLiq", fmt.short(m.liq)); set("gHol", fmt.num(m.holders)); set("gVol", fmt.short(m.vol24h));
    set("gSup", c && c.supply != null ? fmt.num(c.supply, 2) + " oz" : D);
    const ck = (id, ok, txt) => { const e = $("#" + id); e.className = "chk " + (ok == null ? "" : ok ? "y" : "n"); e.innerHTML = "<i></i>" + txt; };
    if (c) { ck("gMint", !c.mintAuthority, c.mintAuthority ? "mint authority set · " + fmt.short4(c.mintAuthority) + " can issue more (bridged supply)" : "mint authority off");
      ck("gFrz", !c.freezeAuthority, c.freezeAuthority ? "freeze authority set · " + fmt.short4(c.freezeAuthority) + " can freeze accounts" : "freeze authority off");
      ck("gProg", !c.hooks && !c.pausable, c.program + (c.hooks ? " · transfer hook" : "") + (c.pausable ? " · pausable" : "") + (c.extensions && c.extensions.length ? " · " + c.extensions.length + " extensions" : "")); }
    else { ck("gMint", null, "mint authority · can't read the chain right now"); ck("gFrz", null, "freeze authority · can't read the chain right now"); ck("gProg", null, "token program —"); }
    set("gAt", "read " + new Date(g.at).toISOString().slice(11, 19) + " UTC"); calc(); }
  catch (e) { set("gAt", "can't read the gold right now · retrying"); set("cLive", "gold —"); } }
async function ledger(){ try { const l = await api("ledger"); live.ledger = l; const s = l.sum;
    set("sPaid", s && s.wallets != null ? fmt.num(s.wallets) : D); set("sOut", s && s.gold != null ? fmt.g(s.gold * OZ_G) : D); set("i0", l.hours[0] ? (+l.hours[0].fees).toFixed(3) + " SOL last hour" : D);
    set("lAt", l.live ? l.hours.length + " hours" : "waiting for launch");
    if (l.hours.length) $("#lRows").innerHTML = l.hours.map(h => `<tr><td><b>${new Date(h.at).toISOString().slice(5, 16).replace("T", " ")}</b></td><td>${(+h.fees).toFixed(3)} SOL</td><td>${(+h.gold).toFixed(5)} XAUt0</td><td class="hide-m">${fmt.num(h.wallets)}</td><td>${(h.txs || []).slice(0, 2).map(t => `<a href="https://solscan.io/tx/${t}" target="_blank" rel="noopener" style="text-decoration:underline">${t.slice(0, 6)}…</a>`).join(" ") || (h.note || "empty hour")}</td></tr>`).join(""); }
  catch (e) { set("lAt", "can't read the ledger right now"); } }

// ---- your numbers
const cB = $("#cBag"), cV = $("#cVol"), cE = $("#cEli"), cF = $("#cFee");
const bagOf = () => Math.round(1e5 * Math.pow(10, cB.value / 100 * 3)), volOf = () => 1e3 * Math.pow(10, cV.value / 100 * 4), feeOf = () => cF.value / 1e4;
function quote(bag, vol, eli, fee){ const dayFees = vol * fee, share = bag >= 1e5 ? bag / (eli * SUPPLY) : 0, usd = dayFees * Math.min(1, share), pg = live.gold && live.gold.perGram;
  return { dayFees, share, usd, g: pg ? usd / pg : null }; }
function calc(){ const bag = bagOf(), vol = volOf(), eli = cE.value / 100, fee = feeOf(), q = quote(bag, vol, eli, fee);
  set("cBagL", fmt.num(bag) + " · " + (bag / SUPPLY * 100).toFixed(bag / SUPPLY >= .001 ? 2 : 3) + "%"); set("cVolL", fmt.short(vol)); set("cEliL", Math.round(eli * 100) + "%"); set("cFeeL", (fee * 100).toFixed(2) + "%" + (cF.value == 30 ? " · the curve" : " · after graduation"));
  $("#cDay").innerHTML = (q.g == null ? D : fmt.g(q.g).replace(/ (m?g)$/, "<small>$1</small>")); set("cHr", q.g == null ? D : fmt.g(q.g / 24)); set("cMo", q.g == null ? D : fmt.g(q.g * 30)); set("cUsd", fmt.usd(q.usd * 30)); set("cFeeD", fmt.usd(q.dayFees));
  if (bag < 1e5) set("cHr", "under 100,000 sits out"); }
[cB, cV, cE, cF].forEach(e => e.addEventListener("input", calc)); calc();

// ---- terminal commands
term.add("gold", "live gold price", async () => { await gold(); const g = live.gold; return g && g.perOz ? `XAUt0 ${fmt.usd(g.perOz)} / oz · ${fmt.usd(g.perGram)} / g · 24h ${fmt.pct(g.market && g.market.ch24h)}` : "can't read the gold right now"; });
term.add("sol", "live SOL price", async () => { await pulse(); return live.sol ? "SOL " + fmt.usd(live.sol) : "can't read SOL right now"; });
term.add("quote", "quote <bag> <daily volume $>", a => { const bag = +String(a[0] || "1e7").replace(/[,_]/g, ""), vol = +String(a[1] || "1e5").replace(/[,_$]/g, ""), q = quote(bag, vol, .6, .003);
  return `bag ${fmt.num(bag)} · volume ${fmt.short(vol)}/day · fee 0.30% · 60% eligible\n  fees/day ${fmt.usd(q.dayFees)} · your share ${(q.share * 100).toFixed(3)}%\n  gold/day ${fmt.g(q.g)} · 30 days ${fmt.g(q.g == null ? null : q.g * 30)} (${fmt.usd(q.usd * 30)})`; });
term.add("tree", "tree <wallet> · plant a wallet", async a => { if (!a[0]) return "usage: tree <wallet address>"; await plant(a[0]); document.getElementById("tree").scrollIntoView({ behavior: "smooth" }); return ""; });
term.add("random", "plant a random wallet", async () => { await plant(randomWallet()); document.getElementById("tree").scrollIntoView({ behavior: "smooth" }); });
term.add("hour", "the six minutes of a harvest", () => ":00 collect fees\n:01 count holders (min 100,000)\n:02 split by bag\n:03 buy XAUt0 via Jupiter (≥97% of market)\n:04 send · 5 per tx · 150 per hour\n:05 write the ledger · every paid plant grows a leaf");
term.add("rules", "the ten rules", () => $$("#rules .rules div").map(d => "  " + d.querySelector("span").textContent + " " + d.querySelector("b").textContent.padEnd(14) + d.querySelector("p").textContent).join("\n"));
term.add("ledger", "the last hours", async () => { await ledger(); const l = live.ledger; return !l || !l.hours.length ? "no harvest yet. the first runs at the first :00 after launch." : l.hours.slice(0, 8).map(h => new Date(h.at).toISOString().slice(0, 16) + "  " + (+h.fees).toFixed(3) + " SOL  " + (+h.gold).toFixed(5) + " XAUt0  " + h.wallets + " wallets").join("\n"); });
term.add("ca", "the contract address", () => CFG.ca || "not launched yet. the address appears here at launch.");
term.add("sound", "sound on | off", () => { sb.click(); return S.on ? "sound on" : "sound off"; });

// ---- launch links once the address exists
if (CFG.ca) { $("#navcta").textContent = "Buy $ORCHARD"; $("#navcta").href = "https://pump.fun/coin/" + CFG.ca; $("#navcta").target = "_blank"; }

// ---- start: compile, then intro or straight in
(async () => { const w = Q.get("w"); if (w && B58.test(w)) await plant(w, true); else { const b = await sha256("orchard"); W.setPlant(traits(b), "ORCHARD · MONEY DOES GROW ON TREES · "); }
  W.R.compile(W.S, W.cam); W.frame(); onScroll(); raf = requestAnimationFrame(loop);
  const skip = reduce || Q.has("nointro") || Q.has("w") || sessionStorage.getItem("orchard:intro") || location.hash || window.scrollY > 40;
  if (!skip) playIntro(); else { introOn = false; document.documentElement.classList.remove("i"); }
  pulse(); gold(); ledger(); setInterval(pulse, 15e3); setInterval(gold, 30e3); setInterval(ledger, 30e3); })();
$("#again").addEventListener("click", e => { e.preventDefault(); scrollTo({ top: 0, behavior: "instant" }); setTimeout(() => { onScroll(); playIntro(); }, 60); });
