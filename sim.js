// Gridiron Run — player-by-player pass sim (player sim phase 1, 12/12).
// Nothing on a pass snap is rolled as a result: all 22 players tick 20 times a second, each with an assignment from the
// call plus his own vision. The QB reads his progression against what the defenders are actually doing, receivers read
// coverage and break into space (and help a scrambling QB), defenders cover man or zone with reaction time set by their
// ratings and break on the ball, rushers fight their blockers, the ball flies, and the catch, the yards after it and
// the tackle all come out of where everyone is. Ratings move speed, reaction, read time, accuracy, hands and moves.
// Coordinates: x across the field 0-53.3 (ball in the middle), y downfield from the line of scrimmage (0 = LOS).
(function (root) {
  'use strict';
  const DT = 0.05, C = 26.65, W = 53.3, ACC = 5.5, VTOP = 10.4, HIST = 10;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sig = x => 1 / (1 + Math.exp(-x));
  const hyp = Math.hypot;
  function gauss(R) { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }
  const vCap = v => clamp(v, 5, VTOP);
  // route shapes: [dx (outside +), dy] waypoints after the release (same shapes the field draws)
  const RS = { slant: [[0, 2.5], [-5, 8]], out: [[0, 6], [5, 6.5]], go: [[0.6, 26]], post: [[0, 10], [-7, 22]], corner: [[0, 10], [7, 20]], curl: [[0, 11], [-0.8, 9.5]], drag: [[0, 2], [-15, 4]], flat: [[7, 1.5]], dig: [[0, 12], [-9, 12.5]], seam: [[0, 22]], wheel: [[6, 1], [8, 18]], hitch: [[0, 5.5], [-0.3, 4.8]], stick: [[0, 6], [-1.6, 5.6]], sit: [[0, 8], [-0.7, 7.4]], whip: [[-2.6, 5], [2.2, 5.6]], angle: [[2.2, 1.2], [-4, 6]], cross: [[0, 6], [-22, 15]], comeback: [[0, 16], [2.6, 13.4]], fade: [[3.6, 25]], swing: [[5, -1], [8, 1.5]], screen: [[-1.6, -1.4], [-3.4, -1.2]], rbscreen: [[2, -1.6], [5.5, -1.2]], bubble: [[3.2, -1.2]] };
  const DEEP = { go: 1, seam: 1, post: 1, corner: 1, wheel: 1, fade: 1 };
  const FORM = { // offense spots [x, y] (mirrors form() in index.html)
    gun: { QB: [C, -3.7], RB: [C + 2.7, -3.9], WR1: [5, -0.1], WR2: [48.3, -0.1], TE: [C + 6.6, -0.3], FLEX: [13, -0.7] },
    single: { QB: [C, -0.6], RB: [C, -5.7], TE: [C + 6.4, -0.3] }, iform: { QB: [C, -0.6], FLEX: [C, -3.3], RB: [C, -6.1], TE: [C + 6.4, -0.3], WR1: [7, -0.1], WR2: [46.3, -0.1] },
    jumbo: { QB: [C, -0.6], RB: [C, -5.9], TE: [C + 6.3, -0.2], FLEX: [C - 6.3, -0.2], WR1: [11, -0.1], WR2: [42.3, -0.1] }, trips: { FLEX: [37.5, -0.7], TE: [42.6, -0.5], RB: [C - 1.8, -4.1] },
    empty: { RB: [17.5, -0.5], FLEX: [11, -0.7], TE: [40.5, -0.5] }, pistol: { QB: [C, -2.7], RB: [C, -5.9], TE: [C + 6.4, -0.3] }, bunch: { RB: [C - 2.7, -3.9], WR2: [43.6, -0.1], TE: [41.9, -1.6], FLEX: [45.4, -1.7] },
    ace: { QB: [C, -0.6], RB: [C, -5.7], TE: [C + 6.4, -0.3], FLEX: [C - 6.4, -0.3], WR1: [7, -0.1], WR2: [46.3, -0.1] }, split: { RB: [C + 2.7, -3.9], FLEX: [C - 2.7, -3.9], TE: [C + 6.4, -0.3] } };
  const OLX = [C - 4.2, C - 2.1, C, C + 2.1, C + 4.2];
  const SLOTS = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'];
  // coverage shells: zone landmarks [x, depth, radius]
  const ZL = { d3l: [9, 17, 11], d3m: [C, 19, 11], d3r: [44.3, 17, 11], d2l: [15, 17, 13], d2r: [38.3, 17, 13], q1: [7, 14, 9], q2: [20, 15, 9], q3: [33.3, 15, 9], q4: [46.3, 14, 9],
    fl: [9, 5, 7], fr: [44.3, 5, 7], hl: [18, 8, 7], hr: [35.3, 8, 7], hm: [C, 9, 7] };

  const KS = { rd: 0.012, rb: 0.055, rn: 0.7, late: 1.6, er: 0.09, scr: 0.004, miss: 0.06, tk: 1.3, c0: 6, int: 0.15, reach: 0.55, vreach: 0.35, lane: 6, brk: 0.45, brkD: 0, deepTh: 2.0, pc: 1.4 }; // tuning knobs (tools/sim_calib.js)
  function mkP(id, x, y, top, o) { return Object.assign({ id, x, y, vx: 0, vy: 0, tx: x, ty: y, top, sp: 0, acc: ACC, hx: new Float32Array(HIST).fill(x), hy: new Float32Array(HIST).fill(y), hi: 0, down: 0 }, o || {}); }
  function step(p) {
    if (p.down > 0) { p.down -= DT; p.sp = Math.max(0, p.sp - 12 * DT); p.x += p.vx * DT * 0.3; p.y += p.vy * DT * 0.3; return; }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = hyp(dx, dy), want = d < 0.25 ? 0 : Math.min(p.cap || p.top, d * 3.2);
    p.sp += clamp(want - p.sp, -p.acc * 1.8 * DT, p.acc * DT);
    if (d > 1e-6) { const ux = dx / d, uy = dy / d, sp = Math.max(0, p.sp);
      // a turn sheds speed: sharper cuts cost more (route crispness and agility soften it)
      if (p.sp > 3 && (p.vx || p.vy)) { const cv = (p.vx * ux + p.vy * uy) / Math.max(0.01, hyp(p.vx, p.vy)); if (cv < 0.6) p.sp *= 1 - (0.6 - cv) * (p.cut || 0.35) * DT * 8; }
      p.vx = ux * sp; p.vy = uy * sp; }
    else { p.vx *= 0.5; p.vy *= 0.5; }
    p.x = clamp(p.x + p.vx * DT, -1, W + 1); p.y += p.vy * DT; p.hi = (p.hi + 1) % HIST; p.hx[p.hi] = p.x; p.hy[p.hi] = p.y;
  }
  const lag = (p, n) => { const i = (p.hi - Math.min(HIST - 1, Math.max(0, n)) + HIST) % HIST; return [p.hx[i], p.hy[i]]; };
  function chase(d, c, k) { const dist = hyp(c.x - d.x, c.y - d.y), lead = Math.min(1.1, dist / Math.max(d.top, 1)) * (k == null ? 0.85 : k); d.tx = c.x + c.vx * lead; d.ty = c.y + c.vy * lead; }

  // I: everything the engine already knows about the snap (ratings after every upgrade, card, scheme and familiarity effect)
  // F: { slot: ability multiplier } for abilities that can change this snap; used abilities come back in out.used
  function pass(R, I) {
    const off = I.off, qb = off.QB, form = Object.assign({}, FORM.gun, FORM[I.form] || {}), rt = I.routes || {}, trk = I.trk ? [] : null, F = I.F || {}, used = [];
    const use = (slot, id) => { if (!used.some(u => u[0] === slot && u[1] === id)) used.push([slot, id]); return F[slot + ':' + id] || 0; };
    const ev = {};
    const goal = 100 - I.yl, back = goal + 10, pa = I.call === 'pa', deepCall = I.call === 'deep' || pa;
    // ---------- offense ----------
    const O = {}, rec = [];
    OLX.forEach((x, i) => { const ol = I.ol[i] || { pb: 65 }; O['OL' + i] = mkP('OL' + i, x, -0.9, 6.5, { pb: ol.pb + (I.wall || 0) + (I.hot ? 3 : 0), name: ol.name }); });
    O.QB = mkP('QB', form.QB[0], form.QB[1], vCap(7.9 + ((qb.mob || 64) - 70) * 0.06), { p: qb });
    for (const s of SLOTS) { const p = off[s]; if (!p) continue; const sp0 = form[s] || [C, -1], r = rt[s] || 'block';
      const spd = s === 'RB' ? vCap(8.95 + ((p.burst || p.speed || 64) - 70) * 0.05) : s === 'TE' || p.pos === 'TE' ? vCap(8.7 + ((p.speed || 64) - 70) * 0.038) : vCap(9.3 + ((p.speed || 64) - 70) * 0.038);
      const deepB = DEEP[r] && deepCall ? (F[s + ':deepthreat'] ? 0.35 * F[s + ':deepthreat'] : 0) + (F[s + ':seam'] ? 0.25 * F[s + ':seam'] : 0) : 0;
      const q = mkP(s, sp0[0], sp0[1], vCap(spd + deepB), { p, slot: s, route: r, cut: clamp(0.55 - ((p.route || p.hands || 64) - 60) * 0.012, 0.12, 0.6), ht: p.ht || (s === 'TE' ? 77 : 73) });
      q.deepB = deepB; O[s] = q; if (r !== 'block') { const o = sp0[0] < C ? -1 : 1, nm = r === 'screen' && Math.abs(sp0[0] - C) < 6 ? 'rbscreen' : r;
        q.wps = (RS[nm] || RS.curl).map(([dx, dy]) => [clamp(sp0[0] + dx * o, 1.5, W - 1.5), Math.min(back - 1, sp0[1] + dy)]); q.wp = 0; q.deep = !!DEEP[r]; q.o = o; rec.push(q); } }
    // ---------- defense ----------
    const D = {}, dc = I.dCov, dr = I.dRun, db = I.db || [], LU = I.lu;
    const dSp = (k, x) => vCap(k + (x - 70) * 0.03);
    LU.D.forEach((d, i) => { D['DL' + i] = mkP('DL' + i, [C - 3.4, C - 1.1, C + 1.1, C + 3.4][i], 0.9, dSp(7.3, d.rush), { rush: d.rush - (I.bump || 0) - KS.c0, tack: dr - 4, name: d.name, ht: d.ht || 76, wt: d.wt || 290, win: 0, shed: 0 }); });
    const shell = I.shell || 'base', box = I.box;
    const lbY = shell === 'box' || box ? 3.4 : shell === 'blitz' ? 2.3 : 4.9;
    [[C - 6, lbY], [C, lbY + 0.3], [C + 6, lbY]].forEach(([x, y], i) => D['LB' + i] = mkP('LB' + i, x, y, dSp(8.9, dr), { cov: (dc + dr) / 2 - 3, tack: dr + 2, ht: (db[4 + (i === 2 ? 1 : 0)] || {}).ht || 74, wt: (db[4] || {}).wt || 240, iq: dc }));
    const cbY = shell === 'c2' ? 3.5 : 6.5, w1 = O.WR1 ? O.WR1.x : 5, w2 = O.WR2 ? O.WR2.x : 48;
    D.CB0 = mkP('CB0', w1 + 0.6, cbY, dSp(9.5, dc + 1), { cov: dc + 1, tack: dc - 4, ht: (db[0] || {}).ht || 72, wt: (db[0] || {}).wt || 195, iq: dc });
    D.CB1 = mkP('CB1', w2 - 0.6, cbY, dSp(9.5, dc - 1), { cov: dc - 1, tack: dc - 4, ht: (db[1] || {}).ht || 72, wt: (db[1] || {}).wt || 195, iq: dc });
    const sY = shell === 'c2' ? 15 : 13;
    D.S0 = mkP('S0', shell === 'c2' ? 13 : 18, sY, dSp(9.35, dc), { cov: dc, tack: (dc + dr) / 2, ht: (db[2] || {}).ht || 73, wt: (db[2] || {}).wt || 205, iq: dc });
    D.S1 = mkP('S1', shell === 'c2' ? 40.3 : 35.3, shell === 'blitz' ? 8 : sY, dSp(9.35, dc), { cov: dc, tack: (dc + dr) / 2, ht: (db[3] || {}).ht || 73, wt: (db[3] || {}).wt || 205, iq: dc });
    // coverage call: blitzes play man (0 or 1 deep), Cover 2 shows its shell; otherwise a real mix of man and zone
    const u = R(); let cov = I.rushN >= 6 ? 'c0' : I.rushN === 5 ? 'c1' : shell === 'c2' ? 'c2' : u < 0.32 ? 'c3' : u < 0.55 ? 'c1' : u < 0.72 ? 'c2' : u < 0.88 ? 'c4' : 'c3';
    const rushers = ['DL0', 'DL1', 'DL2', 'DL3']; const blitzOrd = ['LB1', 'LB0', 'S1', 'LB2'];
    for (let k = 0; k < I.rushN - 4; k++) { const b = D[blitzOrd[k]]; b.rush = dc - 4 + 10; b.blitz = 1; rushers.push(b.id); }
    const iq0 = qb.iq || 64;
    const DEF = Object.keys(D).map(k => D[k]), cover = DEF.filter(d => !rushers.includes(d.id));
    // assignments
    const MAN = { WR1: ['CB0'], WR2: ['CB1'], TE: ['LB2', 'S0', 'LB1', 'LB0', 'S1'], FLEX: ['S0', 'LB2', 'S1', 'LB0'], RB: ['LB0', 'LB1', 'LB2', 'S1'] };
    const free = new Set(cover.map(d => d.id));
    if (I.spy) { const s = D.LB1.blitz ? D.LB0 : D.LB1; s.spy = 1; free.delete(s.id); }
    const zoneOf = { c2: { CB0: 'fl', CB1: 'fr', S0: 'd2l', S1: 'd2r', LB0: 'hl', LB1: 'hm', LB2: 'hr' }, c3: { CB0: 'd3l', CB1: 'd3r', S0: 'd3m', S1: 'fr', LB0: 'fl', LB1: 'hm', LB2: 'hr' }, c4: { CB0: 'q1', CB1: 'q4', S0: 'q2', S1: 'q3', LB0: 'hl', LB1: 'hm', LB2: 'hr' } }[cov];
    if (zoneOf) { for (const d of cover) if (free.has(d.id) && zoneOf[d.id]) { const z = ZL[zoneOf[d.id]]; d.zone = [z[0], z[1], z[2], zoneOf[d.id][0] === 'd' || zoneOf[d.id][0] === 'q']; free.delete(d.id); } }
    else { const order = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'].filter(s => O[s] && O[s].route !== 'block');
      for (const s of order) { const c = MAN[s].map(id => D[id]).filter(d => d && free.has(d.id)).sort((a, b) => hyp(a.x - O[s].x, a.y - O[s].y) - hyp(b.x - O[s].x, b.y - O[s].y))[0]; if (c) { c.man = O[s]; free.delete(c.id); } }
      for (const id of free) { const d = D[id]; d.zone = id[0] === 'S' || cov === 'c1' ? [C, 17, 14, true] : [C, 8, 8, false]; } }
    if (I.dbl && O[I.dbl]) { const h = [D.S0, D.S1, D.LB1].find(d => !d.blitz && d.man !== O[I.dbl] && !d.spy); if (h) { h.man = O[I.dbl]; h.zone = null; h.bracket = 1; } }
    // reaction time: coverage rating vs the receiver's route running; play-action freezes the second level for a beat
    for (const d of cover) d.react = clamp(0.2 + ((d.man ? (d.man.p.route || 64) : 66) - d.cov) * 0.006 + (I.hot ? 0.06 : 0), 0.06, 0.42);
    // ---------- line: each pair fights; the winner's progress is real time ----------
    const blockers = LU.m.map(x => ({ o: O['OL' + x.o], d: D['DL' + x.d], pb: x.pb + (I.wall || 0) + (I.hot ? 3 : 0) }));
    const freeOL = [O.OL2]; // the center helps (lineUp's help flag)
    const stay = SLOTS.filter(s => O[s] && O[s].route === 'block').map(s => O[s]);
    const pickUps = stay.slice();
    rushers.slice(4).forEach(id => { const b = D[id]; let pk = pickUps.shift();
      // the back checks for a blitz before he releases: an unblocked rusher keeps him in to pick it up most of the time
      if (!pk && O.RB && O.RB.route !== 'block' && !O.RB.kept && R() < 0.75) { pk = O.RB; pk.kept = 1; pk.route = 'block'; const i = rec.indexOf(pk); if (i >= 0) rec.splice(i, 1); }
      if (pk) blockers.push({ o: pk, d: b, pb: (pk.p.block || pk.p.power || 60) - 4 - KS.c0 }); else b.free = 1; });
    const hot = rushers.some(id => D[id].free) && R() < clamp(0.5 + (iq0 - 64) * 0.02 + (I.tells ? 0.3 : 0), 0.2, 0.95); if (hot) ev.hotRead = true;
    blockers.forEach(b => { b.d.vs = b; b.d.win = 0; });
    // ---------- QB plan ----------
    const T0 = ((['gun', 'trips', 'empty', 'bunch', 'split'].includes(I.form) ? 0.75 : I.form === 'pistol' ? 0.9 : 1.05) + (pa ? 0.35 : 0)) * (hot ? 0.7 : 1);
    const iq = qb.iq || 64, gen = I.down >= 3 ? use0('QB:general') : 0;
    function use0(k) { return F[k] || 0; }
    const rdT = clamp(0.55 - (iq - 64) * 0.006 - gen * 0.08, 0.3, 0.75) - (I.tells && I.rushN > 4 ? 0.1 : 0);
    const prim = (I.prim || []).filter(s => O[s] && O[s].route !== 'block'), order = prim.concat(rec.map(r => r.slot).filter(s => !prim.includes(s)));
    const armV = 21 + ((qb.arm || 64) - 64) * 0.12;
    const RTB = I.rt || {}, brk = r => hot && !r.deep ? 0.95 : ((RTB[r.route] || [8, 1.6])[1]) + (r.deep ? KS.brkD : KS.brk) + (pa ? 0.15 : 0); // deep balls go out on anticipation // a route is ready to throw to at its break
    let t = 0, phase = 'drop', read = 0, readT = 0, ball = null, carrier = null, res = null, pressT = null, pz = null, escaped = false, onRun = false, held = false;
    const looks = [];
    const ALL = Object.keys(O).map(k => O[k]).concat(DEF);
    const tackleTries = [];
    // openness: where he'd be when the ball got there, minus how much ground each defender can make up by then
    function openness(r, extra) {
      const dq = hyp(r.x - O.QB.x, r.y - O.QB.y), ft = 0.12 + dq / armV, ax = r.x + r.vx * ft, ay = r.y + r.vy * ft; let best = 9;
      for (const d of DEF) { if (d.vs && !d.shed) continue; const k = Math.min(ft, d.react || 0.25), gap = hyp(d.x + d.vx * k - ax, d.y + d.vy * k - ay) - (hyp(d.vx, d.vy) * Math.max(0, ft - k) * KS.vreach + d.top * Math.max(0, ft - k) * KS.reach); if (gap < best) best = gap; }
      if (ay > back - 0.5 || ax < 0.8 || ax > W - 0.8) best -= 3;
      return best + (extra || 0);
    }
    function throwTo(r, why) {
      const dq = hyp(r.x - O.QB.x, r.y - O.QB.y), depth0 = r.y; let tt = r.deep && deepCall ? (openness(r) > 1.8 || R() < 0.5 ? 'lob' : 'bullet') : dq < 12 ? (R() < 0.3 && openness(r) > 2 ? 'touch' : 'bullet') : R() < 0.55 ? 'touch' : 'bullet';
      const v = tt === 'lob' ? armV * 0.72 : tt === 'touch' ? armV * 0.85 : armV, ft = 0.12 + dq / v;
      let ax = r.x + r.vx * ft, ay = r.y + r.vy * ft; ay = Math.min(ay, back - 1); ax = clamp(ax, 0.6, W - 0.6);
      const deepAb = ay >= 15 ? use0('QB:deepball') : 0, clutchQ = I.tight ? use0('QB:clutch') : 0;
      let er = 0.45 + (64 - (qb.acc || 64)) * 0.025 + ay * KS.er + (pressT != null && t - pressT < 0.8 ? 0.45 : 0) + (onRun ? 0.55 : 0) + Math.max(0, 70 - (qb.arm || 64)) * (ay > 15 ? 0.03 : 0);
      er *= (1 - deepAb * 0.35) * (1 - clutchQ * 0.3); er = Math.max(0.15, er);
      if (deepAb) use('QB', 'deepball'); if (clutchQ) use('QB', 'clutch'); if (gen) use('QB', 'general');
      const ex = gauss(R) * er * 0.8, ey = gauss(R) * er;
      ball = { x: O.QB.x, y: O.QB.y, sx: O.QB.x, sy: O.QB.y, tx: ax + ex, ty: ay + ey, ft, t: 0, to: r, tt, er, why, depth: Math.round(ay), arrive: [ax, ay] };
      ev.seps = {}; for (const q of rec) ev.seps[q.slot] = +clamp(openness(q), 0, 6).toFixed(2);
      ev.tThrow = +t.toFixed(2); ev.whyT = why + (ev.spotted ? '+spot' : ''); ev.target = r.slot; ev.throwT = tt; ev.depth = Math.round(ay); ev.sepThrow = +openness(r).toFixed(2); phase = 'air';
      // tall rushers in the throwing lane bat short balls down
      if (dq < 14) for (const id of rushers) { const d = D[id]; if (hyp(d.x - O.QB.x, d.y - O.QB.y) < 1.6 && d.y > O.QB.y) { if (R() < 0.12 * clamp(1 + ((d.ht || 76) - 75.5 - ((qb.ht || 75) - 75.1)) * 0.12, 0.55, 1.8)) { res = { result: 'incomplete', how: 'batted' }; if ((d.ht || 76) >= 78) ev.sizeTag = 'TALL FRONT · BATTED AT THE LINE'; } break; } }
    }
    function resolveCatch() {
      const r = ball.to, tx = ball.tx, ty = ball.ty, reach = 1.05 + (r.ht - 73) * 0.03, miss = hyp(r.x - tx, r.y - ty);
      const ds = DEF.filter(d => !(d.vs && !d.shed)).map(d => [d, hyp(d.x - tx, d.y - ty)]).sort((a, b) => a[1] - b[1]);
      const nd = ds[0], cd = nd[0], cdist = nd[1], cReach = 1.0 + ((cd.ht || 72) - 72) * 0.03;
      const sep = +(cdist - 0.5).toFixed(2); ev.sep = Math.max(0, sep); ev.cov = cd.id; ev.contested = cdist < 1.1;
      const hands = r.p.hands || 64, tight = I.tight && use0(r.slot + ':clutch'), pos3 = I.down >= 3 && use0(r.slot + ':possession'), rzA = I.yl >= 80 && use0(r.slot + ':redzone'), valve = ev.pressured && use0(r.slot + ':valve');
      const lg = (tight ? 0.35 : 0) + (pos3 ? 0.4 : 0) + (rzA ? 0.5 : 0) + (valve ? 0.5 : 0);
      if (miss > reach + 0.9) { // he can't get to it
        if (cdist < cReach + 0.3 && R() < 0.3 * (I.hawk ? 1.6 : 1) * ((cd.cov || 64) / 70)) return { result: 'int', by: cd.id };
        if (F[r.slot + ':highlight'] && miss < reach + 1.6 && R() < 0.16 * F[r.slot + ':highlight']) { use(r.slot, 'highlight'); return { result: 'complete', catchT: 'onehand' }; }
        return { result: 'incomplete', how: ty > r.y + 1.2 || hyp(ball.sx - tx, ball.sy - ty) > hyp(ball.sx - r.x, ball.sy - r.y) + 1 ? 'overthrow' : 'underthrow' };
      }
      // a defender in range plays the ball: INT, breakup, or a 50/50
      const hE = clamp(r.ht - (cd.ht || 72), -6, 6);
      if (cdist < cReach + 0.5) {
        const play = sig(-1.2 + ((cd.cov || 64) - (r.p.route || 64)) * 0.03 + (cReach + 0.5 - cdist) * 1.2 - hE * 0.12 - lg);
        if (R() < play) { const intP = clamp((KS.int + ((cd.cov || 64) - 64) * 0.004 - (iq - 64) * 0.002) * (I.hawk ? 1.6 : 1) * (I.intX && I.call === 'short' ? I.intX : 1) * clamp(1 - hE * 0.035, 0.75, 1.25), 0.03, 0.4);
          if (R() < intP) return { result: 'int', by: cd.id };
          if (F[r.slot + ':highlight'] && R() < 0.16 * F[r.slot + ':highlight']) { use(r.slot, 'highlight'); return { result: 'complete', catchT: 'onehand' }; }
          if (hE <= -2) ev.sizeTag = 'GETS A HAND ON IT'; return { result: 'incomplete', how: 'breakup', by: cd.id }; }
      }
      const pC = sig(KS.pc + (hands - 64) * 0.035 - miss * 0.75 - (cdist < 1.5 ? 0.5 : 0) + lg + (cdist < 1.5 ? hE * 0.05 : 0));
      ev.pComp = +pC.toFixed(2);
      if (R() < pC) { if (tight) use(r.slot, 'clutch'); if (pos3) use(r.slot, 'possession'); if (rzA) use(r.slot, 'redzone'); if (valve) use(r.slot, 'valve'); if (cdist < 1.3 && hE >= 2) ev.sizeTag = 'OVER'; return { result: 'complete' }; }
      return { result: 'incomplete', how: 'drop' };
    }
    // ---------- tick loop ----------
    let snapT = 0;
    while (!res && t < 15) {
      t += DT;
      // rushers vs blockers
      for (const b of blockers) { const d = b.d; if (d.shed) continue;
        d.win += ((d.rush - b.pb) * KS.rd + KS.rb + gauss(R) * KS.rn) * DT * (t > 3 ? KS.late : 1);
        // the pair meets at the blocker's set point and gets driven back toward the QB as the rusher wins
        const into = clamp(d.win, 0, 1), qx = O.QB.x, ay = -1.6 - into * 2.1, ax = b.o.hx[0] + (qx - b.o.hx[0]) * 0.1 + (d.x - b.o.x) * 0.3;
        b.o.tx = ax; b.o.ty = Math.max(O.QB.y + 1, ay); b.o.cap = 4;
        d.tx = b.o.x + (d.x - b.o.x) * 0.5; d.ty = b.o.y + 0.75; d.cap = 4;
        if (d.win > 1 + (b.o === freeOL[0] ? 0 : 0)) { d.shed = 1; d.cap = 0; b.o.cap = 0; if (!pz) pz = { by: d.name || '', id: d.id, vs: b.o.name || '', spot: b.o.id, t: +t.toFixed(2) }; } }
      for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free)) continue; if (carrier && carrier !== O.QB) chase(d, carrier); else chase(d, O.QB, 0.4); }
      // receivers: route, then vision (sit in the hole, slide away from the nearest man, scramble drill)
      for (const r of rec) { if (r === carrier || (ball && r === ball.to)) continue;
        if (phase === 'drop' && t < 0.12) continue;
        if (r.wp < r.wps.length) { const w = r.wps[r.wp]; r.tx = w[0]; r.ty = w[1]; if (hyp(w[0] - r.x, w[1] - r.y) < 0.9) r.wp++; }
        else if (phase === 'scramble' || escaped) { r.tx = clamp(O.QB.x + (r.x - O.QB.x) * 0.7, 2, W - 2); r.ty = clamp(r.y + (r.deep ? 2 : -0.5), 2, back - 2); }
        else if (r.deep) { r.tx = clamp(r.x + r.o * 0.3, 2, W - 2); r.ty = Math.min(back - 1.5, r.y + 6); }
        else if (!r.look || t > r.look) { r.look = t + 0.45 - ((r.p.iq || r.p.route || 64) - 64) * 0.004; // find the space in front of the QB
          let bx = r.x, by = r.y, bs = -9; for (let a = 0; a < 6; a++) { const sx = clamp(r.x + Math.cos(a * 1.047) * 3, 2, W - 2), sy = clamp(r.y + Math.sin(a * 1.047) * 2.2, Math.max(-1, r.wps[r.wps.length - 1][1] - 1.5), Math.min(back - 2, r.wps[r.wps.length - 1][1] + 1.5)); let m = 9; for (const d of cover) m = Math.min(m, hyp(d.x - sx, d.y - sy)); m -= hyp(sx - O.QB.x, sy - O.QB.y) * 0.03; if (m > bs) { bs = m; bx = sx; by = sy; } } r.tx = bx; r.ty = by; } }
      // coverage
      for (const d of cover) { if (ball && phase === 'air') { if (t - ball.rel > (d.react || 0.25)) { d.tx = ball.tx; d.ty = ball.ty; } continue; }
        if (carrier) { chase(d, carrier); continue; }
        if (pa && t < 0.55 + (70 - (d.iq || 64)) * 0.008 && d.id[0] !== 'C') { d.tx = d.x; d.ty = d.y - 0.6; continue; }
        if (d.spy) { d.tx = O.QB.x; d.ty = Math.max(O.QB.y + 4, 3); if (phase === 'scramble') chase(d, O.QB); continue; }
        if (phase === 'scramble' && d.zone && !d.zone[3] && hyp(O.QB.x - d.x, O.QB.y - d.y) < 8) { chase(d, O.QB); continue; }
        if (d.man) { const n = Math.round(d.react / DT), [lx, ly] = lag(d.man, n), deep = d.id[0] !== 'L', cush = deep ? 0.9 : 0.4;
          // lateral breaks fool him for his reaction time; vertically a DB stays on top of a man running past him (speed vs speed decides it)
          const vy = d.man.y > 8 && d.man.vy > 4 && deep ? Math.max(ly, d.man.y - 1.2 + (d.cov - (d.man.p.route || 64)) * 0.02) : ly;
          d.tx = lx + (d.man.x < C ? 0.5 : -0.5); d.ty = vy + (d.man.y > 12 || d.bracket ? cush + 0.6 : cush); continue; }
        if (d.zone) { const [zx, zy, zr, deepZ] = d.zone; let thr = null, tb = 1e9;
          for (const r of rec) { const dz = hyp(r.x - zx, r.y - zy); if (dz < zr && (deepZ ? -r.y : dz) < tb) { tb = deepZ ? -r.y : dz; thr = r; } }
          if (thr) { const [lx, ly] = lag(thr, Math.round(d.react / DT)); d.tx = clamp(lx * 0.75 + zx * 0.25, zx - zr, zx + zr); d.ty = deepZ ? Math.max(thr.y + 2.5, zy - 4) : clamp(ly * 0.7 + zy * 0.3, zy - zr, zy + zr); }
          else { d.tx = zx + (O.QB.x - C) * 0.15; d.ty = zy; } } }
      // QB
      const Q = O.QB; if (phase === 'drop') { Q.tx = Q.x; Q.ty = Math.min(form.QB[1], -(pa ? 7 : 5.6)); if (t >= T0) phase = 'read'; }
      let press = 99, pd = null; for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free)) continue; const dd = hyp(d.x - Q.x, d.y - Q.y); if (dd < press) { press = dd; pd = d; } }
      if (pd && press < 2.6 && pressT == null) { pressT = t; ev.pressured = true; }
      if ((phase === 'read' || phase === 'scramble' || phase === 'drop') && pd && press < 0.9) {
        // he's got him: escape (mobility + escape ability, never through a spy), or down he goes
        const escP = clamp(0.14 + ((qb.mob || 64) - 64) * 0.012, 0.03, 0.45) * (I.spy ? 0.3 : 1) + (F['QB:escape'] && !I.spy ? 0.45 * F['QB:escape'] : 0);
        if (!pd.missed && !escaped && R() < escP) { escaped = t; ev.escape = true; pd.down = 0.9; pd.missed = 1; if (F['QB:escape'] && !I.spy) use('QB', 'escape'); phase = 'scramble'; const sd = Q.x > pd.x ? 1 : -1; Q.tx = clamp(Q.x + sd * 7, 3, W - 3); Q.ty = Q.y + 1; }
        else if (!pd.missed) { res = { result: 'sack', y: Q.y }; ev.sackBy = pd.id; break; }
      }
      let lane = 99; if (phase === 'read' || phase === 'scramble') for (const d of DEF) { if ((d.vs && !d.shed) || d.down > 0) continue; const dd = hyp(d.x - Q.x, d.y - 1.5); if (dd < lane) lane = dd; }
      if (phase === 'read' && !I.spy && lane > KS.lane && press > 2.2 && t > 2.3 && (pressT != null || held || read >= 1) && R() < clamp(((qb.mob || 64) - 50) * KS.scr, 0, 0.15) * (pressT != null ? 2 : 1)) { if (pressT == null) ev.covScr = true; carrier = O.QB; phase = 'yac'; ev.scramble = true; }
      if (phase === 'read') { const cur = O[order[read % Math.max(1, order.length)]]; if (!cur || t >= brk(cur) - 0.25 || read >= order.length) readT += DT;
        if (pressT != null && press < 2.2 && !held && R() < 0.12 + (iq - 64) * 0.004) { // feel it: step up or slide
          Q.tx = clamp(Q.x + (pd.x > Q.x ? -1.5 : 1.5), C - 5, C + 5); Q.ty = Math.min(Q.y + 1.2, -2.5); }
        const th = (cur && cur.deep ? 1.35 + KS.deepTh : 1.35) - 0.2 * Math.max(0, t - 2.9) - (read >= order.length ? 0.2 : 0) - (pressT != null ? 0.25 : 0);
        if (cur && readT > 0.05) { const o1 = openness(cur);
          if (readT > rdT * 0.5 && looks.length === read) looks.push([cur.slot, +t.toFixed(2), +o1.toFixed(2)]);
          let pickR = null; if (o1 >= th && readT > rdT * 0.45) pickR = cur;
          if (!pickR && R() < clamp((iq - 55) * 0.0045, 0.02, 0.2) * (pressT != null ? 0.6 : 1)) { // spots a man wide open outside the read
            let bo = null, bv = 0; for (const r of rec) { if (r === cur || t < brk(r) - 0.2) continue; const v = openness(r); if (v > bv) { bv = v; bo = r; } } if (bo && bv >= 3 && bv > o1 + 1) { pickR = bo; ev.spotted = true; } }
          if (!pickR && o1 < 0.8 && R() < 0.05) { let bo = null, bv = 0; for (const r of rec) { if (r === cur || t < brk(r) - 0.2) continue; const v = openness(r); if (v > bv) { bv = v; bo = r; } } if (bo && bv >= 3) { pickR = bo; ev.spotted = true; } } // never force it into coverage
          if (!pickR && pressT != null && press < 1.9) { let bo = null, bv = -9; for (const r of rec) { if (t < brk(r) - 0.3) continue; const v = openness(r); if (v > bv) { bv = v; bo = r; } }
            if (bo && bv > 0.8 && R() < 0.5) pickR = bo; else if (R() < clamp(0.4 + (iq - 64) * 0.01, 0.15, 0.7) * DT * 10) { res = { result: 'incomplete', how: 'throwaway', aw: 1 }; break; } }
          if (pickR) throwTo(pickR, 'read');
          else if (readT > rdT) { read++; readT = 0; }
        }
        if (phase === 'read' && read >= order.length * 2) { held = true;
          const rb = O.RB && O.RB.route !== 'block' ? O.RB : null, ro = rb ? openness(rb) : -9;
          if (rb && ro > 0.4 && R() < clamp(0.3 + (iq - 64) * 0.025, 0.15, 0.8)) { ev.checkdown = true; throwTo(rb, 'check'); }
          else if (!I.spy && R() < clamp(((qb.mob || 64) - 58) * 0.012, 0, 0.3) * DT * 10) { phase = 'scramble'; ev.covScr = true; Q.tx = Q.x + (R() < 0.5 ? -4 : 4); Q.ty = 2; }
          else if (pressT != null && press < 2 && R() < clamp(0.3 + (iq - 64) * 0.012, 0.12, 0.55)) { res = { result: 'incomplete', how: 'throwaway', aw: 2 }; break; }
          else if (t > 4.6) { let bo = rec[0], bv = -9; for (const r of rec) { const v = openness(r); if (v > bv) { bv = v; bo = r; } } if (bv > 0.6 || (bv > -0.3 && R() > clamp(0.3 + (iq - 64) * 0.01, 0.1, 0.6))) throwTo(bo, 'late'); else if (iq > 60 + R() * 20) { res = { result: 'incomplete', how: 'throwaway', aw: 3 }; break; } else throwTo(bo, 'force'); } }
      }
      if (phase === 'scramble') { onRun = true; // throw on the run if someone came open, else take what's there
        let bo = null, bv = 0; for (const r of rec) { if (r.y < Q.y + 1) continue; const v = openness(r, -0.3); if (v > bv) { bv = v; bo = r; } }
        if (bo && bv > 1.4 && Q.y < -0.5 && R() < 0.35) { if (escaped) ev.improv = true; throwTo(bo, 'run'); }
        else if (Q.y < 0 && lane > 4 && press > 2.5) { carrier = Q; phase = 'yac'; ev.scramble = true; }
        else if (escaped && t - escaped > 1.7) { if (R() < clamp(0.45 + (iq - 64) * 0.015, 0.2, 0.9)) { res = { result: 'incomplete', how: 'throwaway', aw: 4 }; break; } escaped = t; }
        else if (Q.y < 0) { Q.ty = Math.min(-1, Q.y + 1); }
        else { Q.tx = clamp(Q.tx, 2, W - 2); if (t > 7) { res = { result: 'incomplete', how: 'throwaway', aw: 5 }; break; } if (Q.x < 2.5 || Q.x > W - 2.5) { res = { result: 'incomplete', how: 'throwaway', aw: 6 }; break; } } }
      if (phase === 'air') { if (ball.rel == null) ball.rel = t; ball.t += DT; const k = Math.min(1, ball.t / ball.ft); ball.x = ball.sx + (ball.tx - ball.sx) * k; ball.y = ball.sy + (ball.ty - ball.sy) * k;
        const r = ball.to; r.tx = ball.tx; r.ty = ball.ty; r.cap = null;
        if (ball.t >= ball.ft) { const c = resolveCatch(); ev.place = c.result === 'complete' ? (hyp(r.x - ball.tx, r.y - ball.ty) < 0.6 ? 'stride' : ball.ty > r.y ? 'long' : 'behind') : c.how === 'overthrow' ? 'long' : c.how === 'underthrow' ? 'low' : 'high';
          if (c.result !== 'complete') { res = c; break; }
          ev.catchT = c.catchT || (ev.contested ? 'contested' : ev.place === 'long' && ball.tt === 'lob' ? 'overshoulder' : 'hands');
          if (F[r.slot + ':yac']) { r.top = vCap(r.top + 0.35 * F[r.slot + ':yac']); r.acc += 1; use(r.slot, 'yac'); }
          carrier = r; r.x = ball.tx * 0.5 + r.x * 0.5; r.y = ball.ty * 0.5 + r.y * 0.5; ev.catchY = r.y; phase = 'yac';
          if (r.y >= goal) { res = { result: 'complete', y: r.y }; break; }
          if (ev.place === 'behind') r.sp *= 0.35; else if (ev.place !== 'stride') r.sp *= 0.7; } }
      if (phase === 'yac' && carrier) { const c = carrier;
        if (!c.look || t > c.look) { c.look = t + 0.15; let best = -1e9, bx = c.x, by = c.y + 4; // pick the lane with the most time before anyone gets there
          for (let a = 0; a < 9; a++) { const ang = 0.35 + a / 8 * 2.44, lx = c.x + Math.cos(ang) * 5, ly = c.y + Math.sin(ang) * 5; if (lx < 0.5 || lx > W - 0.5) continue;
            let m = 9; for (const d of DEF) { if ((d.vs && !d.shed) || d.down > 0) continue; m = Math.min(m, hyp(d.x - lx, d.y - ly) / d.top); }
            const sc = Math.min(m, 1.6) * 2 + (ly - c.y) * 0.45 + (c.y < 0 && ly > c.y ? 0.4 : 0); if (sc > best) { best = sc; bx = lx; by = ly; } }
          c.tx = bx; c.ty = by; c.cap = null; }
        for (const d of DEF) { if ((d.vs && !d.shed) || d.down > 0) continue; if (!(d.shed || d.free) && rushers.includes(d.id)) continue; chase(d, c);
          if (hyp(d.x - c.x, d.y - c.y) < KS.tk) { // contact: one move try per tackler, two at most (the move system the cards already use)
            const tack = (d.tack || 64) - ((c.p.wt || 205) - (d.wt || 210)) * 0.06 + (I.rty && c !== O.QB ? -8 : 0);
            if (!d.tried && R() < clamp(KS.miss + (((c.p.yac || c.p.burst || 64) - tack) * 0.004) + (hyp(d.vx - c.vx, d.vy - c.vy) > 9 ? 0.06 : 0), 0.04, 0.3)) { d.tried = 1; d.down = 0.7; continue; }
            const mv = tackleTries.length < 2 && c !== O.QB && R() < (tackleTries.length ? 0.35 : 0.45) ? I.moveTry(R, c.p, tack, I.togo <= 2) : null;
            if (mv) { tackleTries.push(mv); if (mv.ok) { d.down = 1.1; d.vx = -d.vx; continue; } }
            const fall = c === O.QB ? 0.3 : clamp(0.6 + ((c.p.wt || 205) - (d.wt || 210)) * 0.012 + gauss(R) * 0.4, 0, 2);
            res = { result: phase === 'yac' && c === O.QB && ev.scramble ? 'scramble' : 'complete', y: c.y + fall, tackler: d.id }; break; } }
        if (res) break;
        if (c.x < 0.2 || c.x > W - 0.2) { res = { result: c === O.QB ? 'scramble' : 'complete', y: c.y, oob: 1 }; break; }
        if (c.y >= goal) { res = { result: c === O.QB ? 'scramble' : 'complete', y: goal, td: 1 }; break; } }
      for (const p of ALL) step(p); if (ball && phase === 'air') {}
      if (trk && (Math.round(t / DT) % 2 === 0)) trk.push(ALL.map(p => [Math.round(p.x * 10), Math.round(p.y * 10)]).concat(ball ? [[Math.round(ball.x * 10), Math.round(ball.y * 10)]] : []));
      snapT = t;
    }
    if (!res) res = carrier ? { result: carrier === O.QB ? 'scramble' : 'complete', y: carrier.y } : { result: 'incomplete', how: 'throwaway', aw: 'to-' + phase };
    // ---------- what happened ----------
    ev.looks = looks; ev.readOrder = [...new Set(looks.map(l => l[0]).concat(ev.target ? [ev.target] : []))]; ev.reads = looks.length;
    ev.pocket = +(pz ? pz.t : Math.max(t, 3.2)).toFixed(2); ev.pz = pz || null; ev.cov = ev.cov; ev.shellCov = cov; ev.held = held || undefined;
    ev.moves = tackleTries.filter(m => m.ok).map(m => m.k); ev.broken = ev.moves.length; if (!ev.broken) delete ev.moves; const f = tackleTries.find(m => !m.ok); if (f) ev.mvFail = f.k;
    const out = Object.assign(ev, res);
    if (res.result === 'scramble' && res.y < 0 && !ev.covScr) { out.result = 'sack'; ev.sackBy = res.tackler; } // tackled behind the line on a pass play = a sack
    if (out.result === 'sack') out.yards = Math.round(Math.min(-1, res.y));
    else if (res.result === 'complete' || res.result === 'scramble') out.yards = Math.round(clamp(res.y, -15, goal));
    else out.yards = 0;
    if (res.result === 'complete') out.yac = Math.max(0, out.yards - Math.max(0, Math.round(ev.catchY || 0)));
    out.t = +t.toFixed(2); out.used = used; if (trk) out.trk = { dt: DT * 2, ids: ALL.map(p => p.id), f: trk };
    return out;
  }
  root.GridironSim = { pass, DT, KS };
  if (typeof module !== 'undefined') module.exports = { pass, DT, KS };
})(typeof window !== 'undefined' ? window : globalThis);
