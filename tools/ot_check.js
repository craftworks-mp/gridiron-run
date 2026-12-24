// Overtime rule check (12/23): plays games until enough reach overtime and verifies each one against the NFL rule. node tools/ot_check.js [OT games per mode]
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));const R=rng(3),N=+process.argv[2]||40;
const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=66&&p.ovr<=80);return c[Math.floor(R()*c.length)]};
let bad=0;for(const po of[false,true]){const T={games:0,ot:0,ties:0,tdAnswered:0,sudden:0,defWin:0,oneDrive:0,periods:{}};
 while(T.ot<N&&T.games<N*40){const t0=E.allTS[Math.floor(R()*E.allTS.length)],my={QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:t0.ol,pb:t0.pb,rb:t0.rb}};
  for(const o of E.schedule(R,'pro')){const r=E.playAuto(R,my,o,{diff:'pro',po});T.games++;const i=r.events.findIndex(e=>e.kind==='quarter'&&e.q===5);if(i<0)continue;T.ot++;
   const ev=r.events.slice(i+1),dr=ev.filter(e=>e.kind==='driveEnd');let q=5;ev.forEach(e=>{if(e.g&&e.g.q>q)q=e.g.q});T.periods[q-4]=(T.periods[q-4]||0)+1;
   const base=r.events.slice(0,i+1).reverse().find(e=>e.g).g;let P={me:0,them:0},over=0;dr.forEach((d,k)=>{if(over){bad++;console.log('played on after it was won')}P[d.mine?'me':'them']++;const a=d.g.me,b=d.g.them;if(a!==b&&P[a>b?'them':'me']>0)over=1});
   if(!over&&!r.final.tie){if(po){bad++;console.log('playoff game ended early',dr.map(d=>d.result),r.final)}else T.oneDrive++}
   if(po&&r.final.tie){bad++;console.log('playoff tie')}if(r.final.tie)T.ties++;
   if(dr[0]&&dr[0].result==='TD'&&dr.length>1)T.tdAnswered++;if(dr.length===1&&over)T.defWin++;if(dr.length>2&&over)T.sudden++}}
 console.log(po?'PLAYOFFS':'REGULAR',JSON.stringify(T))}
console.log(bad?bad+' PROBLEMS':'all overtime games follow the rule');process.exit(bad?1:0);
