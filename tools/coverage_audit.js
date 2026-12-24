// Coverage + passing audit (12/23): gaps at the throw and the catch, far-side corners, QB timing, season yards. node tools/coverage_audit.js [seasons] [engineDir]
const dir=(process.argv[3]||__dirname+'/..')+'/';const {Engine,rng}=require(dir+'engine.js');const D=require(dir+'data.json');const E=Engine(D);const N=+process.argv[2]||3,R=rng(5),H=Math.hypot;
const f=(pos,lo,hi)=>{const c=E.P.filter(p=>p.pos===pos&&p.ovr>=lo&&p.ovr<=hi);return c[Math.floor(R()*c.length)]};
function roster(lo,hi){const ts=E.allTS.filter(t=>t.ol>=lo-10&&t.ol<=hi-5),t=ts[Math.floor(R()*ts.length)];return{QB:f('QB',lo,hi),RB:f('RB',lo,hi),WR1:f('WR',lo,hi),WR2:f('WR',lo,hi),TE:f('TE',lo,hi),FLEX:f('WR',lo,hi),OL:{name:'OL',pos:'OL',ovr:t.ol,pb:t.pb,rb:t.rb}}}
const av=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0,q=(a,p)=>a.length?a.slice().sort((x,y)=>x-y)[Math.floor(a.length*p)]:0;
const T=[],far=[];let g=0,py=0,tot=0,att=0,cmp=0,yac=0,sk=0,scr=0,it=0,drv=0,big=0,runs=0,ry=0;const tt=[],tot70=[];
for(let s=0;s<N;s++){const my=roster(62,78);for(const o of E.schedule(R,'pro')){const r=E.playAuto(R,my,o,{diff:'pro',trk:true});g++;tot+=r.final.me+r.final.them;tot70.push(r.final.me+r.final.them);
 for(const e of r.events){if(e.kind==='drive')drv++;if(e.kind!=='play')continue;if(e.type==='run'){runs++;ry+=e.yards;continue}if(e.type!=='pass')continue;if(e.result==='sack'){sk++;continue}if(e.result==='scramble'){scr++;continue}
  att++;if(e.tThrow)tt.push(e.tThrow);if(e.result==='int')it++;if(e.result==='complete'){cmp++;yac+=e.yac;if(e.mine)py+=e.yards;if(e.yards>=40)big++}
  const K=e.trk;if(!K||K.thr==null||!K.land)continue;const F=K.f,n=F.length-1,ix=id=>K.ids.indexOf(id),i0=Math.min(n-1,Math.round(K.thr/K.dt)),i1=Math.min(n-1,Math.round((K.arr||K.end)/K.dt)),r0=ix(e.slot);if(r0<0)continue;
  const near=i=>Math.min(...K.ids.map((id,j)=>/^(LB|CB|S)/.test(id)?H(F[i][j][0]-F[i][r0][0],F[i][j][1]-F[i][r0][1])/100:99));
  T.push({d:e.depth,a:near(i0),b:near(i1),zone:e.shellCov,c:e.result==='complete',yac:e.yac||0});
  for(const id of['CB0','CB1']){const j=ix(id),x0=F[i0][j][0]/100;if((x0<18&&K.land[0]>32)||(x0>35.3&&K.land[0]<21.3)){const m=k=>Math.abs(F[Math.min(i0+k,n-1)][j][0]/100-x0);far.push(m(15))}}}}}
const L=(n,a)=>console.log(n.padEnd(8),'n',String(a.length).padStart(5),'gap at throw',av(a.map(x=>x.a)).toFixed(2),'-> catch',av(a.map(x=>x.b)).toFixed(2),'| cmp',(100*a.filter(x=>x.c).length/a.length).toFixed(1),'yac',av(a.filter(x=>x.c).map(x=>x.yac)).toFixed(1));
console.log('games',g,'| att/g',(att/g).toFixed(0),'cmp',(100*cmp/att).toFixed(1),'yac/c',(yac/cmp).toFixed(1),'int%',(100*it/att).toFixed(1),'sacks/g',(sk/g).toFixed(1),'scr/g',(scr/g).toFixed(1),'throw time',av(tt).toFixed(2),'40+/g',(big/g).toFixed(2),'| season pass',(py/N).toFixed(0),'ypc',(ry/runs).toFixed(2),'| total',(tot/g).toFixed(1),'70+',(100*tot70.filter(x=>x>=70).length/g).toFixed(0)+'%','drives/team',(drv/g/2).toFixed(1));
L('all',T);L('behind',T.filter(x=>x.d<0));L('0-9',T.filter(x=>x.d>=0&&x.d<10));L('10-19',T.filter(x=>x.d>=10&&x.d<20));L('20+',T.filter(x=>x.d>=20));for(const z of['c0','c1','c2','c3','c4'])L(z,T.filter(x=>x.zone===z));
console.log('far corner across in 1.5 s after the throw: median',q(far,.5).toFixed(1),'p90',q(far,.9).toFixed(1),'(real game 3.6 / 6.1)');
