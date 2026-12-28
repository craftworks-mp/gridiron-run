// What throws behind the line really do, by how open the QB thought the man was: called screens against everything else (SC.b* in sim.js come from this).
// node tools/screen_fit.js [games] [seed]
const {Engine,rng}=require('../engine.js'),E=Engine(require('../data.json')),R=rng(+process.argv[3]||7),N=+process.argv[2]||80;
const f=p=>{const c=E.P.filter(x=>x.pos===p&&x.ovr>=62&&x.ovr<=78);return c[Math.floor(R()*c.length)]},T={},OL=E.allTS.filter(t=>t.ol>=52&&t.ol<=73);
const add=(e,scr)=>{if(e.pv==null||e.hitThrow||e.depth>=3)return;const k=(scr?'screen ':'other  ')+(e.depth<-3?'under -3':e.depth<0?'-3 to -1':'0 to 2  '),q=Math.max(-2,Math.min(9,Math.floor(e.pv))),o=((T[k]=T[k]||{})[q]=T[k][q]||[0,0,0,0]);o[0]++;if(e.result==='complete'){o[1]++;o[3]+=e.yards-e.depth}if(e.result==='int')o[2]++};
for(let g=0;g<N;g++){const t=OL[Math.floor(R()*OL.length)],my={QB:f('QB'),RB:f('RB'),WR1:f('WR'),WR2:f('WR'),TE:f('TE'),FLEX:f('WR'),OL:{name:'x',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}},s=E.schedule(R,'pro');
 for(const e of E.playAuto(R,my,s[g%s.length],{diff:'pro'}).events)if(e.kind==='play'&&e.type==='pass'&&!e.trick)add(e,/screen|bubble|tunnel|jailbreak/.test(e.play)&&!/^rpo/.test(e.play))}
for(const k of Object.keys(T).sort())console.log(k,Object.keys(T[k]).map(Number).sort((a,b)=>a-b).map(q=>{const o=T[k][q];return`${q}: n${o[0]} c${(100*o[1]/o[0]).toFixed(0)} i${(100*o[2]/o[0]).toFixed(1)} y${(o[3]/Math.max(1,o[1])).toFixed(1)}`}).join(' | '));
