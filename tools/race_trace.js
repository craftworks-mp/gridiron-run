// Race trace (Chat 7): old flat-distance margins vs the path margins, receiver and defender. node tools/race_trace.js [seed] [seasons]
const dir = process.env.GR_DIR || '..'; const { Engine, rng } = require(dir + '/engine.js'); const D = require(dir + '/data.json'); const E = Engine(D);
globalThis.PTL = []; const R = rng(+process.argv[2] || 7), NS = +process.argv[3] || 3;
function roster(lo, hi) { const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5), t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: 'OL', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; }
const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '-';
for (let s = 0; s < NS; s++) { const my = roster(80, 99); for (const o of E.schedule(R, 'pro')) E.playAuto(R, my, o, { diff: 'pro' }); }
const by = {}; for (const r of PTL) { if (r.nR == null || !r.res) continue; (by[r.res] = by[r.res] || []).push(r); }
for (const [k, v] of Object.entries(by)) console.log(k.padEnd(10), 'n', v.length, 'R old/new', avg(v.map(x => x.oR)), avg(v.map(x => x.nR)), 'D old/new', avg(v.map(x => x.oD)), avg(v.map(x => x.nD)), 'D pt s', avg(v.map(x => x.dS)), 'R pt s', avg(v.map(x => x.rS)), 'D z', avg(v.map(x => x.dz)), 'D before spot%', (100 * v.filter(x => x.dS < -0.5).length / v.length).toFixed(0), 'other D%', (100 * v.filter(x => x.near > 2.5).length / v.length).toFixed(0));
