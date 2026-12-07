// One-card impact sim: average roster, swap one slot for a boosted card, wins per 17 on Pro (run: node tools/card_sim.js from tools/).
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));
function roster(R,lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const BRK={QB:{acc:99,iq:99},WR1:{route:99,speed:99},RB:{burst:99,power:99},OL:{pb:99}};
for(const [lbl,lo,hi] of [['avg',62,78]]){
 for(const sw of [null,'QB','WR1','RB','OL']){let w=0,n=0;const R=rng(11);
  for(let s=0;s<120;s++){const my=roster(R,lo,hi);if(sw)my[sw]=Object.assign({},my[sw],BRK[sw]);const sch=E.schedule(R,'pro');for(const o of sch){if(E.playAuto(R,my,o,{diff:'pro'}).final.won)w++;n++}}
  console.log(lbl,sw||'none','wins/17',(w/n*17).toFixed(2))}}
