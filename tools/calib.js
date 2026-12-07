const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const R=rng(+process.argv[2]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
for(const [lbl,lo,hi] of [['avg',62,78],['good',80,90],['elite',92,99]]){ for(const diff of ['pro','legend']){
 let w=0,pf=0,pa=0,n=0,pass=0,comp=0,sack=0,ints=0,runs=0,ry=0,plays=0,yds=0,seasons=[];
 for(let s=0;s<40;s++){const my=roster(lo,hi);const sch=E.schedule(R,diff);let sw=0;
  for(const o of sch){const r=E.playAuto(R,my,o,{diff});n++;if(r.final.won){w++;sw++};pf+=r.final.me;pa+=r.final.them;
   for(const e of r.events){if(e.kind!=='play')continue;plays++;yds+=e.yards||0;if(e.type==='pass'){pass++;if(e.result==='complete')comp++;if(e.result==='sack')sack++;if(e.result==='int')ints++}else{runs++;ry+=e.yards}}}
  seasons.push(sw)}
 seasons.sort((a,b)=>a-b);
 console.log(lbl,diff,'win%',(w/n*100).toFixed(1),'pf',(pf/n).toFixed(1),'pa',(pa/n).toFixed(1),'ypp',(yds/plays).toFixed(2),'comp',(comp/(pass-sack)*100).toFixed(1),'sack%',(sack/pass*100).toFixed(1),'int%',(ints/pass*100).toFixed(1),'ypc',(ry/runs).toFixed(2),'plays/g',(plays/n).toFixed(0),'wins med/max',seasons[20],seasons[39],'17-0s',seasons.filter(x=>x===17).length)}}
