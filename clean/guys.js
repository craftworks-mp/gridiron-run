// The players: clean, slightly chunky football men. One rounded body each, soft at the knees and elbows, with a dark outline and flat team colors.
// Every man is one mesh on 15 bones, so all 22 cost about 66 draws.
import*as T from'./three.module.min.js';
import{mergeGeometries,mergeVertices}from'./geo-utils.js';
import{BN,NB,D}from'./dims.js';
export{BN,NB,D};
const cy0=D.hip+D.waist;
// where each joint sits in the drawing pose (standing straight, arms hanging)
export const J0=(()=>{const a=[];a[0]=[0,D.hip,0];a[1]=[0,cy0,0];a[2]=[0,cy0+D.neck,0];for(const[s,i,k]of[[1,3,9],[-1,6,12]]){a[i]=[s*D.hx,D.hip,0];a[i+1]=[s*D.hx,D.hip-D.th,0];a[i+2]=[s*D.hx,D.hip-D.th-D.sh,0];a[k]=[s*D.sx,cy0+D.sy,0];a[k+1]=[s*D.sx,cy0+D.sy-D.ua,0];a[k+2]=[s*D.sx,cy0+D.sy-D.ua-D.fa,0]}return a})();
const INK='#10131f',ss=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
const col=c=>{const k=new T.Color(c);return[k.r,k.g,k.b]};
// a finished piece: positions, normals, colors, which bones move it, and its spot in the number sheet
const WHITE=[.996,.004];
function fin(g,c,w,uv){if(g.index)g=g.toNonIndexed();const P=g.attributes.position,n=P.count,C=new Float32Array(n*3),K=new Uint16Array(n*4),W=new Float32Array(n*4),U=new Float32Array(n*2);
  for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=typeof c==='function'?c(x,y,z,i):c;C.set(k,i*3);const ws=typeof w==='function'?w(x,y,z):[[w,1]];ws.forEach(([b,v],j)=>{K[i*4+j]=b;W[i*4+j]=v});const q=uv?[g.attributes.uv.getX(i),g.attributes.uv.getY(i)]:WHITE;U.set(q,i*2)}
  for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g.setAttribute('color',new T.BufferAttribute(C,3));g.setAttribute('uv',new T.BufferAttribute(U,2));g.setAttribute('skinIndex',new T.BufferAttribute(K,4));g.setAttribute('skinWeight',new T.BufferAttribute(W,4));return g}
// a tube of rings stacked up the body. ring: [y, half width, half depth, color, x, z]
function tube(R,n,w,side){if(R[0][0]<R[R.length-1][0])R=R.slice().reverse();const p=[],c=[],ix=[],own=[];R.forEach(([y,a,b,k,x=0,z=0])=>{for(let i=0;i<=n;i++){const t=i/n*Math.PI*2;p.push(x+Math.sin(t)*a,y,z+Math.cos(t)*b);c.push(k)}});const m=n+1;for(let r=0;r<R.length-1;r++){if(Math.abs(R[r][0]-R[r+1][0])<1e-6&&R[r][1]===R[r+1][1])continue;for(let i=0;i<n;i++){const a=r*m+i,b=a+m;ix.push(a,b,a+1,b,b+1,a+1);const sc=side&&side(i,R[r][0],R[r+1][0]);own.push(sc,sc)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
  // one smooth skin: rings that only change color share their normals
  const h=g.clone(),mv=mergeVertices(h,1e-4);mv.computeVertexNormals();const key=(x,y,z)=>Math.round(x*5e3)+','+Math.round(y*5e3)+','+Math.round(z*5e3),M=new Map(),q=mv.attributes;for(let i=0;i<q.position.count;i++)M.set(key(q.position.getX(i),q.position.getY(i),q.position.getZ(i)),i);
  const N=[];for(let i=0;i<p.length;i+=3){const j=M.get(key(p[i],p[i+1],p[i+2]));N.push(q.normal.getX(j),q.normal.getY(j),q.normal.getZ(j))}g.setAttribute('normal',new T.Float32BufferAttribute(N,3));const G=g.toNonIndexed(),id=g.index.array;return fin(G,(x,y,z,i)=>col(own[Math.floor(i/3)]||c[id[i]]),w)}
const place=(g,p,r=[0,0,0],s=[1,1,1])=>g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(...(typeof s==='number'?[s,s,s]:s))));
const sph=(r,a=10,b=7)=>new T.SphereGeometry(r,a,b);
const bar=(pts,r,n=6)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),n,r,4,false);
// the jersey: half width and half depth at each height above the waist joint. fat 1 = a receiver, 1.3 = a lineman
const TOR=[[-.075,.150,.120],[-.07,.193,.162],[.05,.196,.160],[.16,.212,.166],[.27,.244,.180],[.345,.292,.182],[.40,.300,.172],[.452,.225,.140],[.49,.120,.100],[.505,.060,.060]];
const torAt=(y,f)=>{let i=0;while(i<TOR.length-2&&TOR[i+1][0]<y)i++;const a=TOR[i],b=TOR[i+1],u=(y-a[0])/(b[0]-a[0]);return[(a[1]+(b[1]-a[1])*u)*f,(a[2]+(b[2]-a[2])*u)*(1+(f-1)*1.25)]};

export function makeGeo(k){// k: colors and build
  const f=k.fat,g=[],o=[],add=(q,ink=true)=>{g.push(q);if(ink)o.push(q)},jr=k.jer,sk=k.skin;
  // hips and legs: pants to just under the knee, a stripe down the side, sock, shoe
  const lf=1+(f-1)*.75,pw=.178*(1+(f-1)*.9),pd=.142*(1+(f-1)*1.05),H=D.hip,KN=H-D.th;
  add(tube([[H-.105,.03,.03,k.pant],[H-.10,pw*.62,pd*.66,k.pant],[H-.05,pw*.96,pd*.98,k.pant],[H+.03,pw*1.02,pd*1.02,k.pant],[H+.08,pw*.94,pd*.94,k.pant],[H+.12,pw*.80,pd*.80,k.pant]],14,(x,y)=>{const u=ss(H,H+.14,y)*.5;return[[0,1-u],[1,u]]}));
  for(const[s,b]of[[1,3],[-1,6]]){const x=s*D.hx*(1+(f-1)*.5),w=(X,y)=>{const u=ss(KN+.075,KN-.075,y),v=ss(H-D.th-D.sh+.05,H-D.th-D.sh-.03,y);return y>KN-.1?[[b,1-u],[b+1,u]]:[[b+1,1-v],[b+2,v]]};
    const A=H-D.th-D.sh,t=tube([[H+.045,.05*lf,.05*lf,k.pant,x],[H+.02,.098*lf,.105*lf,k.pant,x],[H-.09,.117*lf,.126*lf,k.pant,x,.004],[H-.22,.108*lf,.116*lf,k.pant,x,.010],[H-.34,.090*lf,.097*lf,k.pant,x,.010],[KN,.083*lf,.092*lf,k.pant,x,.012],[KN-.055,.079*lf,.082*lf,k.pant,x,.002],[KN-.085,.077*lf,.079*lf,k.pant,x,-.004],[KN-.085,.071*lf,.073*lf,k.sock,x,-.004],[KN-.16,.073*lf,.082*lf,k.sock,x,-.014],[KN-.27,.056*lf,.061*lf,k.sock,x,-.008],[A+.02,.049*lf,.052*lf,k.sock,x],[A-.03,.045,.05,k.sock,x]],12,w,(i,y0,y1)=>i===(s>0?2:8)&&y1>KN-.09&&y0<H+.03?k.stripe:0);
    /* the stripe runs down the outside, one column wide */add(t);
    const sh=place(new T.CapsuleGeometry(.062,.155,3,9),[x,A-.022,.052],[Math.PI/2,0,0],[1,1,.86]);add(fin(sh,(X,y,z)=>col(y<A-.052?k.sole:k.shoe),b+2));add(fin(place(sph(.062),[x,A-.004,-.018],[0,0,0],[.95,1,1]),col(k.shoe),b+2))}
  // jersey and pads
  const tw=(x,y)=>{const u=ss(cy0-.06,cy0+.10,y);return[[0,1-u],[1,u]]};
  add(tube(TOR.map(([y,a,b])=>{const[p,q]=torAt(y,f);return[cy0+y,y<.46?p:a,y<.46?q:b,y>.475?k.trim:jr]}),16,tw));
  for(const s of[1,-1]){const x=s*(D.sx+(f-1)*.16);add(fin(place(sph(.122,12,8),[x*1.02,cy0+D.sy+.018,0],[0,0,s*-.25],[1.04*(1+(f-1)*.4),.84,1.12]),col(jr),1))}
  // the number, front and back, and his name
  const num=(back)=>{const y0=back?.045:.075,y1=back?.415:.345,aw=back?1.02:.84,nx=10,ny=6,p=[],n=[],u=[],ix=[],c=k.cell[back?1:0];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const v=j/ny,t=(i/nx*2-1)*aw+(back?Math.PI:0),y=y0+(y1-y0)*v,[a,b]=torAt(y,f),q=1.018;p.push(Math.sin(t)*a*q,cy0+y,Math.cos(t)*b*q);const l=Math.hypot(Math.sin(t)/a,Math.cos(t)/b);n.push(Math.sin(t)/a/l,0,Math.cos(t)/b/l);u.push(c[0]+(c[2]-c[0])*i/nx,c[1]+(c[3]-c[1])*v)}
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;ix.push(a,a+1,b,b,a+1,b+1)}const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(p,3));G.setAttribute('normal',new T.Float32BufferAttribute(n,3));G.setAttribute('uv',new T.Float32BufferAttribute(u,2));G.setIndex(ix);return fin(G,[1,1,1],tw,true)};add(num(0),false);add(num(1),false);
  // arms: sleeve, skin (or a long sleeve), band, glove
  const af=1+(f-1)*.7;for(const[s,b]of[[1,9],[-1,12]]){const x=s*D.sx,Y=cy0+D.sy,E=Y-D.ua,W=E-D.fa,un=k.long?k.under:sk,w=(X,y)=>{const u=ss(E+.06,E-.06,y);return[[b,1-u],[b+1,u]]};
    add(tube([[Y+.06,.03,.03,jr,x],[Y+.045,.075*af,.08*af,jr,x],[Y-.04,.088*af,.092*af,jr,x],[Y-.115,.084*af,.088*af,jr,x],[Y-.115,.086*af,.090*af,k.trim,x],[Y-.142,.084*af,.088*af,k.trim,x],[Y-.143,.066*af,.07*af,un,x],[Y-.20,.066*af,.068*af,un,x],[E,.055*af,.058*af,un,x],[E-.07,.058*af,.060*af,un,x],[W+.075,.044*af,.046*af,un,x],[W+.075,.050*af,.052*af,k.band,x],[W+.03,.048*af,.050*af,k.band,x],[W+.0,.03,.03,k.band,x]],9,w));
    add(fin(place(sph(.058,9,7),[x,W-.030,.008],[0,0,0],[.80,1.16,1.0]),col(k.glove),b+2));add(fin(place(sph(.026,6,5),[x-s*.034,W-.020,.045],[.5,0,0],[1,1.6,1]),col(k.glove),b+2),false)}
  // head and helmet
  const hy=cy0+D.neck,hc=hy+.185,R=.212;add(fin(place(new T.CylinderGeometry(.078,.095,.16,12),[0,hy+.0,-.005]),col(sk),(x,y)=>{const u=ss(hy-.05,hy+.06,y);return[[1,1-u],[2,u]]}),false);
  add(fin(place(sph(.158,14,10),[0,hc-.022,.034],[0,0,0],[.95,1.08,1]),(x,y,z)=>k.beard&&y<hc-.085&&z>.02?col(k.hair):col(sk),2),false);
  for(const s of[1,-1])add(fin(place(sph(.020,6,5),[s*.058,hc-.004,.183],[0,0,0],[.9,1.35,.5]),col('#14121a'),2),false);
  {// the shell: a dome with the face cut out of it
    let q=new T.SphereGeometry(1,30,18);q=q.toNonIndexed();const P=q.attributes.position,a=[],open=(x,y,z)=>z>.42&&y<.16&&y>-1&&Math.abs(x)<.60+.18*Math.max(0,-y)||y<-.80;for(let i=0;i<P.count;i+=3){let mx=0,my=0,mz=0;for(let j=0;j<3;j++){mx+=P.getX(i+j)/3;my+=P.getY(i+j)/3;mz+=P.getZ(i+j)/3}if(!open(mx,my,mz))for(let j=0;j<3;j++)a.push(P.getX(i+j),P.getY(i+j),P.getZ(i+j))}
    const S=new T.BufferGeometry();S.setAttribute('position',new T.Float32BufferAttribute(a,3));const nn=[];for(let i=0;i<a.length;i+=3)nn.push(a[i],a[i+1],a[i+2]);S.setAttribute('normal',new T.Float32BufferAttribute(nn,3));place(S,[0,hc,-.012],[0,0,0],[R*.97,R,R*1.10]);
    add(fin(S,(x,y,z)=>col(k.hel),2));{const p=[],n=[],q=[],m=16;for(let i=0;i<=m;i++){const a=.22+i/m*2.55,c=Math.cos(a+.0),s=Math.sin(a);for(const e of[-1,1]){const w=.030;p.push(e*w,hc+s*R*1.012,-.012+c*R*1.10*1.012);n.push(e*.12,s,c)}if(i<m){const b=i*2;q.push(b,b+1,b+2,b+1,b+3,b+2)}}const B=new T.BufferGeometry();B.setAttribute('position',new T.Float32BufferAttribute(p.map((v,i)=>v),3));B.setAttribute('normal',new T.Float32BufferAttribute(n,3));B.setIndex(q);add(fin(B,col(k.hs),2),false)}
    // jaw pads close the sides, the mask in front
    for(const s of[1,-1])add(fin(place(sph(.07,10,8),[s*.142,hc-.108,.070],[0,s*.5,0],[.55,.85,1.05]),col(k.hel),2));
    const m=(pts,r=.0125)=>add(fin(bar(pts,r),col(k.mask),2),false),z=hc-.012;for(const[y,w,d]of[[-.052,.168,.235],[-.108,.160,.246],[-.160,.128,.226]])m([[-w,z+y,.085],[-w*.72,z+y-.004,d-.035],[0,z+y-.006,d],[w*.72,z+y-.004,d-.035],[w,z+y,.085]]);for(const s of[1,-1])m([[s*.052,z-.045,.232],[s*.050,z-.11,.244],[s*.044,z-.165,.222]]);
    if(k.visor){const V=new T.SphereGeometry(.186,14,5,Math.PI*.5-.78,1.56,Math.PI*.5-.30,.42);place(V,[0,hc-.0,.032],[0,0,0],[.97,.95,1.02]);add(fin(V,col(k.visor),2),false)}}
  const geo=mergeGeometries(g),hull=mergeGeometries(o.map(q=>{const h=q.clone();for(const a of['uv','color'])h.deleteAttribute(a);return h}));return{geo,hull}}

// ---- how they are shaded: flat steps of light, a dark outline that keeps the same width on screen ----
const ramp=new T.DataTexture(new Uint8Array([104,104,122,168,226,246,255,255].flatMap(v=>[v,v,v,255])),8,1);ramp.minFilter=ramp.magFilter=T.LinearFilter;ramp.needsUpdate=true;
export const toonMat=(o={})=>new T.MeshToonMaterial({vertexColors:true,gradientMap:ramp,...o});
export function inkMat(){const m=new T.MeshBasicMaterial({color:INK,side:T.BackSide,fog:false});m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>','{float dz=-(modelViewMatrix*vec4(transformed,1.)).z;transformed+=normalize(objectNormal)*clamp(dz*.00095,.014,.046);}\n#include <project_vertex>').replace('#include <begin_vertex>','#include <begin_vertex>\n#ifndef USE_SKINNING\nvec3 objectNormal=normal;\n#endif')};return m}
// the number sheet: two spots a man, front and back, painted when he first comes on
export class Sheet{constructor(){this.W=2048;this.H=2048;this.n=0;const c=document.createElement('canvas');c.width=this.W;c.height=this.H;this.x=c.getContext('2d');this.x.fillStyle='#fff';this.x.fillRect(0,0,this.W,this.H);const t=this.tex=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4}
  add(k){const x=this.x,n=186,S=this,i=this.n++%60;k.cell=[0,1].map(b=>{const j=i*2+b,X=j%11*n,Y=Math.floor(j/11)*n;x.save();x.beginPath();x.rect(X,Y,n,n);x.clip();x.fillStyle=k.jer;x.fillRect(X,Y,n,n);x.translate(X,Y);x.scale(n/256,n/256);x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';const f=b?178:226,cy=b?164:136;x.font='800 '+f+'px "Barlow Condensed",BC,Impact,sans-serif';x.lineWidth=20;x.strokeStyle=k.nout;x.strokeText(k.num,128,cy,230);x.fillStyle=k.ncol;x.fillText(k.num,128,cy,230);
      if(b&&k.name){x.font='800 46px "Barlow Condensed",BC,Impact,sans-serif';x.fillStyle=k.ncol;x.fillText(k.name,128,44,138)}x.restore();const p=3;return[(X+p)/S.W,1-(Y+n-p)/S.H,(X+n-p)/S.W,1-(Y+p)/S.H]});this.tex.needsUpdate=true}}
export class Guy{constructor(scene,k,mats){const{geo,hull}=makeGeo(k);this.geo=geo;this.hull=hull;this.k=k;this.sk=new T.Skeleton(Array.from({length:NB},()=>new T.Bone()),Array.from({length:NB},()=>new T.Matrix4()));this.sk.computeBoneTexture();this.sk.update=()=>{};
    const mk=(g,m)=>{const e=new T.SkinnedMesh(g,m);e.bindMode='detached';e.bind(this.sk,new T.Matrix4());e.frustumCulled=false;e.matrixAutoUpdate=false;scene&&scene.add(e);return e};this.mesh=mk(geo,mats.toon);this.ink=mk(hull,mats.ink);this.mesh.castShadow=true;this.mesh.receiveShadow=true}
  show(v){this.mesh.visible=this.ink.visible=v}
  drop(scene){for(const m of[this.mesh,this.ink]){scene.remove(m);m.geometry.dispose()}this.sk.dispose()}
  // Q, P: turn and place of each joint, S: his size
  set(P,Q,S){bones(P,Q,S,this.sk.boneMatrices);this.sk.boneTexture.needsUpdate=true}}
export function bones(P,Q,S,o){for(let j=0;j<NB;j++){const x=Q[j*4],y=Q[j*4+1],z=Q[j*4+2],w=Q[j*4+3],i=j*16,b=J0[j];o[i]=(1-2*(y*y+z*z))*S;o[i+1]=2*(x*y+w*z)*S;o[i+2]=2*(x*z-w*y)*S;o[i+3]=0;o[i+4]=2*(x*y-w*z)*S;o[i+5]=(1-2*(x*x+z*z))*S;o[i+6]=2*(y*z+w*x)*S;o[i+7]=0;o[i+8]=2*(x*z+w*y)*S;o[i+9]=2*(y*z-w*x)*S;o[i+10]=(1-2*(x*x+y*y))*S;o[i+11]=0;
    for(let r=0;r<3;r++)o[i+12+r]=P[j*3+r]-(o[i+r]*b[0]+o[i+4+r]*b[1]+o[i+8+r]*b[2]);o[i+15]=1}}
// a man frozen in one pose, as plain shapes, for the bench
export function frozen(g,P,Q){const M=new Float32Array(NB*16);bones(P,Q,1,M);const q=g.clone(),p=q.attributes.position,n=q.attributes.normal,K=q.attributes.skinIndex,W=q.attributes.skinWeight;for(let i=0;i<p.count;i++){const a=[0,0,0],b=[0,0,0],v=[p.getX(i),p.getY(i),p.getZ(i)],u=[n.getX(i),n.getY(i),n.getZ(i)];for(let k=0;k<2;k++){const w=W.getComponent(i,k),j=K.getComponent(i,k)*16;if(w)for(let r=0;r<3;r++){a[r]+=w*(M[j+r]*v[0]+M[j+4+r]*v[1]+M[j+8+r]*v[2]+M[j+12+r]);b[r]+=w*(M[j+r]*u[0]+M[j+4+r]*u[1]+M[j+8+r]*u[2])}}p.setXYZ(i,...a);n.setXYZ(i,...b)}q.deleteAttribute('skinIndex');q.deleteAttribute('skinWeight');return q}
