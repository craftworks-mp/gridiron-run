// Build E1 economy check: plays whole seasons with the real income rules (econ.js) and a buyer who
// spends every check on facilities (finishes the most-built one first), equips the first 3 X-Factors
// it unlocks, and reports income, facilities maxed and wins by how good the season was.
// node tools/econ_sim.js [runs] [diff] [startReady]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D); const X = require('../econ.js');
const N = +process.argv[2] || 150, diff = process.argv[3] || 'pro', R0 = +process.argv[4] || 0;
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const KEYS = ['acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb'];
const bump = (p, ks, b) => { if (!p || !b) return p; const c = Object.assign({}, p); ks.forEach(k => { if (typeof c[k] === 'number') c[k] = Math.max(30, Math.min(99, c[k] + b)); }); return c; };
function roster(ro, off, x, fo) { const o = {}; for (const s in ro) o[s] = bump(ro[s], KEYS, off); o.RB = bump(o.RB, ['power', 'burst'], x.rbP); o.OL = bump(bump(o.OL, ['rb'], x.olR), ['pb'], x.olP);
  if (fo) { const F = X.fofx(fo); X.POS_IDS.forEach(k => X.POS[k].slots.forEach(sl => { o[sl] = bump(o[sl], X.POS[k].keys, F.pos[k]); })); } return o; }
// Build E2b mixed buyer (--mix=0.35): that share of every check goes to the front office in this order (hire the 4 position coaches,
// Analytics to 2, a Marketing push each section, coaches to 3, then the staff trees); facilities get the rest. Coaches here are ★★ on average.
const MIXA = process.argv.find(a => a.startsWith('--mix')), MIX = MIXA ? (+MIXA.split('=')[1] || 0.35) : 0;
const TF = process.argv.includes('--trees-first');
function foBuy(f, sec) { const fo = X.foOf(f); let go = true; while (go) { go = false; const opts = [];
  X.POS_IDS.forEach(k => { if (!fo.pos[k]) opts.push([X.posHire(), () => fo.pos[k] = { lv: 1, stars: 2 }]); });
  if ((fo.an || 0) < 2) opts.push([X.AN.cost[fo.an || 0], () => fo.an = (fo.an || 0) + 1]);
  if (sec >= 0 && !fo.mkt[sec]) opts.push([X.MKT.cost, () => { fo.mkt[sec] = 1; f.hype = Math.min(100, f.hype + X.MKT.hype); }]);
  X.POS_IDS.forEach(k => { const h = fo.pos[k]; if (h && h.lv < 3) opts.push([X.POS_COST[h.lv], () => h.lv++]); });
  Object.keys(X.TREE).forEach(r => Object.keys(X.TREE[r]).forEach(b => { const c = X.treeNext(fo.tree[r][b]); if (c != null) opts.push([c, () => fo.tree[r][b]++, 1]); }));
  if (TF) opts.sort((a, b) => (b[2] ? 1 : 0) - (a[2] ? 1 : 0)); // --trees-first: staff trees before coaches/analytics/marketing
  const o = opts[0]; if (o && f.wallet >= o[0]) { f.wallet -= o[0]; f.budget -= o[0]; o[1](); go = true; } } }
const PRIO = ['train', 'def', 'film', 'weight', 'media', 'fans', 'sci', 'kick'];
const prio = () => PRIO.filter(k => X.FAC_IDS.includes(k));
function buy(f) { let spent = true; while (spent) { spent = false;
  const open = prio().filter(k => f.fac[k] < X.MAX), started = open.filter(k => f.fac[k] > 0).sort((a, b) => f.fac[b] - f.fac[a]), k = started[0] || open[0];
  if (k && f.budget >= X.nextCost(f.fac[k])) { f.budget -= X.nextCost(f.fac[k]); f.fac[k]++; spent = true; if (f.fac[k] === X.MAX && f.xf.length < X.XF_SLOTS && !OLD && !process.argv.includes('--noxf')) f.xf.push(X.FAC[k].xf); } } }
const MQ = new Set([2, 5, 8, 11, 14, 16]), SB = [0, 4, 8, 12, 17];
// --old: the pre-E1 economy (4 facilities x 3 levels at $8/18/30M, old income, no X-Factors) as the baseline
const OLD = process.argv.includes('--old');
if (OLD) { const OC = [8, 18, 30]; X.MAX = 3; X.nextCost = lv => lv >= 3 ? null : OC[lv]; X.FAC_IDS = ['train', 'film', 'def', 'fans']; X.blank = () => ({ train: 0, film: 0, def: 0, fans: 0 }); X.unlocked = fac => X.FAC_IDS.filter(k => fac[k] >= 3);
  X.fx = fac => ({ off: [0, 0, 1, 2][fac.train || 0], ready: 2 * (fac.train || 0), def: { rush: fac.def || 0, cov: fac.def || 0, rund: fac.def || 0 }, rbP: 0, olR: 0, olP: 0, kickAdj: 0, puntAdj: 0, momGain: 1 });
  X.gameCash = o => ({ total: (o.won ? 3 + (o.fac.fans || 0) : o.tie ? 2 : 1) + Math.floor(o.hype / 25) + (o.po && o.won ? 4 : 0) }); X.sponsorCash = () => ({ total: 0 }); X.GOAL_CASH = 0;
  X.hypeAfter = (h, o) => Math.max(0, Math.min(100, Math.round(h + (o.won ? (5 + (o.marq || o.po ? 3 : 0)) * (1 + .25 * (o.fac.fans || 0)) : o.tie ? 0 : -4)))); X.FAC = { train: {}, film: {}, def: {}, fans: {} }; }
const rows = [];
for (let n = 0; n < N; n++) {
  const Rd = rng(1000 + n * 7919), R = rng(5000 + n * 104729); // paired: same rosters + schedules in every variant
  const ro = draft(Rd), sch = E.schedule(Rd, diff), f = { budget: 14 - 8, fac: X.blank(), xf: [], hype: 20, ready: R0, wallet: 0 }; let w = 0, inc = 0, streak = 0, goals = new Set(), po = false, ti = false, maxedAt = [];
  const play = (op, gi, isPo) => { const FX = MIX ? X.fofx(X.foOf(f)) : null, x = X.fx(f.fac), pen = E.readyPen(f.ready), base = E.DIFF[diff].d + 1 - pen.def; // +1: the DC's stars
    const md = { rush: base + x.def.rush, cov: base + x.def.cov, rund: base + x.def.rund };
    return E.playAuto(R, roster(ro, 1 + x.off - pen.off, x, MIX ? f.fo : null), op, Object.assign({ diff, myDef: md, xf: f.xf, home: isPo ? w >= 12 : gi % 2 === 0, marquee: isPo || MQ.has(gi), kickAdj: x.kickAdj + (FX ? FX.kickAdj : 0), puntAdj: x.puntAdj, momGain: x.momGain }, FX ? { staff: FX.staff, dcUp: FX.dcUp, stRange: FX.stRange, trickPlus: FX.trickPlus, ocCall: FX.ocCall } : {})).final; };
  const pay = v => { f.budget += v; inc += v; f.wallet += v * MIX; };
  const after = (fin, gi, isPo) => { const marq = !isPo && MQ.has(gi); pay(X.gameCash({ won: fin.won, tie: fin.tie, po: isPo, marq, hype: f.hype, fac: f.fac }).total);
    f.hype = X.hypeAfter(f.hype, { won: fin.won, tie: fin.tie, po: isPo, marq, fac: f.fac, xf: f.xf }); f.ready = Math.min(100, f.ready + 5 + 1 + X.fx(f.fac).ready + (fin.won ? 2 : 0));
    if (!isPo && SB.includes(gi + 1)) pay(X.sponsorCash(f.hype, f.fac).total);
    if (!isPo) { streak = fin.won ? streak + 1 : 0; if (w >= 11) goals.add('wins'); if (streak >= 4) goals.add('streak'); }
    const before = goals.size; if (goals.size > (f.paid || 0)) { pay((goals.size - (f.paid || 0)) * X.GOAL_CASH); f.paid = goals.size; }
    const mx0 = X.unlocked(f.fac).length; if (MIX) { const sec = isPo ? -1 : SB.findIndex((b, i) => gi + 1 >= b && gi + 1 < SB[i + 1]); foBuy(f, sec); } const keep = f.wallet; f.budget -= keep; buy(f); f.budget += keep; if (X.unlocked(f.fac).length > mx0) maxedAt.push(gi); };
  sch.forEach((op, gi) => { const fin = play(op, gi, false); if (fin.won) w++; after(fin, gi, false); });
  const mxReg = X.unlocked(f.fac).length;
  if (w >= 10) { po = true; let rd = w >= 13 ? 1 : 0, alive = true; for (; rd < 4 && alive; rd++) { const fin = play(E.playoffOpp(Rd, diff, rd), 16, true); alive = fin.won; after(fin, 17 + rd, true); } if (alive) ti = true; }
  rows.push({ tl: MIX ? Object.values(X.foOf(f).tree).reduce((a, o) => a + Object.values(o).reduce((x, y) => x + y, 0), 0) : 0, w, inc, mxReg, maxed: X.unlocked(f.fac).length, levels: X.FAC_IDS.reduce((a, k) => a + f.fac[k], 0), left: f.budget, po, ti, first: maxedAt[0] });
}
const B = [['0-6 wins', r => r.w <= 6], ['7-9', r => r.w >= 7 && r.w <= 9], ['10-12', r => r.w >= 10 && r.w <= 12], ['13+', r => r.w >= 13], ['all', () => true]];
console.log(`econ${OLD ? ' (old)' : ''}${MIX ? ' mix ' + MIX : ''} ${diff} runs ${N} ready0 ${R0} · wins ${avg(rows.map(r => r.w)).toFixed(2)} playoffs ${(rows.filter(r => r.po).length / N * 100).toFixed(1)}% titles ${(rows.filter(r => r.ti).length / N * 100).toFixed(1)}%`);
B.forEach(([lab, fn]) => { const s = rows.filter(fn); if (!s.length) return; const fm = s.filter(r => r.first != null);
  console.log(lab.padEnd(9), 'n', String(s.length).padStart(3), '· income $' + avg(s.map(r => r.inc)).toFixed(0) + 'M', '· maxed (by playoffs)', avg(s.map(r => r.maxed)).toFixed(2), '(' + avg(s.map(r => r.mxReg)).toFixed(2) + ')', '3+ by playoffs', (s.filter(r => r.mxReg >= 3).length / s.length * 100).toFixed(0) + '%', '· levels', avg(s.map(r => r.levels)).toFixed(1) + '/40', '· first max wk', fm.length ? (avg(fm.map(r => r.first)) + 1).toFixed(1) : '-', '· unspent $' + avg(s.map(r => r.left)).toFixed(0) + 'M'); });
if (MIX) B.forEach(([lab, fn]) => { const s = rows.filter(fn); if (s.length) console.log('  staff-tree levels', lab.padEnd(9), avg(s.map(r => r.tl)).toFixed(1) + '/27'); });
