// The three throws on the 3D test page (12/25): plays snaps of the real sim and keeps the ones that fit, each with numbers to judge it by.
// Always the same two teams (record_team.json), so a play found here is the same play when record_play.py records it in the page.
//   node tools/throw_find.js lead|back|deep [snaps] [seed] [play]      (play: call only that one, e.g. back_shoulder)
(function (root) {
  // the sim works these out at the throw and the catch and keeps them to itself; a COPY of sim.js hands them over (the repo's file never changes)
  const PATCH = [["ay = Math.min(ay, back - 1); ax = clamp(ax, 0.6, W - 0.6);\n", "ay = Math.min(ay, back - 1); ax = clamp(ax, 0.6, W - 0.6); globalThis.__A = { route: [ax, ay], man0: [r.x, r.y, r.vx, r.vy] };\n"],
    ["const cp = ball.rB || { x: ball.tx, y: ball.ty };", "const cp = ball.rB || { x: ball.tx, y: ball.ty }; globalThis.__C = Object.assign({}, globalThis.__A, { aim: ball.arrive, land: [ball.tx, ball.ty], from: [ball.sx, ball.sy], z0: ball.z0, vz: ball.vz, vh: ball.vh, ft: ball.ft, at: [cp.x, cp.y, cp.z], s: cp.s, need: cp.need, man: [r.x, r.y, r.vx, r.vy], ht: r.ht, defs: DEF.map(d => [d.id, +(d.x - r.x).toFixed(2), +(d.y - r.y).toFixed(2)]).filter(d => Math.hypot(d[1], d[2]) < 5) });"]];
  const patch = s => { for (const [a, b] of PATCH) { if (s.split(a).length !== 2) throw Error('sim.js changed: ' + a.slice(0, 50)); s = s.replace(a, () => b); } return s; };
  // how far he turns in the half second after the catch (degrees): small = he keeps running the way he was going
  function turn(q) { const K = q.trk, j = K.ids.indexOf(q.slot), n = K.f.length - 1, g = t => K.f[Math.min(n, Math.round(t / K.dt))][j], a = g(K.arr - .4), b = g(K.arr - .1), c = g(K.arr + .2), d = g(K.arr + .6); if (!a || !d) return 0; const w = Math.atan2(d[1] - c[1], d[0] - c[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.round(Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) * 57.3); }
  function find(E, R, my, def, KIND, N, PICK, BOOK) {
    const out = [], cnt = { thr: 0, comp: 0, deep: 0, moved: 0 }, f2 = v => +v.toFixed(2);
    for (let i = 0; i < N; i++) {
      root.__C = root.__A = null; const call = KIND === 'lead' ? (i % 3 ? 'short' : 'pa') : 'deep', q = E.resolvePlay(R, my, def, { down: 1, togo: 10, yl: 62, q: 2, lead: 3, clock: 500 }, call, BOOK ? { trk: true, side: { recent: [], book: [BOOK] } } : { trk: true }), c = root.__C;
      if (q.type !== 'pass') continue; if (q.tThrow) { cnt.thr++; if (q.depth >= 12) cnt.deep++; } if (q.result !== 'complete') continue; cnt.comp++;
      if (!c || !c.route || q.slot === 'RB' || q.escape || q.improv || q.boot || q.rpo || q.loose || q.fumble || q.hitThrow || q.tipBy || q.trk.end > 9 || q.trk.lb || q.td || !q.trk.by) continue;
      const m = c.man, m0 = c.man0, sp = Math.hypot(m[2], m[3]) || .01, ux = m[2] / sp, uy = m[3] / sp, s0 = Math.hypot(m0[2], m0[3]) || .01, dx = c.at[0] - m[0], dy = c.at[1] - m[1];
      const along = p => ((p[0] - c.route[0]) * m0[2] + (p[1] - c.route[1]) * m0[3]) / s0, qx = m[0] - c.from[0], qy = m[1] - c.from[1], near = c.defs.map(d => Math.hypot(d[1], d[2])).sort((a, b) => a - b)[0] || 9;
      const o = { i, play: q.play, form: q.form, slot: q.slot, route: q.route, sp: f2(sp), v0: f2(s0), v: [f2(m[2]), f2(m[3])], away: f2((m[2] * qx + m[3] * qy) / Math.hypot(qx, qy)), ahead: f2(dx * ux + dy * uy), side: f2(dy * ux - dx * uy), z: f2(c.at[2]), zch: f2(c.at[2] - c.ht * .72 / 36),
        nudge: f2(along(c.aim)), back: f2(along(c.at)), depth: q.depth, thr: q.throwT, near: f2(near), cont: !!q.contested, press: !!q.pressured, catchT: q.catchT, yds: q.yards, x: f2(m[0]), t: q.trk.thr, ft: f2(c.ft), end: q.trk.end, turn: turn(q), defs: c.defs, mv: (q.trk.mv || []).length };
      if (q.depth >= 12 && o.nudge < -.15) cnt.moved++;
      const ok = KIND === 'lead' ? Math.abs(m[2]) > 6 && Math.abs(m[2]) > 2.2 * Math.abs(m[3]) && o.ahead > .4 && o.ahead < 1.4 && /drag|cross|dig|over|shallow/.test(q.route) && !o.cont
        : KIND === 'back' ? (BOOK ? /fade|go/.test(q.route) : o.nudge < -.15 && m0[3] > 3.5 && q.depth >= 12) : sp > 6.5 && o.away > 6 && o.ahead > .1 && q.depth >= 24 && !o.cont;
      if (i === PICK) { root.__q = q; root.__c = c; return { cnt, n: 1, out: [o] }; } if (ok) out.push(o);
    }
    return { cnt, n: out.length, out };
  }
  root.throwFind = find;
  if (typeof module !== 'undefined') {
    module.exports = { find, patch };
    if (require.main === module) {
      const fs = require('fs'), P = require('path'), M = require('module'), D = P.join(__dirname, '..'), m = new M(P.join(D, 'sim_copy.js')); m._compile(patch(fs.readFileSync(P.join(D, 'sim.js'), 'utf8')), P.join(D, 'sim_copy.js'));
      globalThis.GridironSim = m.exports; const { Engine, rng } = require(P.join(D, 'engine.js')), E = Engine(require(P.join(D, 'data.json'))), T = require('./record_team.json');
      const [K, n, sd, bk] = [process.argv[2], +process.argv[3] || 5000, +process.argv[4] || 1, process.argv[5]], t0 = Date.now(), L = find(E, rng(sd), T.my, T.def, K, n, -1, bk);
      fs.mkdirSync('/tmp/w', { recursive: true }); fs.writeFileSync(`/tmp/w/n_${K}${sd}${bk || ''}.json`, JSON.stringify(L)); L.out.sort((a, b) => a.near - b.near).slice(0, 10).forEach(o => console.log(JSON.stringify(o))); console.log(K, sd, JSON.stringify(L.cnt), 'fit', L.n, ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
