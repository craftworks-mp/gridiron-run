// The phone test: real plays from the sim, 22 men in 3D, a frame rate counter. Nothing here is loaded by the game.
import * as T from './three.module.min.js';
import{Library,Man,B,curve}from'./moves.js';
import{GEO,loadBodies,Body,ballMesh,frozen,kitMaterial}from'./players.js';
import{Duet,SideHit,Trip,Behind,Through,Tackle,FK,TICK}from'./fall.js';
import{buildField,envScene,blobTex,X,Z,KX}from'./field.js';
const $=s=>document.querySelector(s),cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)},hyp=Math.hypot,PI=Math.PI;
const S0=1.4,HOLD=1.4,TAIL=1.3;
// the plays, each recorded from the sim by tools/record_play.py
const PLAYS=[['hitch','play.json'],['lead','play-lead.json'],['deep','play-deep.json'],['tight','play-tight.json'],['contested','play-contested.json'],['breakup','play-breakup.json'],['beaten','play-beaten.json']];
const get=async f=>{const r=await fetch(f);if(!r.ok)throw Error(f+' '+r.status);return r.json()};
const say=t=>$('#msg').textContent=t;

async function boot(){
  say('Loading the plays…');const DATA={};await Promise.all(PLAYS.map(async([k,f])=>DATA[k]=await get(f)));let play=DATA.hitch;say('Loading the players…');loadBodies((await get('player.json'))[0]);say('Loading the movement…');const lib=new Library((await get('moves.json'))[0]);
  try{await Promise.all(['800 100px','italic 800 100px','700 40px','italic 700 40px'].map(f=>document.fonts.load(f+' "Barlow Condensed"','HOUSTON 0123456789')))}catch(e){}
  say('Building the stadium…');await new Promise(r=>setTimeout(r,30));
  const cvs=$('#c'),R=new T.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'});R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=.92;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
  const sc=new T.Scene();sc.background=new T.Color('#04070f');sc.fog=new T.Fog('#0b1428',70,260);const pm=new T.PMREMGenerator(R);sc.environment=pm.fromScene(envScene(),.02).texture;sc.environmentIntensity=.62;
  const cam=new T.PerspectiveCamera(40,1,.3,600);
  sc.add(new T.HemisphereLight('#cfdcff','#2c3d22',.6));const key=new T.DirectionalLight('#fff8ec',2.7);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-24,right:24,top:26,bottom:-26,near:1,far:120});key.shadow.bias=-.0006;key.shadow.normalBias=.03;key.shadow.radius=2.5;key.shadow.intensity=.62;sc.add(key,key.target);
  const rim=new T.DirectionalLight('#dbe7ff',1.35);sc.add(rim,rim.target);
  buildField(sc,{ez:'#7d1a2a',name:'HOUSTON',los:play.los,togo:play.togo});

  // ---- the men ---------------------------------------------------------------------------------------------------------------------
  const men={},list=[],MEN=play.men;let FT=null,JMP={},N,SN,THR,ARR,CAR,END,paths,stay,GUN,CP,turnIn,HAND,b0,q0,AIM,CX,CY,mvs,LEN,TC,SWING=0;const RUNS={};
  const pathOf=id=>{const a=play.p[id],n=a.length/2,sn=SN;return t=>{const u=cl(Math.max(t,sn)*30,0,n-1.001),i=Math.floor(u),f=u-i;return[X(a[i*2]+(a[i*2+2]-a[i*2])*f),Z(a[i*2+1]+(a[i*2+3]-a[i*2+1])*f)]}};
  // everything that depends on which play is on: where each man goes, how the ball is thrown and where it is caught
  function readPlay(){N=play.dur;SN=play.pre;THR=play.thr;ARR=play.arr;CAR=play.car;END=SN+play.end;TC=null;SWING=0;LEN=HOLD+(N-SN)+TAIL;
  paths={};for(const m of MEN)paths[m.id]=pathOf(m.id);
  // who stays in to protect: a back or tight end who is still where he started when the ball leaves. A quarterback well off the ball is in the shotgun
  stay={};for(const id of['RB','TE']){const a=paths[id](SN),b=paths[id](THR);stay[id]=hyp(b[0]-a[0],b[1]-a[1])<1.5}GUN=paths.QB(SN)[1]-Z(play.los)>3;
  // the sim leaves the back standing on the spot the QB drops to: here he steps up beside him to protect (test page only, the sim is not changed)
  // the sim starts the passer level with his own center: here he lines up right behind him, under center (test page only)
  {const q0=paths.QB,z1=Z(60.0);paths.QB=t=>{const q=q0(t);return[q[0],q[1]<z1?z1:q[1]]}}
  {const p0=paths.RB,A=[X(28.75),Z(58.15)],a=p0(THR),b=paths.QB(THR);if(stay.RB&&hyp(a[0]-b[0],a[1]-b[1])<1.2)paths.RB=t=>{const q=p0(t),w=ss(SN+.15,SN+1.15,t);return[q[0]+(A[0]-q[0])*w,q[1]+(A[1]-q[1])*w]}}
  // the field is squeezed sideways, so men who pass close would run through each other: ease any pair apart to body width (under half a yard each)
  {const ids=MEN.map(m=>m.id),n=play.p.QB.length/2,ox={},ln=id=>/^(OL|DL)/.test(id);ids.forEach(id=>ox[id]=new Float32Array(n*2));
    const sn=SN;for(let round=0;round<5;round++){for(let i=Math.floor(SN*30);i<n;i++)for(let k=0;k<4;k++)for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++){const A=ids[a],Bb=ids[b],hit=A===CAR||Bb===CAR;if(hit&&i/30>ARR+.2&&!play.loose)continue;const oa=ox[A],ob=ox[Bb],pa=paths[A](i/30),pb=paths[Bb](i/30),dx=pa[0]+oa[i*2]-pb[0]-ob[i*2],dz=pa[1]+oa[i*2+1]-pb[1]-ob[i*2+1],d=hyp(dx,dz)||.01,m=(ln(A)&&ln(Bb)?(A[0]===Bb[0]?.60:.80):round?.86:.72)*S0;if(d<m){const u=(m-d)/d*.5;oa[i*2]+=dx*u;oa[i*2+1]+=dz*u;ob[i*2]-=dx*u;ob[i*2+1]-=dz*u}}
    for(const id of ids){let o=ox[id];for(let k=0;k<(round?8:26);k++){const c=o.slice();for(let i=0;i<n;i++)for(let m=0;m<2;m++)c[i*2+m]=(o[Math.max(0,i-1)*2+m]+o[i*2+m]*2+o[Math.min(n-1,i+1)*2+m])/4;o=c}ox[id]=o}}
    for(const id of ids){const o=ox[id],f=paths[id];paths[id]=t=>{const u=cl(Math.max(t,sn)*30,0,n-1.001),i=Math.floor(u),w=u-i,q=f(t);q[0]+=o[i*2]+(o[i*2+2]-o[i*2])*w;q[1]+=o[i*2+1]+(o[i*2+3]-o[i*2+1])*w;return q}}}
  // the sim moves the catcher half the way to the ball in the instant he has it, and the recorded path spreads that over the tenth before it. Put him
  // back where the sim had him as the ball got there (so the ball is as far from him as it really was), and let the half step happen after the catch
  if(play.catch){const c=play.catch.man,f=paths[CAR],A=ARR,x=X(c[0]),z=Z(play.los+c[1]),vx=(X(c[0]+c[2]*.05)-X(c[0]-c[2]*.05))/.1,vz=-c[3],e=f(A),D=[x-e[0],z-e[1]];
    paths[CAR]=t=>{const q=f(t);if(t<=A-.3||t>=A+.5)return q;if(t<=A){const w=ss(A-.3,A-.05,t);return[q[0]+(x+vx*(t-A)-q[0])*w,q[1]+(z+vz*(t-A)-q[1])*w]}const k=1-ss(A,A+.5,t);return[q[0]+D[0]*k,q[1]+D[1]*k]}
  }
  // the hit: the moment the tackler is close enough to get his hands on him (once the ball is put away)
  if(play.by&&!play.loose){const p=paths[CAR],q=paths[play.by];TC=END;for(let t=Math.max(ARR+.42,END-.8);t<END+.4;t+=1/60){const a=p(t),b=q(t);if(hyp(a[0]-b[0],a[1]-b[1])<.95*S0){TC=t;break}}
    // falling carries him on past the hit. The sim has him down at its own spot, so the hit happens about that much short of it, the way he is going to be knocked, and he lands near it
    const vel=f=>{const u=f(TC-.16),v=f(TC-.03);return[(v[0]-u[0])/.13,(v[1]-u[1])/.13]},v=vel(p),w=vel(q),cx=(v[0]+w[0])/2,cz=(v[1]+w[1])/2,A=p(TC),Q=q(TC),l=hyp(A[0]-Q[0],A[1]-Q[1])||1,px=cx/S0+(A[0]-Q[0])/l*1.3,pz=cz/S0+(A[1]-Q[1])/l*1.3,pl=hyp(px,pz)||1,go=(.7+.45*Math.min(pl,3.4))*S0/pl,E_=p(END),sx=A[0]+px*go-E_[0],sz=A[1]+pz*go-E_[1],sl=hyp(sx,sz)||1,W=Math.max(TC-1.3,ARR+.1),c0=TC,k=Math.min(sl,1.1*S0,.75*S0*(c0-W))/sl,ux=sx*k,uz=sz*k;for(const id of[CAR,play.by]){const g=paths[id];paths[id]=t=>{const q=g(t),w=ss(W,c0,t);return[q[0]-ux*w,q[1]-uz*w]}}
    LEN=Math.max(LEN,HOLD+TC-SN+5.0);
    // nobody else runs through the pile: they pull up a couple of yards short of it, each on his own side
    const e=p(TC),PX=e[0]+cx*.3,PZ=e[1]+cz*.3;for(const m of MEN)if(m.id!==CAR&&m.id!==play.by){const g=paths[m.id];paths[m.id]=t=>{const q=g(t),w=ss(TC-.9,TC+.5,t);if(w<=0)return q;const dx=q[0]-PX,dz=q[1]-PZ,l=hyp(dx,dz)||.01,n=2.0*S0;if(l<n){const k=(n-l)/l*w;q[0]+=dx*k;q[1]+=dz*k}return q}}
    // the close camera swings round to the side with the clearest look at it
    let bc=1e9;for(let i=0;i<13;i++){const o=(i%2?1:-1)*Math.ceil(i/2)*.42,y=.42+o,sx=Math.sin(y),sz=Math.cos(y);let c=Math.abs(o)*.35;for(const m of MEN)if(m.id!==CAR&&m.id!==play.by){const q=paths[m.id](TC+1.5),x=q[0]-PX,z=q[1]-PZ,al=x*sx+z*sz,la=Math.abs(x*sz-z*sx);if(al>-.5&&al<11)c+=Math.max(0,1.5+al*.05-la)*2}if(c<bc){bc=c;SWING=o}}}
  // two men at the ball: he is where the sim had him, so the man fighting him for it is the one who gets moved the width of a body, away from him
  FT=play.fight&&play.kind!=='beaten'?play.fight:null;JMP={};if(FT){const g=paths[FT.d],c=paths[CAR],A=ARR,m=.60*S0;let SD=0,bd=9;for(let t=SN+.5;t<A-.2;t+=.05){const a=g(t),b=c(t),d=hyp(a[0]-b[0],a[1]-b[1]);if(d<bd){bd=d;SD=a[0]>=b[0]?1:-1}}paths[FT.d]=t=>{const q=g(t),w=ss(A-.6,A-.15,t)*(1-ss(A+.3,A+.9,t)),p=c(t);if(t<A-.15&&t>SN+.3){const al=q[1]-p[1],m2=.82*S0,la=q[0]-p[0];if(Math.abs(al)<m2){const need=Math.sqrt(m2*m2-al*al),k=SD*la;if(k<need)q[0]+=SD*(need-k)*(1-w)}}if(w<=0)return q;const dx=q[0]-p[0],dz=q[1]-p[1],d=hyp(dx,dz)||.01;if(d>=m)return q;const u=(m-d)/d*w;return[q[0]+dx*u,q[1]+dz*u]}}
  }
  const ballAt=t=>{const u=cl(t*30,0,play.ball.length/3-1.001),i=Math.floor(u),f=u-i,b=play.ball;return[0,1,2].map(k=>b[i*3+k]+(b[i*3+3+k]-b[i*3+k])*f)};
  const ballXZ=t=>{const b=ballAt(Math.max(t,SN));return[X(b[0]),Z(b[1])]};
  const role=id=>id.slice(0,2)==='OL'?'ol':id.slice(0,2)==='DL'?'dl':id==='QB'?'qb':id==='RB'?'rb':/^LB/.test(id)?'lb':/^(CB|S)/.test(id)?'db':'wr';
  // how he catches it: his own speed decides. Slow, or coming back: he turns and squares up to the ball. At speed he stays in stride and his hands go to it
  // his speed in the sim (the page squeezes the field sideways, so a man crossing it looks slower here than he is)
  const realSpeed=(id,t)=>{const a=play.p[id],i=Math.round(t*30);return hyp(a[i*2+4]-a[i*2-4],a[i*2+5]-a[i*2-3])/(4/30)};
  const turnTo=()=>{const c=paths[CAR](ARR),q=paths.QB(THR),y=Math.atan2(q[0]-c[0],q[1]-c[1]),away=t=>{const a=paths[CAR](t-.1),b=paths[CAR](t+.1);return-((b[0]-a[0])*Math.sin(y)+(b[1]-a[1])*Math.cos(y))/.2};if(away(ARR-.1)>4.8||realSpeed(CAR,ARR-.1)>4.8)return null;let a=ARR-.4;while(a>THR-.35&&away(a-.05)<4.2)a-=.05;
    let bd=99,sd=1;for(const m of MEN)if(m.s==='d'){const w=paths[m.id](ARR+.2),d=hyp(w[0]-c[0],w[1]-c[1]);if(d<bd){bd=d;sd=((w[0]-c[0])*Math.cos(y)-(w[1]-c[1])*Math.sin(y))>0?-1:1}}return{a,y,s:sd}};
  // which way each man faces, worked out for the whole play, then smoothed so shoulders swing instead of snapping
  const face=id=>{const p=paths[id],r=role(id),n=Math.ceil((N+TAIL+1)*30),a=new Float32Array(n),off=!/^(DL|LB|CB|S\d)/.test(id);let last=off?PI:0;
    for(let i=0;i<n;i++){const t=i/30,q=p(t),q0=p(t-.07),q1=p(t+.07),vx=(q1[0]-q0[0])/.14,vz=(q1[1]-q0[1])/.14,v=hyp(vx,vz),mv=Math.atan2(vx,vz),b=ballXZ(Math.min(t,N)),tb=Math.atan2(b[0]-q[0],b[1]-q[1]);let y=last;const dif=(m,n)=>Math.abs(Math.atan2(Math.sin(m-n),Math.cos(m-n)));
      if(t<SN+.05)y=off?PI:0;else if(r==='qb')y=t<ARR+.4?PI:PI;else if(r==='ol'||r==='dl'){let o=null,bd=9;for(const m of MEN){if(role(m.id)!==(r==='ol'?'dl':'ol'))continue;const w=paths[m.id](t),d=hyp(w[0]-q[0],w[1]-q[1]);if(d<bd){bd=d;o=w}}y=r==='ol'?(o&&bd<3.4?Math.atan2(o[0]-q[0],o[1]-q[1]):PI):(o&&bd<1.9?Math.atan2(o[0]-q[0],o[1]-q[1])*.5:tb);if(r==='ol'&&t<THR+.6)y=PI+cl(Math.atan2(Math.sin(y-PI),Math.cos(y-PI)),-.55,.55);if(r==='dl'&&t<THR+.6)y=cl(Math.atan2(Math.sin(y),Math.cos(y)),-.6,.6);if(t>THR+.6&&v>2)y=mv;else if(t>THR+.9)y=tb}
      else if(stay[id])y=t<THR+.5?PI-(id==='TE'?-.25:0):tb;
      else if(id===CAR){// a man who isn't running away from the throw turns and squares up to it; after the catch he spins upfield, away from the nearest defender
        y=v>1?mv:last;if(turnIn&&t>turnIn.a&&t<=ARR+.12)y=turnIn.y;else if(turnIn&&t>ARR+.12&&t<ARR+.62){const g=ss(ARR+.10,ARR+.62,t);let A=mv-turnIn.y;A=Math.atan2(Math.sin(A),Math.cos(A));if(Math.sign(A)!==turnIn.s&&Math.abs(A)>1.2)A+=turnIn.s*2*PI;y=turnIn.y+A*g}}
      else if(off)y=v>1.5?mv:t>THR?tb:v<.8?last:mv;
      else{const away=dif(mv,tb);y=v<1?tb:t<THR&&away>1.1&&v<4.6?tb+(away<2.2?Math.sign(Math.sin(mv-tb))*.5:0):v<2.6&&away>.9?tb:mv}
      // he bought it: his hips and shoulders open the wrong way until he sees it
      for(const k of play.fakes||[])if(k.id===id&&k.b>=.08&&t>k.t-.08&&t<k.t+k.b+.12)y=Math.atan2(k.d[0]*KX,-k.d[1]);
      last=y;a[i]=y}
    for(let i=1;i<n;i++){let d=a[i]-a[i-1];while(d>PI){a[i]-=2*PI;d-=2*PI}while(d<-PI){a[i]+=2*PI;d+=2*PI}}
    let c=a;for(let k=0;k<5;k++){const o=c.slice();for(let i=0;i<n;i++)o[i]=(c[Math.max(0,i-2)]+c[Math.max(0,i-1)]*2+c[i]*2+c[Math.min(n-1,i+1)]*2+c[Math.min(n-1,i+2)])/8;c=o}
    return t=>{const u=cl(t*30,0,n-1.001),i=Math.floor(u);return c[i]+(c[i+1]-c[i])*(u-i)}};
  const HOME={uJer:'#0b1f3b',uTrim:'#e9edf2',uPant:'#dfe3e8',uSock:'#3d7fc0',uStripe:'#0b1f3b',uStr2:'#4b92db',uHel:'#0b1d38',uHStr:'#4b92db',uHStr2:'#e9edf2',uMask:'#c9d0d8',uNumC:'#f2f5f8',uOut:'#3d7fc0',uUnd:'#10151f'},AWAY={uJer:'#dfe1e3',uTrim:'#8e1527',uPant:'#8e1527',uSock:'#8e1527',uStripe:'#e6e8ea',uStr2:'#0b1626',uHel:'#8b1426',uHStr:'#eceef0',uHStr2:-1,uMask:'#0d1830',uNumC:'#8e1527',uOut:'#101b30',uUnd:'#e4e6e8'};
  const GLV={white:'#e4e6e8',black:'#14161b'},VIS={clear:'#39414c',smoke:'#0a0d12',gold:'#9a6a18'};
  const kitOf=m=>{const k=m.s==='o'?HOME:AWAY;return{...k,uSkin:m.skin,uGlv:role(m.id)==='qb'?m.skin:GLV[m.glv]||(m.s==='o'?'#4b92db':'#8e1527'),uShoe:m.cleat==='team'?k.uJer:m.cleat,uVisC:VIS[m.vis]||'#111111',uSlv:{short:0,bands:1,long:2}[m.slv]||0,uBand:m.bandW?1:0,uBeard:m.beard==='full'?1:0,uVisOn:m.vis&&m.vis!=='none'?1:0,num:m.num,name:m.key.includes('|')?'':m.key.split(' ').slice(1).join(' ').toUpperCase()}};
  const BLD={ol:'big',dl:'big',lb:'mid',rb:'mid',qb:'mid',wr:'skill',db:'skill'};
  MEN.forEach((m,i)=>{const r=role(m.id),M=new Man(lib,{id:m.id,n:i,wt:(m.bw||1)**2*(m.bh||1),role:r,off_:m.s==='o',S:S0*m.bh,path:()=>[0,0],yaw:()=>0});M.off=lib.off;M.body=new Body(sc,M,kitOf(m),m.id==='TE'?'mid':BLD[r]);men[m.id]=M;list.push(M)});

  // ---- football on top of the running: stances, blocks, the throw, the catch, the tackle --------------------------------------------------
  const P3={lean:1.28,hip:.70,lf:[.24,.10],rf:[.22,-.30],la:[.5,1.1,1.5],ra:[1.2,1.4,.1],nod:-.25},POSE={ol:P3,dl:{...P3,lean:1.4},wr:{lean:.42,hip:.95,lf:[.08,.33],rf:[.10,-.34],la:[.55,1.3,1.1],ra:[.35,1.3,1.2]},db:{lean:.55,hip:.89,lf:[.24,.10],rf:[.22,-.10],la:[.75,1.2,.8],ra:[.75,1.2,.8]},lb:{lean:.62,hip:.87,lf:[.28,.04],rf:[.28,-.06],la:[.8,1.2,.75],ra:[.8,1.2,.75]},qb:{lean:.42,hip:.93,back:.04,lf:[.19,.07],rf:[.19,-.12],la:[.95,1.35,.9],ra:[.95,1.35,.9]},rb:{lean:.72,hip:.92,lf:[.2,.05],rf:[.2,-.08],la:[.95,1.32,.25],ra:[.95,1.32,.25]}};
  // each lineman's own set: how far he leans, how low he sits, how wide he is, which foot is back, how he uses his hands
  const hsh=(n,k)=>{const v=Math.sin(n*127.1+k*311.7)*43758.5;return v-Math.floor(v)},SET={},STAND={lean:.13,hip:1.0,lf:[.15,.06],rf:[.16,-.07],la:[.22,1.36,.5],ra:[.28,1.34,.6]},READY={lean:.36,hip:.92,back:.05,lf:[.21,.10],rf:[.21,-.10],la:[.7,1.2,1.2],ra:[.7,1.2,1.2],chop:1};
  list.forEach((m,i)=>{const h=k=>hsh(i+1,k),L=h(1)<.5,ol=m.role==='ol',w=.23+h(2)*.06,g=.09+h(3)*.09;SET[m.id]={lean:(ol?.30:.46)+h(4)*.14,hip:(ol?.92:.90)-h(5)*.05,back:ol?.10:.06,lf:[w,L?g:-g],rf:[w,L?-g:g],la:[.8,1.15,1.1],ra:[.8,1.15,1.1],chop:1,style:ol?0:h(6)<.45?1:h(6)<.7?2:0,hi:(h(7)-.5)*.10,ph:h(8)*6}});
  const mixP=(a,b,w)=>{const m=(x,y)=>x+(y-x)*w,v=(x,y)=>x.map((q,i)=>m(q,y[i]));return{lean:m(a.lean,b.lean),hip:m(a.hip,b.hip),back:m(a.back||0,b.back||0),lf:v(a.lf,b.lf),rf:v(a.rf,b.rf),la:v(a.la,b.la),ra:v(a.ra,b.ra),nod:m(a.nod||0,b.nod||0),chop:w>.6?b.chop:0}};
  const top=(m,t,d)=>{let v=0;for(let i=0;i<=4;i++){const k=m.kin(t+d*i/4);v=Math.max(v,hyp(k.vx,k.vz))}return v};
  const GATHER={lean:.55,hip:.80,lf:[.17,.12,0],rf:[.17,-.16,0],la:[-.5,1.2,.7],ra:[-.5,1.2,.7]},LEAP={lean:.06,hip:1.0,lf:[.12,.10,.20],rf:[.13,-.24,.06],la:[1.6,1.2,.5],ra:[1.6,1.2,.5],nod:-.2},SLIP={lean:1.05,hip:.66,lf:[.34,.26],rf:[.30,-.42],la:[1.0,1.0,.5],ra:[1.0,1.0,.5],nod:-.3};
  const DOWN={lean:.25,hip:1.0,lf:[.24,.09],rf:[.15,-.13],la:[2.2,1.0,.7],ra:[1.9,1.0,.9]};
  // the passer: his real throwing hand, and the way to the spot the sim threw to. He sets up side-on, and moves forward through the throw
  const T0=-.75,T1_=.95,QH={lean:.16,hip:.97,lf:[.20,.05],rf:[.20,-.05],la:[.8,1.2,1.4],ra:[.8,1.2,1.4]};
  const hipA=e=>AIM+HAND*curve([[-.75,-58],[-.55,-72],[-.38,-80],[-.24,-62],[-.14,-30],[-.06,-8],[0,4],[.07,12],[.17,16],[.34,12],[.58,4],[.95,0]],e)[0]*PI/180;
  const G={ball:new T.Vector3(),bq:new T.Quaternion()},v3=(m,j)=>[m.wp[j*3],m.wp[j*3+1],m.wp[j*3+2]];
  // the catch: arms out, at the spot the sim put the ball: how far to his side it is, and how high
  const cside=1;// ball in his left arm (stiff-arm with the right)
  function setPlay(k){play=DATA[k];readPlay();turnIn=turnTo();for(const m of list){m.path=paths[m.id];m.yaw=face(m.id)}
    HAND=play.hand||1;b0=ballAt(ARR);q0=paths.QB(THR);AIM=(a=>a<0?a+2*PI:a)(Math.atan2(X(b0[0])-q0[0],Z(b0[1])-q0[1]));mvs=(play.mv||[]).filter(m=>m.k==='stiff');
    {const Q=men.QB,p0=Q.path,open=PI-HAND*.95;Q.yaw=t=>{const e=t-THR;if(e>T0)return hipA(e);const w=ss(SN+.12,SN+.55,t),v=ss(T0-.35,T0,e);return(PI+(open-PI)*w)*(1-v)+hipA(T0)*v};
      Q.path=t=>{const q=p0(t),f=curve([[-.75,0],[-.55,-.03],[-.38,-.06],[-.24,.03],[-.14,.12],[-.06,.18],[0,.22],[.07,.26],[.17,.30],[.34,.33],[.58,.33],[.95,.33]],t-THR)[0]*S0;return[q[0]+Math.sin(AIM)*f,q[1]+Math.cos(AIM)*f]}}
    [CX,CY]=(()=>{const y=men[CAR].yaw(ARR),p=pathOf(CAR)(ARR);return[cl(((X(b0[0])-p[0])*Math.cos(y)-(Z(b0[1])-p[1])*Math.sin(y))/S0,-.42,.42),cl(b0[2]-1.27,-.30,.48)]})();
    // caught in stride: the very spot where the sim has the hands meet the ball (CP.p), the way it is flying there (CP.d), and the same spot
    // seen from him: how far to his left, how high, how far ahead (CP.o). Nothing about the catch is set by hand after this
    CP=null;if((!turnIn||play.fight)&&play.catch){const c=play.catch,p=[X(c.at[0]),c.at[2]*S0,Z(play.los+c.at[1])],q=paths[CAR](ARR),y=men[CAR].yaw(ARR),dx=p[0]-q[0],dz=p[2]-q[1],r=[q0[0],2.8,q0[1]],ft=ARR-THR,h=10.7*ft*ft/8*S0,d=[p[0]-r[0],p[1]-r[1]-4*h,p[2]-r[2]],l=hyp(...d),o=[dx*Math.cos(y)-dz*Math.sin(y),p[1],dx*Math.sin(y)+dz*Math.cos(y)];
      // the sim counts from the middle of his body; real hands meet the ball out in front of it, a little earlier on its way in
      if(FT||play.kind==='beaten'){const g=p[1]/S0<1.95?.40*S0:0,hd=hyp(d[0],d[2])||1,ux=d[0]/hd,uz=d[2]/hd;let n=0;while(n<30&&hyp(p[0]-ux*n*.03-q[0],p[2]-uz*n*.03-q[1])<g)n++;p[0]-=ux*n*.03;p[2]-=uz*n*.03;const X_=p[0]-q[0],Z_=p[2]-q[1];o[0]=X_*Math.cos(y)-Z_*Math.sin(y);o[2]=X_*Math.sin(y)+Z_*Math.cos(y)}
      // hands work in front of the face, never behind it: slide the spot along the ball's own flight (on past him when it comes from behind, back up
      // the line when it comes at him) until it is out ahead of his chest
      {const want=(p[1]/S0>1.72?.48:.43)*S0+.035*S0*Math.min(6,hyp(...(()=>{const a=paths[CAR](ARR-.1),b=paths[CAR](ARR+.05);return[(b[0]-a[0])/.15,(b[1]-a[1])/.15]})())/S0),hd=hyp(d[0],d[2])||1,al=(d[0]*Math.sin(y)+d[2]*Math.cos(y))/hd,m=want-o[2];if(m>0){const k=Math.abs(al)>.45?Math.min(1.1*S0,m/Math.abs(al))*Math.sign(al):0,fx=k?d[0]/hd*k:Math.sin(y)*m,fz=k?d[2]/hd*k:Math.cos(y)*m;p[0]+=fx;p[2]+=fz;if(k)p[1]=Math.max(.9*S0,Math.min(p[1]+.12*S0,p[1]+d[1]/hd*k));/* and no wider than his shoulder, or one arm has to cross his chest */{const X=(p[0]-q[0])*Math.cos(y)-(p[2]-q[1])*Math.sin(y),e=cl(X,-.10*S0,.10*S0)-X;p[0]+=Math.cos(y)*e;p[2]-=Math.sin(y)*e}const X_=p[0]-q[0],Z_=p[2]-q[1];o[0]=X_*Math.cos(y)-Z_*Math.sin(y);o[1]=p[1];o[2]=X_*Math.sin(y)+Z_*Math.cos(y)}}
      const back=r=>{const b=[q0[0]+(p[0]-q0[0])*r,q0[1]+(p[2]-q0[1])*r],m=paths[CAR](THR+ft*r),w=men[CAR].yaw(THR+ft*r),x=b[0]-m[0],z=b[1]-m[1];return x*Math.cos(w)-z*Math.sin(w)};CP={al:(d[0]*Math.sin(y)+d[2]*Math.cos(y))/(hyp(d[0],d[2])||1),p,d:d.map(v=>v/l),o,side:back(.8)<0?-1:1}}
    // how high each of the two has to go: what the sim says, or a little more if this body's arms are shorter than the sim's
    if(FT){const z=play.catch.at[2]*S0,f=(id,n)=>{const h=Math.max(n>0||z/men[id].S>2.3?n:0,z/men[id].S-2.20);if(h>.03)JMP[id]={T:ARR,h,air:Math.sqrt(h/5.35)}};f(CAR,FT.need);f(FT.d,FT.dneed);
      const q=paths[FT.d](ARR-.05),y=men[FT.d].yaw(ARR-.05),dx=CP.p[0]-q[0],dz=CP.p[2]-q[1];FT.s=dx*Math.cos(y)-dz*Math.sin(y)>=0?1:-1}}
  Man.prototype.cues=function(t){if(this.own)return this.rising(t);const c={st:0,hands:[]},r=this.role,s=this.S,id=this.id;
    const line=r==='ol'||r==='dl',pre=t<=SN+(line?.03:r==='qb'?.30:.06+hsh(this.n,9)*.08);
    if(line){const run=t>THR+.45&&(this.sp>1.7||(this.mode==='move'||this.mode==='run')&&this.sp>1.0);// after the throw the rush turns and chases
      if(!run){c.line=mixP(mixP(POSE[r],SET[id],ss(SN+.03,SN+.40,t)),STAND,ss(THR+.7+hsh(this.n,3)*.7,THR+1.9+hsh(this.n,3)*.7,t));const g=1-ss(SN+.02,SN+.16,t);if(g>0){const fx=Math.sin(this.k.yaw),fz=Math.cos(this.k.yaw),q=[this.k.x+fx*.60*s+fz*-.10*s,.19*s,this.k.z+fz*.60*s-fx*-.10*s];c.hands.push({s:-1,p:q,w:g,pole:[.3,-.2,-.6]})}
        if(t>SN){let o=null,bd=9;for(const m of list){if(m.role!==(r==='ol'?'dl':'ol'))continue;const d=hyp(m.k.x-this.k.x,m.k.z-this.k.z);if(m===this.mate?d-.6<bd:d<bd){bd=d;o=m}}this.mate=o;
          const P=SET[id],w=o?(1-ss(1.55,2.3,bd))*ss(SN+.14,SN+.36,t)*(1-ss(THR+.9,THR+1.5,t)):0,up=ss(SN+.12,SN+.36,t),dx=this.k.x-o.k.x,dz=this.k.z-o.k.z,l=hyp(dx,dz)||1,px=-dz/l,pz=dx/l,pc=v3(o,B.chest);
          for(const h of[1,-1]){const free=P.style===1&&h===(P.ph>3?1:-1)||P.style===2&&h===(P.ph>3?1:-1)&&Math.sin(t*2.3+P.ph)>.2,pump=Math.sin(t*(5+P.ph*.4)+P.ph+(h>0?0:2.2))*.045,ww=w*(free?.0:1);
            if(ww<.98&&up>0)c.hands.push({s:h,c:free?[.27,-.10+pump,.20]:[.15,-.05+pump,.33],w:up*(1-ww)*.9,pole:[.8,-.7,-.2],curl:-.7});
            if(ww>.02)c.hands.push({s:h,p:[pc[0]+dx/l*.20*s+px*-h*.15*s*(r==='ol'?1:1.25),pc[1]+(P.hi+pump-(r==='dl'?-.03:.06))*s,pc[2]+dz/l*.20*s+pz*-h*.15*s*(r==='ol'?1:1.25)],w:ww,ease:18,pole:[.75,-.7,-.1],curl:-.9})}
          c.chest=[Math.sin(t*4.1+P.ph)*.05*w,Math.sin(t*2.7+P.ph)*.16*w];c.look=t<THR+.5?v3(o,B.head):[G.ball.x,G.ball.y,G.ball.z];c.lookW=.55}}
      else{c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=.6}}
    else if(pre){c.line=POSE[r];if(t<SN)c.lookW=.7}
    else if(stay[id]){const w=ss(SN+.05,SN+.6,t),q=ss(ARR-.2,ARR+.8,t);c.line=mixP(mixP(POSE[r],READY,w),STAND,q);for(const h of[1,-1])c.hands.push({s:h,c:[.17,-.06+Math.sin(t*3+h)*.02,.32],w:w*(1-q)*.9,pole:[.8,-.7,-.2],curl:-.5});let o=men.DL0,bd=99;for(const m of list)if(m.role==='dl'){const d=hyp(m.k.x-this.k.x,m.k.z-this.k.z);if(d<bd){bd=d;o=m}}c.look=t<THR?v3(o,B.head):[G.ball.x,G.ball.y,G.ball.z];c.lookW=.7}
    else if(!(id===CAR&&t>ARR-.9)&&r!=='qb'&&t<END+.2&&top(this,t,this.mode==='line'?.12:.35)<(this.mode==='line'?.55:.32))c.line=mixP(READY,STAND,this.off_||t>ARR?1:.45);
    if(line);
    else if(r==='db'||r==='lb'){if(t<THR){c.hip=.92;c.crouch=.42}c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=t<SN?.8:.75}
    if(r==='qb'&&GUN&&t<SN+.6){const w=1-ss(SN+.4,SN+.6,t);for(const h of[1,-1])c.hands.push({s:h,c:[.085,-.10,.42],w,pole:[.8,-.7,-.2]});c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=.6}
    if(r==='qb'&&!GUN&&t<SN+.34){const y=this.k.yaw,g=1-ss(SN+.16,SN+.34,t);for(const h of[1,-1])c.hands.push({s:h,p:[this.k.x+Math.sin(y)*.46*s+Math.cos(y)*h*.05*s,.70*s,this.k.z+Math.cos(y)*.46*s-Math.sin(y)*h*.05*s],w:g,pole:[.8,-.5,-.6]})}
    if(r==='qb'&&t>SN+.30){const e=t-THR;if(e>=T0&&e<T1_)c.line={...QH,hip:curve([[-.75,.97],[-.55,.96],[-.38,.94],[-.24,.91],[-.14,.90],[-.06,.92],[0,.93],[.17,.92],[.34,.94],[.58,.98],[.95,1]],e)[0],th:{e,A:AIM,hand:HAND}};
      else if(e>=T1_)c.line={...STAND,hip:.995,lean:Math.max(STAND.lean||0,.16)};else if(top(this,t,this.mode==='line'?.12:.2)<(this.mode==='line'?.6:.45))c.line={...QH,chop:1};else{c.hip=1.0;c.tall=1}
      c.spine=[.12,.19];// tall in the pocket: a straight back tipped a little forward, the same as his set stance (the slide steps come from a crouch)
      if(e<T0+.1){const w=ss(SN+(GUN?.40:.16),SN+(GUN?.62:.40),t)*(1-ss(T0-.02,T0+.1,e));for(const h of[1,-1])c.hands.push({s:h,c:[.075,-.05,.31],w,pole:[.8,-.8,-.2]})}
      c.look=e<0?[X(b0[0]+(26-b0[0])*(1-ss(-1.1,-.75,e))*.8),2,Z(84-(84-b0[1])*ss(-1.1,-.75,e))]:[G.ball.x,G.ball.y,G.ball.z];c.lookW=.8}
    if(id===CAR&&CP){// caught in stride (or gone for and knocked away). One man, one rule: his hands meet the ball at the sim's spot, one each side of the way it is coming, palms to it
      const y=this.k.yaw,cy=Math.cos(y),sy=Math.sin(y),[ol,oh,of]=CP.o,at=[this.k.x+ol*cy+of*sy,oh+lift(t),this.k.z-ol*sy+of*cy],w=ss(ARR-.36,ARR-.07,t)*(1-ss(ARR+.16,ARR+.44,t));if(this.pv&&t>ARR)for(let i=0;i<3;i++)at[i]+=this.pv[i];
      if(t>ARR-1.0&&t<ARR+.16){c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=ss(ARR-1.0,ARR-.7,t);c.lookSide=CP.side}
      // his shoulders open to the ball as it comes, a step before his hands do: legs keep running, chest to the ball (up to 65 degrees)
      const tw=ss(ARR-.55,ARR-.15,t)*(1-ss(ARR+.12,ARR+.50,t));if(tw>0&&!turnIn){const bx=G.ball.x-this.k.x,bz=G.ball.z-this.k.z,a0=Math.atan2(bx,bz)-y,a=Math.atan2(Math.sin(a0),Math.cos(a0)),a9=CP.al>.45?/* over his shoulder: he opens to it early, then his chest comes back round as it passes him */CP.side*Math.min(.65,Math.abs(a))*(1-ss(ARR-.28,ARR-.04,t)):t<ARR&&Math.abs(a)<2.2?cl(a,-1.13,1.13):this.tw9||0;this.tw9=t<ARR?a9:this.tw9;c.chest=[.10*tw,a9*tw,0]}
      // his back stays tall while his hands are up: folding forward under a high ball puts it behind his head
      if(!JMP[id]||t>ARR){const v=t>ARR-.42&&t<ARR+.40;if(v&&oh/s>1.2)c.spine=this.sp>2.6?[.15,.17]:[.08,.09]}
      if(w>0){const[dx,dy,dz]=CP.d,l=hyp(dx,dz)||1;let lx=dz/l,lz=-dx/l;if(lx*cy-lz*sy<0){lx=-lx;lz=-lz}// sideways to the ball's path, toward his left hand
        // fingers up for a ball at the chest or higher, down for a low one: square to the way the ball flies
        const up=oh/s>1.12?1:-1,fd=-dy*up,fx=dx*fd,fy=up+dy*fd,fz=dz*fd;c.grab={p:at,w};
        for(const h of[1,-1])c.hands.push({s:h,p:[at[0]+lx*h*.085*s+dx*.05*s-fx*.075*s,at[1]+dy*.05*s-fy*.075*s,at[2]+lz*h*.085*s+dz*.05*s-fz*.075*s],w,pole:[.85,-.75,-.25],wf:[fx+lx*h*.25,fy,fz+lz*h*.25],wn:[-dx-lx*h*.35,-dy,-dz-lz*h*.35]})}}
    if(id===CAR){const w=CP?0:ss(ARR-.46,ARR-.14,t)*(1-ss(ARR+.16,ARR+.42,t));if(!CP&&t>ARR-1.0&&t<ARR+.2){c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=1}
      if(w>0)for(const h of[1,-1]){c.hands.push({s:h,c:[.09+CX*h,CY-.01,.40],w,pole:[.8,-.8,.1]})}
      if(!CP&&t>ARR-.8&&t<ARR+.3){c.hip=.99;c.tall=1}
      const k=play.loose?0:CP?ss(ARR+.16,ARR+.46,t):ss(ARR+.12,ARR+.42,t);if(k>0){c.arms=1;c.hands.push({s:cside,c:[.235,-.185,.215],w:k,pole:[.75,-.5,-1.1],fing:[-.35,.62,.70],palm:[-.25,.45,-.86]});for(const m of mvs){const by=men[(play.rx[0]||{}).id],u0=ss(m.t0-.05,m.t0+.13,t)*(1-ss(m.t1-.05,m.t1+.12,t));if(u0>0&&by){const p=v3(by,B.chest),me=v3(this,B.chest),fw=((p[0]-me[0])*Math.sin(this.k.yaw)+(p[2]-me[2])*Math.cos(this.k.yaw))/s,u=u0*ss(-.12,.2,fw);c.hands.push({s:-cside,p:[p[0],p[1]+.1,p[2]],w:u,pole:[.8,-.3,-.2],curl:-1})}}}}
    else if(t>ARR&&!this.off_&&r!=='dl'){const q=men[CAR];c.look=v3(q,B.chest);c.lookW=.8;const d=hyp(q.wp[0]-this.k.x,q.wp[2]-this.k.z),w=(1-ss(1.3,2.2,d))*(id===play.by?ss(TC-.38,TC-.04,t):play.falls[id]!=null?ss(play.falls[id]-.35,play.falls[id]-.05,t):.0);if(w>0){const p=v3(q,B.belly);for(const h of[1,-1])c.hands.push({s:h,p:[p[0]+Math.cos(this.k.yaw)*h*.2*s,p[1]+.05,p[2]-Math.sin(this.k.yaw)*h*.2*s],w,pole:[.9,-.3,0]})}}
    if(FT&&id===FT.d&&CP){// the other man at the ball: his near hand goes to the very spot, the other one to the receiver. A blow that lands carries on through it
      const w=ss(ARR-.34,ARR-.05,t)*(1-ss(ARR+.10,ARR+.40,t)),u=t>ARR?t-ARR:0,l=play.loose&&play.loose[1]?[X(play.loose[1][1])-X(play.loose[0][1]),0,Z(play.los+play.loose[1][2])-Z(play.los+play.loose[0][2])]:[0,0,0],n=hyp(l[0],l[2])||1,p=[CP.p[0]+(FT.won?l[0]/n*u*3:0),CP.p[1]-(FT.won?u*3.4:u*1.2),CP.p[2]+(FT.won?l[2]/n*u*3:0)],e=men[CAR];
      if(t>ARR-1.2&&t<ARR+.4){c.look=[G.ball.x,G.ball.y,G.ball.z];c.lookW=.9}
      if(w>0){c.grab={p,w:w*.9,s:FT.s};c.hands.push({s:FT.s,p,w,pole:[.8,-.5,-.2]});const b=v3(e,B.chest);c.hands.push({s:-FT.s,p:[b[0]+(this.k.x-b[0])*.35,b[1]-.02*s,b[2]+(this.k.z-b[2])*.35],w:w*.75,pole:[.8,-.6,-.2],curl:-.5})}}
    const J=JMP[id];if(J){// a real jump: he gathers, goes up on the same gravity as everything else, and is at the top as the ball gets there
      const e=t-J.T,g=ss(-J.air-.30,-J.air-.10,e)*(1-ss(J.air+.12,J.air+.42,e));if(g>0&&!(id===CAR&&t>END-.12)){c.air=Math.max(0,J.h-5.35*e*e);c.st=g;c.pose=mixP(GATHER,mixP(LEAP,GATHER,ss(J.air-.06,J.air+.12,e)),ss(-J.air-.06,-J.air+.10,e));c.tall=0}}
    for(const k of play.stum||[])if(k.id===id&&k.v>.2&&play.falls[id]==null){// the cut he needed was more than his feet could hold: a foot goes, he drops, a hand goes down, he fights back up
      const V=Math.max(.45,k.v),L=.42+.4*V,e=(t-k.t+.04)/L;if(e>0&&e<1){const w=ss(0,.28,e)*(1-ss(.5,1,e));c.st=Math.max(c.st,w*(.55+.45*V));c.pose=SLIP;c.look=null;const y=this.k.yaw,h=k.h||(k.h=hsh(this.n,5)<.5?1:-1);c.hands.push({s:h,p:[this.k.x+Math.sin(y)*.42*s+Math.cos(y)*h*.34*s,.09*s+.35*s*(1-k.v),this.k.z+Math.cos(y)*.42*s-Math.sin(y)*h*.34*s],w:w*k.v,pole:[.8,.1,-.5]});c.hands.push({s:-h,c:[.42,.12,-.05],w:w*.8,pole:[.6,-.3,-.8]})}}
    if(this.off_)for(const k of play.fakes||[])if(k.r===id){// and the man who sold it: head and shoulders go one way just before his feet go the other
      const e=t-(k.t-.50),w=ss(0,.14,e)*(1-ss(.20,.42,e));if(w>0){const y=this.k.yaw,sd=k.d[0]*Math.cos(y)+k.d[1]*Math.sin(y);c.chest=[.10*w,.42*w*Math.max(-1,Math.min(1,sd)),-.16*w*Math.max(-1,Math.min(1,sd))]}}
    return c};

  // back on his feet: one of the two real get-ups, joined at the moment that looks most like how he is lying
  const hb0=m=>m.id===CAR;
  Man.prototype.rising=function(t){const o=this.own,c={st:0,hands:[],up:1};if(o.give){c.chest=o.give;for(const h of o.hands)c.hands.push({...h,p:h.p.slice()})}if(o.up){c.line=STAND;c.up=0}else if(o.raw)c.raw=o.raw;else{c.clip=o.f;const W=u=>1-ss(-.03,.55,u);c.keep=W(o.t)/Math.max(1e-4,W(o.t-TICK))}/* the way he lay turns into the recording over .55 s, slowly at first */
    const q=men[CAR],hb=this.id===CAR;if(!hb&&o.up){c.look=v3(q,B.head);c.lookW=.5;if(o.give){o.lw=(o.lw||0)+TICK;c.lookW*=ss(0,.6,o.lw)}}
    if(hb&&!play.loose)c.hands.push({s:cside,c:[.235,-.185,.215],w:1,pole:[.75,-.5,-1.1],fing:[-.35,.62,.70],palm:[-.25,.45,-.86]});return c};

  // ---- ball ------------------------------------------------------------------------------------------------------------------------
  const ball=ballMesh();ball.scale.setScalar(S0*1.12);sc.add(ball);const Y=new T.Vector3(0,1,0),tv=new T.Vector3();let rel=null;
  const lift=t=>{const m=men[CAR],J=JMP[CAR];if(!J||t<ARR||play.loose)return 0;const e=t-J.T;return(Math.max(0,J.h-5.35*e*e)-J.h)*m.S};
  // the ball is brought in past his helmet, not through it: whatever it would cut off is how far hands and ball swing round (steady, in his own size)
  const past=(m,at,t)=>{const P=m.pv||(m.pv=[0,0,0]),h=v3(m,B.head),d=[at[0]-h[0],at[1]-h[1]-.13*m.S,at[2]-h[2]];const l=Math.hypot(...d)||1,n=t>ARR+.02&&t<ARR+.6?Math.max(0,.23*m.S-l):0,k=t>ARR?.35:1;for(let i=0;i<3;i++)P[i]+=(d[i]/l*n-P[i])*k;return P};
  function ballStep(t){const Q=men.QB,C=men[CAR],b=ball.position,sp=(x,y,z,r=0)=>{tv.set(x,y,z).normalize();ball.quaternion.setFromUnitVectors(Y,tv);if(r)ball.rotateY(r)};const mid=()=>[0,1,2].map(m=>(Q.wp[B.lh*3+m]+Q.wp[B.rh*3+m])/2);
    if(t<=SN){b.set(X(26.65),.13*S0,Z(play.los)+.05);sp(0,0,1);rel=null}
    else if(t<SN+(GUN?.40:.18)){const u=(t-SN)/(GUN?.40:.18),h=mid(),y0=.13*S0;b.set(X(26.65)+(h[0]-X(26.65))*u,y0+(h[1]-y0)*u+(GUN?.5*u*(1-u):0),Z(play.los)+(h[2]-Z(play.los))*u);sp(0,.15,1,t*30)}
    else if(t<THR){const h=mid(),e=t-THR,w=ss(-.56,-.40,e),[g,ax]=Q.grip(HAND);b.set(...[0,1,2].map(i=>h[i]*(1-w)+g[i]*w));const y=Q.k.yaw,f=ss(-.09,-.01,e),dx=Math.sin(AIM),dz=Math.cos(AIM),sg=ax[0]*dx+ax[2]*dz+ax[1]*.3<0?-1:1,m=(i,a,c,d)=>(a*(1-w)+ax[i]*c*w)*(1-f)+d*f;sp(m(0,Math.cos(y),sg,dx),m(1,.2,sg,.22),m(2,-Math.sin(y),sg,dz));rel=[b.x,b.y,b.z]}
    else if(t<ARR&&CP){const ft=ARR-THR,u=(t-THR)/ft,r=rel||[Q.wp[B.rh*3],2.8,Q.wp[B.rh*3+2]],c=CP.p,h=10.7*ft*ft/8*S0;b.set(r[0]+(c[0]-r[0])*u,r[1]+(c[1]-r[1])*u+4*h*u*(1-u),r[2]+(c[2]-r[2])*u);sp(c[0]-r[0],c[1]-r[1]+4*h*(1-2*u),c[2]-r[2],t*52)}
    else if(play.loose){// knocked away: the sim's own loose ball, then it dies on the grass
      const L=play.loose,n=L.length-1,u=t-L[0][0],e=L[n],T9=e[0]-L[0][0];let x,y,z;if(u<T9){let i=0;while(i<n-1&&L[i+1][0]-L[0][0]<=u)i++;const a=L[i],b=L[i+1],f=cl((u-(a[0]-L[0][0]))/((b[0]-a[0])||1),0,1);x=a[1]+(b[1]-a[1])*f;y=a[3]+(b[3]-a[3])*f;z=a[2]+(b[2]-a[2])*f}
      else{const a=L[Math.max(0,n-2)],d=(e[0]-a[0])||.1,vx=(e[1]-a[1])/d,vz=(e[2]-a[2])/d,v=Math.min(5,Math.abs((e[3]-a[3])/d))*.45,q=u-T9,B1=2*v/10.7,k=.5*(1-Math.exp(-q/.5));x=e[1]+vx*k*.8;z=e[2]+vz*k*.8;y=q<B1?v*q-5.35*q*q:Math.max(0,(v*.4)*(q-B1)-5.35*(q-B1)**2)}
      // it leaves from the spot the hands met it
      const w=1-ss(0,.12,u),c=CP.p;b.set(X(x)*(1-w)+c[0]*w,Math.max(.11*S0,y*S0*(1-w)+c[1]*w),Z(play.los+z)*(1-w)+c[2]*w);const r=Math.exp(-Math.max(0,u-T9)*2.2);sp(Math.sin(t*9*r),.7*Math.cos(t*13)*r,Math.cos(t*9*r),t*8*r)}
    else if(CP){// in his hands, then tucked: the ball goes where the hands take it
      const w=ss(ARR+.10,ARR+.46,t),y=C.k.yaw,[ol,oh,of]=CP.o,m=[C.k.x+ol*Math.cos(y)+of*Math.sin(y),oh+lift(t),C.k.z-ol*Math.sin(y)+of*Math.cos(y)],a=C.at(.225*cside,-.135,.125),n=C.at(.195*cside,-.09,.32),bw=play.kind&&play.fight&&!play.loose?Math.sin(PI*w)*.24*C.S:0;/* around his chest, not through it */const raw=[0,1,2].map(i=>m[i]*(1-w)+a[i]*w+(i===0?Math.sin(y)*bw:i===2?Math.cos(y)*bw:0)),pv=past(C,raw,t);b.set(...raw.map((v,i)=>v+pv[i]));sp(...[0,1,2].map(i=>(n[i]-a[i])*w+CP.d[i]*.2*(1-w)))}
    else if(t<ARR){const ft=ARR-THR,u=(t-THR)/ft,r=rel||[Q.wp[B.rh*3],2.8,Q.wp[B.rh*3+2]],c=C.at(CX,CY,.43),h=10.7*ft*ft/8*1.25,dy=c[1]-r[1]+4*h*(1-2*u);b.set(r[0]+(c[0]-r[0])*u,r[1]+(c[1]-r[1])*u+4*h*u*(1-u),r[2]+(c[2]-r[2])*u);sp(c[0]-r[0],dy,c[2]-r[2],t*52)}
    else{const w=ss(ARR+.08,ARR+.42,t),m=C.at(CX,CY,.43),a=C.at(.225*cside,-.135,.125),n=C.at(.195*cside,-.09,.32);b.set(...[0,1,2].map(i=>m[i]*(1-w)+a[i]*w));sp(...[0,1,2].map(i=>(n[i]-a[i])*w+(i===1?.03:.1)*(1-w)))}
    G.ball.copy(b)}

  // ---- soft shadows from the other light banks: four faint streaks and a dark spot under each man ------------------------------------------
  const bt=blobTex(),bm=new T.MeshBasicMaterial({map:bt,transparent:true,depthWrite:false,opacity:1,color:'#000'}),bg=new T.PlaneGeometry(1,1);bg.rotateX(-PI/2);const DIRS=[[-.75,.5],[.75,.5],[.6,-.45]],BN=list.length*4,blobs=new T.InstancedMesh(bg,bm,BN);blobs.frustumCulled=false;blobs.renderOrder=1;blobs.instanceColor=null;const op=new Float32Array(BN);bg.setAttribute('op',new T.InstancedBufferAttribute(op,1));bm.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float op;varying float vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=op;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vO;').replace('#include <map_fragment>','diffuseColor=vec4(0.,0.,0.,texture2D(map,vMapUv).a*vO);')};sc.add(blobs);
  const M4=new T.Matrix4(),Q4=new T.Quaternion(),V1=new T.Vector3(),V2=new T.Vector3();
  function blobStep(low){let i=0;for(const m of list){const x=(m.wp[0]+m.wp[B.chest*3])/2,z=(m.wp[2]+m.wp[B.chest*3+2])/2,up=cl(m.wp[1]/(1.0*m.S),.25,1);V1.set(m.wp[0],.012,m.wp[2]);Q4.setFromAxisAngle(Y,m.k?m.k.yaw:0);M4.compose(V1,Q4,V2.set(1.25*m.S,1,1.0*m.S));blobs.setMatrixAt(i,M4);op[i++]=low?.62:.42;
      for(const[dx,dz]of DIRS){const L=1.9*m.S*up,l=hyp(dx,dz);V1.set(x+dx/l*L*.42,.014,z+dz/l*L*.42);Q4.setFromAxisAngle(Y,Math.atan2(dx,dz));M4.compose(V1,Q4,V2.set(.75*m.S,1,L));blobs.setMatrixAt(i,M4);op[i++]=low?.22:.17}}blobs.instanceMatrix.needsUpdate=true;bg.attributes.op.needsUpdate=true}

  // ---- the bench: a few frozen poses, drawn as one piece each -----------------------------------------------------------------------
  {const mk=(f,hip)=>{const m=new Man(lib,{id:'side',n:0,role:'wr',S:1,path:()=>[0,0],yaw:()=>0});m.cues=()=>({st:hip?1:0,pose:hip,hands:hip&&hip.h||[],clip:hip?null:f});m.step(0,.03);m.step(.03,.03);return m};
    const w=lib.find('walk'),a=[mk(w[0][2]+8),mk(0,{lean:.1,hip:1.03,lf:[.16,.03],rf:[.2,-.05],la:[.1,1.4,.3],ra:[.2,1.4,.4]}),mk(0,{lean:.7,hip:.95,lf:[.2,.05],rf:[.2,-.05],la:[.95,1.32,.2],ra:[.95,1.32,.2]})];let sd=7;const rn=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
    for(const[s,k]of[[-1,HOME],[1,AWAY]])a.forEach((m,i)=>{const g=frozen(m,i%2?'mid':'skill'),n=9,mt=kitMaterial({...k,uSkin:['#6c432c','#c98e66','#4b2e1f'][i],uGlv:'#16181d',uShoe:'#14161b',uVisC:'#0a0d12',num:[54,81,26][i],name:''},false),im=new T.InstancedMesh(g,mt,n);for(let j=0;j<n;j++){const z=Z(60+j*3.4+i*1.1+rn()*1.2),x=s*(26.65*KX+2.1+rn()*rn()*2.6);Q4.setFromAxisAngle(Y,-s*PI/2+(rn()-.5)*1.1);const q=S0*(.95+rn()*.1);M4.compose(V1.set(x,0,z),Q4,V2.set(q,q,q));im.setMatrixAt(j,M4)}im.frustumCulled=false;im.castShadow=false;sc.add(im)})}

  // ---- cameras ---------------------------------------------------------------------------------------------------------------------
  const st={cam:'game',q:'high',rate:1,pl:'hitch',who:'',T:0,yaw:0,pit:0,play:true},C={p:new T.Vector3(),l:new T.Vector3(),f:40,yw:PI,init:true},focus=new T.Vector3();
  function camera(t,dt){const b=G.ball,asp=cam.aspect,car=men[st.who]||(t>(CP?THR+.35:ARR-.3)?men[CAR]:men.QB),k=(r)=>C.init?1:1-Math.exp(-dt*r);let p,l,f;
    if(st.cam==='game'){const az=Math.min(b.z,Z(play.los)+2.5),z=Math.max(az-3,Z(96));const g=ss(THR+.1,THR+1.1,t)*(asp<.75?1:.6),bx=CP&&t<ARR?b.x+(CP.p[0]-b.x)*.75*ss(THR+.05,THR+.5,t):b.x;focus.x+=(bx*(.18+.72*g)-focus.x)*k(2.6);focus.z+=(z-focus.z)*k(3.2);const w=(asp<.75?1:.72)*(1-.24*g);p=[focus.x*(.8+.15*g),25*w,focus.z+46*w];l=[focus.x,0,focus.z-13+4.5*g];f=asp<.75?46-4*g:36}
    else if(st.cam==='close'){const tx=car.wp[0]||0,tz=car.wp[2]||0;focus.x+=(tx-focus.x)*k(7);focus.z+=(tz-focus.z)*k(7);const y=st.yaw+.42+(TC?SWING*ss(TC-.7,TC+.25,t):0),e=.27+st.pit,d=10.5;const up=Math.max(0,((car.cue||{}).air||0)*car.S);C.up=(C.up||0)+(up-(C.up||0))*k(9);p=[focus.x+Math.sin(y)*Math.cos(e)*d,1.6+Math.sin(e)*d+C.up*.5,focus.z+Math.cos(y)*Math.cos(e)*d];l=[focus.x,1.75+C.up*.9,focus.z];f=38}
    else{focus.x+=(b.x-focus.x)*k(3);focus.z+=(b.z-focus.z)*k(3);p=[-29,8.5,focus.z+5];l=[focus.x*.9,1.6,focus.z-.5];f=26}
    if(C.init||st.cam!=='game')C.p.set(...p),C.l.set(...l);else{C.p.set(...p);C.l.set(...l)}C.init=false;cam.position.copy(C.p);cam.lookAt(C.l);if(cam.fov!==f){cam.fov=f;cam.updateProjectionMatrix()}
    const F=st.cam==='game'?V1.set(focus.x*.5,0,focus.z-8):V1.set(focus.x,0,focus.z);key.target.position.copy(F);key.position.set(F.x-24,46,F.z+20);rim.target.position.copy(F);rim.position.set(F.x+20,26,F.z-42)}

  // ---- what gets drawn: shadows use the simplest bodies, only men near the camera get the full one, and nobody off screen is drawn ----
  const GA={};
  // the shadow pass comes right after the renderer has listed what to draw, so the bodies can be swapped for simple ones just for it
  const swap=new T.Mesh(new T.PlaneGeometry(.01,.01),new T.MeshBasicMaterial());swap.position.y=-2;swap.castShadow=true;swap.frustumCulled=false;swap.onBeforeShadow=()=>{for(const m of list){const e=m.body.mesh;GA[m.id]=e.geometry;e.geometry=GEO[m.body.build+'c']}};sc.children.unshift(swap);swap.parent=sc;sc.onAfterRender=()=>{for(const m of list)if(GA[m.id]){m.body.mesh.geometry=GA[m.id];GA[m.id]=null}};
  for(const m of list){const e=m.body.mesh;e.frustumCulled=true;e.boundingSphere=new T.Sphere(new T.Vector3(),2.7)}
  function detail(){cam.updateMatrixWorld();const q=QL[st.q],k=Math.tan(cam.fov*Math.PI/360);for(const m of list){const e=m.body.mesh,c=e.boundingSphere.center;c.set(m.wp[0],1.3,m.wp[2]);const d=cam.position.distanceTo(c)*k;e.geometry=GEO[m.body.build+(q.lod==='c'?'c':d<4.6?'a':d<13?'b':'c')]}}
  // ---- quality, size, loop -----------------------------------------------------------------------------------------------------------
  const QL={high:{dpr:2.5,sh:2048,lod:'b',det:1},medium:{dpr:2.0,sh:1024,lod:'b',det:1},low:{dpr:1.4,sh:0,lod:'c',det:0}};
  function quality(){const q=QL[st.q],near=st.cam!=='game';sharp=st.q==='high'?1:.92;sN=sSum=0;R.setPixelRatio(Math.min(devicePixelRatio||1,q.dpr)*sharp);key.castShadow=!!q.sh;if(q.sh&&key.shadow.mapSize.x!==q.sh){key.shadow.mapSize.set(q.sh,q.sh);if(key.shadow.map){key.shadow.map.dispose();key.shadow.map=null}}
    const w=near?15:24;Object.assign(key.shadow.camera,{left:-w,right:w,top:near?15:27,bottom:near?-15:-27});key.shadow.camera.updateProjectionMatrix();for(const m of list){m.body.lod(near&&st.q!=='low'?'a':q.lod,q.det);m.body.mesh.castShadow=!!q.sh}size()}
  function size(){const w=innerWidth,h=innerHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
  addEventListener('resize',size);
  // sharpness follows the phone: if frames run long it draws a little softer, if there is room it sharpens again
  let sharp=1,sN=0,sSum=0,sHold=0;function adapt(ms){if(ms>200)return;sSum+=ms;if(++sN<40)return;const a=sSum/sN;sN=0;sSum=0;if(sHold>0){sHold--;return}const q=QL[st.q],cap=Math.min(devicePixelRatio||1,q.dpr),old=sharp;if(a>19.5)sharp=Math.max(1.2/cap,sharp*(a>26?.82:.91));else if(a<14.2&&sharp<1)sharp=Math.min(1,sharp*1.07);if(Math.abs(sharp-old)>.01){R.setPixelRatio(cap*sharp);size();sHold=a<14.2?4:1}}
  const fr={a:[],slow:0,js:0};let lt=0,acc=0,T1=0,hid=0;
  const restart=()=>{st.T=0;T1=0;rel=null;for(const m of list){m.reset();m.down=0;m.pv=null;m.la=m.lw=m.lx=m.lz=m.up_=0;m.k=m.kin(SN)}C.init=true;stepTo(0)};
  function simStep(t,dt){Man.left=4;const two=TC?[men[CAR],men[play.by]]:null,run=RUNS[st.pl];
    // a man in a tackle is a body now, not a recording. The first time through it is worked out as it goes; after that a replay shows that same fall
    if(run&&t>=run.t0){run.to(t,200,G,Man);for(const m of list)if(!two.includes(m)){m.k=m.kin(t);m.step(t,dt,G)}run.show(t);ballStep(t);return}
    if(run)run.to(1e9,1,G,Man);// cut short last time: finish it quietly before he gets there
    const duet={beaten:Duet,contested:SideHit,lead:Trip,hitch:Behind,tight:Behind,deep:Through}[play.kind];let was=null;if(two&&!run&&t>=TC-(duet?.40:0)&&dt>.004){was={};for(const m of two){const p=m.path(TC-.16),q=m.path(TC-.03);was[m.id]={wp:m.wp.slice(),wq:m.wq.slice(),dt,v:[(q[0]-p[0])/.13/S0,0,(q[1]-p[1])/.13/S0]}}}
    for(const m of list)m.k=m.kin(t);for(const m of list)m.step(t,dt,G);
    if(was)RUNS[st.pl]=duet?new duet(two[0],two[1],S0,cside,t,LEN-(TC-SN+HOLD)+.8,pathOf(CAR),pathOf(play.by)):new Tackle(two[0],two[1],S0,Math.round(1e4*(play.end+play.arr))*7+two[0].n*31+two[1].n,cside,was,t,LEN-(TC-SN+HOLD)+.6,pathOf(CAR)(END));
    ballStep(t)}
  function stepTo(T_){const t=SN-HOLD+T_;let d=T_-T1;if(T_===0||d<=0){simStep(Math.max(t,SN-HOLD),.001);T1=T_;return}const n=Math.max(1,Math.ceil(d/.034));for(let i=1;i<=n;i++)simStep(SN-HOLD+T1+d*i/n,d/n);T1=T_}
  const hud=(t)=>{const p=$('#now');p.textContent=t<SN?'At the line':t<THR?'In the pocket':t<ARR?'Ball in the air':play.loose?'Broken up':t<END?(FT?'Contested catch':'After the catch'):RUNS[st.pl]&&(men[CAR].k.up||men[play.by].k.up)?'Getting up':'Tackle'};
  function frame(now,fixed){const dt=fixed!=null?fixed:Math.min(.1,(now-lt)/1000||0);const raw=now-lt;lt=now;if(fixed==null&&raw>0&&raw<1000){fr.a.push(raw);if(fr.a.length>240)fr.a.shift();adapt(raw)}
    const j0=performance.now();if(st.play){st.T+=dt*st.rate;if(st.T>=LEN+.5){if(test&&test.on){test.next();return}restart()}else stepTo(Math.min(st.T,LEN))}
    const t=SN-HOLD+Math.min(st.T,LEN);for(const m of list)m.body.sync();blobStep(!QL[st.q].sh);camera(t,dt);detail();const j1=performance.now();R.render(sc,cam);fr.js=fr.js*.92+(j1-j0)*.08;
    if(test&&test.on)test.add(raw,j1-j0,t);acc+=dt;if(acc>.25&&fixed==null){acc=0;const a=fr.a.slice(-60),m=a.reduce((x,y)=>x+y,0)/(a.length||1);$('#fps').textContent=Math.round(1000/m)||'–';const sl=Math.max(...fr.a.slice(-150));$('#slow').textContent='slowest '+Math.round(sl)+' ms';$('#fps').className=1000/m>=50?'ok':1000/m>=30?'mid':'bad';hud(t)}}
  // ---- speed test: the whole play at each quality ------------------------------------------------------------------------------------
  const test={on:0,add(r,j,t){if(r>0&&r<1000&&st.T>.4){this.r.push(r);this.j.push(j)}},start(){this.out=[];this.o={q:st.q,c:st.cam,r:st.rate};this.on=1;this.i=0;this.go()},go(){st.q=['high','medium','low'][this.i];st.cam='game';st.rate=1;quality();this.r=[];this.j=[];marks();restart();$('#res').hidden=false;$('#res pre').textContent='Testing '+st.q+'… ('+(this.i+1)+' of 3, about 11 seconds each)'},
    next(){const a=this.r.slice().sort((x,y)=>x-y),m=a.reduce((x,y)=>x+y,0)/a.length,p=a[Math.floor(a.length*.99)];this.out.push(`${st.q.padEnd(6)} ${String(Math.round(1000/m)).padStart(3)} fps · slowest 1% ${Math.round(p)} ms · worst ${Math.round(a[a.length-1])} ms · drawn at ${R.getPixelRatio().toFixed(1)}x · my code ${(this.j.reduce((x,y)=>x+y,0)/this.j.length).toFixed(1)} ms`);if(++this.i<3)return this.go();
      this.on=0;st.q=this.o.q;st.cam=this.o.c;st.rate=this.o.r;quality();marks();restart();const g=R.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');$('#res pre').textContent=this.out.join('\n')+`\n${innerWidth}x${innerHeight} at ${devicePixelRatio.toFixed(2)}x · ${x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'?'}`;$('#copy').hidden=false}};
  function marks(){document.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(st[b.dataset.k])===b.dataset.v))}
  document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{if(test.on)return;const k=b.dataset.k;st[k]=k==='rate'?+b.dataset.v:b.dataset.v;if(k==='cam'){C.init=true;st.yaw=st.pit=0}if(k==='pl'){st.play=true;$('#hold').textContent='Pause';setPlay(st.pl);restart()}else if(k!=='rate')quality();fr.a=[];marks()});
  $('#again').onclick=()=>{if(!test.on){st.play=true;$('#hold').textContent='Pause';restart()}};$('#hold').onclick=()=>{if(test.on)return;st.play=!st.play;$('#hold').textContent=st.play?'Pause':'Play'};$('#test').onclick=()=>{if(!test.on){st.play=true;$('#copy').hidden=true;test.start()}};$('#shut').onclick=()=>{if(!test.on)$('#res').hidden=true};
  $('#copy').onclick=async()=>{const s=$('#res pre').textContent;try{await navigator.clipboard.writeText(s);$('#copy').textContent='Copied'}catch(e){const r=document.createRange();r.selectNodeContents($('#res pre'));getSelection().removeAllRanges();getSelection().addRange(r);$('#copy').textContent='Selected: press and hold to copy'}setTimeout(()=>$('#copy').textContent='Copy results',2500)};
  let dr=null;cvs.addEventListener('pointerdown',e=>{dr=[e.clientX,e.clientY,st.yaw,st.pit];cvs.setPointerCapture(e.pointerId)});cvs.addEventListener('pointermove',e=>{if(dr&&st.cam==='close'){st.yaw=dr[2]-(e.clientX-dr[0])*.009;st.pit=cl(dr[3]+(e.clientY-dr[1])*.005,-.2,1.1)}});cvs.addEventListener('pointerup',()=>dr=null);
  document.addEventListener('visibilitychange',()=>{lt=performance.now();fr.a=[]});
  // run the play once unseen and draw a frame at each quality, so nothing has to be set up in the middle of a play
  say('Warming up…');await new Promise(r=>setTimeout(r,30));setPlay('hitch');for(const q of['low','medium','high']){st.q=q;quality();restart();for(const m of list)m.body.sync();camera(SN,.01);R.render(sc,cam)}
  {const t0=performance.now();for(let T_=0;T_<LEN&&performance.now()-t0<1800;T_+=1/30)stepTo(T_)}
  quality();marks();restart();$('#load').remove();document.body.classList.add('on');
  window.__t={st,quality,restart,frame,stepTo,men,list,lib,R,C,sc,cam,HOLD,G,test,PLAYS,setPlay:k=>{st.pl=k;setPlay(k);marks();restart()},get LEN(){return LEN},get SN(){return SN},get play(){return play},get CP(){return CP},get FT(){return FT},get TK(){const r=RUNS[st.pl];return r&&T1+SN-HOLD>=r.t0?r:null},get ARR(){return ARR},get TC(){return TC},set TC(v){TC=v},RUNS,FK,get END(){return END},spot:t=>pathOf(CAR)(t),get JMP(){return JMP}};
  if(!window.__still)(function loop(n){requestAnimationFrame(loop);frame(n)})(performance.now())}
boot().catch(e=>{console.error(e);const m=$('#msg');if(m)m.textContent='It stopped here: '+(e&&e.message||e);else{const d=document.createElement('p');d.textContent=String(e);document.body.append(d)}});
