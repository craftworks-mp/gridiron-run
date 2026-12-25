// Build F calibration: season stats, award rates, mastery deltas and goal hit rates on 'fan' drafts,
// plus the Training Camp check (+1/+2 to one or two players).
// node tools/meta_sim.js [runs] [diff]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D); const M = require('../meta.js');
const N = +process.argv[2] || 120, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era);
  const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const bump = (p, b) => { const q = Object.assign({}, p); for (const k of ['ovr', 'acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb']) if (typeof q[k] === 'number') q[k] = Math.min(99, q[k] + b); return q; };
function season(R, ro, keep) {
  const ps = {}, res = []; let poWins = 0, champ = false;
  const game = op => { const out = E.playAuto(R, ro, op, { diff }), pl = {};
    if (keep) out.events.forEach(e => { if (e.kind === 'play' && e.mine) M.trackEv(pl, e, ro); });
    let best = null, bs = -1e9; for (const s of E.SLOTS) { const n = ro[s].name, g = pl[n] || {}; g.gp = 1; const t = ps[s] || (ps[s] = {}); M.addInto(t, g); const sc = M.pScore(g); if (sc > bs) { bs = sc; best = s; } }
    if (best && keep) ps[best].potg = (ps[best].potg || 0) + 1; return out.final; };
  for (const op of E.schedule(R, diff)) { const f = game(op); res.push({ won: f.won, me: f.me, them: f.them }); }
  const w = res.filter(x => x.won).length;
  if (w >= 10) { let rd = w >= 13 ? 1 : 0, alive = true; for (; rd < 4 && alive; rd++) { alive = game(E.playoffOpp(R, diff, rd)).won; if (alive) poWins++; } champ = alive; }
  return { ps, res, w, poWins, champ };
}
const pct = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const R = rng(21), S = {}, AW = {}, MD = {}, GO = {}; let W0 = 0;
for (let n = 0; n < N; n++) {
  const ro = draft(R), r = season(R, ro, true); W0 += r.w;
  const st = { f: 1, n: 17, res: r.res, poWins: r.poWins, champ: r.champ, top: { pyd: 0, ryd: 0, reyd: 0 }, tds: 0, mqW: 0, mqN: 0, over: true };
  for (const s of E.SLOTS) { const p = ro[s], t = r.ps[s], pos = p.pos;
    (S[pos] = S[pos] || []).push(t); const aw = M.awardsFor(t, pos, { f: 1, wins: r.w }); t.aw = aw; aw.forEach(a => { AW[pos + ' ' + a] = (AW[pos + ' ' + a] || 0) + 1; });
    (MD[pos] = MD[pos] || []).push(M.masteryRun(t, pos, { f: 1, poWins: r.poWins, champ: r.champ }).d);
    ['pyd', 'ryd', 'reyd'].forEach(k => st.top[k] = Math.max(st.top[k], t[k] || 0)); st.tds += (t.rtd || 0) + (t.retd || 0); }
  M.GOAL_IDS.filter(g => g !== 'marq').forEach(g => { if (M.goalState(g, st).done) GO[g] = (GO[g] || 0) + 1; });
}
console.log('wins', (W0 / N).toFixed(2));
for (const pos of ['QB', 'RB', 'WR', 'TE', 'OL']) { const L = S[pos]; const show = ks => ks.map(k => k + ' p25/50/90 ' + [.25, .5, .9].map(q => pct(L.map(t => t[k] || 0), q)).join('/')).join(' | ');
  console.log(pos, L.length, show(pos === 'QB' ? ['pyd', 'ptd', 'int', 'att'] : pos === 'RB' ? ['ryd', 'car', 'rtd', 'rec'] : pos === 'OL' ? ['oryd', 'ocar', 'sk'] : ['reyd', 'tgt', 'rec', 'retd']),
    pos === 'QB' ? 'rating p50 ' + pct(L.map(t => M.rating(t) || 0), .5) : pos === 'OL' ? 'ypc p50 ' + pct(L.map(M.olYpc), .5).toFixed(2) : '');
  console.log('   mastery d p10/25/50/75/90', [.1, .25, .5, .75, .9].map(q => pct(MD[pos], q)).join('/'), 'neg%', (MD[pos].filter(x => x < 0).length / MD[pos].length * 100).toFixed(1)); }
console.log('awards % of starters at pos', Object.entries(AW).map(([k, v]) => k + ' ' + (v / S[k.split(' ')[0]].length * 100).toFixed(1)).join(', '));
console.log('goals hit %', Object.entries(GO).map(([k, v]) => k + ' ' + (v / N * 100).toFixed(0)).join(', '));
// Training Camp: same rosters and seeds, with boosts
if (process.argv[4] !== 'nocamp') {
  const R2 = rng(77), rows = []; for (let n = 0; n < Math.min(N, 80); n++) rows.push({ ro: draft(R2), seed: 1000 + n });
  const best = ro => E.SLOTS.slice().sort((a, b) => ro[b].ovr - ro[a].ovr);
  for (const [lab, b, k] of [['base', 0, 0], ['+1 one', 1, 1], ['+2 one', 2, 1], ['+2 two', 2, 2]]) { let w = 0;
    rows.forEach(({ ro, seed }) => { const q = Object.assign({}, ro); best(ro).slice(0, k).forEach(s => q[s] = bump(ro[s], b)); w += season(rng(seed), q, false).w; });
    console.log('camp', lab.padEnd(7), 'wins', (w / rows.length).toFixed(2)); }
}
