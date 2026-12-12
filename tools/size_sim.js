// Size matchups check (Update 1): catch odds, swats, INTs, contested catches and broken tackles by height / weight edge.
// node tools/size_sim.js [games=500] [seed=7]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||500,R=rng(+process.argv[3]||7);
function roster(lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb,fk:t.fk,season:t.season}};}
const B={};const bk=h=>h<=-2?'short (−2 in+)':h>=2?'tall (+2 in+)':'even';let tags=0,cov=0,att=0;
for(let i=0;i<N;i++){const my=roster(70,88),sch=E.schedule(R,'pro'),o=sch[i%sch.length];const r=E.playAuto(R,my,o,{diff:'pro'});
 for(const e of r.events){if(e.kind!=='play'||e.type!=='pass'||!e.target||e.spike)continue;att++;if(e.sizeTag)tags++;if(e.hE==null)continue;cov++;
  const b=B[bk(e.hE)]||(B[bk(e.hE)]={n:0,c:0,bu:0,int:0,con:0,conC:0});b.n++;if(e.result==='complete')b.c++;if(e.how==='breakup')b.bu++;if(e.result==='int')b.int++;
  if(e.sep<1.4){b.con++;if(e.result==='complete')b.conC++}}}
console.log(`targets ${att}, with a named cover man ${(cov/att*100).toFixed(0)}%, size tags ${(tags/N).toFixed(2)}/game`);
for(const k of ['short (−2 in+)','even','tall (+2 in+)']){const b=B[k];if(!b)continue;
 console.log(`${k.padEnd(15)} n ${String(b.n).padStart(6)} · comp ${(b.c/b.n*100).toFixed(1)}% · swats ${(b.bu/b.n*100).toFixed(1)}% · INT ${(b.int/b.n*100).toFixed(2)}% · contested catch ${(b.conC/Math.max(1,b.con)*100).toFixed(1)}%`)}
