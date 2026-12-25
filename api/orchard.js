// one endpoint: /api/orchard?a=pulse | gold | coin | ledger | tree&w= | config
const L = require("./_lib");
function send(res, code, body, age){ res.statusCode = code; res.setHeader("content-type", "application/json; charset=utf-8"); res.setHeader("access-control-allow-origin", "*");
  res.setHeader("cache-control", age ? "public, max-age=0, must-revalidate" : "no-store"); if (age) res.setHeader("vercel-cdn-cache-control", "max-age=" + age + ", stale-while-revalidate=" + age * 2); res.end(JSON.stringify(body)); }
const q = (req, k) => (new URL(req.url, "http://x").searchParams.get(k) || "").trim();
const A = {
  async pulse(){ return [200, await L.pulse(), 5]; },
  async gold(){ return [200, await L.gold(), 20]; },
  async coin(){ return [200, await L.orchard(), 15]; },
  async ledger(){ return [200, await L.ledger(), 10]; },
  async tree(req){ return [200, await L.tree(q(req, "w")), 10]; },
  async config(){ return [200, { launch: !!process.env.ORCHARD_MINT, mint: process.env.ORCHARD_MINT || null, keeper: process.env.ORCHARD_KEEPER || null }, 60]; },
};
module.exports = async (req, res) => { const a = A[q(req, "a")]; if (!a) return send(res, 400, { error: "unknown action" });
  try { const [code, b, age] = await a(req); send(res, code, b, code === 200 ? age : 0); } catch (e) { send(res, e.status === 400 ? 400 : 502, { error: (e && e.message) || "unavailable right now" }); } };
