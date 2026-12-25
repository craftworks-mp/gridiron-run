// Drill v2 check: plays the 2-Minute Drill with scripted players on drafted rosters and prints how often each
// drive ends in a TD (elite offer), FG range (solid) or a stall (depth). Target: an average roster that reads
// the looks scores the TD about 1 in 3; a random caller does clearly worse.
// node tools/drill_sim.js [drills] [diff]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D);
const N = +process.argv[2] || 600, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
// what beats each look (the reader); short yardage and the last 30 s change the call like a real player would
const READ = { blitz: 'short', two: 'short', box: 'pa', soft: 'deep' };
const CALLS = ['run_in', 'run_out', 'short', 'deep', 'pa'];
function caller(style, ev, K) {
  const st = ev.st;
  if (style === 'random') return CALLS[Math.floor(K() * CALLS.length)];
  if (style === 'short') return 'short';
  let c = READ[ev.look];
  if (c === 'run_in' && st.clock <= 35) c = 'short';          // no time to run
  if (st.togo <= 2 && ev.look !== 'box') c = 'run_in';
  return c;
}
function drillOnce(seed, ro, style) {
  const R = rng(seed), K = rng(seed ^ 0x2545f491), it = E.drill(R, ro, diff); let x = it.next(); let snaps = 0;
  while (!x.done) { const ev = x.value; let a; if (ev.kind === 'callPlay') { a = caller(style, ev, K); snaps++; } x = it.next(a); }
  return { tier: x.value, snaps };
}
const R = rng(4242), ros = []; for (let n = 0; n < N; n++) { const ro = draft(R); ro._o = avg(['QB', 'RB', 'WR1', 'WR2', 'TE', 'FLEX', 'OL'].map(s => ro[s].ovr)); ros.push(ro); }
const sorted = ros.slice().sort((a, b) => a._o - b._o), cut = i => sorted[Math.floor(i * (N - 1))]._o;
const band = ro => ro._o < cut(1 / 3) ? 'weak' : ro._o > cut(2 / 3) ? 'strong' : 'average';
console.log(`${N} drafted rosters (${diff}); roster OVR thirds at ${cut(1 / 3).toFixed(1)} / ${cut(2 / 3).toFixed(1)}; base D ${JSON.stringify(E.drillDef(diff))}`);
for (const style of ['reader', 'random', 'short']) {
  const res = ros.map((ro, i) => Object.assign(drillOnce(9000 + i * 7919, ro, style), { b: band(ro) }));
  for (const b of ['weak', 'average', 'strong', 'all']) {
    const r = res.filter(x => b === 'all' || x.b === b), pct = t => (r.filter(x => x.tier === t).length / r.length * 100).toFixed(1).padStart(5);
    console.log(style.padEnd(7), b.padEnd(8), 'TD', pct('elite') + '%', '· FG', pct('solid') + '%', '· stall', pct('depth') + '%', '· snaps', avg(r.map(x => x.snaps)).toFixed(1));
  }
}
