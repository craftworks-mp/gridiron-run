// The QB brain (12/25), its checks. One average team against the league, or the same QB rebuilt (IQ, height, legs).
// node tools/qb_brain.js fit [games] [seed]     what throws really do by how open he thought the man was and how deep (QV in sim.js)
// node tools/qb_brain.js show [games] [seed] [iq=80,ht=70,mob=85,qi=60|15]   outcomes, INTs by cause, value of a dropback; any of iq/ht/mob/acc/arm is forced on the QB
// QVSET='{"loose":6}' overrides QV / VS knobs for a sweep.
const {Engine,rng}=require('../engine.js'),SIM=require('../sim.js');const E=Engine(require('../data.json'));
if(process.env.QVSET){const o=JSON.parse(process.env.QVSET);for(const k in o)(k in SIM.QV?SIM.QV:k in SIM.VS?SIM.VS:SIM.QBK)[k]=o[k];}
const mode=process.argv[2]||'show',N=+process.argv[3]||60,R=rng(+process.argv[4]||11),set=Object.fromEntries((process.argv[5]||'').split(',').filter(Boolean).map(x=>x.split('=')));
const f=p=>{const c=E.P.filter(x=>x.pos===p&&x.ovr>=62&&x.ovr<=78);return c[Math.floor(R()*c.length)]};
const rows=[],S={db:0,att:0,cmp:0,yds:0,int:0,aw:0,sack:0,scr:0,scrY:0,deep:0,nt:0,tt:0,des:0,plays:0,pf:0,pa:0,w:0,val:0,hid:0,lane:0,out:0,aud:0,audOk:0,runs:0,ry:0,td:0,boot:0,press:0},C={},BY={};
const ser=(d,t)=>t<=0?1:d<=1?.67:d===2?.85*Math.exp(-.045*t):d===3?.75*Math.exp(-.1*t):0;
const val=(e,y,to)=>to?-(50+28*ser(e.down+1,e.togo)-0)*(e.down===4?.2:1)+Math.min(25,Math.max(0,e.depth||0))*.9:y+28*((y>=e.togo?1:ser(e.down+1,e.togo-y))-ser(e.down+1,e.togo))+(y>=100-e.yl?25:0);
for(let g=0;g<N;g++){const ts=E.allTS.filter(t=>t.ol>=52&&t.ol<=73),t=ts[Math.floor(R()*ts.length)];let q=Object.assign({},f('QB'));if(process.argv[5]){for(const k of['iq','ht','mob','acc','arm','wt'])if(set[k])q[k]=+set[k];q.name='Test';q.season=1;q.abil=[];q.tier=undefined;}
 const my={QB:q,RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'x',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};const s=E.schedule(R,'pro'),r=E.playAuto(R,my,s[g%s.length],{diff:'pro'});S.pf+=r.final.me;S.pa+=r.final.them;S.w+=r.final.won?1:0;
 for(const e of r.events){if(e.kind!=='play')continue;if(process.argv[5]&&!(e.mine!==undefined?e.mine:e.side!=='opp'))continue;S.plays++;if(e.audible){S.aud++}if(e.type==='run'){S.runs++;S.ry+=e.yards||0;if(e.kept||e.opt)S.des++;continue}if(e.type!=='pass')continue;S.db++;if(e.pressured)S.press++;
  S.val+=val(e,e.result==='int'?0:e.yards||0,e.result==='int'||e.fumble);if(e.hid)S.hid++;if(e.laneS)S.lane++;if(e.seeOut)S.out++;if(e.boot)S.boot++;
  if(e.result==='sack'){S.sack++;continue}if(e.result==='scramble'){S.scr++;S.scrY+=e.yards;continue}S.att++;if(e.how==='throwaway'){S.aw++;continue}if(e.tThrow){S.nt++;S.tt+=e.tThrow}if(e.depth>=20)S.deep++;if(e.result==='complete'){S.cmp++;S.yds+=e.yards}
  if(e.pv!=null&&!e.hitThrow)rows.push([e.depth||0,e.pv,e.result==='complete'?1:0,e.result==='int'?1:0,e.yac||0,e.sepThrow]);
  if(e.result==='int'){S.int++;const k=e.hitThrow?'hit as he threw':e.tip?'tipped':e.unsAge>.25?'unseen defender':(e.tgtAge||0)>.25?'target out of sight':e.miss>1.2?'off target':e.pressured?'pressured':'misread';C[k]=(C[k]||0)+1}}}
const p=(a,b)=>(100*a/Math.max(1,b)).toFixed(1);
if(mode==='show'){console.log(`${process.argv[5]||'mixed'} | db ${S.db} comp ${p(S.cmp,S.att)} ypa ${(S.yds/S.att).toFixed(2)} int ${p(S.int,S.att)} away ${p(S.aw,S.db)} sack ${p(S.sack,S.db)} scr ${p(S.scr,S.db)} (${(S.scrY/Math.max(1,S.scr)).toFixed(1)}y) press ${p(S.press,S.db)} | deep ${p(S.deep,S.att-S.aw)} ttt ${(S.tt/S.nt).toFixed(2)} | value/db ${(S.val/S.db).toFixed(2)} | pf ${(S.pf/N).toFixed(1)} pa ${(S.pa/N).toFixed(1)} win ${p(S.w,N)}`);
 console.log(`  boots ${p(S.boot,S.db)} QB option/keeps ${p(S.des,S.plays)} audibles ${p(S.aud,S.plays)} | man hidden ${p(S.hid,S.db)} slid to a lane ${p(S.lane,S.db)} left to see ${p(S.out,S.db)} | INT cause`,Object.entries(C).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+(100*v/S.att).toFixed(2)+'%').join(', '));}
else{const T={},bias={};for(const r of rows){const b=r[0]<5?'0 <5':r[0]<12?'1 5-12':r[0]<20?'2 12-20':'3 20+',k=Math.floor(Math.max(-2,Math.min(5,r[1])));const o=((T[b]=T[b]||{})[k]=T[b][k]||[0,0,0,0,0]);o[0]++;o[1]+=r[2];o[2]+=r[3];o[3]+=r[4];o[4]+=Math.min(6,r[5])}
for(const b of Object.keys(T).sort())console.log(b,Object.keys(T[b]).map(Number).sort((a,c)=>a-c).map(k=>{const o=T[b][k];return `${k}: n${o[0]} c${(100*o[1]/o[0]).toFixed(0)} i${(100*o[2]/o[0]).toFixed(1)} y${(o[3]/Math.max(1,o[1])).toFixed(1)} true${(o[4]/o[0]).toFixed(1)}`}).join(' | '));}
