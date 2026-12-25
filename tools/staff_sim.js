// Staff trees v2 check (12/10): each OC/DC/ST branch maxed on its own vs none, then all 9 maxed, on paired
// seeds (same rosters, opponents and RNG per game). Target: a maxed branch is noticeable, never decisive.
// node tools/staff_sim.js [games] [diff]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D); const X = require('../econ.js');
const N = +process.argv[2] || 1500, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const games = []; const R0 = rng(91);
for (let n = 0; n < N; n++) { const ro = draft(R0), sch = E.schedule(R0, diff); games.push({ ro, op: sch[n % sch.length], seed: 3000 + n * 7919 }); }
// fofx for one maxed branch, so trick tiers, ST kicking and DC ★ calls come along exactly as in the game
const fxOf = br => { const fo = X.foBlank(); for (const [r, b] of br) fo.tree[r][b] = 3; const F = X.fofx(fo);
  return { staff: F.staff, dcUp: F.dcUp, stRange: F.stRange, kickAdj: F.kickAdj, trickPlus: F.trickPlus, ocCall: F.ocCall, caps: F.caps }; };
const run = o => games.map(gm => { const f = E.playAuto(rng(gm.seed), gm.ro, gm.op, Object.assign({ diff, myDef: { rush: 71, cov: 71, rund: 71 } }, o)).final;
  return { me: f.me, them: f.them, won: f.won ? 1 : 0, tags: (f.impact.coach || 0) + (f.impact.stHelp || 0) }; });
const base = run({}); const b = { me: avg(base.map(x => x.me)), them: avg(base.map(x => x.them)), w: avg(base.map(x => x.won)) };
console.log(`${N} games, ${diff}. none: your pts ${b.me.toFixed(2)} · opp pts ${b.them.toFixed(2)} · win% ${(b.w * 100).toFixed(1)}`);
const ALL = Object.keys(X.TREE).flatMap(r => Object.keys(X.TREE[r]).map(k => [r, k]));
for (const br of [...ALL.map(x => [x]), ALL]) {
  const r = run(fxOf(br)), me = avg(r.map(x => x.me)), th = avg(r.map(x => x.them)), w = avg(r.map(x => x.won));
  const lab = br.length > 1 ? 'all 9' : br[0].join('.');
  console.log(lab.padEnd(8), 'pts', (me - b.me >= 0 ? '+' : '') + (me - b.me).toFixed(2), '· opp', (th - b.them >= 0 ? '+' : '') + (th - b.them).toFixed(2), '· win% ', (w * 100).toFixed(1), `(${(w - b.w >= 0 ? '+' : '')}${((w - b.w) * 100).toFixed(1)})`, '· ≈ wins/17', ((w - b.w) * 17).toFixed(2), '· tags/game', avg(r.map(x => x.tags)).toFixed(2));
}
// capstones (12/10): each coach's full tree with vs without his capstone, next to every X-Factor alone (home + marquee on, so Snake Pit and Showtime count)
const wins = r => avg(r.map(x => x.won)), pts = r => avg(r.map(x => x.me - x.them));
const xfD = Object.keys(X.XF).map(id => { const r = run({ xf: [id], home: true, marquee: true }); return [id, wins(r) - b.w, pts(r) - (b.me - b.them)]; });
console.log('X-Factors alone: ' + xfD.map(([id, w, p]) => `${id} ${(w * 100 >= 0 ? '+' : '') + (w * 100).toFixed(1)}% ${(p >= 0 ? '+' : '') + p.toFixed(2)}pt`).join(' · '));
const xfW = avg(xfD.map(x => x[1])), xfP = avg(xfD.map(x => x[2]));
console.log(`X-Factor avg: win ${(xfW * 100).toFixed(2)} pts · margin ${xfP.toFixed(2)} (half = ${(xfW * 50).toFixed(2)} pts win%, ${(xfP / 2).toFixed(2)} margin)`);
for (const r0 of Object.keys(X.CAP)) { const br = Object.keys(X.TREE[r0]).map(k => [r0, k]), o = fxOf(br);
  const off = run(Object.assign({}, o, { caps: [] })), on = run(o), tags = avg(on.map(x => x.tags)) - avg(off.map(x => x.tags));
  console.log(`cap ${X.CAP[r0].id.padEnd(7)} win ${((wins(on) - wins(off)) * 100 >= 0 ? '+' : '') + ((wins(on) - wins(off)) * 100).toFixed(2)} · margin ${(pts(on) - pts(off) >= 0 ? '+' : '') + (pts(on) - pts(off)).toFixed(2)} · extra tags/game ${tags.toFixed(2)}`); }
