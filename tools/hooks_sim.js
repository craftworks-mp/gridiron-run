// Build F part 2 checks: heat (is a title still winnable at top heat?), pack odds, AI league pacing, XP pacing.
// node tools/hooks_sim.js [runs] [diff]
const { Engine, rng } = require('../engine.js'); const D = require('../data.json'); const E = Engine(D); const H = require('../hooks.js');
const N = +process.argv[2] || 120, diff = process.argv[3] || 'pro';
const PREF = { QB: ['QB'], RB: ['RB', 'FLEX2'], WR: ['WR1', 'WR2', 'FLEX'], TE: ['TE', 'FLEX', 'FLEX2'], OL: ['OL'] };
const career = {}; E.P.forEach(p => { const k = p.fk + '|' + p.pos + '|' + p.name; (career[k] = career[k] || []).push(p.ovr); });
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const know = c => c.pos === 'OL' ? avg(Object.values(D.teams[c.fk].seasons).map(a => E.cmp(a[0]))) : avg(career[c.fk + '|' + c.pos + '|' + c.name]);
function draft(R) { const ro = {}; let g = 0; while (Object.keys(ro).length < 8 && g++ < 60) { const sp = E.spin(R); const pool = E.draftPool(R, sp.fk, sp.era); const fits = pool.filter(c => (PREF[c.pos] || []).some(s => !ro[s])); if (!fits.length) continue; const c = fits.slice().sort((a, b) => know(b) - know(a))[0]; ro[PREF[c.pos].find(s => !ro[s])] = c; } return ro; }
function bump(o, b) { if (!b) return o; const cl = JSON.parse(JSON.stringify(o)); for (const k in cl.def) cl.def[k] = Math.min(99, cl.def[k] + b); cl.offRating += b; for (const s in cl.roster) for (const k of ['ovr', 'acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb']) if (typeof cl.roster[s][k] === 'number') cl.roster[s][k] = Math.min(99, cl.roster[s][k] + b); return cl; }
// managed = a strong franchise layer (Build E check: +3 offense, +5 D), the way a good player runs a season
function season(R, heat, managed) {
  const ro = draft(R), hs = H.has(heat, 'shorthand') ? 3 : 4; let w = 0; if (managed) for (const s in ro) ro[s] = bump(ro[s], 0) && Object.assign({}, ro[s], Object.fromEntries(['ovr', 'acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb'].filter(k => typeof ro[s][k] === 'number').map(k => [k, Math.min(99, ro[s][k] + 3)])));
  const md = managed ? { rush: E.DIFF[diff].d + 5, cov: E.DIFF[diff].d + 5, rund: E.DIFF[diff].d + 5 } : undefined;
  for (const op of E.schedule(R, diff)) if (E.playAuto(R, ro, bump(op, H.oppBump(heat, false)), { diff, handSize: hs, myDef: md }).final.won) w++;
  const cut = 10 + (H.has(heat, 'cut') ? 1 : 0); let po = 0, champ = false;
  if (w >= cut) { let rd = w >= 13 && !H.has(heat, 'nobye') ? 1 : 0, alive = true; for (; rd < 4 && alive; rd++) { alive = E.playAuto(R, ro, bump(E.playoffOpp(R, diff, rd), H.oppBump(heat, true)), { diff, handSize: hs, myDef: md }).final.won; if (alive) po++; } champ = alive; }
  return { w, poWins: po, champ, made: w >= cut };
}
const sets = { none: [], h3: ['norespin', 'tough'], h7: ['tough', 'poboss', 'shorthand', 'nobye', 'broke'], max: H.HEAT.map(x => x.id) };
const out = {};
for (const managed of [false, true]) for (const [k0, ids] of Object.entries(sets)) {
  const R = rng(5); let W = 0, po = 0, ti = 0, pts = 0, k = (managed ? 'M ' : '') + k0;
  for (let n = 0; n < N; n++) { const s = season(R, ids, managed); W += s.w; po += s.made; ti += s.champ; pts += H.runPts(s, E.DIFF[diff].pay, H.heatPts(ids)); }
  out[k] = { w: W / N, po: po / N, ti: ti / N, pts: pts / N };
  console.log(`heat ${k.padEnd(6)} (${String(H.heatPts(ids)).padStart(2)} pts) wins ${(W / N).toFixed(2)} playoffs ${(po / N * 100).toFixed(1)}% titles ${(ti / N * 100).toFixed(1)}% league pts/run ${(pts / N).toFixed(2)}`);
}
// pack odds: what 100 standard + 20 gold packs give
{ const R = rng(9), own = { frames: [], dc: [] }, c = {}; let lp = 0;
  for (let i = 0; i < 120; i++) for (const it of H.openPack(R, i < 100 ? 'std' : 'gold', own, E.CARD_VAR)) { c[it.t] = (c[it.t] || 0) + (it.v && it.t !== 'lp' ? it.v : 1); if (it.t === 'lp') lp += it.v; if (it.t === 'frame') own.frames.push(it.id); if (it.t === 'dc') own.dc.push(it.id); }
  console.log('120 packs:', JSON.stringify(c), 'LP', lp, 'frames', own.frames.length + '/6', 'Defense Cards', own.dc.length + '/5', 'shards/effect', ((c.shard || 0) / 6).toFixed(2)); }
// league: what a week of 3 / 5 / 8 runs of this skill earns against each tier
const per = out.none.pts; // league pacing uses an unmanaged fan drafter (conservative)
for (let t = 0; t < H.TIERS.length; t++) {
  const gms = H.leagueGMs('2026-12-07', t).map(g => H.gmPts(g, t, 1)).sort((a, b) => b - a);
  const rk = me => gms.filter(x => x > me).length + 1;
  console.log(`league ${H.TIERS[t].padEnd(12)} AI top ${gms[0]} 3rd ${gms[2]} 10th ${gms[9]} | rank with 3 runs ${rk(3 * per)}, 5 runs ${rk(5 * per)}, 8 runs ${rk(8 * per)}`);
}
// XP pacing: XP for a typical run (17 games) and levels after 10 / 50 runs (achievements not counted)
{ const x = 17 * H.XP.game + out.none.w * H.XP.win + H.XP.run + out.none.ti * H.XP.title; console.log(`XP per run ~${Math.round(x)}; level after 10 runs ${H.levelOf(10 * x).lv}, 50 runs ${H.levelOf(50 * x).lv}`); }
