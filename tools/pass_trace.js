// Pass trace (Chat 7): my team's passing by roster tier, split by how each pass ended. node tools/pass_trace.js [seed] [seasons]
const dir = process.env.GR_DIR || '..'; const { Engine, rng } = require(dir + '/engine.js'); const D = require(dir + '/data.json'); const E = Engine(D);
globalThis.PT = 1; const R = rng(+process.argv[2] || 7), NS = +process.argv[3] || 12;
function roster(lo, hi) { const f = pos => { const c = E.P.filter(p => p.pos === pos && p.ovr >= lo && p.ovr <= hi); return c[Math.floor(R() * c.length)]; };
  const ts = E.allTS.filter(t => t.ol >= lo - 10 && t.ol <= hi - 5), t = ts[Math.floor(R() * ts.length)];
  return { QB: f('QB'), RB: f('RB'), WR1: f('WR'), WR2: f('WR'), TE: f('TE'), FLEX: f('WR'), OL: { name: 'OL', pos: 'OL', ovr: t.ol, pb: t.pb, rb: t.rb } }; }
const pct = (a, b) => (100 * a / Math.max(1, b)).toFixed(1), avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '-';
for (const [lbl, lo, hi] of [['avg', 62, 78], ['good', 80, 90], ['elite', 92, 99]]) {
  let g = 0, att = 0, comp = 0, sk = 0, ints = 0, hit = 0, prs = 0; const LD = {}, how = {}, iw = {}, sepC = [], sepI = [], sepX = [], depI = [], dep = { s: [0, 0], m: [0, 0], d: [0, 0] }, iSep = [], oppInt = [0, 0];
  for (let s = 0; s < NS; s++) { const my = roster(lo, hi);
    for (const o of E.schedule(R, 'pro')) { const r = E.playAuto(R, my, o, { diff: 'pro' }); g++;
      for (const e of r.events) { if (e.kind !== 'play' || e.type !== 'pass') continue;
        if (!e.mine) { if (e.result !== 'sack') { oppInt[1]++; if (e.result === 'int') oppInt[0]++; } continue; }
        if (e.result === 'sack') { sk++; continue; } att++; if (e.hitThrow) hit++; if (e.pz && !e.pz.clean) prs++;
        if (e.ptLead != null && (e.depth || 0) >= 10) { const kk = e.result === 'incomplete' ? (e.how || 'inc') : e.result; (LD[kk] = LD[kk] || []).push([e.ptLead, e.ptPlace, e.ptSp, e.ptRD]); }
        const b = (e.depth || 0) < 10 ? 's' : e.depth < 20 ? 'm' : 'd'; dep[b][1]++;
        if (e.result === 'complete') { comp++; dep[b][0]++; sepC.push(e.sepThrow || 0); }
        else if (e.result === 'int') { ints++; sepI.push(e.sepThrow || 0); depI.push(e.depth || 0);
          const k = (e.pz && !e.pz.clean ? 'P:' : 'C:') + (e.hitTip ? 'hitTip' : e.hitThrow ? 'hitThrow' : '') + (e.batBy ? 'batted' : '') + (e.contested ? 'contested' : '') + (e.pbu ? '+tip' : '') + '|' + (e.whyT || '?').split('+')[0]; iw[k] = (iw[k] || 0) + 1; }
        else { const h = e.how || e.result + (e.pbu ? ':pbu' : '') + (e.batBy ? ':bat' : '') + (e.hitThrow ? ':hit' : ''); how[h] = (how[h] || 0) + 1; sepX.push(e.sepThrow || 0); } } } }
  console.log(`${lbl}: g ${g} att/g ${(att / g).toFixed(1)} cmp ${pct(comp, att)} sack% ${pct(sk, att + sk)} int/g ${(ints / g).toFixed(2)} int% ${pct(ints, att)} | opp int% ${pct(oppInt[0], oppInt[1])} | hit-throw% ${pct(hit, att)} pressured% ${pct(prs, att)}`);
  console.log(`  cmp by depth <10 ${pct(dep.s[0], dep.s[1])} (${dep.s[1]}) 10-19 ${pct(dep.m[0], dep.m[1])} (${dep.m[1]}) 20+ ${pct(dep.d[0], dep.d[1])} (${dep.d[1]}) | sepThrow cmp ${avg(sepC)} inc ${avg(sepX)} int ${avg(sepI)} | int depth ${avg(depI)}`);
  const lr = {}; for (const [k, v] of Object.entries(LD)) lr[k] = [v.length, avg(v.map(x => x[0])), avg(v.map(x => x[1])), avg(v.map(x => x[2])), avg(v.map(x => x[3]))]; console.log('  lead/place/sp/rD by result (n, lead, place, sp, rD):', JSON.stringify(lr));
  console.log('  inc:', JSON.stringify(how)); console.log('  int:', JSON.stringify(iw)); }
