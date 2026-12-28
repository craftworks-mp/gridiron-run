// The run back to the line and the clock (h46). node tools/back_sim.js [games]
// 1) how long the trip takes, how long spikes take, how many come too late  2) a TIMEOUT or HURRY tap on the way back costs exactly the seconds already run
const { Engine, rng } = require('../engine.js'); const E = Engine(require('../data.json')); const N = +process.argv[2] || 40;
const near = (R, pos, o) => { const L = E.P.filter(p => p.pos === pos && Math.abs(p.ovr - o) <= 2); return Object.assign({}, L[Math.floor(R() * L.length)]); };
const team = (R, o) => { const T = E.allTS.filter(t => Math.abs(E.cmp(t.ol) - o) <= 3), t = T[Math.floor(R() * T.length)]; return { QB: near(R, 'QB', o), RB: near(R, 'RB', o), WR1: near(R, 'WR', o), WR2: near(R, 'WR', o), TE: near(R, 'TE', o), FLEX: near(R, 'WR', o), FLEX2: near(R, 'RB', o), OL: { name: 'OL', pos: 'OL', ovr: E.cmp(t.ol), pb: E.cmp(t.pb), rb: E.cmp(t.rb), five: E.OL5(t.fk, t.season) } }; };
const q = a => { a = a.slice().sort((x, y) => x - y); return [.1, .5, .9, 1].map(p => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(1) : '-').join(' / '); };
const hz = [], jog = [], sp = []; let late = 0, lateS = 0, bad = [], to = 0, hu = 0;
for (let n = 0; n < N; n++) {
  const R = rng(50 + n * 17), LIVE = { hurry: null, to: false }, it = E.game(rng(9 + n * 31), team(R, 76), E.schedule(R, 'pro')[6], { diff: 'pro', auto: true, trk: true, live: LIVE }); let x = it.next(), last = null, want = null;
  while (!x.done) { const e = x.value; let a = null;
    if (want) { if (want.k === 'to' && !(e.kind === 'timeout' && e.g.clock === want.c) && e.kind !== 'twoMin') bad.push(['timeout', want, e.kind, e.g && e.g.clock]); if (want.k === 'hz' && !(e.kind === 'back' && e.c0 === want.c || e.kind === 'timeout')) bad.push(['hurry', want, e.kind, e.c0]); if (e.kind !== 'twoMin') want = null; }
    if (e.kind === 'play') last = e;
    if (e.kind === 'back') { if (e.c1 > e.c0) bad.push(['clock up', e]); const b = E.backTrip(last, e.hurry); if (b && b.t) (e.hurry ? hz : jog).push(b.t); if (e.spike) sp.push(e.c0 - e.c1);
      if (e.run && e.mine && e.c0 > 12 && e.c0 <= 118 && (last.g.q === 2 || last.g.q >= 4)) { if (last.g.to[0] > 0 && n % 2) { LIVE.to = true; a = { to: true, el: 4 }; want = { k: 'to', c: e.c0 - 4 }; to++; } else if (!e.hurry && LIVE.hurry == null) { LIVE.hurry = true; a = { hz: true, el: 3 }; want = { k: 'hz', c: e.c0 - 3 }; hu++; } } }
    if (e.kind === 'drive') LIVE.hurry = null; if (e.kind === 'late') { late++; if (e.spike) lateS++; } x = it.next(a); } }
console.log('trip back, seconds 10 / 50 / 90 / max: hurry-up', q(hz), '| jog', q(jog)); console.log('spikes', sp.length, 'whistle to snap', q(sp), '| ran out of time', late, 'of them trying to spike', lateS);
console.log('taps on the way back: timeouts', to, 'hurry', hu, '| wrong', bad.length, JSON.stringify(bad.slice(0, 3))); process.exit(bad.length ? 1 : 0);
