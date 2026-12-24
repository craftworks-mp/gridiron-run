// Run plays: yards spread, stuffs, long runs, broken tackles, daylight, time to the line (12/24). node tools/run_trace.js [n] [engineDir] [rbAdj] [dAdj] [burst] [power]
const n=+process.argv[2]||4000,dir=require('path').resolve(process.argv[3]||__dirname+'/..')+'/',A=+process.argv[4]||0,DA=+process.argv[5]||0,B=+process.argv[6]||66,P=+process.argv[7]||66;
const {Engine,rng}=require(dir+'engine.js');const E=Engine(require(dir+'data.json'));const R=rng(11);
const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=62&&p.ovr<=78);return c[Math.floor(R()*c.length)]};
const rs=[];const t0=Date.now();
for(let i=0;i<n;i++){if(i%100===0){var ts=E.allTS[Math.floor(R()*E.allTS.length)],front=E.DL4(ts.fk,ts.season),db=E.DB6(ts.fk,ts.season),off={QB:f('QB'),RB:Object.assign({},f('RB'),{burst:B,power:P}),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:66,pb:66,rb:66+A,fk:ts.fk,season:ts.season}}}
  const call=R()<.6?'run_in':'run_out',e=E.resolvePlay(R,off,{rush:66,cov:66,rund:66+DA},{down:1,togo:10,yl:30,q:2,lead:0,clock:800},call,{front,db,trk:false});rs.push(e)}
const st=(a,l)=>{const y=a.map(e=>e.yards).sort((x,z)=>x-z),m=a.length,pc=g=>(100*a.filter(g).length/m).toFixed(1),av=k=>{const v=a.map(e=>e[k]).filter(x=>x!=null);return v.length?(v.reduce((x,z)=>x+z,0)/v.length).toFixed(2):'-'};
  console.log(l.padEnd(14),'n',m,'ypc',(y.reduce((x,z)=>x+z,0)/m).toFixed(2),'med',y[m>>1],'<=0',pc(e=>e.yards<=0),'<0',pc(e=>e.yards<0),'10+',pc(e=>e.yards>=10),'20+',pc(e=>e.yards>=20),'40+',pc(e=>e.yards>=40),'TD70',pc(e=>e.yards>=70),'fum',pc(e=>e.fumble),'brk',pc(e=>e.broken),'oob',pc(e=>e.oobS),'lane',av('lane'),'tLos',av('tLos'),'t',av('simT'),'cut',pc(e=>e.hole&&e.hole.cut))};
st(rs,'all');st(rs.filter(e=>e.call==='run_in'),'inside');st(rs.filter(e=>e.call==='run_out'),'outside');
if(process.argv.includes('--plays')){const by={};rs.forEach(e=>(by[e.play]=by[e.play]||[]).push(e));for(const k in by)if(by[k].length>=30)st(by[k],k)}
const L=rs.map(e=>e.lane).filter(x=>x!=null).sort((a,b)=>a-b);console.log('lane p20/50/80',L[Math.floor(L.length*.2)],L[L.length>>1],L[Math.floor(L.length*.8)],'ms/run',((Date.now()-t0)/n).toFixed(2));
