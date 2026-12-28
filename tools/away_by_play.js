// Which plays end in a throwaway: every screen and play-action call, N snaps each against six looks, average players (node tools/away_by_play.js 120)
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));
const N=+process.argv[2]||120,R=rng(5);const f=p=>{const c=E.P.filter(x=>x.pos===p&&x.ovr>=62&&x.ovr<=78);return c[Math.floor(R()*c.length)]};
const LK=[['c1',4],['c2',4],['c3',4],['c4',4],['c1',5],['c0',6]],HIGH={c0:0,c1:1,c3:1,c2:2,c4:2};
const W=/screen|bubble|jailbreak|tunnel/;const rows=[];
for(const p of E.PLAYS){if(!(W.test(p.id)||p.c==='pa'))continue;const o={aw:0,sack:0,scr:0,int:0,cmp:0,att:0,run:0,y:0,why:{}};let tt=0,nt=0,awt=0;
 for(let k=0;k<N;k++){const t=E.allTS[Math.floor(R()*E.allTS.length)],off={QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'x',pos:'OL',ovr:70,pb:68,rb:68}};const [cov,n]=LK[k%6];
  const e=E.resolvePlay(R,off,{rush:68,cov:68,rund:68},{q:2,clock:600,lead:0,down:1,togo:10,yl:40},p.c,{play:p,blitz:n>4,dcl:{cov,rushN:n,hi:HIGH[cov],shi:HIGH[cov],mug:n>4?1:0,dis:null,creep:0}});
  o.y+=e.yards||0;if(e.how==='throwaway'){o.aw++;awt+=e.tThrow||e.throwT||0;const w=e.whyT||e.aw||'?';o.why[w]=(o.why[w]||0)+1}else if(e.result==='sack')o.sack++;else if(e.result==='scramble')o.scr++;else if(e.result==='int')o.int++;else if(e.result==='complete'){o.cmp++}else if(/run/.test(e.result||''))o.run++;else o.att++;
  if(e.tThrow&&e.how!=='throwaway'){nt++;tt+=e.tThrow}}
 rows.push([p.id,p.f,["WR1","WR2","TE","FLEX","RB"].map(s=>p.r[s]).join("/"),o,(tt/Math.max(1,nt)).toFixed(1),(o.aw?awt/o.aw:0).toFixed(1)]);}
rows.sort((a,b)=>b[3].aw-a[3].aw);const q=x=>(100*x/N).toFixed(0).padStart(3);
for(const [id,fm,r,o,tt,at] of rows)console.log(id.padEnd(14),fm.padEnd(8),r.padEnd(34),`away${q(o.aw)} cmp${q(o.cmp)} inc${q(o.att)} sack${q(o.sack)} scr${q(o.scr)} int${q(o.int)} y${(o.y/N).toFixed(1)} throw@${tt} away@${at}`,JSON.stringify(o.why));
