// Familiarity tuning (Update 1 Chat C): wins/17 for gameday sets 10/12/14 vs no set (the pre-playbook engine),
// on paired avg-roster seasons (calib.js 'avg', Pro). node tools/fam_tune.js [seasons] [K] [CAP] [REP] [FREE]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const [S = 150, K, CAP, REP, FREE, S12, S14] = process.argv.slice(2).map(Number), STEP = isNaN(S12) || S12 == null ? null : [S12, S14];
if (process.env.OPP) E.DIFF.pro.opp = +process.env.OPP;
if (process.env.MIX) Object.assign(E.BOOK_MIX, JSON.parse(process.env.MIX));
if (K != null && !isNaN(K)) E.setFam(K, CAP, REP, isNaN(FREE) ? null : FREE, STEP);
const R0 = rng(777), seasons = [];
for (let s = 0; s < S; s++) {
  const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= 62 && p.ovr <= 78); return c[Math.floor(R0() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= 52 && t.ol <= 73), t = ts[Math.floor(R0() * ts.length)];
  const ro = { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: 'OL', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb, fk: t.fk, season: t.season } };
  seasons.push({ ro, sch: E.schedule(R0, 'pro'), tn: E.TN(t.fk, t.season), seed: Math.floor(R0() * 1e9) });
}
const out = [];
for (const size of [0, 10, 12, 14]) { let w = 0, g = 0, fam = 0, sn = 0, ypp = 0; const wk = [];
  seasons.forEach((se, i) => { const book = size ? E.autoBook(E.STARTER, size, se.tn, 'ft' + i) : null; let sw = 0;
    se.sch.forEach((op, gi) => { const r = E.playAuto(rng(se.seed + gi * 7919), se.ro, op, { diff: 'pro', book }); g++; if (r.final.won) { w++; sw++; }
      for (const e of r.events) if (e.kind === 'play' && e.mine) { sn++; fam += e.fam || 0; ypp += e.yards || 0; } }); wk.push(sw); });
  out.push({ size, w17: w / g * 17, wp: w / g * 100, fam: fam / sn, ypp: ypp / sn, wk }); }
const se = (a, b) => { const d = a.wk.map((v, i) => v - b.wk[i]), m = d.reduce((x, y) => x + y, 0) / d.length; return Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / d.length / d.length); };
console.log(`K ${K ?? E.FAM_K} CAP ${CAP ?? E.FAM_CAP} REP ${REP ?? E.FAM_REP} FREE ${isNaN(FREE) || FREE == null ? 'def' : FREE} SET+ ${STEP ? STEP.join('/') : 'def'} · ${S} seasons`);
out.forEach(o => console.log((o.size ? o.size + '-play set' : 'no set').padEnd(11), 'wins/17', o.w17.toFixed(2), `(${o.wp.toFixed(1)}%)`, ' fam/snap', o.fam.toFixed(2), ' ypp', o.ypp.toFixed(2), o.size > 10 ? ` vs 10: +${(o.w17 - out[1].w17).toFixed(2)} ±${se(o, out[1]).toFixed(2)}` : ''));
