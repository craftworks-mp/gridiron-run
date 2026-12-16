// 3rd-down / no-gain trace (12/15 Chat 9): why drives stall. Read-only; every snap from the player sim.
// node tools/down_trace.js [games per tier] [seed]   (compare: nflverse 2016-25 REG; NFL refs below are labeled)
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||150,R=rng(+process.argv[3]||9);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const DB=t=>t<=2?'1-2':t<=6?'3-6':t<=10?'7-10':'11+';
const pct=(a,b)=>b?(a/b*100).toFixed(1):'-',avg=(a,b)=>b?(a/b).toFixed(2):'-',inc=(o,k,v=1)=>{o[k]=(o[k]||0)+v};
for(const [tier,lo,hi] of [['weak',55,68],['mid',62,78],['strong',76,95]]){
 const S={snaps:0,ng:0,ngRun:0,ngPass:0,run:0,pass:0,runNG:{},passNG:{},runY:[],incHow:{},third:{},thirdAll:[0,0],fourth:[0,0],downTogo:{},firstDown:{},shortSticks:[0,0]};
 for(let g=0;g<N;g++){const r=E.playAuto(R,roster(lo,hi),E.schedule(R,'pro')[g%17],{diff:'pro'});
  for(const p of r.events){if(p.kind!=='play'||p.spike||p.kneel)continue;
   const y=p.yards||0,isRun=p.type==='run',conv=y>=p.togo||(p.td);S.snaps++;isRun?S.run++:S.pass++;
   if(isRun){S.runY.push(y);}
   if(y<=0&&!(p.td)){S.ng++;
    if(isRun){S.ngRun++;const w=(p.why&&p.why[0]||'').replace(/[0-9.]+/g,'#');inc(S.runNG,y<0?'loss: '+w:'zero: '+w);}
    else{S.ngPass++;const k=p.result==='incomplete'?'inc:'+(p.how||'?'):p.result==='complete'?'complete <=0':p.result;inc(S.passNG,k);if(p.result==='incomplete')inc(S.incHow,p.how||'?');}}
   if(p.down===1)inc(S.firstDown,isRun?'run':'pass');
   inc(S.downTogo,p.down+'&'+DB(p.togo));
   if(p.down===3){const b=DB(p.togo);S.third[b]=S.third[b]||{n:0,c:0,run:0,runC:0,thr:0,thrPast:0,thrPastC:0,thrShortC:0,sack:0,inc:0,scr:0};const T=S.third[b];
    T.n++;if(conv)T.c++;S.thirdAll[0]++;if(conv)S.thirdAll[1]++;
    if(isRun){T.run++;if(conv)T.runC++}
    else if(p.result==='sack')T.sack++;else if(p.result==='scramble'||p.result==='run'){T.scr++}
    else{T.thr++;if(p.result==='incomplete')T.inc++;const past=(p.depth||0)>=p.togo;if(past){T.thrPast++;if(conv)T.thrPastC++}else if(conv)T.thrShortC++;}}
   if(p.down===4){S.fourth[0]++;if(conv)S.fourth[1]++}}}
 S.runY.sort((a,b)=>a-b);const rm=S.runY[S.runY.length>>1],ry=S.runY.reduce((a,b)=>a+b,0)/S.runY.length;
 console.log(`\n== ${tier} rosters (${lo}-${hi}), ${N} Pro games, both teams: ${S.snaps} snaps, run ${pct(S.run,S.snaps)}% (NFL ~42)`);
 console.log(`no-gain ${pct(S.ng,S.snaps)}% (NFL 32): runs ${pct(S.ngRun,S.run)}% of runs (NFL ~18), passes ${pct(S.ngPass,S.pass)}% of dropbacks (NFL ~41)`);
 console.log(`runs: mean ${ry.toFixed(2)} yd (NFL 4.3), median ${rm} (NFL 3), <=0 ${pct(S.runY.filter(v=>v<=0).length,S.runY.length)}%, 1-2 ${pct(S.runY.filter(v=>v>=1&&v<=2).length,S.runY.length)}%, 3-5 ${pct(S.runY.filter(v=>v>=3&&v<=5).length,S.runY.length)}%, 6-9 ${pct(S.runY.filter(v=>v>=6&&v<=9).length,S.runY.length)}%, 10+ ${pct(S.runY.filter(v=>v>=10).length,S.runY.length)}%`);
 console.log('run no-gain causes: '+Object.entries(S.runNG).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>`${k} ${pct(v,S.ngRun)}%`).join(' | '));
 console.log('pass no-gain: '+Object.entries(S.passNG).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${pct(v,S.ngPass)}%`).join(' | '));
 console.log(`3rd down conv ${pct(S.thirdAll[1],S.thirdAll[0])}% (NFL 40), 4th ${pct(S.fourth[1],S.fourth[0])}% of ${S.fourth[0]}`);
 const share=b=>{let n=0,t=0;for(const k in S.downTogo)if(k[0]==='3'){t+=S.downTogo[k];if(k.endsWith(b))n+=S.downTogo[k]}return pct(n,t)};
 for(const b of ['1-2','3-6','7-10','11+']){const T=S.third[b];if(!T)continue;
  console.log(` 3rd & ${b}: ${share(b)}% of 3rds, conv ${pct(T.c,T.n)}% | run ${pct(T.run,T.n)}% (conv ${pct(T.runC,T.run)}%) | throws ${T.thr}: past sticks ${pct(T.thrPast,T.thr)}% (conv ${pct(T.thrPastC,T.thrPast)}%), short-of-sticks conv ${pct(T.thrShortC,T.thr-T.thrPast)}%, inc ${pct(T.inc,T.thr)}% | sacks ${pct(T.sack,T.n)}% scrambles ${pct(T.scr,T.n)}%`);}
}
console.log('\nNFL 2016-25 REG 3rd-down conv by distance (nflverse): 1-2 ~60%, 3-6 ~45%, 7-10 ~30%, 11+ ~17%; share of 3rds ~22/33/28/17%. Labeled ~ = approximate, unverified this session.');
