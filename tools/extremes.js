// How wild can a game get? Records and tails for one roster over many seasons (12/23, Nick's 76-77 game: 829 pass yds, 453 to one receiver).
// node tools/extremes.js [seasons] [engineDir]
const dir=(process.argv[3]||__dirname+'/..')+'/';const {Engine,rng}=require(dir+'engine.js');const D=require(dir+'data.json');const E=Engine(D);const N=+process.argv[2]||10,R=rng(17);
const P=(n,s,pos)=>E.P.find(p=>p.name===n&&p.season===s&&p.pos===pos),t=E.allTS.find(t=>t.fk==='BUF'&&t.s===2011)||E.allTS.find(t=>t.fk==='BUF'&&t.season===2011);
const my={QB:P('Jared Goff',2023,'QB'),RB:P("Le'Veon Bell",2019,'RB'),WR1:P('Courtland Sutton',2025,'WR'),WR2:P('Bobby Engram',2007,'WR'),TE:P('Heath Miller',2005,'TE'),FLEX:P('Davante Adams',2015,'WR'),OL:{name:'BUF O-Line',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb,fk:'BUF',season:2011}};
const miss=Object.keys(my).filter(k=>!my[k]);if(miss.length)console.log('missing',miss);
const tot=[],pass=[],rec=[],mine=[],rush=[],long=[];let g=0;
for(let s=0;s<N;s++)for(const o of E.schedule(R,'pro')){const r=E.playAuto(R,my,o,{diff:'pro'});g++;tot.push(r.final.me+r.final.them);mine.push(r.final.me,r.final.them);for(const side of[true,false]){let p=0,ru=0;const c={};for(const e of r.events){if(e.kind!=='play'||e.mine!==side)continue;if(e.type==='pass'&&e.result==='complete'){p+=e.yards;c[e.slot]=(c[e.slot]||0)+e.yards;long.push(e.yards)}else if(e.type==='run')ru+=e.yards}pass.push(p);rush.push(ru);rec.push(Math.max(0,...Object.values(c)))}}
const q=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))],sh=(a,x)=>(100*a.filter(v=>v>=x).length/a.length).toFixed(1)+'%';
console.log('games',g);const L=(n,a,xs)=>console.log(n.padEnd(22),'median',q(a,.5),'| 1 in 20',q(a,.95),'| 1 in 100',q(a,.99),'| max',Math.max(...a),'|',xs.map(x=>x+'+ '+sh(a,x)).join(', '));
L('combined points',tot,[60,80,100]);L('team points',mine,[40,50,60]);L('team pass yds',pass,[400,500,600]);L('top receiver yds',rec,[150,200,300]);L('team rush yds',rush,[150,200]);console.log('completions of 50+ yds per game',(long.filter(y=>y>=50).length/g).toFixed(2));
