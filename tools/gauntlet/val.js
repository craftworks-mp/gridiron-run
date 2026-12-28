const L=require('./lib.js'),{E,rng}=L;const [,,part,N]=process.argv;const S={};
const mid=L.TS.filter(t=>L.str(t)>=64&&L.str(t)<=71);const SLOTS=['base','QB','RB','WR1','TE','FLEX','FLEX2','OL','DEF'];
const mine=SLOTS.filter((_,i)=>i%2==part);
for(const s of mine){let w=0,m=0,m2=0;for(let n=0;n<+N;n++){const R=rng(1000+n*31);for(let k=0;k<5;k++)R();const f=L.fill(R,55),opp=E.opponent(mid[Math.floor(R()*mid.length)],'pro');const R2=rng(77+n*13+s.length);R2();R2();
 if(s==='OL')f.ro.OL=L.olN(R2,85);else if(s==='DEF')f.def=L.defN(R2,85);else if(s!=='base')f.ro[s]=Object.assign({},L.near(R2,s.startsWith('WR')||s==='FLEX'?'WR':s==='FLEX2'?'RB':s,86));
 const r=L.play(5000+n*7919,f.ro,f.def,opp).final,d=r.me-r.them;w+=r.won;m+=d;m2+=d*d}
 console.log(s,'win%',(w/N*100).toFixed(1),'margin',(m/N).toFixed(1),'se',(Math.sqrt(m2/N-(m/N)**2)/Math.sqrt(N)).toFixed(1))}
