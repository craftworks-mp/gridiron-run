// How often named QBs run in the sim, why and for how many yards (12/24). node tools/qb_run_trace.js [snaps]
// Prints scrambles, sacks, throw time and how each run started; the bracket is his real rate per dropback (regressed, data.json qbrun).
const {Engine,rng}=require('../engine.js');const DATA=require('../data.json');const E=Engine(DATA);const f=p=>E.P.find(x=>x.pos===p&&x.ovr>=70&&x.ovr<=74);
const qs=E.P.filter(p=>p.pos==='QB'),Q={};DATA.qbrun.forEach(([i,s,k])=>{const p=E.P[i];Q[p.name+'|'+p.season]=[s,k]});const N0=+process.argv[2]||1200;
const run=(qb,call,N=N0)=>{const R=rng(4),off={QB:qb,RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{pb:66,rb:66,name:'x'}};let n=0,s=0,y=0,k=0,why={},t=0,nt=0,aw=0,oob=0,yd=0,at=0,cm=0,it=0,pr=0;
 for(let i=0;i<N;i++){const d=1+i%3,e=E.resolvePlay(R,off,{rush:68,cov:68,rund:68},{down:d,togo:d===1?10:7,yl:40,q:2,lead:0,clock:500},call||(i%5===0?'deep':i%5===1?'pa':'short'),{});if(e.type!=='pass')continue;n++;yd+=e.yards;if(e.pressured)pr++;
  if(e.result==='scramble'){s++;y+=e.yards;if(e.oobS)oob++;const w=e.boot?'boot':e.escape?'escape':e.roll?'rolled out':e.covScr?'covered':e.left?'left pocket':'other';why[w]=(why[w]||0)+1}else if(e.result==='sack')k++;else{at++;if(e.result==='complete')cm++;if(e.result==='int')it++}if(e.how==='throwaway')aw++;if(e.tThrow){t+=e.tThrow;nt++}}
 const p=(a,b)=>(100*a/Math.max(1,b)).toFixed(1);return `scr ${p(s,n)}% ${(y/Math.max(1,s)).toFixed(1)}y oob ${p(oob,s)}% | sack ${p(k,n)}% away ${p(aw,n)}% press ${p(pr,n)}% | cmp ${p(cm,at)} int ${p(it,at)} ypp ${(yd/n).toFixed(2)} throw ${(t/nt).toFixed(2)}s ${JSON.stringify(why)}`};
if(require.main===module){for(const [n,s] of [['Lamar Jackson',2019],['Josh Allen',2022],['Jalen Hurts',2022],['Justin Fields',2022],['Patrick Mahomes',2022],['Mike Vick',2006],['Jared Goff',2023],['Tom Brady',2012]]){const q=qs.find(p=>p.name===n&&p.season===s);if(!q){console.log(n,s,'not found');continue}console.log(n,s,'mob',q.mob,'iq',q.iq,'real',(Q[n+'|'+s]||[0])[0]/10+'%',run(q))}
const L=qs.find(p=>p.name==='Lamar Jackson'&&p.season===2019);for(const c of ['short','deep','pa'])console.log('Lamar on',c,run(L,c));}
module.exports={run};
