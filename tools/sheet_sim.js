// Call Sheet check (12/09): the same rosters and game seeds played with different sheets (paired), headless.
// node tools/sheet_sim.js [games] [diff]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 2000, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
const ONLY = process.argv[4]; const V0 = {
  'no sheet (old sims)': null,
  'default sheet': {},
  'safe 4th / never 2': { fourth: 'safe', two: 'never', kick: 'safe' },
  'aggressive 4th + long kicks': { fourth: 'aggr', kick: 'long' },
  'aggressive 4th only': { fourth: 'aggr' },
  'long kicks only': { kick: 'long' },
  'flea + philly, robber + bear': { trick: ['flea', 'philly'], dcall: ['robber', 'bear'], mom: 'off' },
  'flea + philly only, mom both': { trick: ['flea', 'philly'] },
  'zero + press, mom hot': { dcall: ['zero', 'press'], mom: 'hot' },
};
const R = rng(5), cases = [];
for (let i = 0; i < N; i++) { const ro = draft(R); const sched = E.schedule(R, diff); cases.push({ ro, op: sched[Math.floor(R() * sched.length)], seed: Math.floor(R() * 1e9) }); }
const V = ONLY ? Object.fromEntries(Object.entries(V0).filter(([k]) => ONLY.split(',').some(o => k.startsWith(o)))) : V0;
for (const [name, sheet] of Object.entries(V)) {
  let w = 0, pf = 0, pa = 0, tr = 0, dc = 0;
  for (const c of cases) { const o = { diff, playbook: 1 }; if (sheet) o.sheet = sheet; const out = E.playAuto(rng(c.seed), c.ro, c.op, o); const f = out.final; if (f.won) w++; pf += f.me; pa += f.them; tr += out.events.filter(e => e.kind === 'trickArm' || (e.trick && e.mine)).length ? 1 : 0; dc += out.events.filter(e => e.kind === 'dcArm').length; }
  console.log(name.padEnd(30), 'win%', (w / N * 100).toFixed(2), 'pf', (pf / N).toFixed(2), 'pa', (pa / N).toFixed(2), 'dcalls/g', (dc / N).toFixed(2));
}
