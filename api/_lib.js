// orchard · the server. Live gold (XAUt0 on Solana), the chain's pulse, and the harvest ledger. Nothing here is filled in by hand.
const JUP = "https://lite-api.jup.ag";
const WSOL = "So11111111111111111111111111111111111111112";
const XAUT0 = "AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P"; // Tether Gold, omnichain (USDT0 network), on Solana
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", TOKEN22 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const RPC = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
const OZ_G = 31.1034768;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function http(url, o, ms){ const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms || 8000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal, headers: { accept: "application/json", "content-type": "application/json" } }, o || {})); const j = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((j && (j.error || j.message)) || "http " + r.status); e.status = r.status; throw e; } return j; } finally { clearTimeout(to); } }
let rid = 0;
async function rpc(method, params){ let last; for (const u of RPC) for (let i = 0; i < 2; i++) { try { const j = await http(u, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params: params || [] }) }, 6000); if (j && j.error) throw new Error(j.error.message || "rpc error"); return j.result; } catch (e) { last = e; await sleep(200 * (i + 1)); } } throw last || new Error("can't reach " + method); }
const memo = new Map();
async function cached(k, ms, fn){ const m = memo.get(k); if (m && Date.now() - m.t < ms) return m.v; if (m && m.p) return m.p; const p = fn(); memo.set(k, Object.assign(m || {}, { p }));
  try { const v = await p; memo.set(k, { t: Date.now(), v }); return v; } catch (e) { if (m && m.v !== undefined) { memo.set(k, m); delete m.p; return m.v; } memo.delete(k); throw e; } }
const n = v => v == null || v === "" || isNaN(+v) ? null : +v;
function coin(t){ const d1 = t.stats24h || {}, h1 = t.stats1h || {};
  return { mint: t.id, sym: t.symbol, name: t.name, price: n(t.usdPrice), liq: n(t.liquidity), mcap: n(t.mcap), holders: n(t.holderCount),
    ch1h: n(h1.priceChange), ch24h: n(d1.priceChange), vol24h: (+(d1.buyVolume || 0) + +(d1.sellVolume || 0)) || null, verified: !!t.isVerified }; }
async function token(mint){ const l = await http(JUP + "/tokens/v2/search?query=" + mint); const t = Array.isArray(l) ? l.find(x => x && x.id === mint) : null; return t ? coin(t) : null; }
async function sol(){ return cached("sol", 30e3, () => token(WSOL).then(t => t && t.price)); }
// the chain's pulse
async function pulse(){ return cached("pulse", 10e3, async () => { const t0 = Date.now();
  const [slot, perf, price] = await Promise.all([rpc("getSlot", [{ commitment: "confirmed" }]), rpc("getRecentPerformanceSamples", [6]).catch(() => []), sol().catch(() => null)]);
  const secs = perf.reduce((a, p) => a + p.samplePeriodSecs, 0), txs = perf.reduce((a, p) => a + (p.numNonVoteTransactions != null ? p.numNonVoteTransactions : p.numTransactions), 0);
  return { slot, tps: secs ? Math.round(txs / secs) : null, sol: price, ms: Date.now() - t0, at: Date.now() }; }); }
// the gold: market from Jupiter, the rules of the token straight from its mint account
async function gold(){ return cached("gold", 30e3, async () => {
  const [mk, acct] = await Promise.all([token(XAUT0).catch(() => null), rpc("getAccountInfo", [XAUT0, { encoding: "jsonParsed", commitment: "confirmed" }]).catch(() => null)]);
  const v = acct && acct.value, info = v && v.data && v.data.parsed && v.data.parsed.info;
  const ext = info && Array.isArray(info.extensions) ? info.extensions.map(e => e.extension) : [];
  const chain = info ? { program: v.owner === TOKEN22 ? "Token-2022" : v.owner === TOKEN ? "SPL Token" : v.owner, decimals: info.decimals,
    supply: info.supply != null ? +info.supply / Math.pow(10, info.decimals) : null, mintAuthority: info.mintAuthority || null, freezeAuthority: info.freezeAuthority || null,
    hooks: ext.includes("transferHook"), pausable: ext.includes("pausableConfig") || ext.includes("pausable"), extensions: ext } : null;
  if (!mk && !chain) throw new Error("can't read the gold right now");
  const oz = mk && mk.price; return { mint: XAUT0, market: mk, chain, perOz: oz, perGram: oz ? oz / OZ_G : null, at: Date.now() }; }); }
// ORCHARD itself: nothing until the mint is set
async function orchard(){ const m = process.env.ORCHARD_MINT; if (!m) return { live: false };
  return cached("orchard", 20e3, async () => ({ live: true, coin: await token(m) })); }
// the ledger: written by the keeper into Upstash; empty until the first harvest
const UP = () => process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
async function up(cmd){ const r = await http(process.env.UPSTASH_REDIS_REST_URL, { method: "POST", headers: { authorization: "Bearer " + process.env.UPSTASH_REDIS_REST_TOKEN, "content-type": "application/json" }, body: JSON.stringify(cmd) }); return r && r.result; }
async function ledger(){ if (!UP()) return { live: false, hours: [], sum: null };
  return cached("ledger", 15e3, async () => { const [rows, sum] = await Promise.all([up(["LRANGE", "orchard:hours", 0, 47]), up(["GET", "orchard:sum"])]);
    return { live: true, hours: (rows || []).map(r => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean), sum: sum ? JSON.parse(sum) : null }; }); }
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function tree(w){ w = String(w || "").trim(); if (!B58.test(w)) throw Object.assign(new Error("that isn't a Solana address"), { status: 400 });
  if (!UP()) return { wallet: w, live: false, hours: 0, gold: 0 };
  return cached("tree:" + w, 15e3, async () => { const r = await up(["HGETALL", "orchard:w:" + w]); const o = {}; for (let i = 0; r && i < r.length; i += 2) o[r[i]] = r[i + 1];
    return { wallet: w, live: true, hours: +(o.hours || 0), gold: +(o.gold || 0), last: o.last || null }; }); }
module.exports = { pulse, gold, orchard, ledger, tree, memo, XAUT0, OZ_G };
