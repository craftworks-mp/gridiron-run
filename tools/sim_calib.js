// Player sim calibration (12/12): dropback outcomes vs NFL 2022-25 (nflverse, research/pass_benchmarks.md targets)
// node tools/sim_calib.js [games] [seed]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||60,R=rng(+process.argv[3]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const S={db:0,att:0,cmp:0,yds:0,sack:0,int:0,away:0,scr:0,scrY:0,air:0,yac:0,press:0,ttt:0,nT:0,d:[0,0,0,0],dc:[0,0,0,0],tg:{},cont:0,contC:0,td:0,plays:0,ty:0,runs:0,ry:0,w:0,g:0,pf:0,pa:0,how:{}};
const t0=Date.now();
for(let g=0;g<N;g++){const my=roster(62,78);const sch=E.schedule(R,'pro');const o=sch[g%sch.length];const r=E.playAuto(R,my,o,{diff:'pro'});S.g++;if(r.final.won)S.w++;S.pf+=r.final.me;S.pa+=r.final.them;
 for(const e of r.events){if(e.kind!=='play')continue;S.plays++;S.ty+=e.yards||0;if(e.type!=='pass'){S.runs++;S.ry+=e.yards||0;continue}
  S.db++;if(e.pressured)S.press++;if(e.pz&&!e.pz.clean){S.pzN=(S.pzN||0)+1;S.pzT=(S.pzT||0)+e.pz.t}
  if(e.result==='sack'){S.sack++;continue}if(e.result==='scramble'){S.scr++;S.scrY+=e.yards;continue}
  S.att++;if(e.how==='throwaway'){S.away++;S.aw=S.aw||{};S.aw[e.aw]=(S.aw[e.aw]||0)+1}if(e.how)S.how[e.how]=(S.how[e.how]||0)+1;if(e.tThrow){S.ttt+=e.tThrow;S.nT++}
  const b=e.depth==null?1:e.depth<0?0:e.depth<10?1:e.depth<20?2:3;if(e.how!=='throwaway'){S.d[b]++;if(e.result==='complete')S.dc[b]++;S.air+=e.depth||0}
  if(e.whyT){const k=(b>=3?'deep ':b===2?'mid ':'short ')+e.whyT;S.why=S.why||{};S.why[k]=(S.why[k]||0)+1}
  if(e.slot)S.tg[e.slot]=(S.tg[e.slot]||0)+1;if(e.contested){S.cont++;if(e.result==='complete')S.contC++}
  if(e.result==='int')S.int++;if(e.result==='complete'){S.cmp++;S.yds+=e.yards;S.yac+=e.yac||0}}}
const p=(a,b)=>(a/b*100).toFixed(1),ms=(Date.now()-t0)/N;
const pa=S.att-S.away,tgs=Object.values(S.tg).reduce((a,b)=>a+b,0);
console.log(`games ${S.g} (${ms.toFixed(0)} ms/game) win% ${p(S.w,S.g)} pf ${(S.pf/S.g).toFixed(1)} pa ${(S.pa/S.g).toFixed(1)} plays/g ${(S.plays/S.g).toFixed(0)} ypp ${(S.ty/S.plays).toFixed(2)} ypc ${(S.ry/S.runs).toFixed(2)}`);
console.log(`comp% ${p(S.cmp,S.att)} [64.8] ex-away ${p(S.cmp,pa)} [67.5] | YPA ${((S.yds)/S.att).toFixed(2)} [7.08] | sack% ${p(S.sack,S.db)} [6.6] | INT% ${p(S.int,S.att)} [2.3] | away% ${p(S.away,S.att)} [4.0] | scr% ${p(S.scr,S.db)} [5.1] ${ (S.scrY/Math.max(1,S.scr)).toFixed(1)}y [7.5]`);
console.log(`press% ${p(S.press,S.db)} [21-30] | TTT ${(S.ttt/S.nT).toFixed(2)} [2.68] | aDOT ${(S.air/pa).toFixed(1)} [7.75] | YAC/c ${(S.yac/S.cmp).toFixed(2)} [5.19] | contested ${p(S.cont,pa)}% [14.2] caught ${p(S.contC,S.cont)} [46.6]`);
console.log(`shed snaps ${p(S.pzN||0,S.db)}% avg shed t ${((S.pzT||0)/(S.pzN||1)).toFixed(2)} [time to pressure 2.9]`);
console.log(`depth share ${S.d.map(x=>p(x,pa)).join('/')} [17.9/49.7/20.9/11.5] comp ${S.dc.map((x,i)=>p(x,S.d[i])).join('/')} [78/71/55/36]`);
console.log(`targets ${Object.entries(S.tg).map(([k,v])=>k+' '+p(v,tgs)).join(' ')} [WR 59 TE 22 RB 18] | inc ${JSON.stringify(S.how)}`);
console.log('throw why',JSON.stringify(S.why));
console.log('throwaway src',JSON.stringify(S.aw));
