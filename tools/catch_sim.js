// Catch system check (12/10): league YAC per catch, yards per pass, and how often each throw type, placement and catch type shows up.
// node tools/catch_sim.js [seed] [seasons]   (average-to-elite rosters on Pro; compare against main for the YAC hold)
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const R = rng(+process.argv[2] || 7), N = +process.argv[3] || 60;
function roster(lo, hi) { const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5); const t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: t.city + ' O-Line', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; }
let comp = 0, yac = 0, pass = 0, py = 0, big = 0; const cnt = { throwT: {}, place: {}, catchT: {}, incPlace: {} };
const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
for (let s = 0; s < N; s++) { const my = roster(...[[62, 78], [80, 90], [92, 99]][s % 3]);
  for (const o of E.schedule(R, 'pro')) { const r = E.playAuto(R, my, o, { diff: 'pro' });
    for (const e of r.events) { if (e.kind !== 'play' || e.type !== 'pass' || e.result === 'sack' || e.result === 'scramble') continue; pass++; py += e.yards || 0;
      if (e.throwT) bump(cnt.throwT, e.throwT);
      if (e.result === 'complete') { comp++; yac += e.yac || 0; if ((e.yards || 0) >= 20) big++; if (e.place) bump(cnt.place, e.place); if (e.catchT) bump(cnt.catchT, e.catchT); }
      else if (e.place) bump(cnt.incPlace, e.place); } } }
const pct = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / Object.values(o).reduce((a, b) => a + b, 0) * 100).toFixed(1) + '%').join(', ');
console.log('passes', pass, 'yds/att', (py / pass).toFixed(2), 'comp%', (comp / pass * 100).toFixed(1), 'yac/catch', (yac / comp).toFixed(2), '20+ catches', (big / comp * 100).toFixed(1) + '%');
for (const k in cnt) if (Object.keys(cnt[k]).length) console.log(k + ':', pct(cnt[k]));
