// Playbook v1 check: does the gameday set size matter, and by how much? (node tools/book_sim.js [seasons] [seed])
// Same rosters and schedules for every variant (paired streams); prints wins per 17 and the familiarity hit per snap.
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 60, SEED = +process.argv[3] || 11;
const ALL = E.PLAYS.map(p => p.id);
const VARIANTS = [['full pool (old)', null], ['starter 10', [E.STARTER, 10]], ['starter 12', [E.STARTER, 12]], ['starter 14', [E.STARTER, 14]], ['all owned 14', [ALL, 14]]];
function roster(R, lo, hi) {
  const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5); const t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: t.city + ' O-Line', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb, fk: t.fk, season: t.season } };
}
const out = VARIANTS.map(() => ({ w: 0, n: 0, fam: 0, snaps: 0, ypp: 0 }));
for (let s = 0; s < N; s++) {
  const R0 = rng(SEED * 1000 + s), my = roster(R0, 66, 84), sch = E.schedule(R0, 'pro'), tn = E.TN(my.OL.fk, my.OL.season), seedG = Math.floor(R0() * 1e9);
  VARIANTS.forEach(([, v], i) => {
    const book = v ? E.autoBook(v[0], v[1], tn, 'me' + s) : null;
    sch.forEach((o, g) => {
      const r = E.playAuto(rng(seedG + g), my, o, { diff: 'pro', book });
      const o2 = out[i]; o2.n++; if (r.final.won) o2.w++;
      for (const e of r.events) if (e.kind === 'play' && e.mine) { o2.snaps++; o2.fam += e.fam || 0; o2.hit = (o2.hit || 0) + (e.fam ? 1 : 0); o2.ypp += e.yards || 0; }
    });
  });
}
VARIANTS.forEach(([lbl], i) => { const o = out[i]; console.log(lbl.padEnd(16), 'wins/17', (o.w / o.n * 17).toFixed(2), ' ypp', (o.ypp / o.snaps).toFixed(2), ' read it', ((o.hit || 0) / o.snaps * 100).toFixed(1) + '% of snaps'); });
