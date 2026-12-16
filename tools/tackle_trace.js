// After-catch tackle trace (12/15 Chat 10): every first tackle try on a catch-and-run, from the player sim. Read-only.
// node tools/tackle_trace.js [games] [seed]   mid rosters (62-78 OVR) vs Pro schedule. NFL ref: ~13% of tackle tries missed (NGS 2024).
globalThis.TKT = [];
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 40, R = rng(+process.argv[3] || 9);
function roster(lo, hi) { const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5), t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: t.city + ' O-Line', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; }
const Y = { b: [0, 0], s: [0, 0], m: [0, 0], d: [0, 0] }; let drop = 0, big = 0, cat = 0, gp = 0, pts = 0;
for (let g = 0; g < N; g++) { const r = E.playAuto(R, roster(62, 78), E.schedule(R, 'pro')[g % 17], { diff: 'pro' }); gp++; pts += (r.us || r.score && r.score[0] || 0);
  for (const p of r.events) { if (p.kind !== 'play' || p.type === 'run' || p.spike || p.kneel) continue; drop++; if ((p.yards || 0) >= 40) big++;
    if (p.result !== 'complete' || p.yac == null) continue; cat++; const dp = p.depth || 0, k = dp < 0 ? 'b' : dp < 10 ? 's' : dp < 20 ? 'm' : 'd'; Y[k][0]++; Y[k][1] += p.yac; } }
const T = TKT, pc = (a, b) => b ? (a / b * 100).toFixed(1) : '-';
console.log('first tries', T.length, 'missed', pc(T.filter(x => x.miss).length, T.length) + '%  (NFL ~13%)');
function grp(name, key) { const o = {}; for (const x of T) { const k = key(x); (o[k] = o[k] || [0, 0])[0]++; if (x.miss) o[k][1]++; }
  console.log(name); for (const k of Object.keys(o).sort()) console.log('  ', k.padEnd(18), 'share', pc(o[k][0], T.length).padStart(5), 'missed', pc(o[k][1], o[k][0]).padStart(5)); }
grp('where the tackler is', x => x.head < -0.5 ? '1 behind' : x.head < 0.3 ? '2 beside' : '3 in front');
grp('closing speed (yd/s)', x => x.close < 1 ? 'a <1 pulling away' : x.close < 3 ? 'b 1-3' : x.close < 6 ? 'c 3-6' : 'd 6+');
grp('role', x => x.role);
grp('carrier sees him', x => 'sees ' + x.sees);
grp('move', x => x.mv || 'none');
grp('try on the play', x => 'try ' + (x.n + 1));
console.log('YAC per catch by air depth behind/0-9/10-19/20+:', ['b', 's', 'm', 'd'].map(k => Y[k][0] ? (Y[k][1] / Y[k][0]).toFixed(1) : '-').join('/'), ' (NFL 2022-24 9.0/4.1/3.8/5.7)');
console.log('40+ yd dropbacks', pc(big, drop) + '%  (NFL 1.3%)', ' catches 20+ air yd', pc(Y.d[0], cat) + '% of catches (NFL 6.3%)');
