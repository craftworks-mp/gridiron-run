// Build C balance check: draft with the v2 pool (one card per player, hidden season + tier), then play a season + playoffs.
// Drafters: random (no knowledge), fan (knows each player's average with that team), oracle (sees the hidden card; what v1 allowed).
// node tools/draft_sim.js [runs] [diff]
const {Engine,rng}=require('../engine.js');const D=require('../data.json');const E=Engine(D);
const N=+process.argv[2]||150,diff=process.argv[3]||'pro';
const PREF={QB:['QB'],RB:['RB','FLEX2'],WR:['WR1','WR2','FLEX'],TE:['TE','FLEX','FLEX2'],OL:['OL']};
const career={};E.P.forEach(p=>{const k=p.fk+'|'+p.pos+'|'+p.name;(career[k]=career[k]||[]).push(p.ovr)});
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const know=c=>c.pos==='OL'?avg(Object.values(D.teams[c.fk].seasons).map(a=>E.cmp(a[0]))):avg(career[c.fk+'|'+c.pos+'|'+c.name]);
function draft(R,how){const ro={};let g=0;while(Object.keys(ro).length<8&&g++<60){const sp=E.spin(R);const pool=E.draftPool(R,sp.fk,sp.era);
  const fits=pool.filter(c=>(PREF[c.pos] || []).some(s=>!ro[s]));if(!fits.length)continue;
  const c=how==='random'?fits[Math.floor(R()*fits.length)]:fits.slice().sort((a,b)=>how==='oracle'?b.ovr-a.ovr:know(b)-know(a))[0];
  ro[PREF[c.pos].find(s=>!ro[s])]=c}return ro}
for(const how of ['random','fan','oracle']){const R=rng(11);let W=0,po=0,ti=0,o=0,ws=[];
 for(let n=0;n<N;n++){const ro=draft(R,how);o+=avg(Object.values(ro).map(p=>p.ovr));let w=0;for(const op of E.schedule(R,diff))if(E.playAuto(R,ro,op,{diff}).final.won)w++;
  W+=w;ws.push(w);if(w>=10){po++;let rd=w>=13?1:0,alive=true;for(;rd<4&&alive;rd++)alive=E.playAuto(R,ro,E.playoffOpp(R,diff,rd),{diff}).final.won;if(alive)ti++}}
 ws.sort((a,b)=>a-b);console.log(how.padEnd(6),diff,'avgOVR',(o/N).toFixed(2),'wins',(W/N).toFixed(2),'med',ws[N>>1],'max',ws[N-1],'playoffs%',(po/N*100).toFixed(1),'title%',(ti/N*100).toFixed(1))}
