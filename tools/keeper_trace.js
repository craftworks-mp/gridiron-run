// Zone Read, Power Read and RPO decisions by QB (12/24). node tools/keeper_trace.js [snaps]
const {Engine,rng}=require('../engine.js');const DATA=require('../data.json');const E=Engine(DATA);const f=p=>E.P.find(x=>x.pos===p&&x.ovr>=70&&x.ovr<=74);const N=+process.argv[2]||500;
const KR={};DATA.qbrun.forEach(([i,s,k])=>{const p=E.P[i];KR[p.name+'|'+p.season]=k});
const all=E.PLAYS||[];const pct=(a,b)=>(100*a/Math.max(1,b)).toFixed(0);
const ids=['zone_read','power_read','rpo_glance','rpo_stick','rpo_bubble','rpo_now','rpo_slant','rpo_seam'];
for(const [n,s] of [['Lamar Jackson',2019],['Jalen Hurts',2022],['Justin Fields',2022],['Patrick Mahomes',2022],['Jared Goff',2023]]){const q=E.P.find(p=>p.pos==='QB'&&p.name===n&&p.season===s);const out=[];
 for(const grp of [['zone_read'],['power_read'],ids.slice(2)]){const T={give:[0,0],keep:[0,0],pass:[0,0]};let mis=0,c=0,sk=0,it=0,cp=0;for(const id of grp)for(let i=0;i<N/grp.length;i++){const R=rng(1e6+i*7919);for(let z=0;z<9;z++)R();const off={QB:q,RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{pb:66,rb:66,name:'x'}};
   const e=E.resolvePlay(R,off,{rush:68,cov:68,rund:68},{down:1+i%2,togo:8,yl:40,q:2,lead:0,clock:500},id.startsWith('rpo')?'pa':'run_in',{side:{recent:[],book:[id]}});c++;if(e.misread)mis++;const k=e.type==='run'?(e.kept?'keep':'give'):'pass';T[k][0]++;T[k][1]+=e.yards||0;if(e.result==='sack')sk++;if(e.result==='int')it++;if(e.result==='complete')cp++}
  out.push(grp[0].split('_')[grp.length>1?0:1&&0]+(grp.length>1?'':'_read')+' '+Object.entries(T).filter(x=>x[1][0]).map(([k,v])=>`${k} ${pct(v[0],c)}% ${(v[1]/v[0]).toFixed(1)}y`).join(', ')+` misread ${pct(mis,c)}%`+(T.pass[0]?` cmp ${pct(cp,T.pass[0])}% sack ${sk} int ${it}`:''))}
 console.log(`${n} ${s} (designed runs ${KR[n+'|'+s]}/1000, iq ${q.iq}): ${out.join(' | ')}`)}
