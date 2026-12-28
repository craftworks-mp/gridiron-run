// The same night stadium, drawn clean to match the players: two flat greens, crisp paint, a simple crowd of rounded shapes. Positions are yards; the field is
// drawn at KX of its real width, the way the game's own portrait view squeezes it, a little less in the middle so the lines have room.
import * as T from './three.module.min.js';
export const KX=.54,LOS0=62,X=fx=>{const d=fx-26.65;return d*(.72-(.72-KX)*Math.abs(d)/26.65)},Z=ay=>LOS0-ay;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
const tex=(c,rep,srgb=true,an=4)=>{const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=an;return t};
const HW=20.5,FA0=26,FA1=122;
function paint(o,A0,A1,W,H){const [c,x]=cv(W,H),kx=W/(HW*2),ky=H/(A1-A0),px=w=>(w+HW)*kx,fx=f=>px(X(f)),py=a=>(A1-a)*ky,R=rng(9);
  x.fillStyle='#3f8a45';x.fillRect(0,0,W,H);
  for(let a=A0-A0%5;a<A1;a+=5)if((a/5)%2){x.fillStyle='#48964c';x.fillRect(0,py(a+5),W,5*ky)}
  // end zone
  x.fillStyle=o.ez;x.fillRect(fx(0),py(110),fx(53.3)-fx(0),10*ky);x.save();x.translate(W/2,py(105));x.font='italic 800 344px "Barlow Condensed",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';const m=x.measureText(o.name).width;x.scale(Math.min(1.25,(fx(53.3)-fx(0))*.86/m),1);x.lineJoin='round';x.lineWidth=26;x.strokeStyle='#0c1524';x.strokeText(o.name,0,12);x.fillStyle='#e9ece4';x.fillText(o.name,0,12);x.restore();
  const wh='#f4f7ee';x.fillStyle=wh;x.fillRect(fx(0)-1.5*kx,py(111.5),(fx(53.3)-fx(0))+3*kx,1.5*ky);for(const s of[0,1]){const e=s?fx(53.3):fx(0)-1.5*kx;x.fillRect(e,py(110),1.5*kx,(110-A0)*ky)}
  for(let a=Math.max(0,Math.ceil(A0/5)*5);a<=100;a+=5){const g=a%100===0,t=g?.26:.13;x.fillRect(fx(0),py(a+t),fx(53.3)-fx(0),t*2*ky)}
  for(let a=Math.max(1,A0);a<100;a++)if(a%5)for(const f of[.9,23.0,30.3,52.4])x.fillRect(fx(f)-.34*kx,py(a+.06),.68*kx,.12*ky);
  for(let a=Math.max(10,Math.ceil(A0/10)*10);a<100;a+=10){const n=String(a>50?100-a:a);for(const s of[-1,1]){x.save();x.translate(fx(26.65+s*17.6),py(a));x.rotate(-s*Math.PI/2);x.font='800 '+Math.round(3*ky)+'px "Barlow Condensed",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle=wh;x.fillText(n[0],-1.08*ky,.14*ky);x.fillText(n[1],1.08*ky,.14*ky);
      if(a!==50){const d=s<0?1:-1,tp=a>50?1:-1;x.beginPath();const q=d*tp*2.44*ky,e=.33*ky;x.moveTo(q,-e);x.lineTo(q,e);x.lineTo(q+(q>0?2*e:-2*e),0);x.fill()}x.restore()}}
  for(const[a,col]of[[o.los,'#2f6fd0'],[o.los+o.togo,'#ffd02e']]){x.fillStyle=col;x.fillRect(fx(0),py(a+.13),fx(53.3)-fx(0),.26*ky)}
  return c}
function path(){const p=[],w=HW,top=118.5,r=8,bot=-19;const add=(x,a,nx,nz)=>p.push([x,Z(a),nx,nz]);for(let i=0;i<=10;i++){const t=(1-i/10)*Math.PI/2;add(-w+r-r*Math.cos(t),bot+r-r*Math.sin(t),-Math.cos(t),Math.sin(t))}for(let a=bot+r+3;a<top-r;a+=3)add(-w,a,-1,0);for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(-w+r-r*Math.cos(t),top-r+r*Math.sin(t),-Math.cos(t),-Math.sin(t))}
  for(let x=-w+r+2;x<w-r;x+=3)add(x,top,0,-1);for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(w-r+r*Math.sin(t),top-r+r*Math.cos(t),Math.sin(t),-Math.cos(t))}for(let a=top-r-3;a>bot+r;a-=3)add(w,a,1,0);for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;add(w-r+r*Math.cos(t),bot+r-r*Math.sin(t),Math.cos(t),Math.sin(t))}for(let x=w-r-2;x>-w+r;x-=3)add(x,bot,0,1);p.push([-w+r,Z(bot),0,1]);let s=0;return p.map((q,i)=>{if(i)s+=Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]);return[...q,s]})}
function band(P,d0,y0,d1,y1,mat,su=1,v0=0,v1=1){const v=[],uv=[],ix=[],dm=(d0+d1)/2;let s=0,ox=0,oz=0;P.forEach(([x,z,a,b],i)=>{const mx=x+a*dm,mz=z+b*dm;if(i)s+=Math.hypot(mx-ox,mz-oz);ox=mx;oz=mz;v.push(x+a*d0,y0,z+b*d0,x+a*d1,y1,z+b*d1);uv.push(s/su,v0,s/su,v1);if(i){const k=i*2;ix.push(k-2,k,k-1,k-1,k,k+1)}});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();mat.side=T.DoubleSide;return new T.Mesh(g,mat)}
function crowd(sd,pal,rows,w=2048,h=768){const[c,x]=cv(w,h),R=rng(sd),rh=h/rows;x.fillStyle='#111a30';x.fillRect(0,0,w,h);const skin=['#7a5239','#b07f58','#dcb18e','#573a29'];
  for(let r=0;r<rows;r++){const y=r*rh;x.fillStyle='#1a2542';x.fillRect(0,y+rh*.88,w,rh*.12);for(let i=0,n=Math.round(w/(rh*.80));i<n;i++){const px=(i+.5+(r%2?.25:-.25))*w/n;if(R()<.05)continue;const sec=pal[Math.floor(px/w*8)%pal.length],q=sec[Math.floor(R()*sec.length)],up=R()<.14;x.fillStyle=q;x.beginPath();x.roundRect(px-rh*.31,y+rh*(.44-(up?.08:0)),rh*.62,rh*.6,rh*.22);x.fill();
      if(up)for(const s of[-1,1]){x.beginPath();x.roundRect(px+s*rh*.33-rh*.07,y+rh*.06,rh*.14,rh*.5,rh*.07);x.fill()}x.fillStyle=skin[Math.floor(R()*4)];x.beginPath();x.arc(px,y+rh*(.28-(up?.06:0)),rh*.19,0,7);x.fill()}}
  for(let i=0;i<8;i++){x.fillStyle='#0f1730';x.fillRect(i*w/8-9,0,18,h)}return tex(c,true)}
function radial(stops){const[c,x]=cv(256,256),g=x.createRadialGradient(128,128,0,128,128,128);stops.forEach(([p,s])=>g.addColorStop(p,s));x.fillStyle=g;x.fillRect(0,0,256,256);return tex(c)}
export const blobTex=()=>radial([[0,'rgba(0,0,0,1)'],[.35,'rgba(0,0,0,.72)'],[.7,'rgba(0,0,0,.22)'],[1,'rgba(0,0,0,0)']]);
export function buildField(scene,o){const G=new T.Group();scene.add(G);
  const ground=(A0,A1,W,H)=>{const m=new T.MeshLambertMaterial({map:tex(paint(o,A0,A1,W,H),false,true,8)});
  const g=new T.Mesh(new T.PlaneGeometry(HW*2,A1-A0),m);g.rotation.x=-Math.PI/2;g.position.set(0,0,Z((A0+A1)/2));g.receiveShadow=true;G.add(g)};ground(FA0,FA1,2048,4096);ground(-22,FA0,1024,1024);
  const P=path(),bm=(c,k=1)=>new T.MeshBasicMaterial({map:c,color:new T.Color(k,k,k)}),blues=['#17294d','#1d3a6e','#3a6ea8','#8aa9c9','#c9d2dc','#0f1c38','#6b7687','#a3a9b3','#2a3a55','#54627a'],mix=[...blues,'#8f2436','#c4b9a6','#3d4454'],reds=['#8d1a2c','#a52438','#5b1220','#d8d8d8','#b9b2ac','#c23a4c','#33384a','#701525'];
  const c1=crowd(5,[blues,mix,blues,blues,mix,blues,blues,mix],15),c2=crowd(8,[mix,blues,blues,mix,blues,blues,mix,blues],20);
  G.add(band(P,0,0,0,1.35,new T.MeshLambertMaterial({color:'#0d1a33'})));
  const[lc,lx]=cv(2048,64);lx.fillStyle='#123a74';lx.fillRect(0,0,2048,64);lx.font='italic 700 46px "Barlow Condensed",sans-serif';lx.fillStyle='#dfeaff';lx.textBaseline='middle';['MAKE SOME NOISE','GRIDIRON','THIRD DOWN','GRIDIRON'].forEach((s,i)=>lx.fillText(s,60+i*512,34));const led=tex(lc,true);
  G.add(band(P,.3,1.36,15,10.2,bm(c1,.80),44));G.add(band(P,14.6,10.2,14.6,11.7,new T.MeshBasicMaterial({map:led,color:'#c9dcff'}),52));G.add(band(P,14.7,11.7,14.7,13.2,new T.MeshBasicMaterial({color:'#070c18'})));G.add(band(P,14.4,13.2,36,30,bm(c2,.52),62));G.add(band(P,36,30,36,38,new T.MeshBasicMaterial({color:'#05080f'})));
  // the visitors' corner
  const cr=crowd(12,[reds],15,1024,768),i0=P.findIndex(p=>p[0]>17),Q=P.slice(i0,i0+14);G.add(band(Q,.25,1.42,14.9,10.26,bm(cr,.80),20));
  // light banks
  const[bc,bx]=cv(256,96);bx.fillStyle='#10151f';bx.fillRect(0,0,256,96);for(let r=0;r<3;r++)for(let i=0;i<8;i++){const g=bx.createRadialGradient(16+i*32,16+r*32,2,16+i*32,16+r*32,15);g.addColorStop(0,'#fff');g.addColorStop(.6,'#f2f6ff');g.addColorStop(1,'#5d6880');bx.fillStyle=g;bx.beginPath();bx.arc(16+i*32,16+r*32,14,0,7);bx.fill()}const bt=tex(bc),gl=radial([[0,'rgba(240,246,255,1)'],[.12,'rgba(205,222,255,.55)'],[.4,'rgba(130,165,230,.14)'],[1,'rgba(90,130,210,0)']]);
  for(const[x,a]of[[-24,132.5],[-9,133],[9,133],[24,132.5],[-35,100],[35,100],[-35,50],[35,50],[-9,-34],[9,-34],[24,-33],[-24,-33]]){const b=new T.Mesh(new T.PlaneGeometry(6.4,2.4),new T.MeshBasicMaterial({map:bt,toneMapped:false,fog:false}));b.position.set(x,16.5,Z(a));b.lookAt(x*.4,0,Z(70));G.add(b);const s=new T.Sprite(new T.SpriteMaterial({map:gl,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.5,fog:false,toneMapped:false}));s.position.copy(b.position).multiplyScalar(.985);s.scale.setScalar(27);G.add(s)}
  // posts, pylons, benches
  const ym=new T.MeshLambertMaterial({color:'#ffc933'}),tube=(a,b,r)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),q=new T.Mesh(new T.CylinderGeometry(r,r,A.distanceTo(B),10),ym);q.position.copy(A).add(B).multiplyScalar(.5);q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.clone().sub(A).normalize());q.castShadow=true;G.add(q)};
  const pz=Z(110.6),pw=2.7;tube([0,2.4,pz-1.4],[0,3.6,pz-.7],.14);tube([0,3.6,pz-.7],[0,3.6,pz],.13);tube([-pw,3.6,pz],[pw,3.6,pz],.12);for(const s of[-1,1])tube([s*pw,3.6,pz],[s*pw,13,pz],.1);const pad=new T.Mesh(new T.CylinderGeometry(.34,.34,2.5,12),new T.MeshLambertMaterial({color:'#17335f'}));pad.position.set(0,1.25,pz-1.4);pad.castShadow=true;G.add(pad);
  const or=new T.MeshLambertMaterial({color:'#e8641b'});for(const a of[100,110])for(const s of[-1,1]){const p=new T.Mesh(new T.BoxGeometry(.22,.8,.22),or);p.position.set(s*(26.65*KX+.15),.4,Z(a));p.castShadow=true;G.add(p)}
  for(const s of[-1,1]){const col=s<0?'#24508a':'#7f1628';for(const a of[66,74,82]){const b=new T.Mesh(new T.BoxGeometry(.7,.55,6.4),new T.MeshLambertMaterial({color:'#b9c0ca'}));b.position.set(s*21.6,.5,Z(a));G.add(b);const k=new T.Mesh(new T.BoxGeometry(.12,1.2,6.4),new T.MeshLambertMaterial({color:col}));k.position.set(s*22,1.1,Z(a));G.add(k)}for(const a of[62,70,78]){const c=new T.Mesh(new T.CylinderGeometry(.3,.26,.8,12),new T.MeshLambertMaterial({color:'#e0701c'}));c.position.set(s*21.6,1.1,Z(a));G.add(c)}}
  return G}
