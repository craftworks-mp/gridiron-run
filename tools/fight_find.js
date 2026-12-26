// Fights for the ball, for the 3D test page (12/25): finds real snaps of the sim and records one of them exactly as it was played.
//   node tools/fight_find.js contested|breakup|beaten|tight [snaps] [seed]                       lists the ones that fit, best first
//   node tools/fight_find.js breakup 20000 1 --pick 1234 --out design/3d-test/play-breakup.json   records snap 1234 of that search
// Always the same two teams (record_team.json). Nothing is edited: every man's path, the throw, both men's hands and the loose ball are the sim's own.
const fs = require('fs'), P = require('path'), D = P.join(__dirname, '..'), H = Math.hypot, { Engine, rng } = require(P.join(D, 'engine.js')), E = Engine(require(P.join(D, 'data.json'))), T = require('./record_team.json');
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a[i + 1]; }, KIND = a[0], N = +a[1] || 20000, SEED = +a[2] || 1, PICK = opt('pick') == null ? -1 : +opt('pick'), LOS = 62, PRE = 1.5, f2 = v => +v.toFixed(2);
const R = rng(SEED), out = [];
for (let i = 0; i < N; i++) {
  const q = E.resolvePlay(R, T.my, T.def, { down: 1, togo: 10, yl: LOS, q: 2, lead: 3, clock: 500 }, i % 3 ? 'short' : i % 2 ? 'pa' : 'deep', { trk: true }), K = q.trk;
  if (i === PICK) { record(q); break; }
  if (PICK >= 0 || q.type !== 'pass' || !K || !K.ft || !K.ft.at || !K.arr || !q.slot || q.slot === 'RB' || q.escape || q.improv || q.boot || q.rpo || q.hitThrow || q.td || K.end > 7.5 || (K.mv || []).length || (q.depth || 0) < 7) continue;
  const F = K.ft, done = q.result === 'complete', gap = H(F.dman[0] - F.man[0], F.dman[1] - F.man[1]), sp = H(F.man[2], F.man[3]), me = K.st.filter(s => s[1] > K.thr - 1.6 && s[1] < K.arr), o = { i, play: q.play, slot: q.slot, route: q.route, d: F.d, depth: q.depth, yds: q.yards, gap: f2(gap), sp: f2(sp), z: F.at[2], need: F.need, dneed: F.dneed, rm: F.rm, dm: F.dm, blind: F.blind, job: F.job, sep: q.sep, st: me, fk: K.fk.filter(k => k[1] === q.slot && k[2] < K.arr), x: F.at[0], thr: K.thr, arr: K.arr, end: K.end, falls: K.fl.filter(x => x[1] < K.arr + .3) };
  if (o.x < 5 || o.x > 48.3) continue;
  o.front = sp > 1 ? f2(((F.at[0] - F.man[0]) * F.man[2] + (F.at[1] - F.man[1]) * F.man[3]) / sp) : 0; if (done && sp > 4 && F.need === 0 && o.front < .15) continue; // the page shows a clean catch, out in front of him
  if (KIND === 'contested' && done && q.contested && K.by && !o.falls.length && gap < 1.3 && F.dm > -0.1 && F.rm > 0.2) { o.score = F.need * 3 + F.dneed * 2 + F.dm; out.push(o); }
  if (KIND === 'tight' && done && K.by && /hitch|curl|sit|comeback/.test(q.route) && F.d[0] === 'C' && !o.falls.length && !me.length && gap < 1.3 && F.need === 0 && F.at[2] < 2.1 && F.rm > .4 && K.end - K.arr < 1.2) { o.score = F.dm + F.rm - Math.abs(F.at[2] - 1.5) * .3; out.push(o); }
  if (KIND === 'breakup' && !done && q.pbu === F.d && K.lb && !o.falls.length && gap < 1.4 && F.rm > 0.2 && F.dm > 0.1) { o.score = F.dm + F.rm * .5 + F.need + F.dneed - (F.blind ? .4 : 0); out.push(o); }
  if (KIND === 'beaten' && done && K.by && me.some(s => s[3] === q.slot && s[2] >= .15)) { const s = me.find(s => s[3] === q.slot && s[2] >= .15), k = o.fk.find(k => k[0] === s[0]); o.score = Math.min(1.3, s[2]) + (k ? k[3] * 4 : 0) + Math.min(5, q.sep) * .25; o.sid = s[0]; out.push(o); }
}
if (PICK < 0) { out.sort((x, y) => y.score - x.score).slice(0, +opt('n') || 12).forEach(o => console.log(JSON.stringify(o))); console.log(KIND, 'fit', out.length, 'of', N); }
function record(q) {
  const K = q.trk, F = K.ft, old = JSON.parse(fs.readFileSync(P.join(D, 'design/3d-test/play-lead.json'), 'utf8')), fr = K.f.slice(0, Math.floor(K.end / K.dt + 1e-6) + 1), n = fr.length, last = (n - 1) * K.dt, TAIL = 1.6, dur = PRE + last + TAIL, M = Math.ceil(dur * 30), p = {}, ball = [];
  const cr = (y0, y1, y2, y3, u) => y1 + .5 * u * (y2 - y0 + u * (2 * y0 - 5 * y1 + 4 * y2 - y3 + u * (3 * (y1 - y2) + y3 - y0)));
  K.ids.forEach((id, j) => { const at = t => { const u = Math.max(0, Math.min(n - 1, t / K.dt)), i = Math.min(n - 2, Math.floor(u)), w = u - i, g = k => fr[Math.max(0, Math.min(n - 1, k))][j]; return [0, 1].map(m => cr(g(i - 1)[m], g(i)[m], g(i + 1)[m], g(i + 2)[m], w) / 100); };
    const e = at(last), b = at(last - .2), v = [(e[0] - b[0]) / .2, (e[1] - b[1]) / .2], P_ = []; for (let i = 0; i <= M; i++) { const t = i / 30 - PRE; let q = at(Math.max(0, t)); if (t > last) { const k = .38 * (1 - Math.exp(-(t - last) / .38)); q = [e[0] + v[0] * k, e[1] + v[1] * k]; } P_.push(f2(q[0]), f2(q[1] + LOS)); } p[id] = P_; });
  const j0 = K.ids.indexOf('QB'), lb = K.lb || null, rel = fr[Math.round(K.thr / K.dt)][j0].map(v => v / 100);
  for (let i = 0; i <= M; i++) { const t = i / 30 - PRE; if (t < 0) ball.push(26.65, LOS, .1); else if (t < K.thr) ball.push(p.QB[i * 2], p.QB[i * 2 + 1], 1.3); else if (t < K.arr) { const u = (t - K.thr) / (K.arr - K.thr); ball.push(f2(rel[0] + (F.at[0] - rel[0]) * u), f2(LOS + rel[1] + (F.at[1] - rel[1]) * u), f2(2.4 + (F.at[2] - 2.4) * u)); } else ball.push(F.at[0], f2(LOS + F.at[1]), F.at[2]); }
  const falls = {}; for (const [id, t] of K.fl) if (id !== q.slot && id !== K.by && t < K.end - .05) falls[id] = f2(PRE + t); // (men the tackle takes down are the page's own)
  const shift = l => l && l.map(([t, x, y, z]) => [f2(t + PRE), x, y, z]);
  const o = { fps: 30, dur, los: LOS, togo: 10, pre: PRE, thr: f2(PRE + K.thr), arr: f2(PRE + K.arr), car: q.slot, tg: q.slot, by: q.result === 'complete' ? K.by : null, end: q.result === 'complete' ? f2(Math.max(K.end, K.arr + .55)) : K.end /* tackled as he comes down: the fall takes half a second to see */, falls, mv: [], rx: [], yds: q.yards, p, ball, men: old.men, hand: old.hand, play: q.play, kind: KIND, res: q.result,
    catch: { at: F.at, man: F.man }, fight: { d: F.d, at: F.dat, need: F.need, dneed: F.dneed, dman: F.dman, dm: F.dm, blind: F.blind, won: q.result !== 'complete' }, loose: q.result === 'complete' ? null : shift(lb), fakes: K.fk.map(k => ({ id: k[0], r: k[1], t: f2(PRE + k[2]), b: k[3], d: [k[4], k[5]] })), stum: K.st.map(s => ({ id: s[0], t: f2(PRE + s[1]), v: s[2] })) };
  fs.writeFileSync(opt('out'), JSON.stringify(o)); console.log('recorded', q.play, q.slot, q.route, q.result, q.yards, JSON.stringify(o.fight), JSON.stringify(o.fakes), JSON.stringify(o.stum), JSON.stringify(o.falls), 'thr', o.thr, 'arr', o.arr, 'end', o.end, 'by', o.by);
}
