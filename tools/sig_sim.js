// Legend signature moment: wins per 17 (Pro) on an average roster, Legend card WITH abilities, signature off vs on.
// Target: the once-a-game moment adds only a little over the Legend's own abilities (never a one-man team). Run: node tools/sig_sim.js [seasons]
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));
const N=+process.argv[2]||150;
function roster(R,lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const AB={QB:['deepball','clutch'],WR1:['deepthreat','redzone'],RB:['homerun','workhorse'],OL:['wall','grader']};
const run=(slot,noSig)=>{let w=0,n=0;const R=rng(11);
 for(let s=0;s<N;s++){const my=roster(R,62,78);if(slot){my[slot]=E.cardVariant(my[slot],{tier:'legend'});my[slot].abil=AB[slot]}
  const sch=E.schedule(R,'pro');for(const o of sch){if(E.playAuto(R,my,o,{diff:'pro',noSig}).final.won)w++;n++}}return w/n*17};
const base=run(null,true);console.log('none      ',base.toFixed(2));
for(const s of Object.keys(AB)){const off=run(s,true),on=run(s,false);console.log(s.padEnd(4),'legend abil, sig off',off.toFixed(2),'+'+(off-base).toFixed(2),' sig on',on.toFixed(2),'+'+(on-base).toFixed(2),' (sig adds '+(on-off>=0?'+':'')+(on-off).toFixed(2)+')')}
