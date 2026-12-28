// The clean look: seven real plays. The sim decides the play, motion.js works out every pose before it starts, this draws it.
import*as T from'./three.module.min.js';
import{Guy,sheet,toonMat,inkMat,frozen,makeGeo,NB,BN}from'./guys.js';
import{bake,slim,read,qread,S0,HOLD,HZ}from'./motion.js';
import{buildField,blobTex,X,Z,KX}from'./field.js';
const $=s=>document.querySelector(s),cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)},PI=Math.PI;
const get=async f=>{const r=await fetch(f);if(!r.ok)throw Error(f+' '+r.status);return r.json()},say=t=>$('#msg').textContent=t,rest=()=>new Promise(r=>setTimeout(r,20));
async function boot(){
  const PLAYS=['lead','hitch','tight','deep','contested','breakup','beaten'],DATA={};say('Loading the plays…');await Promise.all(PLAYS.map(async k=>DATA[k]=await get('play-'+k+'.json')));let play=DATA.lead,cur='lead';try{await Promise.all(['800 100px','italic 800 100px','700 40px','italic 700 40px'].map(f=>document.fonts.load(f+' "Barlow Condensed"','HOUSTON 0123456789')))}catch(e){}
  say('Building the stadium…');await rest();
  const cvs=$('#c'),R=new T.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'});R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
  const sc=new T.Scene();sc.background=new T.Color('#070c1a');sc.fog=new T.Fog('#0d1730',90,300);const cam=new T.PerspectiveCamera(40,1,.3,600);
  sc.add(new T.HemisphereLight('#dfe8ff','#7d9a78',1.15));const key=new T.DirectionalLight('#fff6e4',2.25);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0008;key.shadow.normalBias=.04;key.shadow.radius=2;key.shadow.intensity=.55;sc.add(key,key.target);
  buildField(sc,{ez:'#9c1f34',name:'HOUSTON',los:play.los,togo:play.togo});
  // ---- the players ----
  say('Dressing the players…');await rest();
  const HOME={jer:'#1a4688',trim:'#5fb0f2',pant:'#f1f4f8',belt:'#143a72',sock:'#4b9be0',stripe:'#4b9be0',hel:'#17407c',hs:'#7cc4fb',mask:'#e8edf3',ncol:'#ffffff',nout:'#4b9be0',under:'#0f1a2e'},AWAY={jer:'#f4f5f7',trim:'#b3203a',pant:'#a81d35',belt:'#1a2238',sock:'#a81d35',stripe:'#f4f5f7',hel:'#a81d35',hs:'#f4f5f7',mask:'#1a2238',ncol:'#a81d35',nout:'#1a2238',under:'#e9ebee'};
  const GLV={white:'#f3f4f6',black:'#1b1d25'},VIS={smoke:'#141823',gold:'#f0a92c'},role=id=>id.replace(/\d+$/,'');
  const kit=m=>{const h=m.s==='o'?HOME:AWAY,c=m.cleat==='team'?(m.s==='o'?'#4b9be0':'#a81d35'):m.cleat==='#111'?'#1b1d25':'#f3f4f6';return{...h,skin:m.skin,hair:m.hc,beard:m.beard==='full',fat:cl(1+(m.bw-1)*1.05,.93,1.30),long:m.slv==='long',band:m.bandW?'#f3f4f6':(m.slv==='long'?h.under:m.skin),glove:m.id==='QB'?m.skin:GLV[m.glv]||(m.s==='o'?'#4b9be0':'#a81d35'),shoe:c,sole:c==='#f3f4f6'?'#c9ced8':'#f3f4f6',visor:VIS[m.vis]||null,num:String(m.num),name:m.key.includes('|')?'':m.key.split(' ').slice(1).join(' ').toUpperCase()}};
  // one body for each different man in any of the plays; a play shows its own 22
  const kits=[],GK={},WHO={};for(const k of PLAYS)WHO[k]=DATA[k].men.map(m=>{const q=kit(m),h=JSON.stringify([m.id,q]);if(!(h in GK)){GK[h]=kits.length;kits.push(q)}return[m.id,GK[h]]});
  const tx=sheet(kits),mats={toon:toonMat({map:tx}),ink:inkMat()},guys=kits.map(k=>new Guy(sc,k,mats)),men={};let list=[];
  say('Working out every step…');await rest();const t0=performance.now(),BK={},first=bake(play);let A=first;BK.lead=window.__still?first:slim(first);const bakeMs=Math.round(performance.now()-t0);
  // ---- ball ----
  const ball=(()=>{const pts=[];for(let i=0;i<=16;i++){const u=i/16*2-1;pts.push(new T.Vector2(Math.pow(Math.max(0,1-u*u),.62)*.10+.0005,u*.165))}const g=new T.LatheGeometry(pts,16),c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#9a4a1f';x.fillRect(0,0,128,128);x.fillStyle='#fff';x.fillRect(0,24,128,6);x.fillRect(0,98,128,6);x.fillRect(57,42,6,44);for(let i=0;i<6;i++)x.fillRect(50,45+i*7,20,3);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(g,new T.MeshLambertMaterial({map:t}));m.castShadow=true;m.add(new T.Mesh(g,mats.ink));m.scale.setScalar(S0);return m})();sc.add(ball);
  // ---- the bench: three poses from the play itself, standing still ----
  {const pick=[['WR1',.2],['CB1',2.2],['RB',.3]],Q4=new T.Quaternion(),Y=new T.Vector3(0,1,0),V=new T.Vector3(),W=new T.Vector3(),M4=new T.Matrix4();let sd=7;const rn=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const i=Math.round((A.TEND-A.T0-.05)*HZ);
    for(const[sx,k0]of[[-1,HOME],[1,AWAY]])['QB','S1','WR2'].forEach((id,j)=>{const b=A.men[id],P=b.P.slice(i*NB*3,i*NB*3+NB*3),Q=b.Q.slice(i*NB*4,i*NB*4+NB*4),yw=A.M[id].yaw[i],x0=P[0],z0=P[2],c=Math.cos(yw),s=Math.sin(yw);for(let n=0;n<NB;n++){const x=(P[n*3]-x0)/b.S,z=(P[n*3+2]-z0)/b.S;P[n*3]=x*c-z*s;P[n*3+1]/=b.S;P[n*3+2]=x*s+z*c;const h=-yw/2,[qx,qy,qz,qw]=Q.slice(n*4,n*4+4),sy=Math.sin(h),cy=Math.cos(h);Q.set([cy*qx+sy*qz,cy*qy+sy*qw,cy*qz-sy*qx,cy*qw-sy*qy],n*4)}
      const src=kits[WHO.lead.find(w=>w[0]===(sx<0?['WR1','TE','RB']:['CB1','LB0','S0'])[j])[1]],geo=makeGeo(src),n=3,im=new T.InstancedMesh(frozen(geo.geo,P,Q),mats.toon,n),ik=new T.InstancedMesh(frozen(geo.hull,P,Q),mats.ink,n);for(let q=0;q<n;q++){Q4.setFromAxisAngle(Y,-sx*PI/2+(rn()-.5)*.9);const w=S0*(.95+rn()*.08);M4.compose(V.set(sx*(26.65*KX+2.3+rn()*2.0),0,Z(60+q*9+j*3+rn()*1.6)),Q4,W.set(w,w,w));im.setMatrixAt(q,M4);ik.setMatrixAt(q,M4)}for(const e of[im,ik]){e.frustumCulled=false;sc.add(e)}})}
  // ---- a soft round shadow under each man, on top of the real one ----
  const bg=new T.PlaneGeometry(1,1);bg.rotateX(-PI/2);const blobs=new T.InstancedMesh(bg,new T.MeshBasicMaterial({map:blobTex(),transparent:true,depthWrite:false,opacity:.42,color:'#0c2416'}),22);blobs.frustumCulled=false;blobs.renderOrder=1;sc.add(blobs);const M4=new T.Matrix4();
  // ---- cameras: the same three as before ----
  const st={pl:'lead',want:null,cam:'game',rate:1,T:0,yaw:0,pit:0,play:true},C={init:true},focus=new T.Vector3(),o={p:new Float32Array(NB*3),q:new Float32Array(NB*4)},pel={};
  let LEN=1,LOS=play.los,G=[0,0,0];
  function pose(t){const u=cl((t-A.T0)*HZ,0,A.nE-1.001),i=Math.floor(u),f=u-i;for(let n=0;n<list.length;n++){const g=list[n],b=A.men[g.id];read(b,i,f,o);g.set(o.p,o.q,b.S);pel[g.id]=[o.p[0],o.p[1],o.p[2]];const cx=(o.p[0]+o.p[3])/2,cz=(o.p[2]+o.p[5])/2;M4.makeScale(1.15*b.S,1,1.0*b.S).setPosition(cx,.02+n*.0004,cz);blobs.setMatrixAt(n,M4)}blobs.instanceMatrix.needsUpdate=true;G=[0,1,2].map(k=>A.ball.p[i*3+k]*(1-f)+A.ball.p[i*3+3+k]*f);const q=[0,0,0,0];qread(A.ball.q,i*4,i*4+4,1,f,q);ball.position.set(...G);ball.quaternion.set(...q)}
  function camera(t,dt){const asp=cam.aspect,car=pel[t>A.THR+.35?A.CAR:'QB'],k=r=>C.init?1:1-Math.exp(-dt*r);let p,l,f;
    if(st.cam==='game'){const az=Math.min(G[2],Z(LOS)+2.5),z=Math.max(az-3,Z(96)),g=ss(A.THR+.1,A.THR+1.1,t)*(asp<.75?1:.6),bx=t>A.THR&&t<A.ARR?G[0]+(A.CP[0]-G[0])*.75*ss(A.THR+.05,A.THR+.5,t):G[0];focus.x+=(bx*(.18+.72*g)-focus.x)*k(2.6);focus.z+=(z-focus.z)*k(3.2);const w=(asp<.75?1:.72)*(1-.30*g);p=[focus.x*(.8+.15*g),25*w,focus.z+46*w];l=[focus.x,0,focus.z-13+4.5*g];f=asp<.75?46-4*g:36}
    else if(st.cam==='close'){focus.x+=(car[0]-focus.x)*k(7);focus.z+=(car[2]-focus.z)*k(7);const y=st.yaw+.42+A.SWING*ss(A.TC-1.0,A.TC+.1,t),e=.27+st.pit,tall=asp<.75,d=tall?11.6:10.5;p=[focus.x+Math.sin(y)*Math.cos(e)*d,1.6+Math.sin(e)*d,focus.z+Math.cos(y)*Math.cos(e)*d];l=[focus.x,tall?.55:1.55,focus.z];f=38}/* on a phone he stands above the buttons */
    else{focus.x+=(G[0]-focus.x)*k(3);focus.z+=(G[2]-focus.z)*k(3);p=[-29,8.5,focus.z+5];l=[focus.x*.9,1.6,focus.z-.5];f=26}
    C.init=false;cam.position.set(...p);cam.lookAt(...l);if(cam.fov!==f){cam.fov=f;cam.updateProjectionMatrix()}
    const F=st.cam==='game'?[focus.x*.5,focus.z-8]:[focus.x,focus.z];key.target.position.set(F[0],0,F[1]);key.position.set(F[0]-24,46,F[1]+20)}
  function shade(){const w=st.cam==='game'?24:14;Object.assign(key.shadow.camera,{left:-w,right:w,top:w+3,bottom:-w-3,near:1,far:120});key.shadow.camera.updateProjectionMatrix()}
  // sharpness follows the phone: if frames run long it draws a little softer, if there is room it sharpens again
  let sharp=1,sN=0,sSum=0,sHold=0;const CAP=()=>Math.min(devicePixelRatio||1,2.5);function size(){R.setPixelRatio(CAP()*sharp);R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',size);
  function adapt(ms){if(ms>200)return;sSum+=ms;if(++sN<40)return;const a=sSum/sN;sN=sSum=0;if(sHold>0){sHold--;return}const old=sharp;if(a>19.5)sharp=Math.max(1.2/CAP(),sharp*(a>26?.82:.91));else if(a<17.2&&sharp<1)sharp=Math.min(1,sharp*1.05);if(Math.abs(sharp-old)>.01){size();sHold=a<17.2?6:1}}
  // ---- which play is on. The others are worked out one at a time in the background; tap one early and it goes to the front ----
  const wait=[];let wk=null,busy=null;const put=(k,b)=>{BK[k]=b;busy=null;const e=document.querySelector(`[data-k=pl][data-v=${k}]`);if(e)e.removeAttribute('data-wait');if(st.want===k)show(k);next()},self_=k=>setTimeout(()=>put(k,window.__still?bake(DATA[k]):slim(bake(DATA[k]))),30);
  function next(){if(busy)return;const k=st.want&&!BK[st.want]?st.want:PLAYS.find(k=>!BK[k]);if(!k){if(wk){wk.terminate();wk=null}return}busy=k;if(wk)wk.postMessage({k,play:DATA[k]});else self_(k)}
  function show(k){st.want=null;cur=k;play=DATA[k];A=BK[k];LEN=A.TEND-A.T0-.05;for(const g of guys)g.mesh.visible=g.ink.visible=false;list=WHO[k].map(([id,n])=>{const g=guys[n];g.id=id;g.mesh.visible=g.ink.visible=true;men[id]=g;return g});st.pl=k;st.play=true;$('#hold').textContent='Pause';restart();marks()}
  const pick=k=>{if(BK[k])return show(k);st.want=k;st.pl=k;marks();$('#now').textContent='Getting it ready…';if(wk||!busy)next()};
  const fr=[];let lt=0,acc=0;const restart=()=>{st.T=0;C.init=true};
  const now_=t=>t<A.SN?'At the line':t<A.THR?'In the pocket':t<A.ARR?'Ball in the air':A.KIND==null?'Knocked away':t<A.TC?'After the catch':t<A.TC+.9?'Tackle':'Getting up';
  function frame(now,fixed){const raw=now-lt,dt=fixed!=null?fixed:Math.min(.1,raw/1000||0);lt=now;if(fixed==null&&raw>0&&raw<1000){fr.push(raw);if(fr.length>240)fr.shift();adapt(raw)}if(st.play){st.T+=dt*st.rate;if(st.T>LEN+.6)restart()}const t=A.T0+Math.min(st.T,LEN);pose(t);camera(t,dt);R.render(sc,cam);
    acc+=dt;if(acc>.25&&fixed==null){acc=0;const a=fr.slice(-60),m=a.reduce((x,y)=>x+y,0)/(a.length||1);$('#fps').textContent=Math.round(1000/m)||'–';$('#slow').textContent='slowest '+Math.round(Math.max(...fr.slice(-150)))+' ms';$('#fps').className=1000/m>=50?'ok':1000/m>=30?'mid':'bad';if(!st.want)$('#now').textContent=now_(t)}}
  function marks(){document.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(st[b.dataset.k])===b.dataset.v))}
  document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k==='pl')return pick(b.dataset.v);st[k]=k==='rate'?+b.dataset.v:b.dataset.v;if(k==='cam'){C.init=true;st.yaw=st.pit=0;shade()}marks()});
  $('#again').onclick=()=>{st.play=true;$('#hold').textContent='Pause';restart()};$('#hold').onclick=()=>{st.play=!st.play;$('#hold').textContent=st.play?'Pause':'Play'};
  let dr=null;cvs.addEventListener('pointerdown',e=>{dr=[e.clientX,e.clientY,st.yaw,st.pit];cvs.setPointerCapture(e.pointerId)});cvs.addEventListener('pointermove',e=>{if(dr&&st.cam==='close'){st.yaw=dr[2]-(e.clientX-dr[0])*.009;st.pit=cl(dr[3]+(e.clientY-dr[1])*.005,-.2,1.1)}});cvs.addEventListener('pointerup',()=>dr=null);
  document.addEventListener('visibilitychange',()=>{lt=performance.now();fr.length=0});
  show('lead');size();shade();marks();pose(A.T0);camera(A.T0,.01);R.render(sc,cam);$('#load').remove();document.body.classList.add('on');
  window.__t={get A(){return A},BK,PLAYS,show:k=>{if(!BK[k])BK[k]=bake(DATA[k]);show(k)},get list(){return list},get LEN(){return LEN},get play(){return play},st,R,sc,cam,C,frame,pose,camera,shade,men,HOLD,bakeMs,get G(){return G}};
  if(!window.__still){try{wk=new Worker('bake-worker.js',{type:'module'});wk.onmessage=e=>{if(e.data.err){wk.terminate();wk=null;self_(e.data.k)}else put(e.data.k,e.data.b)};wk.onerror=()=>{if(!wk)return;wk.terminate();wk=null;if(busy)self_(busy)}}catch(e){wk=null}next()}
  if(!window.__still)(function loop(n){requestAnimationFrame(loop);frame(n)})(performance.now())}
boot().catch(e=>{console.error(e);const m=$('#msg');if(m)m.textContent='It stopped here: '+(e&&e.message||e)});
