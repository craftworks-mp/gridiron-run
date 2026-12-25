// Gridiron Run meta layer (Build F): stat tracking, mastery, season awards and season goals.
// Pure logic: runs in the browser (window.GridMeta) and in Node (tools/meta_sim.js).
(function (root) {
  const STK = ['gp', 'att', 'cmp', 'pyd', 'ptd', 'int', 'sk', 'car', 'ryd', 'rtd', 'tgt', 'rec', 'reyd', 'retd', 'fum', 'ab', 'potg', 'ocar', 'oryd', 'db'];
  const LNG = ['pl', 'rl', 'cl'];
  const pid = p => p.pos + '|' + p.name;
  const n0 = v => v || 0;

  // one play into a {name: stats} table (your offense only)
  function trackEv(pl, ev, my) {
    const add = (n, k, v) => { if (!n || !v) return; const o = pl[n] || (pl[n] = {}); o[k] = (o[k] || 0) + v; };
    const mx = (n, k, v) => { if (!n || !(v > 0)) return; const o = pl[n] || (pl[n] = {}); if (!(o[k] >= v)) o[k] = v; };
    const y = ev.yards || 0, qb = my.QB && my.QB.name, ol = my.OL && my.OL.name;
    (ev.abil || []).forEach(a => add(a.who, 'ab', 1));
    if (ev.type === 'run' || ev.result === 'scramble') {
      add(ev.carrier, 'car', 1); add(ev.carrier, 'ryd', y); mx(ev.carrier, 'rl', y); if (ev.td) add(ev.carrier, 'rtd', 1); if (ev.fumble) add(ev.carrier, 'fum', 1);
      if (ev.type === 'run') { add(ol, 'ocar', 1); add(ol, 'oryd', y); }
      return;
    }
    add(ol, 'db', 1);
    if (ev.result === 'sack') { add(qb, 'sk', 1); add(ol, 'sk', 1); if (ev.fumble) add(qb, 'fum', 1); return; }
    if (!['complete', 'incomplete', 'int'].includes(ev.result)) return;
    add(qb, 'att', 1); if (ev.target) add(ev.target, 'tgt', 1);
    if (ev.result === 'int') { add(qb, 'int', 1); return; }
    if (ev.result === 'complete') {
      add(qb, 'cmp', 1); add(qb, 'pyd', y); mx(qb, 'pl', y); add(ev.target, 'rec', 1); add(ev.target, 'reyd', y); mx(ev.target, 'cl', y);
      if (ev.td) { add(qb, 'ptd', 1); add(ev.target, 'retd', 1); } if (ev.fumble) add(ev.target, 'fum', 1);
    }
  }
  function addInto(t, g) { STK.forEach(k => { if (g[k]) t[k] = (t[k] || 0) + g[k]; }); LNG.forEach(k => { if (g[k] > (t[k] || 0)) t[k] = g[k]; }); return t; }

  const pScore = s => n0(s.pyd) * .04 + n0(s.ptd) * 4 - n0(s.int) * 3 + n0(s.ryd) * .1 + n0(s.rtd) * 6 + n0(s.reyd) * .1 + n0(s.retd) * 6;
  // NFL passer rating
  function rating(s) {
    const a = n0(s.att); if (!a) return null; const c = x => Math.max(0, Math.min(2.375, x));
    return Math.round((c((n0(s.cmp) / a - .3) * 5) + c((n0(s.pyd) / a - 3) * .25) + c(n0(s.ptd) / a * 20) + c(2.375 - n0(s.int) / a * 25)) / 6 * 1000) / 10;
  }
  const ypc = s => n0(s.car) ? n0(s.ryd) / s.car : 0;
  const olYpc = s => n0(s.ocar) ? n0(s.oryd) / s.ocar : 0;

  // ---------- season awards (thresholds scale with season length: f = games / 17) ----------
  // ctx: {f, wins}
  const AWN = { mvp: 'MVP', opoy: 'Offensive Player of the Year', ap: 'All-Pro', pb: 'Pro Bowl' };
  const AW_MP = { mvp: 12, opoy: 8, ap: 6, pb: 3 };
  function awardsFor(t, pos, ctx) {
    const f = ctx.f, out = [], scr = n0(t.ryd) + n0(t.reyd), td = n0(t.rtd) + n0(t.retd);
    if (!n0(t.gp)) return out;
    if (pos === 'QB') {
      const rt = rating(t) || 0;
      if (ctx.wins >= 13 * f && n0(t.pyd) >= 5000 * f && n0(t.ptd) >= 40 * f && rt >= 110) out.push('mvp');
      if (n0(t.pyd) >= 5100 * f && n0(t.ptd) >= 40 * f && rt >= 112) out.push('ap');
      else if (n0(t.pyd) >= 4700 * f && rt >= 105) out.push('pb');
    } else if (pos === 'OL') {
      const yc = olYpc(t), sk = n0(t.sk);
      if (yc >= 4.6 && sk <= 50 * f) out.push('ap'); else if (yc >= 4.3 && sk <= 60 * f) out.push('pb');
    } else {
      const big = { RB: [2400, 1900, 1450], WR: [2200, 1800, 1400], TE: [2000, 1400, 1100] }[pos] || [1e9, 1e9, 1e9];
      const main = pos === 'RB' ? n0(t.ryd) : n0(t.reyd);
      if (ctx.wins >= 13 * f && scr >= 2500 * f && td >= 22 * f) out.push('mvp');
      if (scr >= big[0] * f) out.push('opoy');
      if (main >= big[1] * f || td >= 18 * f) out.push('ap'); else if (main >= big[2] * f || td >= 13 * f) out.push('pb');
    }
    return out;
  }

  // ---------- mastery ----------
  // per-player points from usage + production, minus mistakes and poor efficiency, minus a baseline,
  // so a poor run loses points. Tiers once reached never drop (the floor).
  const MT = [10, 30, 65, 115, 190, 300];
  const MTN = ['', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Legendary'];
  const BASE = { QB: 20, RB: 18, WR: 22, TE: 18, OL: 8 };
  const tierOf = mp => MT.filter(x => mp >= x).length;
  // ctx: {f, poWins, champ}
  function masteryRun(t, pos, ctx) {
    const f = ctx.f, P = [];
    if (!n0(t.gp)) return { d: 0, parts: [] };
    const push = (lab, v) => { v = Math.round(v); if (v) P.push([lab, v]); };
    let use;
    if (pos === 'QB') use = n0(t.att) / 25; else if (pos === 'RB') use = (n0(t.car) + n0(t.rec)) / 14; else if (pos === 'OL') use = n0(t.gp) * .8; else use = n0(t.tgt) / 6;
    push('Usage', Math.min(22, use)); const busy = Math.min(1, use / 8); // a backup who barely played isn't held to a starter's baseline
    if (pos === 'OL') push('Blocking', n0(t.gp) * .5 + Math.max(0, olYpc(t) - 3.6) * 12 - Math.max(0, n0(t.sk) - 45 * f) * .3);
    else push('Production', pScore(t) / 8);
    push('Mistakes', -(n0(t.fum) * 2.5 + n0(t.int)));
    if (pos === 'QB' && n0(t.att) >= 150 * f && n0(t.cmp) / t.att < .58) push('Inaccurate', -8);
    if (pos === 'RB' && n0(t.car) >= 80 * f && ypc(t) < 3.5) push('Under 3.5 a carry', -6);
    if ((pos === 'WR' || pos === 'TE') && n0(t.tgt) >= 40 * f && n0(t.rec) / t.tgt < .55) push('Drops', -6);
    if (pos === 'OL' && n0(t.sk) >= 85 * f) push('Sacks allowed', -6);
    push('Player of the Game', n0(t.potg) * 2);
    (t.aw || []).forEach(a => push(AWN[a], AW_MP[a]));
    push('Playoff wins', n0(ctx.poWins) * 3); if (ctx.champ) push('Title', 12);
    push('Expected', -BASE[pos] * Math.max(.5, f) * busy);
    return { d: P.reduce((a, x) => a + x[1], 0), parts: P };
  }
  // apply a run to a player's mastery record {mp, mt}; returns {from, to, tierUp}
  function applyMastery(rec, d) {
    const from = rec.mp || 0, mt = rec.mt || 0, floor = mt ? MT[mt - 1] : 0;
    rec.mp = Math.max(floor, from + d); const nt = tierOf(rec.mp); rec.mt = Math.max(mt, nt);
    rec.form = (rec.form || []).concat([d]).slice(-3);
    return { from, to: rec.mp, tierUp: rec.mt > mt ? rec.mt : 0 };
  }

  // ---------- season goals ----------
  // st: {f, n, res:[{won,me,them}], poWins, champ, bye, top:{pyd,ryd,reyd}, tds, mqW, mqN}
  const streak = res => { let s = 0, b = 0; res.forEach(x => { s = x.won ? s + 1 : 0; b = Math.max(b, s); }); return b; };
  const nC = n => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
  const GOALS = { // wording redone 12/23: every goal reads as one plain line
    wins: { lab: f => `Win ${Math.ceil(11 * f)} games`, prog: (s) => [s.res.filter(x => x.won).length, Math.ceil(11 * s.f)] },
    bye: { lab: f => `Win ${Math.ceil(13 * f)} games and earn the bye`, prog: s => [s.res.filter(x => x.won).length, Math.ceil(13 * s.f)] },
    poWin: { lab: () => 'Win a playoff game', prog: s => [n0(s.poWins), 1] },
    pass: { lab: f => `Have a ${nC(Math.round(4800 * f / 100) * 100)}-yard passer`, prog: s => [n0(s.top.pyd), Math.round(4800 * s.f / 100) * 100] },
    rush: { lab: f => `Have a ${nC(Math.round(1200 * f / 100) * 100)}-yard rusher`, prog: s => [n0(s.top.ryd), Math.round(1200 * s.f / 100) * 100] },
    rec: { lab: f => `Have a ${nC(Math.round(1500 * f / 100) * 100)}-yard receiver`, prog: s => [n0(s.top.reyd), Math.round(1500 * s.f / 100) * 100] },
    tds: { lab: f => `Score ${Math.round(46 * f)} offensive touchdowns`, prog: s => [n0(s.tds), Math.round(46 * s.f)] },
    marq: { lab: () => 'Win every marquee game', prog: s => [n0(s.mqW), Math.max(1, n0(s.mqN))], strict: true },
    diff: { lab: f => `Outscore your opponents by ${Math.round(100 * f / 10) * 10} points`, prog: s => [s.res.reduce((a, x) => a + x.me - x.them, 0), Math.round(100 * s.f / 10) * 10] },
    blow: { lab: () => 'Win 3 games by 21 or more', prog: s => [s.res.filter(x => x.won && x.me - x.them >= 21).length, 3] },
    streak: { lab: f => `Win ${f < 1 ? 4 : 7} games in a row`, prog: s => [streak(s.res), s.f < 1 ? 4 : 7] }
  };
  const GOAL_IDS = Object.keys(GOALS);
  const GOAL_PAY = 10;
  function pickGoals(R, k) {
    const ids = GOAL_IDS.slice(), out = [];
    while (out.length < k && ids.length) { const g = ids.splice(Math.floor(R() * ids.length), 1)[0]; if ((g === 'bye' && out.includes('wins')) || (g === 'wins' && out.includes('bye'))) continue; out.push(g); }
    return out;
  }
  function goalState(id, s) { const g = GOALS[id], [cur, tgt] = g.prog(s); return { id, lab: g.lab(s.f), cur, tgt, done: g.strict ? s.mqN > 0 && cur >= tgt && s.over : cur >= tgt }; }

  const M = { STK, LNG, pid, trackEv, addInto, pScore, rating, ypc, olYpc, AWN, awardsFor, MT, MTN, tierOf, masteryRun, applyMastery, GOALS, GOAL_IDS, GOAL_PAY, pickGoals, goalState, streak };
  root.GridMeta = M; M.BUILD = 'h33';
  if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
