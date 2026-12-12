// Clock check (Update 1): plays per team, timeouts, spikes, kneels, 2-min warnings, out of bounds, 2-/4-minute offense.
// node tools/clock_sim.js [games=400] [seed=7] [pace]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||400,R=rng(+process.argv[3]||7);if(process.argv[4])E.setPace(+process.argv[4]);
function roster(lo,hi){const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb,fk:t.fk,season:t.season}};}
const c={plays:0,me:0,them:0,pts:0,to:0,toMe:0,toLate:0,spike:0,spikeLate:0,kneel:0,tmw:0,oob:0,comp:0,oobC:0,hz:0,hzPass:0,fm:0,fmRun:0,ends:{}};let won=0;
for(let i=0;i<N;i++){const my=roster(70,88),sch=E.schedule(R,'pro'),o=sch[i%sch.length];const r=E.playAuto(R,my,o,{diff:'pro'});
 c.pts+=r.final.me+r.final.them;if(r.final.won)won++;
 for(const e of r.events){
  if(e.kind==='timeout'){c.to++;if(e.g.clock<=120)c.toLate++}
  if(e.kind==='twoMin'||e.twoMin)c.tmw++;
  if(e.kind!=='play')continue;c.plays++;e.mine?c.me++:c.them++;
  if(e.spike){c.spike++;if(e.g.clock<=120||e.g.q===2&&e.g.clock<=130)c.spikeLate++}
  if(e.kneel)c.kneel++;if(e.oob)c.oob++;if(e.result==='complete'){c.comp++;if(e.oob)c.oobC++}
  if(e.hurry&&!e.spike){c.hz++;if(e.type==='pass')c.hzPass++}
  if(e.fourMin&&!e.kneel){c.fm++;if(e.type==='run')c.fmRun++}}}
const f=x=>(x/N).toFixed(2);
console.log(`games ${N} · plays/team ${(c.plays/N/2).toFixed(1)} (me ${f(c.me)}, them ${f(c.them)}) · pts/game ${f(c.pts)} · win% ${(won/N*100).toFixed(1)}`);
console.log(`timeouts/game ${f(c.to)} (${(c.toLate/Math.max(1,c.to)*100).toFixed(0)}% in last 2:00) · spikes/game ${f(c.spike)} · kneels/game ${f(c.kneel)} · 2-min warnings/game ${f(c.tmw)}`);
console.log(`out of bounds: ${(c.oobC/Math.max(1,c.comp)*100).toFixed(1)}% of catches · hurry snaps/game ${f(c.hz)} (${(c.hzPass/Math.max(1,c.hz)*100).toFixed(0)}% pass) · 4-min snaps/game ${f(c.fm)} (${(c.fmRun/Math.max(1,c.fm)*100).toFixed(0)}% run)`);
