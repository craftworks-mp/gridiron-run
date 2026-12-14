// Drive-by-drive scoring trace (12/14 Chat 5): game totals, drives, plays, start spot, points per drive, results, by roster tier.
// node tools/drive_trace.js [games per tier] [seed]   (compare: nflverse 2016-25 REG, see README Chat 5 line)
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||200,R=rng(+process.argv[3]||5);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const SB=y=>y<15?'own<15':y<25?'own15-24':y<35?'own25-34':y<50?'own35-49':'opp half';
for(const [tier,lo,hi] of [['weak',55,68],['mid',62,78],['strong',76,95]]){
 const tot=[],S={drives:0,plays:0,start:0,pts:0,res:{},sb:{},me:{d:0,p:0},them:{d:0,p:0},defTD:0,ret:0};let games=0;
 for(let g=0;g<N;g++){const r=E.playAuto(R,roster(lo,hi),E.schedule(R,'pro')[g%17],{diff:'pro'});games++;tot.push(r.final.me+r.final.them);
  let cur=null,prev={me:0,them:0};
  for(const e of r.events){if(e.kind==='drive'){cur={mine:e.mine,yl:e.yl};continue}
   if(e.kind!=='driveEnd'||!cur)continue;const own=e.mine?'me':'them',opp=e.mine?'them':'me';
   const pts=e.g[own]-prev[own],dpts=e.g[opp]-prev[opp];prev={me:e.g.me,them:e.g.them};
   if(e.result==='end'||e.result==='half'){cur=null;continue}
   S.drives++;S.plays+=e.plays;S.start+=cur.yl;S.pts+=pts;S.res[e.result]=(S.res[e.result]||0)+1;if(dpts>=6)S.defTD++;
   const b=SB(cur.yl);S.sb[b]=S.sb[b]||[0,0];S.sb[b][0]++;S.sb[b][1]+=pts;S[own].d++;S[own].p+=pts;cur=null;}}
 tot.sort((a,b)=>a-b);const m=tot.reduce((a,b)=>a+b,0)/tot.length,sd=Math.sqrt(tot.reduce((a,b)=>a+(b-m)**2,0)/tot.length),pc=x=>(tot.filter(x).length/tot.length*100).toFixed(1);
 console.log(`\n${tier} rosters (${lo}-${hi}), ${games} Pro games: total mean ${m.toFixed(1)} sd ${sd.toFixed(1)}, 60+ ${pc(t=>t>=60)}%, 70+ ${pc(t=>t>=70)}%, <=30 ${pc(t=>t<=30)}%`);
 console.log(`drives per team-game ${(S.drives/games/2).toFixed(2)}, plays/drive ${(S.plays/S.drives).toFixed(2)}, start own ${(S.start/S.drives).toFixed(1)}, pts/drive ${(S.pts/S.drives).toFixed(2)} (you ${(S.me.p/S.me.d).toFixed(2)}, opp ${(S.them.p/S.them.d).toFixed(2)}), def/return TDs per game ${(S.defTD/games).toFixed(2)}`);
 console.log('results %: '+Object.entries(S.res).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${(v/S.drives*100).toFixed(1)}`).join(', '));
 console.log('by start: '+['own<15','own15-24','own25-34','own35-49','opp half'].map(k=>S.sb[k]?`${k} ${(S.sb[k][0]/S.drives*100).toFixed(0)}% ${(S.sb[k][1]/S.sb[k][0]).toFixed(2)}ppd`:'').join(' | '));}
