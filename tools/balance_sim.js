// Build H1 balance check: fan drafter, a fresh run's readiness climb (expansion start), section ramp, typical franchise boosts.
// node tools/balance_sim.js [runs] [diff] [startReady]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 150, diff = process.argv[3] || 'pro', R0 = +process.argv[4] || 0;
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const KEYS = ['ovr', 'acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb'];
function boosted(ro, b) { const o = {}; for (const s in ro) { const c = Object.assign({}, ro[s]); KEYS.forEach(k => { if (typeof c[k] === 'number') c[k] = Math.max(30, Math.min(99, c[k] + b)); }); o[s] = c; } return o; }
// managed franchise: offense +0 -> +2 and D +0 -> +4 across the season (staff, practice, facilities, chemistry)
const mgd = (g, man) => man ? { off: Math.round(g / 16 * 2), def: 1 + Math.round(g / 16 * 3) } : { off: 0, def: 0 };
for (const man of [false, true]) {
  const R = rng(11); let W = 0, po = 0, ti = 0, early = 0, blow1 = 0, ws = [];
  for (let n = 0; n < N; n++) {
    const ro = draft(R); let w = 0, ready = R0; const sch = E.schedule(R, diff);
    const play = (op, gi) => { const pen = E.readyPen(ready), m = mgd(gi, man), dd = E.DIFF[diff].d - pen.def + m.def;
      return E.playAuto(R, boosted(ro, m.off - pen.off), op, { diff, myDef: { rush: dd, cov: dd, rund: dd } }).final; };
    sch.forEach((op, gi) => { const f = play(op, gi); if (f.won) { w++; if (gi < 5) early++; } if (gi === 0 && f.me - f.them >= 28) blow1++; ready = Math.min(100, ready + 5 + (man && gi >= 8 ? 2 : 0) + 1 + (f.won ? 2 : 0)); });
    W += w; ws.push(w);
    if (w >= 10) { po++; let rd = w >= 13 ? 1 : 0, alive = true; for (; rd < 4 && alive; rd++) alive = play(E.playoffOpp(R, diff, rd), 16).won; if (alive) ti++; }
  }
  ws.sort((a, b) => a - b);
  console.log((man ? 'managed' : 'hands-off').padEnd(9), diff, 'ready0', R0, 'wins', (W / N).toFixed(2), 'med', ws[N >> 1], 'max', ws[N - 1], 'games1-5 win%', (early / N / 5 * 100).toFixed(1), 'wk1 28+ blowout%', (blow1 / N * 100).toFixed(1), 'playoffs%', (po / N * 100).toFixed(1), 'title%', (ti / N * 100).toFixed(1));
}
