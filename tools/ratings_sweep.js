// Ratings-matter sweep (player sim 1b, 12/13): one rating moved 60 -> 90 on an average roster, everything else fixed, paired
// seeds (same schedule, same RNG stream). Shows what each rating does on its own, the way football says it should.
// node tools/ratings_sweep.js [games] [seed]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 40, S0 = +process.argv[3] || 11;
const pick = (pos) => E.P.filter(p => p.pos === pos && p.ovr >= 70 && p.ovr <= 74)[0];
const base = () => { const w = E.P.filter(p => p.pos === 'WR' && p.ovr >= 70 && p.ovr <= 74); const t = E.allTS.find(t => t.ol >= 70 && t.ol <= 74);
  return { QB: pick('QB'), RB: pick('RB'), WR1: w[0], WR2: w[1], TE: pick('TE'), FLEX: w[2], OL: { name: 'Avg O-Line', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; };
const AV = { QB: { acc: 72, arm: 72, iq: 72, mob: 64 }, RB: { burst: 72, power: 72, hands: 68 }, WR: { route: 72, hands: 72, speed: 72, yac: 72 }, TE: { route: 70, hands: 72, speed: 66, yac: 70 } };
function roster(mod) { const r = base(); for (const s of ['QB', 'RB', 'WR1', 'WR2', 'TE', 'FLEX']) { const k = s.startsWith('WR') || s === 'FLEX' ? 'WR' : s; r[s] = Object.assign({}, r[s], AV[k], { abil: [] }); } r.OL = Object.assign({}, r.OL, { pb: 72, rb: 72 }); if (mod) mod(r); return r; }
function run(mod, opts) { const R = rng(S0), st = { g: 0, w: 0, db: 0, att: 0, cmp: 0, yds: 0, sk: 0, int: 0, scr: 0, scrY: 0, away: 0, tg: {}, drop: 0, car: 0, ry: 0, brk: 0, fum: 0, shade: 0 };
  const sch = E.schedule(R, 'pro');
  for (let g = 0; g < N; g++) { const o = sch[g % sch.length], r = E.playAuto(rng(S0 * 1000 + g), roster(mod), o, Object.assign({ diff: 'pro' }, opts || {})); st.g++; if (r.final.won) st.w++;
    for (const e of r.events) { if (e.kind !== 'play' || !e.mine) continue;
      if (e.type === 'run') { st.car++; st.ry += e.yards || 0; if (e.fumble) st.fum++; continue; } if (e.type !== 'pass' || e.how === 'spike') continue; st.db++; if (e.shadeOn) st.shade++;
      if (e.result === 'sack') { st.sk++; continue; } if (e.result === 'scramble') { st.scr++; st.scrY += e.yards || 0; continue; }
      st.att++; if (e.how === 'throwaway') st.away++; if (e.how === 'drop') st.drop++; if (e.slot) st.tg[e.slot] = (st.tg[e.slot] || 0) + 1; if (e.result === 'int') st.int++;
      if (e.result === 'complete') { st.cmp++; st.yds += e.yards || 0; st.brk += e.broken || 0; } } }
  const p = (a, b) => b ? a / b * 100 : 0, tg = Object.values(st.tg).reduce((a, b) => a + b, 0);
  return { win: p(st.w, st.g), comp: p(st.cmp, st.att), ypa: st.yds / st.att, sack: p(st.sk, st.db), int: p(st.int, st.att), scr: p(st.scr, st.db), scrY: st.scr ? st.scrY / st.scr : 0, drop: p(st.drop, st.att), wr1: p(st.tg.WR1 || 0, tg), brk: st.cmp ? st.brk / st.cmp * 100 : 0, ypc: st.ry / st.car, shade: p(st.shade, st.db) }; }
const set = (s, k, v) => r => { r[s] = Object.assign({}, r[s], { [k]: v }); };
const TESTS = [['QB accuracy', 'QB', 'acc'], ['QB arm', 'QB', 'arm'], ['QB IQ', 'QB', 'iq'], ['QB mobility', 'QB', 'mob'], ['WR1 route', 'WR1', 'route'], ['WR1 hands', 'WR1', 'hands'], ['WR1 speed', 'WR1', 'speed'], ['WR1 YAC', 'WR1', 'yac'], ['OL pass block', 'OL', 'pb']];
const f = (x, d = 1) => x.toFixed(d).padStart(5), cols = ['win', 'comp', 'ypa', 'sack', 'int', 'scr', 'scrY', 'drop', 'wr1', 'brk', 'shade'];
console.log(`${N} games per row, paired seeds, Pro. Each row: value 60 -> 90 (others average)`);
console.log('rating'.padEnd(16) + cols.map(c => c.padStart(12)).join(''));
const row = (name, a, b) => console.log(name.padEnd(16) + cols.map(c => (f(a[c], c === 'ypa' || c === 'scrY' ? 2 : 1) + '>' + f(b[c], c === 'ypa' || c === 'scrY' ? 2 : 1)).padStart(12)).join(''));
for (const [n, s, k] of TESTS) row(n, run(set(s, k, 60)), run(set(s, k, 90)));
row('WR1 chemistry', run(null), run(null, { chem: { WR1: 1 } }));
row('WR1 hot (szn)', run(null), run(null, { seasonRec: { WR1: { reyd: 1500, gp: 15 } } }));
