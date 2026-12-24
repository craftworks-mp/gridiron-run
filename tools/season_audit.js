// Separation per target, run lengths, game totals and season yards by roster tier (12/23). node tools/season_audit.js [seasons per tier]
const dir=__dirname+'/../';const {Engine,rng}=require(dir+'engine.js');const D=require(dir+'data.json');const E=Engine(D);
const N=+process.argv[2]||8,R=rng(5);
function roster(lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5),t=ts[Math.floor(R()*ts.length)];return{QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}}}
const av=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length),med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
// freeze
{const o=E.schedule(R,'pro')[0],A={rush:71,cov:71,rund:71};E.scoutOff(o,A,null,50);const t=Date.now();E.scoutOff(o,A,null);['WR1','WR2','TE','FLEX'].forEach(s=>E.scoutOff(o,A,{k:'double',slot:s,str:1}));console.log('Defense tab open: 5 scouts x 600 snaps =',Date.now()-t,'ms here')}
for(const[l,lo,hi]of[['mid 62-78',62,78],['good 78-88',78,88]]){const sep=[],sepC=[],runs=[],tot=[],mine=[],py=[],wr=[],rb=[];let att=0,cmp=0,drv=0,big=0,brk=0;
 for(let s=0;s<N;s++){const my=roster(lo,hi);let P=0,W=0,B=0;for(const o of E.schedule(R,'pro')){const r=E.playAuto(R,my,o,{diff:'pro'});tot.push(r.final.me+r.final.them);mine.push(r.final.me);
  for(const e of r.events){if(e.kind==='drive')drv++;if(e.kind!=='play')continue;if(e.type==='run'){runs.push(e.yards);if(e.mine)B+=e.yards;if(e.yards>=20){big++;if(e.broken>1)brk++}continue}
   if(e.type!=='pass'||e.result==='sack'||e.result==='scramble')continue;att++;if(e.sep!=null)sep.push(e.sep);if(e.result==='complete'){cmp++;if(e.sep!=null)sepC.push(e.sep);if(e.mine){P+=e.yards;if(e.slot==='WR1')W+=e.yards}}}}
  py.push(P);wr.push(W);rb.push(B)}
 const sh=(a,f)=>(100*a.filter(f).length/a.length).toFixed(1)+'%';
 console.log(l,'games',tot.length,'| sep/target mean',av(sep).toFixed(2),'med',med(sep),'5+',sh(sep,x=>x>=5),'<1',sh(sep,x=>x<1),'| cmp',(100*cmp/att).toFixed(1),'| runs/gm',(runs.length/tot.length).toFixed(1),'ypc',av(runs).toFixed(2),'med',med(runs),'20+',sh(runs,x=>x>=20),'40+',sh(runs,x=>x>=40),'| total',av(tot).toFixed(1),'70+',sh(tot,x=>x>=70),'my 45+',sh(mine,x=>x>=45),'| season pass',av(py).toFixed(0),'max',Math.max(...py),'WR1',av(wr).toFixed(0),'max',Math.max(...wr),'rush',av(rb).toFixed(0),'| drives/team',(drv/tot.length/2).toFixed(1))}
