// Upgrade audit (Update 1 Chat C, 12/12): every upgrade at max vs none, over whole paired seasons.
// Same rosters, schedules and RNG per game for every row; weekly readiness / chemistry / hype / cash
// carry through the season exactly as frApply + frAfter do in index.html (Balanced plan, Protect practice,
// no hired staff, Call Sheet arms Flea flicker + Zero Blitz / Press Man so trick and call upgrades count).
// node tools/upgrade_audit.js run [seasons] [part] [parts] > out.json   (split rows across cores)
// node tools/upgrade_audit.js report a.json b.json ...                   (ranked table)
// node tools/upgrade_audit.js count                                       (how many rows; .github/workflows/audit.yml runs one job per row)
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D); const X = require('../econ.js');
if (process.env.FAM) E.setFam(...JSON.parse(process.env.FAM)); // FAM='[K,CAP,REP,FREE]' to audit a familiarity setting before it lands
const [, , MODE = 'run', ...REST] = process.argv, ONLY = process.env.ROWS ? new RegExp(process.env.ROWS) : null;
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const MQ = new Set([2, 5, 8, 11, 14, 16]), SEC = [4, 8, 12, 17];
const OFFS = ['QB', 'RB', 'WR1', 'WR2', 'TE', 'FLEX', 'OL'], BK = ['ovr', 'acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb'];
const clamp = v => Math.max(30, Math.min(99, Math.round(v)));
const bumpP = (p, b) => { if (b) BK.forEach(k => { if (typeof p[k] === 'number') p[k] = clamp(p[k] + b); }); };
const add = (my, slots, keys, b) => { if (b) slots.forEach(s => { const p = my[s]; if (p) keys.forEach(k => { if (typeof p[k] === 'number') p[k] = clamp(p[k] + b); }); }); };
const SHEET = { trick: ['flea', 'flea'], dcall: ['zero', 'press'], fourth: 'odds', two: 'chart', mom: 'both', kick: 'range', clock: 'bal' };

// ---------- rows: [id, group, label, cost, unit, cfg] ----------
const fac1 = k => { const f = X.blank(); f[k] = X.MAX; return f; };
const tree = (r, b) => { const fo = X.foBlank(); (b ? [b] : Object.keys(X.TREE[r])).forEach(k => fo.tree[r][k] = 3); return fo; };
const posFo = k => { const fo = X.foBlank(); fo.pos[k] = { lv: 3, stars: 2 }; return fo; };
const FAC_COST = X.COST.reduce((a, b) => a + b, 0), BR_COST = X.TREE_COST.reduce((a, b) => a + b, 0), POS_C = X.posHire() + X.POS_COST[1] + X.POS_COST[2], AN_C = X.AN.cost.reduce((a, b) => a + b, 0);
const ROWS = [['base', '', 'No upgrades', 0, '', {}]];
X.FAC_IDS.forEach(k => ROWS.push(['fac.' + k, 'Facility', X.FAC[k].n, FAC_COST, '$M', { fac: fac1(k) }]));
Object.keys(X.XF).forEach(k => ROWS.push(['xf.' + k, 'X-Factor', X.XF[k][0], 0, 'free', { xf: [k] }]));
Object.keys(X.TREE).forEach(r => Object.keys(X.TREE[r]).forEach(b => ROWS.push([`tree.${r}.${b}`, 'Staff tree', `${r.toUpperCase()} ${X.TREE[r][b].n}`, BR_COST, '$M', { fo: tree(r, b) }])));
Object.keys(X.CAP).forEach(r => { ROWS.push([`full.${r}`, 'Staff tree', `${r.toUpperCase()} full tree (no capstone)`, BR_COST * 3, '$M', { fo: tree(r), noCap: 1 }]);
  ROWS.push([`cap.${r}`, 'Capstone', X.CAP[r].n, 0, 'free', { fo: tree(r), vs: `full.${r}` }]); });
X.POS_IDS.forEach(k => ROWS.push(['pos.' + k, 'Position coach', X.POS[k].n + ' (★★)', POS_C, '$M', { fo: posFo(k) }]));
ROWS.push(['an', 'Front office', 'Analytics dept', AN_C, '$M', { fo: Object.assign(X.foBlank(), { an: 3 }) }]);
ROWS.push(['mkt', 'Front office', 'Marketing push (all 4)', X.MKT.cost * 4, '$M', { mkt: 1 }]);
Object.keys(X.BOOSTS).forEach(k => ROWS.push(['boost.' + k, 'Boost', X.BOOSTS[k][0] + ' (every game)', X.BOOSTS[k][2] * 17, '$M', { boost: k }]));
ROWS.push(['camp', 'Legacy', 'Training Camp max (+2 QB, WR1)', 580, 'LP', { camp: 1 }]);
ROWS.push(['pbk', 'Legacy', 'Playbook (tricks) max', 530, 'LP', { playbook: 3 }]);
ROWS.push(['inst12', 'Legacy', 'Gameday Install 12', 90, 'LP', { install: 12 }]);
ROWS.push(['inst14', 'Legacy', 'Gameday Install 14', 290, 'LP', { install: 14 }]);
ROWS.push(['allfac', 'Totals', 'All 8 facilities + 3 X-Factors', FAC_COST * 8, '$M', { fac: Object.fromEntries(X.FAC_IDS.map(k => [k, X.MAX])), xf: ['fuel', 'bend', 'rty'] }]);
ROWS.push(['allfo', 'Totals', 'All staff trees + coaches + Analytics', BR_COST * 9 + POS_C * 4 + AN_C, '$M', { fo: (() => { const fo = X.foBlank(); Object.keys(X.TREE).forEach(r => Object.keys(X.TREE[r]).forEach(b => fo.tree[r][b] = 3)); X.POS_IDS.forEach(k => fo.pos[k] = { lv: 3, stars: 2 }); fo.an = 3; return fo; })() }]);

// ---------- one game's roster + opts, from the season state (frApply) ----------
function apply(cfg, st, ro, gi, tn) {
  const my = {}; OFFS.forEach(s => my[s] = Object.assign({}, ro[s]));
  const fac = Object.assign(X.blank(), cfg.fac || {}), x = X.fx(fac), fo = cfg.fo || X.foBlank(), F = X.fofx(fo), opts = { diff: 'pro', sheet: SHEET };
  OFFS.forEach(s => bumpP(my[s], Math.round((st.chem - 50) / 25) + x.off));
  X.POS_IDS.forEach(k => { add(my, X.POS[k].slots, X.POS[k].keys, F.pos[k]); (X.POS[k].plus || []).forEach(([sl, ks]) => add(my, [sl], ks, F.pos[k])); });
  if (cfg.boost === 'hype') OFFS.forEach(s => bumpP(my[s], 1));
  add(my, ['RB'], ['power', 'burst'], x.rbP); add(my, ['OL'], ['rb'], x.olR); add(my, ['OL'], ['pb'], x.olP);
  add(my, ['OL'], ['pb'], 1 + x.prac); // Protect practice
  const ba = 1 + Math.floor(x.plan / 2) + F.plan; add(my, ['QB'], ['acc'], ba); add(my, ['WR1', 'WR2', 'TE', 'FLEX'], ['route'], ba); add(my, ['RB'], ['burst'], ba); add(my, ['OL'], ['pb', 'rb'], ba);
  if (cfg.camp) { bumpP(my.QB, 2); bumpP(my.WR1, 2); }
  const rp = E.readyPen(st.ready); OFFS.forEach(s => bumpP(my[s], -rp.off));
  const md = { rush: 70, cov: 70, rund: 70 }; for (const k in md) md[k] += x.def[k] + (cfg.boost === 'film' ? 2 : 0) - rp.def;
  Object.assign(opts, { myDef: md, kickAdj: x.kickAdj + F.kickAdj, puntAdj: x.puntAdj + F.puntAdj, kickPin: x.kickPin, kickRet: x.kickRet, koDeep: F.koDeep, an3: F.an3, momGain: x.momGain, ocCall: F.ocCall, trickPlus: F.trickPlus, dcUp: F.dcUp, staff: F.staff, stRange: F.stRange + x.kickRng,
    caps: cfg.noCap ? [] : F.caps, xf: cfg.xf || [], home: gi % 2 === 0, marquee: MQ.has(gi), playbook: cfg.playbook || 0 });
  if (cfg.boost === 'speech') { opts.momStart = 50; opts.speech = 1; }
  opts.book = E.autoBook(E.STARTER, cfg.install || 10, tn, 'aud' + gi); return { my, opts, fac };
}
function after(cfg, st, fin, gi, fac) {
  const w = fin.won, t = fin.tie, marq = MQ.has(gi), x = X.fx(fac);
  st.cash += X.gameCash({ won: w, tie: t, marq, hype: st.hype, fac }).total;
  st.chem = Math.max(0, Math.min(100, st.chem + (w ? 4 : t ? 0 : x.chemL - 3) + (marq && w ? 2 : 0)));
  st.hype = X.hypeAfter(st.hype, { won: w, tie: t, marq, fac, xf: cfg.xf || [] });
  st.ready = Math.min(100, st.ready + 5 + x.ready + 1 + (w ? 2 : 0));
  if (SEC.includes(gi + 1)) { if (cfg.mkt) st.hype = Math.min(100, st.hype + X.MKT.hype); st.cash += X.sponsorCash(st.hype, fac).total; }
}
function roster(R) { // calib.js 'avg' roster (62-78), OL with its team-season for the gameday set
  const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= 62 && p.ovr <= 78); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= 52 && t.ol <= 73), t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: t.city + ' O-Line', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb, fk: t.fk, season: t.season } };
}
function stats(evs) { const s = { snaps: 0, yds: 0, os: 0, oy: 0, pass: 0, sack: 0, int: 0, oint: 0, kick: 0, fg: 0, ret: 0 };
  for (const e of evs) { if (e.kind === 'play') { if (e.mine) { s.snaps++; s.yds += e.yards || 0; if (e.type === 'pass') { s.pass++; if (e.result === 'sack') s.sack++; if (e.result === 'int') s.int++; } }
      else { s.os++; s.oy += e.yards || 0; if (e.result === 'int') s.oint++; } }
    if (e.kind === 'kick' && e.mine) s.kick++; if (e.kind === 'driveEnd' && e.mine && e.result === 'FG') s.fg++; }
  return s; }

if (MODE === 'count') { console.log(ROWS.filter(r => !ONLY || r[0] === 'base' || ONLY.test(r[0])).length); process.exit(0); } // rows (for the audit Action's matrix)
if (MODE === 'run') {
  const S = +REST[0] || 100, part = +REST[1] || 0, parts = +REST[2] || 1;
  const R0 = rng(4242), seasons = [];
  for (let s = 0; s < S; s++) { const ro = roster(R0), sch = E.schedule(R0, 'pro'); seasons.push({ ro, sch, tn: E.TN(ro.OL.fk, ro.OL.season), seed: Math.floor(R0() * 1e9) }); }
  const out = {};
  ROWS.filter(r => !ONLY || r[0] === 'base' || ONLY.test(r[0])).forEach((row, i) => { if (i % parts !== part) return; const cfg = row[5], acc = { w: 0, g: 0, m: 0, cash: 0, ready: 0, chem: 0, S: { snaps: 0, yds: 0, os: 0, oy: 0, pass: 0, sack: 0, int: 0, oint: 0, kick: 0, fg: 0 }, wk: [] };
    for (const se of seasons) { const st = { ready: 0, chem: 50, hype: 20, cash: 0 }; let sw = 0;
      se.sch.forEach((op, gi) => { const { my, opts, fac } = apply(cfg, st, se.ro, gi, se.tn); acc.ready += st.ready; acc.chem += st.chem;
        const r = E.playAuto(rng(se.seed + gi * 7919), my, op, opts); const f = r.final; acc.g++; if (f.won) { acc.w++; sw++; } acc.m += f.me - f.them;
        const s = stats(r.events); for (const k in acc.S) acc.S[k] += s[k]; after(cfg, st, f, gi, fac); });
      acc.cash += st.cash; acc.wk.push(sw); }
    out[row[0]] = { n: seasons.length, w17: acc.w / acc.g * 17, m: acc.m / acc.g, cash: acc.cash / seasons.length, ready: acc.ready / acc.g, chem: acc.chem / acc.g, S: acc.S, wk: acc.wk };
    process.stderr.write(row[0] + ' ');
  });
  console.log(JSON.stringify(out));
} else {
  const res = Object.assign({}, ...REST.map(f => JSON.parse(require('fs').readFileSync(f, 'utf8'))));
  const b = res.base, se = (a, c) => { const d = a.wk.map((v, i) => v - c.wk[i]), m = avg(d); return Math.sqrt(avg(d.map(v => (v - m) ** 2)) / d.length); };
  const ypp = S => S.yds / S.snaps, oypp = S => S.oy / S.os, sk = S => S.sack / S.pass * 100, it = S => S.int / S.pass * 100, oit = S => S.oint / S.os * 100, fg = S => S.fg / Math.max(1, S.kick) * 100;
  const STAT = (r, c) => { const L = [['ypp', ypp(r.S) - ypp(c.S), 2], ['opp ypp', oypp(r.S) - oypp(c.S), 2], ['sack%', sk(r.S) - sk(c.S), 1], ['INT%', it(r.S) - it(c.S), 1], ['takeaway%', oit(r.S) - oit(c.S), 1], ['FG%', fg(r.S) - fg(c.S), 1]];
    const scale = { ypp: 0.25, 'opp ypp': 0.25, 'sack%': 1, 'INT%': 0.5, 'takeaway%': 0.5, 'FG%': 4 };
    const top = L.sort((p, q) => Math.abs(q[1]) / scale[q[0]] - Math.abs(p[1]) / scale[p[0]])[0]; return `${top[0]} ${top[1] >= 0 ? '+' : ''}${top[1].toFixed(top[2])}`; };
  const rows = ROWS.filter(r => r[0] !== 'base' && res[r[0]]).map(([id, grp, lab, cost, unit, cfg]) => { const r = res[id], c = cfg.vs ? res[cfg.vs] : b;
    const dw = r.w17 - c.w17, dm = r.m - c.m, dc = r.cash - c.cash, per = unit === '$M' && dw > 0.05 ? cost / dw : null;
    return { id, grp, lab, cost, unit, dw, s: se(r, c), dm, stat: STAT(r, c), dc, per }; });
  rows.sort((p, q) => q.dw - p.dw);
  console.log(`${b.n} seasons, avg roster, Pro. Baseline: ${b.w17.toFixed(2)} wins, margin ${b.m.toFixed(2)}, $${b.cash.toFixed(0)}M a season, readiness ${b.ready.toFixed(0)} avg, chem ${b.chem.toFixed(0)}`);
  console.log('rank | upgrade | group | cost | wins added (±1se) | margin | stat moved | $ back/season | $M per win');
  rows.forEach((r, i) => console.log(`${i + 1} | ${r.lab} | ${r.grp} | ${r.cost}${r.unit === 'free' ? '' : ' ' + r.unit} | ${r.dw >= 0 ? '+' : ''}${r.dw.toFixed(2)} (±${r.s.toFixed(2)}) | ${r.dm >= 0 ? '+' : ''}${r.dm.toFixed(2)} | ${r.stat} | ${r.dc >= 0 ? '+' : ''}${r.dc.toFixed(1)} | ${r.per ? r.per.toFixed(0) : '—'}`));
}
