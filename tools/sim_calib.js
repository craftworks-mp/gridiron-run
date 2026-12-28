// Player sim calibration (12/12): dropback outcomes vs NFL 2022-25 (nflverse, research/pass_benchmarks.md targets)
// node tools/sim_calib.js [games] [seed]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
if(process.env.QVSET){const SM=require('../sim.js');Object.assign(SM.QV,JSON.parse(process.env.QVSET))}const N=+process.argv[2]||60,R=rng(+process.argv[3]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const S={db:0,att:0,cmp:0,yds:0,sack:0,int:0,away:0,scr:0,scrY:0,air:0,yac:0,press:0,ttt:0,nT:0,d:[0,0,0,0],dc:[0,0,0,0],tg:{},cont:0,contC:0,td:0,plays:0,ty:0,runs:0,ry:0,w:0,g:0,pf:0,pa:0,how:{}};
const t0=Date.now();
for(let g=0;g<N;g++){const my=roster(62,78);const sch=E.schedule(R,'pro');const o=sch[g%sch.length];const r=E.playAuto(R,my,o,{diff:'pro'});S.g++;if(r.final.won)S.w++;S.pf+=r.final.me;S.pa+=r.final.them;
 (S.tot=S.tot||[]).push(r.final.me+r.final.them);for(const e of r.events){if(e.kind!=='play')continue;S.plays++;S.ty+=e.yards||0;if(e.type!=='pass'){S.runs++;S.ry+=e.yards||0;continue}
  S.db++;if(e.pressured)S.press++;const X=S.x=S.x||{};const inc=k=>X[k]=(X[k]||0)+1;
  if(e.loose)inc('loose '+e.loose);if(e.result==='int'){inc(e.tip?'int tip':e.hitThrow?'int hit':e.pressured?'int pressured':e.miss>1.2?'int off-target':'int read')}
  if(e.loose==='fumble'){inc('fum');if(e.fumble)inc(e.dtd?'fum lost TD':e.touchback?'fum lost TB':'fum lost');else if(e.fumOob)inc('fum oob');else{inc('fum own');if(e.recBy&&e.recBy===e.fumBy)inc('fum self')}}
  if(e.tipBy)inc('tip caught by O '+e.tipBy);if(e.pz&&!e.pz.clean){S.pzN=(S.pzN||0)+1;S.pzT=(S.pzT||0)+e.pz.t}
  if(e.result==='sack'){S.sack++;continue}if(e.result==='scramble'){S.scr++;S.scrY+=e.yards;continue}
  S.att++;if(e.how==='throwaway'){S.away++;S.aw=S.aw||{};S.aw[e.aw]=(S.aw[e.aw]||0)+1}if(e.how)S.how[e.how]=(S.how[e.how]||0)+1;if(e.tThrow){S.ttt+=e.tThrow;S.nT++;const k=(e.al||'?')+(e.call==='pa'||e.pa?' PA':'');S.al=S.al||{};(S.al[k]=S.al[k]||[0,0]);S.al[k][0]+=e.tThrow;S.al[k][1]++}
  const b=e.depth==null?1:e.depth<0?0:e.depth<10?1:e.depth<20?2:3;if(e.how!=='throwaway'){S.d[b]++;if(e.result==='complete')S.dc[b]++;S.air+=e.depth||0}
  if(e.whyT){const k=(b>=3?'deep ':b===2?'mid ':'short ')+e.whyT;S.why=S.why||{};S.why[k]=(S.why[k]||0)+1}
  if(e.slot)S.tg[e.slot]=(S.tg[e.slot]||0)+1;if(e.contested){S.cont++;if(e.result==='complete')S.contC++}
  if(e.result==='int')S.int++;if(e.result==='complete'){S.cmp++;S.yds+=e.yards;S.yac+=e.yac||0;if(b===3){const k=e.contested?'deep contested':'deep open';S.dy=S.dy||{};(S.dy[k]=S.dy[k]||[0,0]);S.dy[k][0]+=e.yac||0;S.dy[k][1]++}}}}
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
console.log('TTT by alignment',Object.entries(S.al||{}).map(([k,v])=>k+' '+(v[0]/v[1]).toFixed(2)+' (n'+v[1]+')').join(' | '),'[UC 2.62 / PA 3.23, gun 2.59 / 2.76, pistol 2.35 / 3.12]');
{const T=S.tot.slice().sort((a,b)=>a-b),q=f=>T[Math.min(T.length-1,Math.floor(f*T.length))],m=T.reduce((a,b)=>a+b,0)/T.length,sd=Math.sqrt(T.reduce((a,b)=>a+(b-m)**2,0)/T.length);
console.log(`game totals mean ${m.toFixed(1)} sd ${sd.toFixed(1)} p10/25/50/75/90 ${[.1,.25,.5,.75,.9].map(q).join('/')} | <=30 ${(T.filter(x=>x<=30).length/T.length*100).toFixed(1)}% >=60 ${(T.filter(x=>x>=60).length/T.length*100).toFixed(1)}% >=70 ${(T.filter(x=>x>=70).length/T.length*100).toFixed(1)}% [NFL 22-25: 44.8 sd 13.6, 29/36/44/53/63, <=30 14.4% >=60 13.5% >=70 5.0%]`);}
console.log('live ball',JSON.stringify(S.x),'[NFL: INT 2.24%/att, tipped 16%, hit-as-thrown 17%, pressured 35%; strip-sack fumble 11.9% of sacks, O keeps 46%; catch fumbles 1.1% of catches, O keeps 32%, 18% oob]');
console.log('deep YAC',Object.entries(S.dy||{}).map(([k,v])=>k+' '+(v[0]/v[1]).toFixed(1)+' (n'+v[1]+')').join(' | '));
