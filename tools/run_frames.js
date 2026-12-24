// Dumps a few run plays' tracks as JSON for tools/run_frames.py. node tools/run_frames.js [seed] [count] [play]
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));const R=rng(+process.argv[2]||5);
const f=pos=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=62&&p.ovr<=78);return c[Math.floor(R()*c.length)]};
const ts=E.allTS[300],off={QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'OL',pos:'OL',ovr:66,pb:66,rb:66,fk:ts.fk,season:ts.season}},out=[];
while(out.length<(+process.argv[3]||6)){const e=E.resolvePlay(R,off,{rush:66,cov:66,rund:66},{down:1,togo:10,yl:30,q:2,lead:0,clock:800},R()<.6?'run_in':'run_out',{front:E.DL4(ts.fk,ts.season),db:E.DB6(ts.fk,ts.season),trk:true});if(process.argv[4]&&e.play!==process.argv[4])continue;out.push(e)}
console.log(JSON.stringify(out));
