// Called quarterback runs, sneaks and rollouts per QB against his real rates (h47). node tools/qb_calls.js [games per QB] [seed] [only: last name]
// real = data.json qbrun (tools/build_qbrun.py). runs = Draw / Power / Sweep plus zone-read and RPO keeps, per 1000 dropbacks.
const dir=__dirname+'/../';const {Engine,rng}=require(dir+'engine.js');const D=require(dir+'data.json');const E=Engine(D);
const Q={};D.qbrun.forEach(([i,...v])=>{const p=E.P[i];Q[p.name+'|'+p.season]=v});
// AUTO=1 plays a book picked for the team instead of a fixed one without options
const N=+process.argv[2]||40,sd=+process.argv[3]||9,only=process.argv[4];
const LIST=[['Lamar Jackson',2019],['Jalen Hurts',2022],['Josh Allen',2022],['Cam Newton',2015],['Patrick Mahomes',2022],['Tom Brady',2007],['Matthew Stafford',2025],['Kyler Murray',2022]].filter(x=>!only||x[0].includes(only));
const T=E.allTS.filter(t=>t.season<=2025),near=(R,pos,o)=>{const L=E.P.filter(p=>p.pos===pos&&Math.abs(p.ovr-o)<=1);return L[Math.floor(R()*L.length)]};
const Y={},add=(k,e)=>{const y=Y[k]=Y[k]||{n:0,y:0,s:0,b:0,f:0,td:0,cv:0};y.n++;y.y+=e.yards||0;if((e.yards||0)<=0)y.s++;if((e.yards||0)>=10)y.b++;if(e.fumble)y.f++;if((e.yards||0)>=e.togo)y.cv++};
for(const[n,s]of LIST){const qb=E.P.find(p=>p.name===n&&p.season===s);if(!qb){console.log('no such QB',n,s);continue}const R=rng(sd);let db=0,ru=0,kp=0,ro=0,sn=0,ch=0,ry=0;
 for(let g=0;g<N;g++){const ro0={QB:qb,RB:near(R,'RB',79),WR1:near(R,'WR',79),WR2:near(R,'WR',79),TE:near(R,'TE',79),FLEX:near(R,'WR',79),FLEX2:near(R,'RB',79)};const L=T.filter(t=>Math.abs(E.cmp(t.ol)-79)<=2),t=L[Math.floor(R()*L.length)];ro0.OL={name:t.city+' O-Line',pos:'OL',season:t.season,fk:t.fk,ovr:E.cmp(t.ol),pb:E.cmp(t.pb),rb:E.cmp(t.rb),five:E.OL5(t.fk,t.season)};
  const r=E.playAuto(rng(sd*1000+g),ro0,E.opponent(T[Math.floor(R()*T.length)],'pro'),{diff:'pro',myDef:{rush:75,cov:75,rund:75},book:process.env.AUTO?null:['slant_flat','stick','mesh','four_verts','dagger','pa_dig','iz','power','oz','toss']});
  for(const e of r.events){if(e.kind!=='play'||!e.mine||e.trick||e.kneel||e.spike)continue;if((e.togo<=1&&e.down>=3)||e.yl>=99)ch++;if(e.type==='pass')db++;if(['pa_flood','boot_drag','naked','boot_screen','keeper'].includes(e.play))ro++;if(e.kept){ry+=e.yards||0;if(e.qbr==='sneak')sn++;else{ru++;if(!e.qbr)kp++}add(e.qbr||'keep',e)}}}
 const q=Q[n+'|'+s];console.log(`${n} ${s}`.padEnd(22),`db/g ${(db/N).toFixed(0)} | runs ${(1000*ru/db).toFixed(0)} real ${q[2]} (${(ru/N).toFixed(1)}/g, ${kp} keeps) | rollouts ${(1000*ro/db).toFixed(0)} real ${q[4]} | sneaks ${sn} of ${ch} = ${ch?(100*sn/ch).toFixed(0):0}% real ${(q[3]/10).toFixed(0)}% | QB rush yds/g ${(ry/N).toFixed(0)}`)}
for(const k in Y){const y=Y[k];console.log(k.padEnd(7),'n',y.n,'avg',(y.y/y.n).toFixed(1),'stuffed',(100*y.s/y.n).toFixed(0)+'%','10+',(100*y.b/y.n).toFixed(0)+'%','fumbles',y.f,'got the yards to go',(100*y.cv/y.n).toFixed(0)+'%')}
