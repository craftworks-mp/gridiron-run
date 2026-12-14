// INT return trace (12/14 Chat 5): pick-six and return yards by throw depth, men in front, tackle tries, sample deep TD paths. node tools/ret_trace.js . [games] [seed] [samples] [pathIdx]
globalThis.RT=1;const P=require('path').resolve(process.argv[2]||'.');const {Engine,rng}=require(P+'/engine.js');const D=require(P+'/data.json');const E=Engine(D);

const N=+process.argv[3]||400,R=rng(+process.argv[4]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const ints=[];
for(let g=0;g<N;g++){const r=E.playAuto(R,roster(62,78),E.schedule(R,'pro')[g%17],{diff:'pro'});
 for(const e of r.events)if(e.kind==='play'&&e.type==='pass'&&e.result==='int'&&e.rt)ints.push(e);}
const B=d=>d<5?'<5':d<10?'5-9':d<20?'10-19':'20+';const agg={};
for(const e of ints){const k=B(e.depth);const a=agg[k]=agg[k]||{n:0,td:0,yds:0,front:0,frontNear:0,tries:0,miss:0,blk:0,sp:0,see:0};a.n++;if(e.dtd)a.td++;a.yds+=e.retYds||0;
 const fr=e.rt.fr.filter(q=>q.dy<0);a.front+=fr.length;a.frontNear+=fr.filter(q=>q.d<10).length;a.tries+=e.rt.tries.length;a.blk+=e.rt.blk;a.sp+=e.rt.sp;
 a.see+=e.rt.fr.reduce((s,q)=>s+q.see,0)/e.rt.fr.length;}
console.log(ints.length+' INTs');
for(const k of ['<5','5-9','10-19','20+']){const a=agg[k];if(!a)continue;const f=x=>(x/a.n).toFixed(2);
 console.log(`${k.padEnd(5)} n${a.n} TD ${(a.td/a.n*100).toFixed(1)}% ret ${f(a.yds)} | O men toward his goal ${f(a.front)} (within 10 ${f(a.frontNear)}) | tackle tries ${f(a.tries)} blocks ${f(a.blk)} | his speed at pick ${f(a.sp)} | avg O see delay ${f(a.see)}`);}
// sample deep pick-sixes
const deep=ints.filter(e=>e.depth>=20&&e.dtd).slice(0,+process.argv[5]||3);
for(const e of deep){console.log('\nDEEP TD depth',e.depth,'ret',e.retYds,'by',e.rt.pos,'sp',e.rt.sp,'vy',e.rt.vy,'blk',e.rt.blk);
 console.log(' O at pick:',e.rt.fr.map(q=>`${q.id} dy${q.dy} d${q.d} see+${q.see} tt${q.tt}`).join(' | '));console.log(' tries:',JSON.stringify(e.rt.tries));}
if(process.argv[6]){const e=deep[+process.argv[6]];console.log('\nPATH of deep TD #'+process.argv[6]+' (t, x, y, speed | nearest O: id x y dist tried down speed)');for(const p of e.rt.path)console.log(p[0],p[1],p[2],p[3],'|',p[4].map(n=>n.join(' ')).join(' ; '));}
