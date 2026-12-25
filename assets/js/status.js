// orchard · status: every live source, checked from here
import { $, api, clock, navSolid, term, fmt } from "./core.js";
clock(); navSolid(); term.init();
const checks = [
  ["Solana RPC", "slot, tps", async () => { const p = await api("pulse"); return "slot " + fmt.num(p.slot) + " · " + fmt.num(p.tps) + " tps"; }],
  ["SOL price", "Jupiter", async () => { const p = await api("pulse"); if (!p.sol) throw new Error("no price"); return fmt.usd(p.sol); }],
  ["Gold market", "Jupiter · XAUt0", async () => { const g = await api("gold"); if (!g.perOz) throw new Error("no price"); return fmt.usd(g.perOz) + " / oz"; }],
  ["Gold mint", "XAUt0 mint account", async () => { const g = await api("gold"); if (!g.chain) throw new Error("can't read the mint"); return g.chain.program + " · " + fmt.num(g.chain.supply, 2) + " oz on Solana"; }],
  ["$ORCHARD", "the coin", async () => { const c = await api("coin"); return c.live ? (c.coin ? fmt.usd(c.coin.price, 8) : "set, not indexed yet") : "not launched yet"; }, true],
  ["Ledger", "the keeper's record", async () => { const l = await api("ledger"); return l.live ? l.hours.length + " hours" : "waiting for the first harvest"; }, true],
  ["3D", "WebGL in this browser", async () => { const c = document.createElement("canvas"); if (!(c.getContext("webgl2") || c.getContext("webgl"))) throw new Error("no WebGL"); return "ready"; }],
  ["SHA-256", "for your plant", async () => { await crypto.subtle.digest("SHA-256", new Uint8Array(1)); return "ready"; }]];
(async () => { const box = $("#st"); let bad = 0;
  box.innerHTML = checks.map(([n, w], i) => `<div id="c${i}"><span class="chk"><i></i></span><span><b>${n}</b> · ${w}</span><span>checking…</span><span></span></div>`).join("");
  await Promise.all(checks.map(async ([n, w, fn, soft], i) => { const t = performance.now(), row = $("#c" + i);
    try { const r = await fn(); row.children[0].className = "chk y"; row.children[2].textContent = r; } catch (e) { bad++; row.children[0].className = "chk n"; row.children[2].textContent = e.message || "not answering"; }
    row.children[3].textContent = Math.round(performance.now() - t) + " ms"; }));
  $("#sum").textContent = bad ? bad + " not answering right now. The page shows — wherever it can't read." : "Everything answering."; })();
