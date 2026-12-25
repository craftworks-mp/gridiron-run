// Build E2a check: plays games through the live (prompting) game loop with a scripted player, to price the
// armed defensive calls and the FG timing meter. Same rosters + schedules per variant (paired seeds).
// node tools/live_sim.js [games] [diff]
//   variants: none = never arms a call; each call id = always arms that call when offered; any = arms the call
//   most likely to fit the next snaps. Kicks: 'clean' hits the meter dead center, 'fair' = a decent player.
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 400, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
function play(seed, ro, op, pick, kick, opts) {
  const R = rng(seed), K = rng(seed ^ 0x5bd1e995), it = E.game(R, ro, op, Object.assign({ diff, myDef: { rush: 71, cov: 71, rund: 71 } }, opts || {}));
  const st = { kicks: 0, made: 0, fired: 0, armed: 0, want: 0 }; let x = it.next();
  while (!x.done) { const ev = x.value; let a;
    if (ev.kind === 'coach') { a = ev.def; if (ev.type === 'dcall') { a = pick === 'none' ? 'none' : pick === 'any' ? ['robber', 'zero', 'press', 'bear'][Math.floor(K() * 4)] : pick; if (a !== 'none') st.armed++; } }
    else if (ev.kind === 'fgMeter') { st.kicks++;
      a = kick === 'clean' ? { p: Math.min(1, ev.need + 0.05), x: -E.fgDrift(ev, ev.dist) } : { p: Math.min(1, ev.need + 0.03 + K() * 0.15), x: -E.fgDrift(ev, ev.dist) + (K() + K() + K() - 1.5) * 2 * ev.dist / 45 }; }
    else if (ev.kind === 'kick' && ev.kf) { if (ev.ok) st.made++; }
    else if (ev.kind === 'dcard') a = 'auto';
    x = it.next(a); }
  const f = x.value; st.fired = f.impact ? f.impact.dcFired || 0 : 0; return Object.assign(st, { me: f.me, them: f.them, won: f.won });
}
const games = []; const R = rng(77);
for (let n = 0; n < N; n++) { const ro = draft(R), sch = E.schedule(R, diff); games.push({ ro, op: sch[n % sch.length], seed: 1000 + n * 7919 }); }
for (const pick of ['none', 'any', 'zero', 'prevent', 'robber', 'bear', 'press']) {
  const r = games.map(gm => play(gm.seed, gm.ro, gm.op, pick, 'fair'));
  console.log(pick.padEnd(8), 'opp pts', avg(r.map(x => x.them)).toFixed(2), '· your pts', avg(r.map(x => x.me)).toFixed(2), '· win%', (avg(r.map(x => x.won ? 1 : 0)) * 100).toFixed(1),
    '· armed/game', avg(r.map(x => x.armed)).toFixed(2), '· fired/game', avg(r.map(x => x.fired)).toFixed(2));
}
for (const kick of ['fair', 'clean']) { const r = games.map(gm => play(gm.seed, gm.ro, gm.op, 'none', kick)); const k = r.reduce((a, x) => a + x.kicks, 0), m = r.reduce((a, x) => a + x.made, 0);
  console.log('kicks', kick.padEnd(6), 'meter FGs/game', (k / N).toFixed(2), '· made', (m / Math.max(1, k) * 100).toFixed(1) + '%', '· your pts', avg(r.map(x => x.me)).toFixed(2), '· win%', (avg(r.map(x => x.won ? 1 : 0)) * 100).toFixed(1)); }
// Staff trees v2 (12/10): each coordinator's 3 branches maxed, through the live loop (arming any call, fair kicks)
{ const X = require('../econ.js'); const fx = rl => { const fo = X.foBlank(); if (rl) Object.keys(fo.tree[rl]).forEach(b => fo.tree[rl][b] = 3); else Object.keys(fo.tree).forEach(r => Object.keys(fo.tree[r]).forEach(b => fo.tree[r][b] = 3)); const F = X.fofx(fo); return { staff: F.staff, dcUp: F.dcUp, stRange: F.stRange, kickAdj: F.kickAdj, trickPlus: F.trickPlus, ocCall: F.ocCall }; };
  for (const [lab, o] of [['fo none', {}], ['fo DC', fx('dc')], ['fo ST', fx('st')], ['fo OC', fx('oc')], ['fo all', fx(null)]]) {
    const r = games.map(gm => play(gm.seed, gm.ro, gm.op, 'any', 'fair', o));
    console.log(lab.padEnd(8), 'opp pts', avg(r.map(x => x.them)).toFixed(2), '· your pts', avg(r.map(x => x.me)).toFixed(2), '· win%', (avg(r.map(x => x.won ? 1 : 0)) * 100).toFixed(1), '· armed/game', avg(r.map(x => x.armed)).toFixed(2)); } }
// sims (auto) for reference: kickP
const ra = games.map(gm => E.playAuto(rng(gm.seed), gm.ro, gm.op, { diff, myDef: { rush: 71, cov: 71, rund: 71 } }).final);
console.log('auto     your pts', avg(ra.map(x => x.me)).toFixed(2), '· opp pts', avg(ra.map(x => x.them)).toFixed(2), '· win%', (avg(ra.map(x => x.won ? 1 : 0)) * 100).toFixed(1));
