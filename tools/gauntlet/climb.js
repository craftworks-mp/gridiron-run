// one climb = draft 3, 8 steps, a steal after each win, 3 lives. Same 8 teams for a whole week (seed).
const L=require('./lib.js'),{E,rng}=L;const [,,part,N,cfgS]=process.argv;
const C=Object.assign({steps:[53,57,61,65,69,73,77,83],xt:[0,0,0,0,0,0,0,2],fill:58,D:66,pol:'fan',lives:3,def:'share',tw:'',ups:0},JSON.parse(cfgS||'{}'));
const PREF={QB:['QB'],RB:['RB','FLEX2'],WR:['WR1','WR2','FLEX'],TE:['TE','FLEX','FLEX2'],OL:['OL']};
const W={QB:.24,OL:.25,RB:.09,WR1:.09,WR2:.09,TE:.08,FLEX:.09,FLEX2:.07};
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,car={};E.P.forEach(p=>{const k=p.fk+'|'+p.pos+'|'+p.name;(car[k]=car[k]||[]).push(p.ovr)});
const know=c=>c.pos==='OL'?avg(Object.values(E.DATA.teams[c.fk].seasons).map(a=>E.cmp(a[0]))):avg(car[c.fk+'|'+c.pos+'|'+c.name]);
function ladder(wk){const R=rng(wk*7331+9);for(let i=0;i<4;i++)R();const used=new Set();return C.steps.map((t,i)=>{const P=L.TS.map(x=>[Math.abs(L.str(x)-t),x]).filter(x=>x[0]<=(i===7?1.6:1.2)&&!used.has(x[1].fk));const p=P[Math.floor(R()*P.length)][1];used.add(p.fk);return E.opponent(p,'pro',C.xt[i])})}
const reach=Array(9).fill(0),gW=Array(8).fill(0),gN=Array(8).fill(0);let games=0,done=0,took={};
for(let n=0;n<+N;n++){const id=n*2+ +part,R=rng(91+id*1013);for(let k=0;k<4;k++)R();const lad=ladder(id>>1);
 const f=L.fill(R,C.fill),ro=f.ro,locked=new Set();let D={rush:C.D,cov:C.D,rund:C.D};const dv=f.def;
 for(let k=0;k<3;k++){let c=null,g=0;while(!c&&g++<9){const sp=E.spin(R),pool=E.draftPool(R,sp.fk,sp.era).filter(p=>p.pos!=='DEF');let b=-1e9;for(const p of pool){const s=(PREF[p.pos]||[]).find(s=>!locked.has(s));if(!s)continue;const v=C.pol==='rand'?R():W[s]*(know(p)-C.fill);if(v>b){b=v;c=[p,s]}}}ro[c[1]]=c[0];locked.add(c[1])}
 let step=0,lives=C.lives,g=0;while(step<8&&lives>0){const op=lad[step],r=L.play(4000+id*977+g*101,ro,Object.assign({},dv,D),op,{tw:C.tw}).final;g++;games++;gN[step]++;if(!r.won){lives--;continue}gW[step]++;step++;if(step===8)break;
  const cand=[];for(const s in op.roster){const p=op.roster[s];if(p.n===0)continue;const s2=(PREF[p.pos]||[]).slice().sort((a,b)=>ro[a].ovr-ro[b].ovr)[0];cand.push([W[s2]*(p.ovr-ro[s2].ovr),()=>{ro[s2]=p},s2])}
  if(C.def==='share'){const dl=E.DL4(op.ts.fk,op.ts.season)||[];const best=(k,l,sh)=>{const v=Math.max(...l);const up=Math.max(0,(v-D[k])*sh);cand.push([.4*up,()=>{D[k]+=up},'D-'+k])};if(dl.length){best('rush',dl.map(d=>d.rush),.25);best('rund',dl.map(d=>d.run),.25)}best('cov',[E.cmp(op.ts.cov)],.25)}
  cand.sort((a,b)=>b[0]-a[0]);const c=C.pol==='rand'?cand[Math.floor(R()*cand.length)]:cand[0];if(c[0]>0||C.pol==='rand'){c[1]();took[c[2]]=(took[c[2]]||0)+1}for(const k in D)D[k]+=C.ups}
 reach[step]++;}
console.log(JSON.stringify({reach,gW,gN,games,took}));
