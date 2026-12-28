const L=require('./lib.js'),{E,rng}=L;const [,,part,N,list]=process.argv;const TW=list?list.split(','):['','nodeep','downs3','long9','ice','wind','blitz','ground','nofg','two','gassed','spot7','short','take3'];
const mk=(R,air)=>{const f=L.fill(R,60),hi=80,lo=62;for(const s of L.SL){const good=air?['QB','WR1','WR2','TE','FLEX'].includes(s):['RB','FLEX2','OL'].includes(s);const o=good?(air?hi:hi+4):lo;const nm=s==='OL'?L.olN(R,o):L.near(R,s.startsWith('WR')||s==='FLEX'?'WR':s==='FLEX2'?'RB':s,o);f.ro[s]=nm}f.def=Object.assign({},f.def,{rush:70,cov:70,rund:70});return f};
const mid=L.TS.filter(t=>L.str(t)>=59&&L.str(t)<=69);const out={};
for(const tw of TW){const o=out[tw||'none']={};for(const air of [1,0]){let w=0,m=0,p=0,q=0,big=0,plays=0;for(let n=0;n<+N;n++){const id=n*2+ +part,R=rng(300+id*37);for(let k=0;k<5;k++)R();const f=mk(R,air),op=E.opponent(mid[Math.floor(R()*mid.length)],'pro');const r=L.play(9000+id*7919,f.ro,f.def,op,{tw}),F=r.final;w+=F.won;m+=F.me-F.them;p+=F.me;q+=F.them;for(const e of r.events)if(e.kind==='play'){plays++;if(e.td&&e.yards>=40)big++}}
 o[air?'air':'gnd']=[w,m,p,q,big,plays]}}
console.log(JSON.stringify({N:+N,out}));
