// Pregame defensive schemes (12/10): Double a receiver (WR1 / WR2 / TE / FLEX) or Stack the box, vs no scheme,
// on paired seeds (same rosters, opponents and RNG per game). Target: the right scheme for an opponent helps
// noticeably, the wrong one costs, and no single scheme is best against everyone.
// node tools/scheme_sim.js [games] [diff] [str]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
if (process.env.SCH) Object.assign(E.SCH, JSON.parse(process.env.SCH));
const N = +process.argv[2] || 1200, diff = process.argv[3] || 'pro', str = +process.argv[4] || 1;
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits[Math.floor(R() * fits.length)]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const games = []; const R0 = rng(77);
for (let n = 0; n < N; n++) { const ro = draft(R0), sch = E.schedule(R0, diff); games.push({ ro, op: sch[n % sch.length], seed: 5000 + n * 7919 }); }
const OPTS = [['none', null], ['box', { k: 'box', str }], ...['WR1', 'WR2', 'TE', 'FLEX'].map(s => ['dbl ' + s, { k: 'double', slot: s, str }])];
const res = OPTS.map(([lab, sc]) => [lab, games.map(gm => { const f = E.playAuto(rng(gm.seed), gm.ro, gm.op, { diff, myDef: { rush: 71, cov: 71, rund: 71 }, scheme: sc }).final; return { w: f.won ? 1 : 0, th: f.them, m: f.me - f.them }; })]);
const base = res[0][1];
console.log(`${N} games, ${diff}, strength ${str}`);
for (const [lab, r] of res) console.log(lab.padEnd(9), 'opp pts', avg(r.map(x => x.th)).toFixed(2), '· win%', (avg(r.map(x => x.w)) * 100).toFixed(1), `(${((avg(r.map(x => x.w)) - avg(base.map(x => x.w))) * 100).toFixed(1)})`);
// by archetype: star receiver (WR1 well above the next best), run-heavy, pass-heavy
const arch = gm => { const o = gm.op.roster, rec = ['WR1', 'WR2', 'TE', 'FLEX'].map(s => o[s].ovr).sort((a, b) => b - a); const t = [];
  if (rec[0] - rec[1] >= 10) t.push('one-star'); else if (rec[0] - rec[1] <= 4) t.push('balanced WRs'); if (gm.op.passRate <= 0.54) t.push('run-heavy'); if (gm.op.passRate >= 0.62) t.push('pass-heavy'); return t; };
const tags = ['one-star', 'balanced WRs', 'run-heavy', 'pass-heavy'];
for (const tg of tags) { const idx = games.map((g, i) => arch(g).includes(tg) ? i : -1).filter(i => i >= 0); if (!idx.length) continue;
  console.log(`\n${tg} (${idx.length} games): ` + res.map(([lab, r]) => `${lab} ${(avg(idx.map(i => r[i].th))).toFixed(1)}`).join(' · ')); }
// best possible pick per opponent (oracle, by opp points over its games) vs none: shows the ceiling of scouting well
const byOpp = {}; games.forEach((g, i) => { const k = g.op.name; (byOpp[k] = byOpp[k] || []).push(i); });
const pickCount = {}; let oracle = 0, nOpp = 0; for (const k in byOpp) { const idx = byOpp[k]; if (idx.length < 4) continue; nOpp++;
  const sc = res.map(([lab, r]) => [lab, avg(idx.map(i => r[i].th))]).sort((a, b) => a[1] - b[1]); pickCount[sc[0][0]] = (pickCount[sc[0][0]] || 0) + 1; oracle += avg(idx.map(i => res[0][1][i].th)) - sc[0][1]; }
console.log(`\nbest scheme per opponent (${nOpp} opponents with 4+ games): ` + Object.entries(pickCount).map(([k, v]) => `${k} ${v}`).join(' · ') + ` · avg opp pts saved by the best pick ${(oracle / Math.max(1, nOpp)).toFixed(2)}`);
