// Special card tiers: wins per 17 (Pro) on an average roster when one slot gets a tier card made from that same player.
// Target: a Legend adds ~+2.5-3 wins. Run: node tools/card_tiers_sim.js [seasons] [tier]
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));
const N=+process.argv[2]||120;
function roster(R,lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const ONLY=process.argv[3];const cases=[['none',null,null],...['QB','WR1','RB','OL'].flatMap(s=>['probowl','allpro','arch','legend'].filter(t=>!ONLY||t===ONLY).map(t=>[t,s]))];
const base={};
for(const [tier,slot] of cases){let w=0,n=0;const R=rng(11);
 for(let s=0;s<N;s++){const my=roster(R,62,78);if(slot)my[slot]=E.cardVariant(my[slot],{tier,arch:s%3});const sch=E.schedule(R,'pro');for(const o of sch){if(E.playAuto(R,my,o,{diff:'pro'}).final.won)w++;n++}}
 const v=w/n*17;if(!slot)base.v=v;console.log((slot||'-').padEnd(4),tier.padEnd(8),v.toFixed(2),slot?('+'+(v-base.v).toFixed(2)):'')}
