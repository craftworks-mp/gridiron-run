// The clean look inside the real game (12/27). The game hands over one play at a time: every man's path from the sim, the moments that matter (snap,
// hand-off, throw, catch, hit) and what he wears. bake() in motion.js works out every pose in the background; this file dresses the men, runs the
// cameras and draws. It decides nothing about the play.
import*as T from'./three.module.min.js';
import{Guy,Sheet,toonMat,inkMat,frozen,makeGeo,NB}from'./guys.js';
import{bake,slim,read,qread,S0,HZ}from'./motion.js';
import{buildField,blobTex,X,Z,KX}from'./field.js';
const cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)},PI=Math.PI,lp=(a,b,t)=>a+(b-a)*t;
export function boot(cvs){
  const R=new T.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'});R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
  const sc=new T.Scene();sc.background=new T.Color('#070c1a');sc.fog=new T.Fog('#0d1730',90,300);const cam=new T.PerspectiveCamera(46,.5,.3,600);
  sc.add(new T.HemisphereLight('#dfe8ff','#7d9a78',1.15));const key=new T.DirectionalLight('#fff6e4',2.25);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0008;key.shadow.normalBias=.04;key.shadow.radius=2;key.shadow.intensity=.55;sc.add(key,key.target);
  Object.assign(key.shadow.camera,{left:-24,right:24,top:27,bottom:-27,near:1,far:120});key.shadow.camera.updateProjectionMatrix();
  let sheet=new Sheet();const mats={toon:toonMat({map:sheet.tex}),ink:inkMat()};
  const ball=(()=>{const pts=[];for(let i=0;i<=16;i++){const u=i/16*2-1;pts.push(new T.Vector2(Math.pow(Math.max(0,1-u*u),.62)*.10+.0005,u*.165))}const g=new T.LatheGeometry(pts,16),c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#9a4a1f';x.fillRect(0,0,128,128);x.fillStyle='#fff';x.fillRect(0,24,128,6);x.fillRect(0,98,128,6);x.fillRect(57,42,6,44);for(let i=0;i<6;i++)x.fillRect(50,45+i*7,20,3);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(g,new T.MeshLambertMaterial({map:t}));m.castShadow=true;m.add(new T.Mesh(g,mats.ink));m.scale.setScalar(S0);return m})();sc.add(ball);
  const bg=new T.PlaneGeometry(1,1);bg.rotateX(-PI/2);const blobs=new T.InstancedMesh(bg,new T.MeshBasicMaterial({map:blobTex(),transparent:true,depthWrite:false,opacity:.42,color:'#0c2416'}),22);blobs.frustumCulled=false;blobs.renderOrder=1;sc.add(blobs);
  const M4=new T.Matrix4(),V3=new T.Vector3();
  // ---- who is on the field: one body for each different man, made the first time he comes on ----
  let men=new Map(),field=null,bench=[],fk='';
  const body=k=>{const h=JSON.stringify(k);let g=men.get(h);if(!g){if(men.size>=50){/* a very long night of subs: drop the ones not on now */const on=new Set(cur?cur.list:[]);for(const[q,m]of men)if(!on.has(m)){m.drop(sc);men.delete(q)}}const q={...k};sheet.add(q);g=new Guy(sc,q,mats);g.show(false);men.set(h,g)}return g};
  // a new game: both teams' colors on the stands, the benches and the end zones
  function game(o){const h=JSON.stringify(o);if(h===fk)return;fk=h;for(const m of men.values())m.drop(sc);men=new Map();sheet.n=0;cur=null;if(field){sc.remove(field);field.traverse(m=>{if(m.geometry)m.geometry.dispose();if(m.material){if(m.material.map)m.material.map.dispose();m.material.dispose()}})}bench.forEach(m=>{sc.remove(m);m.geometry.dispose()});bench=[];
    field=buildField(sc,o);field.ends(o.far,o.near);field.lines(25,10)}
  function benches(kits,clip){if(bench.length||!clip)return;let sd=7;const rn=()=>{sd=(sd*16807)%2147483647;return sd/2147483647},Q4=new T.Quaternion(),Y=new T.Vector3(0,1,0),W=new T.Vector3(),i=Math.max(0,clip.nE-3);
    [[-1,kits[0]],[1,kits[1]]].forEach(([sx,L])=>L.slice(0,3).forEach((k,j)=>{const id=['WR1','LB1','S0'][j],b=clip.men[id];if(!b)return;const P=b.P.slice(i*NB*3,i*NB*3+NB*3),Q=b.Q.slice(i*NB*4,i*NB*4+NB*4),x0=P[0],z0=P[2],yw=Math.atan2(2*(Q[0]*Q[2]+Q[1]*Q[3]),1-2*(Q[0]*Q[0]+Q[1]*Q[1])),c=Math.cos(yw),s=Math.sin(yw);
      for(let n=0;n<NB;n++){const x=(P[n*3]-x0)/b.S,z=(P[n*3+2]-z0)/b.S;P[n*3]=x*c-z*s;P[n*3+1]/=b.S;P[n*3+2]=x*s+z*c;const h=-yw/2,[qx,qy,qz,qw]=Q.slice(n*4,n*4+4),sy=Math.sin(h),cy=Math.cos(h);Q.set([cy*qx+sy*qz,cy*qy+sy*qw,cy*qz-sy*qx,cy*qw-sy*qy],n*4)}
      const q={...k};sheet.add(q);const geo=makeGeo(q),n=5,im=new T.InstancedMesh(frozen(geo.geo,P,Q),mats.toon,n),ik=new T.InstancedMesh(frozen(geo.hull,P,Q),mats.ink,n);for(let u=0;u<n;u++){Q4.setFromAxisAngle(Y,-sx*PI/2+(rn()-.5)*.9);const w=S0*(.95+rn()*.08);M4.compose(V3.set(sx*(26.65*KX+2.3+rn()*2),0,Z(28+u*9+j*3+rn()*1.6)),Q4,W.set(w,w,w));im.setMatrixAt(u,M4);ik.setMatrixAt(u,M4)}for(const e of[im,ik]){e.frustumCulled=false;sc.add(e);bench.push(e)}}))}
  // ---- plays: worked out in the background, one after another ----
  let wk=null,seq=0;const wait=new Map(),ms=[];const done=(h,b)=>{h.clip=b;h.res(h)};
  const self_=h=>setTimeout(()=>{const t0=performance.now();try{done(h,slim(bake(h.play)));ms.push(performance.now()-t0)}catch(e){h.err=e;h.rej(e)}},0);
  const kill=()=>{if(wk){wk.terminate();wk=null}for(const h of wait.values())self_(h);wait.clear()};
  try{wk=new Worker(new URL('./bake-worker.js',import.meta.url),{type:'module'});wk.onmessage=e=>{const h=wait.get(e.data.n);if(!h)return;wait.delete(e.data.n);if(e.data.err){h.err=Error(e.data.err);h.rej(h.err)}else{ms.push(e.data.ms);if(ms.length>40)ms.shift();done(h,e.data.b)}};wk.onerror=kill}catch(e){wk=null}
  function prep(play,kits){const h={play,kits,clip:null,n:++seq};h.ready=new Promise((a,b)=>{h.res=a;h.rej=b});h.ready.catch(()=>{});if(wk){wait.set(h.n,h);wk.postMessage({n:h.n,play})}else self_(h);return h}
  // make the bodies ahead of time, one a tick, so the cut to the play never stalls
  function dress(h){let i=0;const L=h.play.men;(function go(){if(i<L.length){body(h.kits[L[i++].id]);setTimeout(go,0)}})()}
  // everyone who will play tonight, made while the intro runs, so no drive opens on a stutter
  function warm(L){let i=0;const f0=fk;(function go(){if(i<L.length&&fk===f0){body(L[i++]);setTimeout(go,12)}})()}
  // ---- what is on screen ----
  let cur=null,G=[0,0,0],W=390,H=720,last=0;const o={p:new Float32Array(NB*3),q:new Float32Array(NB*4)},pel={},C={init:true,f:46,x:0,z:0,cel:0,zm:1};
  function show(h){for(const g of men.values())g.show(false);cur=h;h.list=h.play.men.map(m=>{const g=body(h.kits[m.id]);g.show(true);g.id=m.id;return g});C.init=true;C.cel=0;if(field){field.lines(h.play.los,h.play.togo);if(h.play.ends)field.ends(...h.play.ends)}last=0}
  function pose(t){const A=cur.clip,u=cl(t*HZ,0,A.nE-1.001),i=Math.floor(u),f=u-i,L=cur.list;for(let n=0;n<L.length;n++){const g=L[n],b=A.men[g.id];read(b,i,f,o);g.set(o.p,o.q,b.S);pel[g.id]=[o.p[0],o.p[1],o.p[2]];M4.makeScale(1.15*b.S,1,b.S).setPosition((o.p[0]+o.p[3])/2,.04+n*.0004,(o.p[2]+o.p[5])/2);blobs.setMatrixAt(n,M4)}
    blobs.count=L.length;blobs.instanceMatrix.needsUpdate=true;G=[0,1,2].map(k=>lp(A.ball.p[i*3+k],A.ball.p[i*3+3+k],f));const q=[0,0,0,0];qread(A.ball.q,i*4,i*4+4,1,f,q);ball.position.set(...G);{/* a kick is far away for most of its flight: drawn a little bigger so it can be followed */const P=cur.play;ball.scale.setScalar(S0*(P.pk&&t>A.THR?1+(P.sp==='fg'?.9:.45)*ss(A.THR+.1,A.THR+.7,t)*(1-ss(A.ARR-.2,A.ARR+.4,t)*(P.sp==='fg'?0:1)):1))}ball.quaternion.set(...q)}
  // the game camera: behind the offense, easing after the ball. x.zoom: closer on big moments, x.cel: down to the man who scored, x.at: the pregame sweep
  function camera(t,dt,x){const A=cur.clip,P=cur.play,k=r=>C.init?1:1-Math.exp(-dt*r),pass=P.mode==='pass',los=P.los;let bx=G[0],az=Math.min(G[2],Z(los)+2.5),g=pass?ss(A.THR+.1,A.THR+1.1,t):P.mode==='idle'?0:ss(A.ARR+.2,A.ARR+1.4,t);
    if(pass&&t>A.THR&&t<A.ARR)bx=G[0]+(A.CP[0]-G[0])*.75*ss(A.THR+.05,A.THR+.5,t);
    if(P.next!=null&&t>A.END+1.3){const w=ss(A.END+1.3,A.END+2.6,t);az=lp(az,Z(P.next)+2.5,w);bx*=1-w;g*=1-w}
    if(x.at!=null)az=Z(x.at);const z=Math.max(az-3,Z(96)),asp=cam.aspect;C.x+=(bx*(.18+.72*g)-C.x)*k(2.6);C.z+=(z-C.z)*k(3.2);C.g=C.init?g:C.g+(g-C.g)*k(4);C.zm+=((x.zoom||1)-C.zm)*k(4);C.cel+=((x.cel?1:0)-C.cel)*k(2.4);
    const w=(asp<.75?1:.72)*(1-.30*C.g);let p=[C.x*(.8+.15*C.g),25*w,C.z+46*w],l=[C.x,0,C.z-13+4.5*C.g],f=(asp<.75?46-4*C.g:36)/C.zm;
    if(C.cel>.002&&x.cel&&pel[x.cel]){const c=pel[x.cel],e=ss(0,1,C.cel),q=[c[0]*.75,6.5,c[2]+15];p=p.map((v,i)=>lp(v,q[i],e));l=l.map((v,i)=>lp(v,[c[0],1.9,c[2]][i],e));f=lp(f,29,e)}
    if(P.sp==='fg'){const h=Math.max(0,G[1]-3);p=[G[0]*.12,8.2,Z(los-7)+16];l=[G[0]*.45,2.0+h*.16,Z(los-7)-13];f=asp<.75?46:34}
    C.init=false;if(x.sx){p[0]+=x.sx*.05;p[1]+=x.sy*.05}cam.position.set(...p);cam.lookAt(...l);if(Math.abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix()}cam.updateMatrixWorld();if(field){/* the posts behind the offense would stand right in front of the lens */const v=p[2]<Z(-10.6)-1;if(field.near[0].visible!==v)for(const m of field.near)m.visible=v}
    const F=[l[0]*.5,l[2]+5];key.target.position.set(F[0],0,F[1]);key.position.set(F[0]-24,46,F[1]+20)}
  // sharpness follows the phone: long frames draw a little softer, spare room sharpens again
  let sharp=1,sN=0,sSum=0,sHold=0;const CAP=()=>Math.min(devicePixelRatio||1,2.5);
  function size(){W=cvs.clientWidth||W;H=cvs.clientHeight||H;R.setPixelRatio(CAP()*sharp);R.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix()}
  function adapt(m){if(m>200||m<=0)return;sSum+=m;if(++sN<40)return;const a=sSum/sN;sN=sSum=0;if(sHold>0){sHold--;return}const old=sharp;if(a>19.5)sharp=Math.max(1.2/CAP(),sharp*(a>26?.82:.91));else if(a<17.2&&sharp<1)sharp=Math.min(1,sharp*1.05);if(Math.abs(sharp-old)>.01){size();sHold=a<17.2?6:1}}
  function draw(t,dt,x={}){if(!cur||!cur.clip)return false;if(cvs.clientWidth!==W||cvs.clientHeight!==H||C.s==null){C.s=1;size()}const n=performance.now();if(last&&!x.still)adapt(n-last);last=n;pose(t);camera(t,dt,x);R.render(sc,cam);return true}
  // where a spot on the field is on the screen, h yards up
  const pt=(fx,ay,h=0)=>{V3.set(X(fx),h*S0,Z(ay)).project(cam);return[(V3.x+1)/2*W,(1-V3.y)/2*H]};
  return{game,prep,dress,warm,show,draw,pt,benches,R,sc,cam,cvs,get cur(){return cur},get ms(){return ms},get sharp(){return sharp},get worker(){return!!wk},S0,again:()=>R.render(sc,cam),reset:()=>{C.init=true},pel}}
