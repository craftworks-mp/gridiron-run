// Real sim plays with their tracks for run_frames.py. node tools/run_frames.js [seed] [count] [play] [give|keep|pass|scramble] [QB name] [season]
const {Engine,rng}=require('../engine.js');const E=Engine(require('../data.json'));const f=p=>E.P.find(x=>x.pos===p&&x.ovr>=70&&x.ovr<=74);
const [,,sd,ct,play,want,qn,qs]=process.argv,R=rng(+sd||5),n=+ct||5,out=[],qb=qn?E.P.find(p=>p.pos==='QB'&&p.name===qn&&(!qs||p.season===+qs)):f('QB');
const off={QB:qb,RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{pb:66,rb:66,name:'x'}},pass=play&&/rpo|pa_|boot|naked|^keeper/.test(play);
for(let i=0;out.length<n&&i<4000;i++){const e=E.resolvePlay(R,off,{rush:68,cov:68,rund:68},{down:1+i%2,togo:8,yl:40,q:2,lead:0,clock:500},pass?'pa':play==='any'?'short':i%2?'run_in':'run_out',{trk:true,side:play&&play!=='any'?{recent:[],book:[play]}:null});
 if(play&&play!=='any'&&e.play!==play)continue;const k=e.result==='scramble'?'scramble':e.type==='run'?(e.kept?'keep':'give'):'pass';if(want&&k!==want)continue;out.push(e)}
console.log(JSON.stringify(out));
