// Motion realism part 2: checks the move system's balance without playing games.
// node tools/move_sim.js [n]  ->  mean yards a contact adds (should sit near 0 league-wide),
// by rating band, move mix and win rates, plus how often tiered cards roll each move ability.
const { Engine, rng } = require('../engine.js'); const E = Engine(require('../data.json'));
const N = +process.argv[2] || 40000, R = rng(5);
const tacks = { run: E.allTS.map(t => t.rund), pass: E.allTS.map(t => (t.cov + t.rund) / 2) };
const pool = { run: E.P.filter(p => p.pos === 'RB' && p.ovr >= 55), pass: E.P.filter(p => (p.pos === 'WR' || p.pos === 'TE') && p.ovr >= 55) };
const ABS = Object.values(E.MV_ABIL).flat();
const fire = () => 1;
function run(kind, filt, abil) {
  const L = pool[kind].filter(filt); let add = 0, tries = 0, wins = 0; const mix = {}, won = {};
  for (let i = 0; i < N; i++) {
    const p = Object.assign({}, L[Math.floor(R() * L.length)]); if (abil) { p.abil = [abil]; p.tier = 'allpro'; }
    const T = tacks[kind][Math.floor(R() * tacks[kind].length)], ev = {};
    add += E.contact(R, p, T, kind === 'run' && R() < 0.12, fire, kind, ev);
    (ev.moves || []).forEach(k => { won[k] = (won[k] || 0) + 1; wins++; }); if (ev.mvFail) mix[ev.mvFail] = (mix[ev.mvFail] || 0) + 1;
    (ev.moves || []).forEach(k => mix[k] = (mix[k] || 0) + 1);
  }
  const tot = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
  return `${(add / N >= 0 ? '+' : '') + (add / N).toFixed(2)} yd/snap, ${L.length} players, moves ` + Object.keys(mix).sort().map(k => `${k} ${(100 * mix[k] / tot).toFixed(0)}% (wins ${(100 * (won[k] || 0) / mix[k]).toFixed(0)}%)`).join(', ');
}
const key = p => p.pos === 'RB' ? p.burst : ((p.speed + p.yac) / 2);
for (const kind of ['run', 'pass']) {
  console.log(`== ${kind}`);
  console.log(`league       ${run(kind, () => true)}`);
  for (const [lo, hi] of [[0, 62], [62, 70], [70, 78], [78, 86], [86, 100]]) if (pool[kind].some(p => key(p) >= lo && key(p) < hi)) console.log(`move ${lo}-${hi}`.padEnd(13) + run(kind, p => key(p) >= lo && key(p) < hi));
  for (const a of ABS) { const ok = pool[kind].some(p => E.ABIL[p.pos].some(x => x[0] === a)); if (ok) console.log(`+${a}`.padEnd(13) + run(kind, p => E.ABIL[p.pos].some(x => x[0] === a), a)); }
}
