// Turnover returns + fumble rules (12/13 Chat 4): INT and fumble returns (yards, TDs, how they ended), scoops, kneels,
// return safeties, Holy Roller and offensive advances, grounding. node tools/return_sim.js [games] [seed]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||300,R=rng(+process.argv[3]||7);
function roster(lo,hi){const f=(pos)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
 const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5);const t=ts[Math.floor(R()*ts.length)];
 return {QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:t.city+' O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}};}
const S={db:0,int:{n:0,yds:0,td:0,ret0:0,how:{}},fum:{n:0,yds:0,td:0,ret0:0,how:{}},kneel:0,saf:0,scoop:0,holy:0,adv:0,own:0,gr:0,ends:{}};let G=0,pts=0;
for(let g=0;g<N;g++){const r=E.playAuto(R,roster(62,78),E.schedule(R,'pro')[g%17],{diff:'pro'});G++;pts+=r.final.me+r.final.them;
 for(const e of r.events){if(e.kind==='driveEnd'){S.ends[e.result]=(S.ends[e.result]||0)+1;continue}
  if(e.kind!=='play'||e.type!=='pass')continue;S.db++;if(e.result==='grounding')S.gr++;if(e.holyRoller)S.holy++;if(e.fumAdv)S.adv++;if(e.fumOwn)S.own++;if(e.scoop)S.scoop++;if(e.kneel)S.kneel++;if(e.retSafety)S.saf++;
  const k=e.result==='int'?'int':e.fumble?'fum':null;if(!k)continue;const b=S[k];b.n++;if(e.retYds!=null){b.yds+=Math.max(0,e.retYds);b.how[e.retHow]=(b.how[e.retHow]||0)+1;if(e.retYds<=0)b.ret0++}if(e.dtd)b.td++;}}
const f=x=>x.toFixed(1);
console.log(`${G} games, ${S.db} dropbacks, ${(pts/G).toFixed(1)} pts/game`);
for(const k of ['int','fum']){const b=S[k];console.log(`${k==='int'?'INT ':'lost fumbles'}: ${b.n} (${f(b.n/G/2)} per team-game) | return yds avg ${f(b.yds/Math.max(1,b.n))} | TDs ${b.td} (${f(b.td/Math.max(1,b.n)*100)}%) | no gain ${b.ret0} | ended by ${JSON.stringify(b.how)}`);}
console.log(`kneels ${S.kneel} | return safeties ${S.saf} | scoops ${S.scoop} | offense recoveries ${S.own} (ran with it ${S.adv}, Holy Roller dead ${S.holy}) | grounding ${S.gr}`);
console.log('drive ends',JSON.stringify(S.ends));
