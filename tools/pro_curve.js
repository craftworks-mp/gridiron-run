// Wins by part of the season on the live schedule (h47). node tools/pro_curve.js [seasons] [diff] [start readiness 0-100] [seed]
// 79 OVR offense, team defense 75, no other upgrades; readiness climbs as in a run. Opponents are built the way index.html oppOf() builds them.
const dir=__dirname+'/../';const {Engine,rng}=require(dir+'engine.js');const E=Engine(require(dir+'data.json'));
const N=+process.argv[2]||30,diff=process.argv[3]||'pro',r0=+process.argv[4]||0,R=rng(+process.argv[5]||21),O=79,DEF=75;
const T=E.allTS.filter(t=>t.season<=2025&&Math.abs(E.cmp(t.ol)-O)<=1.5),K=['ovr','acc','arm','iq','mob','burst','power','hands','route','speed','yac','pb','rb'],near=pos=>{const L=E.P.filter(p=>p.pos===pos&&Math.abs(p.ovr-O)<=1&&p.season<=2025);return L[Math.floor(R()*L.length)]};
const W=Array(17).fill(0),M=Array(17).fill(0),tot=[];let e8=0,champ=0,poN=0,pts=0;
for(let n=0;n<N;n++){const t=T[Math.floor(R()*T.length)],my={QB:near('QB'),RB:near('RB'),WR1:near('WR'),WR2:near('WR'),TE:near('TE'),FLEX:near('WR'),FLEX2:near('RB'),OL:{name:'OL',pos:'OL',season:t.season,fk:t.fk,ovr:E.cmp(t.ol),pb:E.cmp(t.pb),rb:E.cmp(t.rb),five:E.OL5(t.fk,t.season)}};
 let rd=r0,w=0,s8=0;const go=o=>{const pen=E.readyPen(rd),ro={};for(const s in my){ro[s]=Object.assign({},my[s]);K.forEach(k=>{if(typeof ro[s][k]==='number')ro[s][k]=Math.max(30,ro[s][k]-pen.off)})}const d=DEF-pen.def;return E.playAuto(R,ro,o,{diff,myDef:{rush:d,cov:d,rund:d}}).final};
 E.schedule(R,diff).forEach((o,g)=>{const f=go(E.opponent(o.ts,diff));if(f.won){w++;W[g]++;if(g<8)s8++}M[g]+=f.me-f.them;pts+=f.me+f.them;rd=Math.min(100,rd+6+(f.won?2:0))});tot.push(w);if(s8===8)e8++;
 if(w>=10){poN++;let k=w>=13?1:0,a=true;for(;k<4&&a;k++)a=go(E.opponent(E.playoffOpp(R,diff,k).ts,diff,E.RAMP_PO)).won;if(a)champ++}}
const S=[[0,5],[5,9],[9,13],[13,17]],pc=(a,b)=>Math.round(100*W.slice(a,b).reduce((x,y)=>x+y)/N/(b-a)),mg=(a,b)=>(M.slice(a,b).reduce((x,y)=>x+y)/N/(b-a)).toFixed(1);
console.log(diff,'ready',r0,'seasons',N,'wins',(tot.reduce((a,b)=>a+b)/N).toFixed(1),'| weeks 1-5 / 6-9 / 10-13 / 14-17:',S.map(x=>pc(...x)+'%').join(' / '),'by',S.map(x=>mg(...x)).join(' / '),'| 8-0',e8,'| playoffs',poN,'titles',champ,'| points a game',(pts/N/17).toFixed(1));
