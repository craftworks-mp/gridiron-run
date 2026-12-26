// The quarterback's film (12/25): what every play really does against every look, measured from the sim itself, so audibles come from results and not from opinions.
// node tools/film_table.js run <part> <parts> [snaps] > part.json      node tools/film_table.js join part*.json   -> writes film.json
// Value of a snap = yards + 28 x the change in the odds of a first down (an incompletion = 0), a turnover about -50. Situations: 1st and 10, passing down, short yardage, goal line.
const fs=require('fs'),path=require('path');
const ser=(d,t)=>t<=0?1:d<=1?.67:d===2?.85*Math.exp(-.045*t):d===3?.75*Math.exp(-.1*t):0;
const SITS=[{down:1,togo:10,yl:40},{down:3,togo:8,yl:45},{down:3,togo:2,yl:45},{down:2,togo:6,yl:94}];
const LK=[['c1',4],['c2',4],['c3',4],['c4',4],['c1',5],['c0',6]],HIGH={c0:0,c1:1,c3:1,c2:2,c4:2};
if(process.argv[2]==='run'){const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json')),pt=+process.argv[3],np=+process.argv[4],N=+process.argv[5]||60,R=rng(100+pt),out={};
 const f=p=>{const c=E.P.filter(x=>x.pos===p&&x.ovr>=62&&x.ovr<=78);return c[Math.floor(R()*c.length)]};
 E.PLAYS.forEach((p,i)=>{if(i%np!==pt)return;out[p.id]=SITS.map(s0=>LK.map(([cov,n])=>{let v=0;for(let k=0;k<N;k++){const t=E.allTS[Math.floor(R()*E.allTS.length)],off={QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'x',pos:'OL',ovr:70,pb:68,rb:68}};
  const st=Object.assign({q:2,clock:600,lead:0},s0),e=E.resolvePlay(R,off,{rush:68,cov:68,rund:68},st,p.c,{play:p,blitz:n>4,dcl:{cov,rushN:n,hi:HIGH[cov],shi:HIGH[cov],mug:n>4?1:0,dis:null,creep:0}});
  const to=e.result==='int'||(e.fumble&&!e.fumOwn),y=e.yards||0;v+=to?-50:y+28*((y>=st.togo?1:ser(st.down+1,st.togo-y))-ser(st.down+1,st.togo))+(y>=100-st.yl?25:0)}return +(v/N).toFixed(2)}));});
 process.stdout.write(JSON.stringify(out));}
else{const raw={};for(const f of process.argv.slice(3))Object.assign(raw,JSON.parse(fs.readFileSync(f)));const {Engine}=require('../engine.js');const E=Engine(require('../data.json')),PC={};E.PLAYS.forEach(p=>PC[p.id]=p.c);
 // small samples are noisy: a play's number leans on its call type against that look, then on the play itself, then on the two together
 const out={},ids=Object.keys(raw),mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length),kP=.75,kI=+(process.env.KI||.35);
 for(let s=0;s<4;s++){const fam={};for(const c of new Set(ids.map(i=>PC[i])))fam[c]=LK.map((_,l)=>mean(ids.filter(i=>PC[i]===c).map(i=>raw[i][s][l])));
  for(const id of ids){const F=fam[PC[id]],pe=mean(raw[id][s].map((v,l)=>v-F[l]));(out[id]=out[id]||[])[s]=raw[id][s].map((v,l)=>+(F[l]+pe*kP+(v-F[l]-pe)*kI).toFixed(1));}
  console.error(SITS[s].down+'&'+SITS[s].togo,Object.entries(fam).map(([c,v])=>c+' '+v.map(x=>x.toFixed(1)).join('/')).join(' | '));}
 fs.writeFileSync(path.join(__dirname,'..','film.json'),JSON.stringify(out));console.error('plays',ids.length,'bytes',fs.statSync(path.join(__dirname,'..','film.json')).size);}
