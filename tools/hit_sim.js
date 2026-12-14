// Hit-as-thrown spread (12/13 Chat 4): what a QB hit during his throwing motion turns into, by when in the motion he was hit
// (early = arm just starting forward, late = at release) and where (arm vs body). node tools/hit_sim.js [games] [seed]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||300,R=rng(+process.argv[3]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const B={},row=k=>B[k]=B[k]||{n:0,comp:0,inc:0,int:0,big:0,tip:0,lat:0,fum:0,yds:0,v:0,da:0};let db=0,hits=0;
for(let g=0;g<N;g++){const r=E.playAuto(R,roster(62,78),E.schedule(R,'pro')[g%17],{diff:'pro'});
 for(const e of r.events){if(e.kind!=='play'||e.type!=='pass')continue;db++;if(!e.hitThrow)continue;hits++;
  const ph=e.hitPh<0.33?'early':e.hitPh<0.67?'mid':'late';
  for(const k of ['all',ph,ph+(e.hitArm?' arm':' body')]){const b=row(k);b.n++;b.v+=e.hitV||1;b.da+=Math.abs(e.hitDa||0);
   if(e.hitTip)b.tip++;if(e.lateral)b.lat++;if(e.fumble)b.fum++;
   if(e.result==='int')b.int++;else if(e.result==='complete'){b.comp++;b.yds+=e.yards||0;if((e.yards||0)>=20)b.big++}else if(!e.fumble)b.inc++;}}}
const p=(a,b)=>b?(a/b*100).toFixed(1):'-';
console.log(`${N} games, ${db} dropbacks, ${hits} hit as he threw (${p(hits,db)}% of dropbacks)`);
console.log('bucket            n   comp%  inc%  int%  big%  tip%  lat%  lostfum%  Y/comp  avg speed  avg dir off (deg)');
for(const k of ['all','early','early arm','early body','mid','mid arm','mid body','late','late arm','late body']){const b=B[k];if(!b)continue;
 console.log(`${k.padEnd(14)} ${String(b.n).padStart(5)} ${p(b.comp,b.n).padStart(6)} ${p(b.inc,b.n).padStart(5)} ${p(b.int,b.n).padStart(5)} ${p(b.big,b.n).padStart(5)} ${p(b.tip,b.n).padStart(5)} ${p(b.lat,b.n).padStart(5)} ${p(b.fum,b.n).padStart(8)} ${(b.comp?b.yds/b.comp:0).toFixed(1).padStart(7)} ${(b.v/b.n).toFixed(2).padStart(10)} ${(b.da/b.n*57.3).toFixed(1).padStart(10)}`);}
