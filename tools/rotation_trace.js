// Two backs: who carries it and when. node tools/rotation_trace.js [games] [diff]
// Real rosters by backup quality: carries, share of back snaps, his legs when he comes off, subs a game, and the share by quarter.
const { Engine, rng } = require('../engine.js'); const E = Engine(require('../data.json'));
const N = +process.argv[2] || 60, diff = process.argv[3] || 'pro';
const by = {}; E.P.forEach(p => { if (p.pos === 'RB') (by[p.fk + p.season] = by[p.fk + p.season] || []).push(p); }); const pairs = Object.values(by).filter(a => a.length > 1).map(a => a.sort((x, y) => y.ovr - x.ovr));
const R = rng(20261224), pick = a => a[Math.floor(R() * a.length)];
const sets = { 'gap 0-6': a => a[0].ovr - a[1].ovr <= 6, 'gap 12-20': a => a[0].ovr - a[1].ovr >= 12 && a[0].ovr - a[1].ovr <= 20, 'gap 25+': a => a[0].ovr - a[1].ovr >= 25, 'star 90+, any': a => a[0].ovr >= 90, 'no backup': null };
for (const [nm, f] of (process.argv[4] === 'pair' ? [] : Object.entries(sets))) { const S = f ? pairs.filter(f) : pairs; let c1 = 0, c2 = 0, y1 = 0, y2 = 0, sn1 = 0, sn2 = 0, both = 0, plays = 0, subs = 0, tired = 0, mx = 0, w = 0; const q = {}, rest = []; const off = [];
  for (let i = 0; i < N; i++) { const pr = pick(S), base = E.opponent(E.teamSeason(pr[0].fk, pr[0].season), diff).roster, ro = Object.assign({}, base, { RB: pr[0] }); if (f) ro.FLEX2 = pr[1]; else delete ro.FLEX2;
    const x = E.playAuto(R, ro, pick(E.schedule(R, diff)), { diff }); if (x.final.won) w++; let g1 = 0, g2 = 0;
    for (const e of x.events) { if (e.kind !== 'play' || !e.mine || e.kneel || e.spike) continue; plays++; const m = E.manAt(e, 'RB'); if (m === 'RB') sn1++; else sn2++; if (E.manAt(e, 'FLEX') === 'FLEX2' || E.manAt(e, 'FLEX') === 'RB') both++; if (e.tired) tired++;
      if (e.subIn) { subs++; if (e.subIn.off === 'RB') off.push(g1); }
      if (e.type === 'run' && !e.kept && !e.trick) { const k = q[e.q || 0] = q[e.q || 0] || [0, 0]; if (m === 'RB') { g1++; c1++; y1 += e.yards; k[0]++; } else { g2++; c2++; y2 += e.yards; k[1]++; } } } mx = Math.max(mx, g1); }
  console.log(nm.padEnd(14), 'starter', (c1 / N).toFixed(1), 'car', (y1 / c1).toFixed(2), 'ypc, max', mx, '| backup', (c2 / N).toFixed(1), 'car', c2 ? (y2 / c2).toFixed(2) : '-', '| carry share', (c1 / (c1 + c2) * 100).toFixed(0) + '%', 'snap share', (sn1 / plays * 100).toFixed(0) + '%', '| both on', (both / plays * 100).toFixed(0) + '%', '| subs/g', (subs / N).toFixed(1), 'tired tags/g', (tired / N).toFixed(1), 'wins', w); }
// node tools/rotation_trace.js 200 pro pair: the same rosters and opponents with and without the second back
if (process.argv[4] === 'pair') for (const mode of ['none', 'both', 'mine', 'theirs']) { const R2 = rng(99); let w = 0, me = 0, th = 0, ry = 0, rc = 0, py = 0, pa = 0; for (let i = 0; i < N; i++) { const pr = pairs[Math.floor(R2() * pairs.length)], seed = Math.floor(R2() * 1e9), sc = E.schedule(R2, diff), op = sc[Math.floor(R2() * 17)];
    const ro = Object.assign({}, E.opponent(E.teamSeason(pr[0].fk, pr[0].season), diff).roster), o2 = Object.assign({}, op, { roster: Object.assign({}, op.roster) }); if (mode === 'none' || mode === 'theirs') delete ro.FLEX2; if (mode === 'none' || mode === 'mine') delete o2.roster.FLEX2;
    const x = E.playAuto(rng(seed), ro, o2, { diff }); w += x.final.won ? 1 : 0; me += x.final.me; th += x.final.them; for (const e of x.events) if (e.kind === 'play' && e.mine && !e.kneel && !e.spike) { if (e.type === 'run' && !e.kept) { rc++; ry += e.yards; } else if (e.type === 'pass') { pa++; if (e.result === 'complete') py += e.yards; } } }
  console.log(mode.padEnd(7), 'wins', w, 'of', N, 'pts', (me / N).toFixed(1), '-', (th / N).toFixed(1), 'ypc', (ry / rc).toFixed(2), 'car/g', (rc / N).toFixed(1), 'pass yds/g', (py / N).toFixed(0)); }
