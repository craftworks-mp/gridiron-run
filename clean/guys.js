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
// g.fin: how a piece takes the light: 0 cloth and skin, 1 gloss, 2 matte shell, 3 chrome, 4 metal flake, 5 mirror visor, 6 iridescent visor
function fin(g,c,w,uv,fz=0){if(g.index)g=g.toNonIndexed();const P=g.attributes.position,n=P.count,C=new Float32Array(n*3),K=new Uint16Array(n*4),W=new Float32Array(n*4),U=new Float32Array(n*2);
  for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=typeof c==='function'?c(x,y,z,i):c;C.set(k,i*3);const ws=typeof w==='function'?w(x,y,z):[[w,1]];ws.forEach(([b,v],j)=>{K[i*4+j]=b;W[i*4+j]=v});const q=uv?[g.attributes.uv.getX(i),g.attributes.uv.getY(i)]:WHITE;U.set(q,i*2)}
  for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);g.setAttribute('aFin',new T.BufferAttribute(new Float32Array(n).fill(fz),1));g.setAttribute('color',new T.BufferAttribute(C,3));g.setAttribute('uv',new T.BufferAttribute(U,2));g.setAttribute('skinIndex',new T.BufferAttribute(K,4));g.setAttribute('skinWeight',new T.BufferAttribute(W,4));return g}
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
    add(tube([[Y+.06,.03,.03,jr,x],[Y+.045,.075*af,.08*af,jr,x],[Y-.04,.088*af,.092*af,jr,x],[Y-.115,.084*af,.088*af,jr,x],[Y-.115,.086*af,.090*af,k.trim,x],[Y-.142,.084*af,.088*af,k.trim,x],[Y-.143,.066*af,.07*af,un,x],[Y-.20,.066*af,.068*af,un,x],...(k.bands?[[E+.075,.063*af,.066*af,un,x],[E+.075,.068*af,.071*af,k.bands,x],[E+.03,.064*af,.067*af,k.bands,x],[E+.03,.057*af,.06*af,un,x]]:[]),[E,.055*af,.058*af,un,x],[E-.07,.058*af,.060*af,un,x],[W+.075,.044*af,.046*af,un,x],[W+.075,.050*af,.052*af,k.band,x],[W+.03,.048*af,.050*af,k.band,x],[W+.0,.03,.03,k.band,x]],9,w));
    add(fin(place(sph(.058,9,7),[x,W-.030,.008],[0,0,0],[.80,1.16,1.0]),(X,y,z)=>col(k.gcuff&&y>W-.002?k.gcuff:k.glove),b+2));add(fin(place(sph(.026,6,5),[x-s*.034,W-.020,.045],[.5,0,0],[1,1.6,1]),col(k.glove),b+2),false)}
  // head and helmet
  const hy=cy0+D.neck,hc=hy+.185,R=.212;add(fin(place(new T.CylinderGeometry(.078,.095,.16,12),[0,hy+.0,-.005]),col(sk),(x,y)=>{const u=ss(hy-.05,hy+.06,y);return[[1,1-u],[2,u]]}),false);
  // his face: skin, eyes, a beard that is stubble or full
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),SK=col(sk),HR=col(k.hair),BD=k.beard==='full'?HR:k.beard?mix(SK,HR,.42):null;
  add(fin(place(sph(.158,16,11),[0,hc-.022,.034],[0,0,0],[.95,1.08,1]),(x,y,z)=>BD&&y<hc-.078-Math.max(0,.055-Math.abs(x))*.35&&z>.02?BD:SK,2),false);
  for(const s of[1,-1])add(fin(place(sph(.020,6,5),[s*.058,hc-.004,.183],[0,0,0],[.9,1.35,.5]),col('#14121a'),2),false);
  if(k.beard==='full')add(fin(place(new T.SphereGeometry(.172,18,8,Math.PI*.5-1.05,2.1,Math.PI*.5+.50,.85),[0,hc-.022,.034],[0,0,0],[.95,1.06,1.03]),HR,2),false);
  // hair that shows under the back of the helmet. The ends hang on the shoulders, so they follow the chest more than the head
  const hw=(x,y)=>{const u=ss(hc-.10,hc-.34,y)*.75;return[[2,1-u],[1,u]]},lock=(pts,r,n=5)=>{const T_=new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),n,r,5,false);add(fin(T_,HR,hw));add(fin(place(sph(r*1.02,5,4),pts[pts.length-1]),HR,hw))};
  if(k.hst==='locks')for(let i=0;i<9;i++){const a=(i-4)/4*1.12,x=Math.sin(a)*.158,z=-.012-Math.cos(a)*.178,L=.20+.05*((i*7)%4)/3;lock([[x*.8,hc-.13,z*.82],[x*1.03,hc-.20,z*1.02],[x*1.13,hc-.17-L*.62,z*1.10-.012],[x*1.12,hc-.15-L,z*1.06-.008]],.0205)}
  else if(k.hst==='twists')for(let i=0;i<8;i++){const a=(i-3.5)/3.5*1.05,x=Math.sin(a)*.158,z=-.012-Math.cos(a)*.178;lock([[x*.8,hc-.13,z*.84],[x*1.05,hc-.185,z*1.05],[x*1.16,hc-.215-.02*(i%2),z*1.15]],.0225,3)}
  else if(k.hst==='flow')for(let i=0;i<7;i++){const a=(i-3)/3*1.0,x=Math.sin(a)*.150,z=-.012-Math.cos(a)*.170,c=i%2?1:.94;lock([[x*.8,hc-.12,z*.84],[x*1.06,hc-.19,z*1.08*c],[x*1.10,hc-.25,z*1.05*c],[x*1.20,hc-.315+.012*(i%3),z*1.22*c]],.037,5)}
  else if(k.hst==='pony'){lock([[0,hc-.135,-.165],[0,hc-.165,-.215],[.012,hc-.25,-.232],[0,hc-.37,-.205]],.034,7);add(fin(place(sph(.03,7,5),[0,hc-.158,-.206]),col(k.hs),2))}
  else if(k.hst==='short')add(fin(place(sph(.15,12,5),[0,hc-.055,-.022],[0,0,0],[.93,.85,1.05]),(x,y,z)=>z<.0?HR:SK,2),false);
  {// the shell: a dome with the face cut out of it. ell(): a spot on it, a turned side to side, b up from the middle
    const AX=[R*.97,R,R*1.10],FZ={matte:2,chrome:3,flake:4}[k.hfin]||1,ell=(d,q=1)=>[d[0]*AX[0]*q,hc+d[1]*AX[1]*q,-.012+d[2]*AX[2]*q];
    let q=new T.SphereGeometry(1,30,18);q=q.toNonIndexed();const P=q.attributes.position,a=[],open=(x,y,z)=>z>.42&&y<.16&&y>-1&&Math.abs(x)<.60+.18*Math.max(0,-y)||y<-.80;for(let i=0;i<P.count;i+=3){let mx=0,my=0,mz=0;for(let j=0;j<3;j++){mx+=P.getX(i+j)/3;my+=P.getY(i+j)/3;mz+=P.getZ(i+j)/3}if(!open(mx,my,mz))for(let j=0;j<3;j++)a.push(P.getX(i+j),P.getY(i+j),P.getZ(i+j))}
    const S=new T.BufferGeometry();S.setAttribute('position',new T.Float32BufferAttribute(a,3));S.setAttribute('normal',new T.Float32BufferAttribute(a.slice(),3));place(S,[0,hc,-.012],[0,0,0],AX);add(fin(S,col(k.hel),2,false,FZ));
    // a flat patch laid on the shell: corners in shell directions, cut fine enough to follow the curve
    const skinOn=(tri,c,z,uvs)=>{const p=[],n=[],u=[];tri.forEach((d,i)=>{const l=Math.hypot(...d),e=d.map(v=>v/l);p.push(...ell(e,1.012));const m=e.map((v,j)=>v/AX[j]),ml=Math.hypot(...m);n.push(...m.map(v=>v/ml));if(uvs)u.push(...uvs[i])});const B=new T.BufferGeometry();B.setAttribute('position',new T.Float32BufferAttribute(p,3));B.setAttribute('normal',new T.Float32BufferAttribute(n,3));if(uvs)B.setAttribute('uv',new T.Float32BufferAttribute(u,2));add(fin(B,c,2,!!uvs,z),false)};
    // stripes over the crown: none, one, two or three
    for(const[x0,w]of{none:[],double:[[-.17,.062],[.17,.062]],triple:[[-.215,.045],[0,.085],[.215,.045]]}[k.stripes]||[[0,.142]]){const t=[],m=14,at=(i,x)=>{const g=.20+i/m*2.62,r=Math.sqrt(1-x*x);return[x,Math.sin(g)*r,Math.cos(g)*r]};for(let i=0;i<m;i++){const A=at(i,x0-w),B=at(i,x0+w),C=at(i+1,x0-w),E=at(i+1,x0+w);t.push(A,B,C,B,E,C)}skinOn(t,col(k.hs),FZ===2?2:1)}
    // the decal on both sides: a shape in the decal color, or his number from the sheet
    for(const s of[1,-1]){const up=[0,1,0],dir=(u,v)=>{const b=.10+v,a=1.45-u*1;return[s*Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)]};// u toward the face, v up
      if(k.decal==='num'){const c=k.dcell,t=[],uv=[],N=5,hw=.36,U=(i,j)=>[c[0]+(c[2]-c[0])*(s>0?1-i/N:i/N),c[1]+(c[3]-c[1])*j/N];const D=(i,j)=>dir((i/N*2-1)*hw,(j/N*2-1)*hw);for(let i=0;i<N;i++)for(let j=0;j<N;j++){const A=[i,j],B=[i+1,j],C=[i,j+1],E=[i+1,j+1];for(const T3 of s>0?[[A,C,B],[B,C,E]]:[[A,B,C],[B,E,C]])for(const[x,y]of T3){t.push(D(x,y));uv.push(U(x,y))}}skinOn(t,[1,1,1],FZ,uv)}
      else if(DEC[k.decal]){const t=[];for(const T3 of DEC[k.decal])for(const[x,y]of s>0?T3.slice().reverse():T3)t.push(dir(x,y));skinOn(t,col(k.decC||k.hs),FZ===2?2:1)}}
    // ear holes and jaw pads close the sides, the mask in front
    for(const s of[1,-1]){add(fin(place(sph(.018,8,6),[s*.196,hc-.078,-.004],[0,0,0],[.45,1.25,1]),col('#0d1018'),2),false);add(fin(place(sph(.07,10,8),[s*.142,hc-.108,.070],[0,s*.5,0],[.55,.85,1.05]),col(k.hel),2,false,FZ))}
    const m=(pts,r=.0125)=>add(fin(bar(pts,r),col(k.mask),2,false,1),false),z=hc-.012,ST=k.mstyle||'std',H3=(y,w,d)=>m([[-w,z+y,.085],[-w*.72,z+y-.004,d-.035],[0,z+y-.006,d],[w*.72,z+y-.004,d-.035],[w,z+y,.085]]);
    for(const[y,w,d]of ST==='2bar'?[[-.100,.162,.246],[-.158,.130,.230]]:ST==='cage'?[[-.040,.170,.232],[-.082,.166,.243],[-.124,.152,.243],[-.166,.126,.226]]:[[-.052,.168,.235],[-.108,.160,.246],[-.160,.128,.226]])H3(y,w,d);
    for(const s of[1,-1]){if(ST==='2bar')m([[s*.050,z-.10,.244],[s*.046,z-.16,.228]]);else m([[s*.052,z-.045,.232],[s*.050,z-.11,.244],[s*.044,z-.165,.222]]);if(ST==='cage')m([[s*.108,z-.045,.196],[s*.106,z-.11,.206],[s*.092,z-.165,.186]])}if(ST==='cage')m([[0,z-.040,.238],[0,z-.10,.252],[0,z-.168,.232]]);
    // visor: a curved shield behind the bars. Clear is only its rim and a streak of light
    if(k.visor){const VS=(a0,a1,b0,b1,r,c,fz,nx=14,ny=3)=>{const V=new T.SphereGeometry(r,nx,ny,Math.PI*.5+a0,a1-a0,Math.PI*.5-b1,b1-b0);place(V,[0,hc,.032],[0,0,0],[.97,.95,1.02]);add(fin(V,c,2,false,fz),false)},v=k.visor,lo=-.40,hi=.16,wd=.82;
      const RB=['#ff4d5a','#ffb02e','#f6f04a','#42e08a','#3fb8ff','#8a6bff','#ff5ad1'].map(col),grad=x=>{const u=Math.min(5.999,Math.max(0,(x/.15*.5+.5)*6)),i=Math.floor(u);return mix(RB[i],RB[i+1],u-i)};
      if(v==='clear'){VS(-wd,wd,hi-.035,hi,.188,col('#dfe8f4'),1);VS(-wd,wd,lo,lo+.03,.188,col('#dfe8f4'),1);VS(-.60,.02,hi-.10,hi-.065,.188,col('#ffffff'),0,8,1)}
      else VS(-wd,wd,lo,hi,.188,v==='rainbow'?(x=>grad(x)):col({smoke:'#10131c',gold:'#e8961c',mirror:'#4f8dff',redm:'#e0262e',iri:'#5a48d8'}[v]||'#10131c'),{smoke:1,iri:6,rainbow:5}[v]||5,20,4);
      const art=(a,b)=>{const y=Math.sin(b),c=Math.cos(b);return[Math.sin(a)*c*.188*.97*1.012,hc+y*.188*.95*1.012,.032+Math.cos(a)*c*.188*1.02*1.012]},put=(t,c,out=0)=>{const B=new T.BufferGeometry(),p=t.flatMap(q=>art(...q).map((v,i)=>i===2?v+out:v));B.setAttribute('position',new T.Float32BufferAttribute(p,3));B.setAttribute('normal',new T.Float32BufferAttribute(t.flatMap(q=>[Math.sin(q[0])*Math.cos(q[1]),Math.sin(q[1]),Math.cos(q[0])*Math.cos(q[1])]),3));add(fin(B,col(c),2),false)};
      if(k.vart==='snake')for(const s of[1,-1]){const eye=(rx,ry,c,q)=>{const t=[];for(let i=0;i<12;i++){const f=j=>{const g=j/12*Math.PI*2;return[s*.40+Math.cos(g)*rx,-.10+Math.sin(g)*ry+s*Math.cos(g)*rx*.22]};t.push([s*.40,-.10],f(i),f(i+1))}put(t,c)};eye(.21,.115,'#d9e62c');const p=[[s*.40-.032,-.10],[s*.40,-.215],[s*.40+.032,-.10],[s*.40-.032,-.10],[s*.40+.032,-.10],[s*.40,.015]];put(p,'#101010',.003)}
      if(k.vart==='flame')for(const[sc,c,dz]of[[1,'#ff6a1a',0],[.55,'#ffd23f',.02]]){const t=[];for(let i=0;i<7;i++){const a=-.72+i*.24,w=.125*(sc*.5+.5),h=(.20+.13*((i*3)%4)/3)*sc;t.push([a-w,lo+dz],[a+w,lo+dz],[a+.05,lo+dz+h])}put(t,c)}}}
  const geo=mergeGeometries(g),hull=mergeGeometries(o.map(q=>{const h=q.clone();for(const a of['uv','color','aFin'])h.deleteAttribute(a);return h}));return{geo,hull}}

// ---- how they are shaded: flat steps of light, a dark outline that keeps the same width on screen ----
const ramp=new T.DataTexture(new Uint8Array([104,104,122,168,226,246,255,255].flatMap(v=>[v,v,v,255])),8,1);ramp.minFilter=ramp.magFilter=T.LinearFilter;ramp.needsUpdate=true;
// the decals, as triangles: u toward the face, v up, about a third of the shell wide
const DEC=(()=>{const tri=(p,ix)=>ix.map(t=>t.map(i=>p[i])),sub=(T3,n)=>{let q=T3;while(n--)q=q.flatMap(([a,b,c])=>{const m=(p,r)=>[(p[0]+r[0])/2,(p[1]+r[1])/2],d=m(a,b),e=m(b,c),f=m(c,a);return[[a,d,f],[d,b,e],[f,e,c],[d,e,f]]});return q},ccw=T3=>T3.map(t=>{const[a,b,c]=t;return(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0?t:[a,c,b]});
  const st=[];for(let i=0;i<10;i++){const r=i%2?.135:.33,a=Math.PI/2+i*Math.PI/5;st.push([Math.cos(a)*r,Math.sin(a)*r])}const star=[];for(let i=0;i<10;i++)star.push([[0,0],st[i],st[(i+1)%10]]);
  const bolt=tri([[-.40,-.16],[-.10,.14],[.44,.24],[.12,.05],[.20,-.02],[-.16,-.20],[-.02,-.02]],[[0,1,6],[1,3,6],[1,2,3],[6,3,4],[0,6,5],[6,4,5]]);
  const wing=[];for(let i=0;i<4;i++){const y=.17-i*.105,L=.42-i*.085;wing.push([[.34-i*.05,y+.055],[-L,y+.075-i*.01],[.30-i*.05,y-.045]],[[.34-i*.05,y+.055],[-L,y+.075-i*.01],[-L*.4,y+.10]])}
  return{star:ccw(sub(star,1)),bolt:ccw(sub(bolt,2)),wing:ccw(sub(wing,2))}})();
// cloth and skin stay flat. A shell or a visor adds its own light on top: a lamp streak on gloss, a soft sheen on matte, a mirrored stadium on chrome, sparks in metal flake
export const toonMat=(o={})=>{const m=new T.MeshToonMaterial({vertexColors:true,gradientMap:ramp,...o});m.onBeforeCompile=s=>{
  s.vertexShader='attribute float aFin;varying float vFin;varying vec3 vRest;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFin=aFin;vRest=position;');
  s.fragmentShader='varying float vFin;varying vec3 vRest;\nfloat h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\n'+s.fragmentShader.replace('#include <opaque_fragment>',`if(vFin>.5){
    vec3 nv=normalize(normal),vd=normalize(vViewPosition),rw=normalize(inverseTransformDirection(reflect(-vd,nv),viewMatrix));float fr=pow(1.-max(dot(nv,vd),0.),3.),up=rw.y;
    float lamp=smoothstep(.925,.965,dot(rw,normalize(vec3(-.35,.80,.48)))),lamp2=smoothstep(.955,.975,dot(rw,normalize(vec3(.62,.70,.30))));
    if(vFin<1.5){outgoingLight+=vec3(1.)*(lamp*.55+lamp2*.35)+diffuseColor.rgb*fr*.35+vec3(fr*.10);}
    else if(vFin<2.5){outgoingLight*=.90;outgoingLight+=diffuseColor.rgb*smoothstep(.45,.95,dot(rw,normalize(vec3(-.3,.9,.3))))*.22;}
    else if(vFin<3.5){vec3 b=diffuseColor.rgb,sky=mix(b*1.15+.12,vec3(1.),.55),gr=b*.42,hz=b*.16;vec3 c=up>.06?mix(b*.95+.06,sky,smoothstep(.06,.75,up)):up>-.05?hz:mix(gr*1.5,gr*.7,smoothstep(-.05,-.8,up));c+=vec3(1.)*(lamp*.85+lamp2*.7);outgoingLight=mix(outgoingLight,c,.88);}
    else if(vFin<4.5){vec3 g=floor(vRest*185.);float r=h31(g),tw=step(.86,r)*(.35+.65*smoothstep(.3,1.,sin(dot(rw,vec3(9.,13.,7.))*2.+r*40.)));float far=smoothstep(26.,9.,vViewPosition.z);outgoingLight+=(vec3(.85)+diffuseColor.rgb*.5)*tw*.50*far+vec3(.05)*(1.-far)+vec3(1.)*lamp*.42;}
    else{vec3 b=diffuseColor.rgb;if(vFin>5.5){float u=fr*1.6+up*.55+vRest.x*2.2;b=.52+.48*cos(6.2832*(u+vec3(.0,.33,.67)));b=mix(b,vec3(.24,.16,.62),.30);}vec3 c=mix(b*.62,b*1.2+.10,smoothstep(-.5,.7,up));c+=vec3(1.)*(lamp*.8+lamp2*.6);c=mix(c,c+.22,smoothstep(.0,.05,sin(vRest.y*60.+vRest.x*26.)-.93)*.8);outgoingLight=c;}}
  #include <opaque_fragment>`)};return m};

export function inkMat(){const m=new T.MeshBasicMaterial({color:INK,side:T.BackSide,fog:false});m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>','{float dz=-(modelViewMatrix*vec4(transformed,1.)).z;transformed+=normalize(objectNormal)*clamp(dz*.00095,.014,.046);}\n#include <project_vertex>').replace('#include <begin_vertex>','#include <begin_vertex>\n#ifndef USE_SKINNING\nvec3 objectNormal=normal;\n#endif')};return m}
// the number sheet: two spots a man, front and back, plus a small one for a number on the helmet, painted when he first comes on
const CW=170,CN=12,CM=60;
export class Sheet{constructor(){this.W=2048;this.H=2048;this.n=0;const c=document.createElement('canvas');c.width=this.W;c.height=this.H;this.x=c.getContext('2d');this.x.fillStyle='#fff';this.x.fillRect(0,0,this.W,this.H);const t=this.tex=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4}
  add(k){const x=this.x,n=CW,S=this,i=this.n++%CM,uv=(X,Y,w,p)=>[(X+p)/S.W,1-(Y+w-p)/S.H,(X+w-p)/S.W,1-(Y+p)/S.H];k.cell=[0,1].map(b=>{const j=i*2+b,X=j%CN*n,Y=Math.floor(j/CN)*n;x.save();x.beginPath();x.rect(X,Y,n,n);x.clip();x.fillStyle=k.jer;x.fillRect(X,Y,n,n);x.translate(X,Y);x.scale(n/256,n/256);x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';const f=b?178:226,cy=b?164:136;x.font='800 '+f+'px "Barlow Condensed",BC,Impact,sans-serif';x.lineWidth=20;x.strokeStyle=k.nout;x.strokeText(k.num,128,cy,230);x.fillStyle=k.ncol;x.fillText(k.num,128,cy,230);
      if(b&&k.name){x.font='800 46px "Barlow Condensed",BC,Impact,sans-serif';x.fillStyle=k.ncol;x.fillText(k.name,128,44,138)}x.restore();return uv(X,Y,n,3)});
    if(k.decal==='num'){/* four to a cell, below the jersey numbers */const w=n/2,j=CM*2*4+i,X=Math.floor(j/4)%CN*n+j%2*w,Y=Math.floor(Math.floor(j/4)/CN)*n+(j%4>>1)*w;x.save();x.beginPath();x.rect(X,Y,w,w);x.clip();x.fillStyle=k.hel;x.fillRect(X,Y,w,w);x.font='italic 800 '+Math.round(w*.86)+'px "Barlow Condensed",BC,Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle=k.decC||k.hs;x.fillText(k.num,X+w/2,Y+w*.54,w*.9);x.restore();k.dcell=uv(X,Y,w,2)}
    this.tex.needsUpdate=true}}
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
