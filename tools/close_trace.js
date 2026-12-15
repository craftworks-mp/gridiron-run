// Close trace (Chat 7): at the same separation when the ball left, how often is a defender within reach when it gets there? node tools/close_trace.js [seed] [seasons]
const dir = process.env.GR_DIR || '..'; const { Engine, rng } = require(dir + '/engine.js'); const D = require(dir + '/data.json'); const E = Engine(D);
globalThis.PTL = []; const R = rng(+process.argv[2] || 7), NS = +process.argv[3] || 4;
function roster(lo, hi) { const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5), t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: 'OL', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; }
for (let s = 0; s < NS; s++) { const my = roster(80, 99); for (const o of E.schedule(R, 'pro')) E.playAuto(R, my, o, { diff: 'pro' }); }
const rows = PTL.filter(r => r.sT != null && r.oDf != null);
for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4.5], [4.5, 9]]) { const v = rows.filter(r => r.sT >= a && r.sT < b), sh = v.filter(r => (r.depth || 0) < 10), dp = v.filter(r => (r.depth || 0) >= 10);
  const f = x => x.length ? (100 * x.filter(r => r.oDf > -0.45).length / x.length).toFixed(0) + '% of ' + x.length : '-';
  console.log(`sep at throw ${a}-${b}: D in reach at arrival  short ${f(sh)}  10+ ${f(dp)}`); }
