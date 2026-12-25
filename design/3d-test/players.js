// The players' look: one sculpted body per build, painted by the shader from each point's place on the body (inches on a 6'2" man).
import * as T from './three.module.min.js';
import{dec,NB}from'./moves.js';
export const GEO={};
export function loadBodies(d){for(const[k,m]of Object.entries(d.m)){const g=new T.BufferGeometry(),p=dec.i16(m.p),P=new Float32Array(p.length),I=new Float32Array(p.length);for(let i=0;i<p.length;i++){I[i]=p[i]/400;P[i]=I[i]/36}
    g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('bp',new T.BufferAttribute(I,3));g.setAttribute('normal',new T.BufferAttribute(dec.i8(m.n),4,true));g.setAttribute('skinIndex',new T.BufferAttribute(dec.u8(m.k),4));g.setAttribute('skinWeight',new T.BufferAttribute(dec.u8(m.w),4,true));g.setAttribute('ex',new T.BufferAttribute(dec.u8(m.x),2));g.setIndex(new T.BufferAttribute(dec.u16(m.i),1));GEO[k]=g}
  GEO.J=d.J}
const cache={};
function numberTex(num,name){const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,512,256);x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';
  x.font='800 206px "Barlow Condensed",Impact,sans-serif';for(const[cx]of[[128],[384]]){x.strokeStyle='#0f0';x.lineWidth=20;x.strokeText(num,cx,cx>200?152:134);x.fillStyle='#f00';x.fillText(num,cx,cx>200?152:134)}
  x.font='700 44px "Barlow Condensed",Impact,sans-serif';x.fillStyle='#f00';x.fillText(name,384,27,230);const t=new T.CanvasTexture(c);t.anisotropy=4;t.generateMipmaps=true;return t}
const ZONES=`
void zone(vec3 b,float part,vec3 gx,vec3 gy,out vec3 alb,out float rgh,out float met,out float fold){float ax=abs(b.x);alb=uJer;rgh=.78;met=0.;fold=1.;
 if(part<.5){
  if(b.y>51.&&ax>10.2){ // arm
   float cuff=14.6;alb=ax<cuff?(ax>cuff-1.15?uTrim:uJer):uSkin;if(ax>=cuff){rgh=.5;fold=.12;
     if(uSlv>1.5){alb=uUnd;rgh=.7;fold=.5;}else if(uSlv>.5&&ax>20.6&&ax<22.3){alb=uUnd;rgh=.8;}
     if(ax>28.9){alb=uGlv;rgh=.55;fold=.2;}else if(ax>27.2&&uBand>.5){alb=uUnd;rgh=.8;}}
  }else if(b.y>41.6){ // jersey, or neck
   if(b.y>61.9&&ax<4.4){alb=uSkin*.8;rgh=.55;fold=0.;}else if(b.y>61.1&&ax<4.9)alb=uTrim;
   if(ax<6.&&b.y<61.&&b.y>44.){bool bk=b.z<0.;float h=bk?14.6:11.6,y0=bk?46.6:46.8;vec2 u=vec2((bk?-b.x:b.x)/12.+.5,(b.y-y0)/h);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec3 n=textureGrad(uNum,vec2(u.x*.5+(bk?.5:0.),u.y),vec2(gx.x/24.,gx.y/h),vec2(gy.x/24.,gy.y/h)).rgb;alb=mix(alb,uOut,smoothstep(.35,.65,n.g+n.r));alb=mix(alb,uNumC,smoothstep(.35,.65,n.r));}}
   if(b.y<46.&&ax>6.)alb=uJer;
  }else if(b.y>40.4&&ax<8.5){alb=b.y>40.6?vec3(.04):uPant;rgh=.5;if(b.z>0.&&ax<.9)alb=vec3(.55);
  }else{ // leg: how far down it he is, and which side of it
   vec2 q=vec2(ax,b.y)-vec2(3.78,37.44);vec2 A=vec2(.342,-.94);float l=dot(q,A),o=dot(q,vec2(.94,.342));alb=uPant;rgh=.62;
   if(l>18.6){alb=uSock;rgh=.85;fold=.35;if(l<19.7)alb=uTrim;if(l>25.5&&l<30.2){alb=vec3(.86);}
     if(b.y<6.3){alb=uShoe;rgh=.42;fold=.1;if(b.y<2.75)alb=vec3(.75);else if(b.z>-.5&&b.z<4.&&b.y>3.9&&ax-15.5<1.&&ax-15.5>-1.)alb=vec3(.82);}}
   else if(o>0.&&abs(b.z+.3)<(l<0.?1.7:1.35)){alb=abs(b.z+.3)<.62?uStr2:uStripe;}}
 }else if(part<1.5){alb=uHel;rgh=.2;fold=0.;met=.0;float r=length((b-vec3(0.,70.7,.5))/vec3(4.75,5.15,5.75));if(r<.93){alb=vec3(.05);rgh=.95;}else if(ax<.95&&b.y>70.)alb=uHStr;else if(ax<1.5&&b.y>70.&&uHStr2.x>=0.)alb=uHStr2;
   else{vec2 e=vec2(b.z-.3,b.y-70.6);float R=length(e);if(R<2.15&&ax>3.){alb=R>1.65?uHStr:(abs(e.x*.8+e.y)<.75||abs(e.x*.8-e.y)<.45?uHStr:uHel);}}if(length(vec2(b.z-.7,b.y-67.4))<.62&&ax>3.){alb=vec3(.03);rgh=.9;}
 }else if(part<2.5){alb=uMask;rgh=.35;met=.25;fold=0.;}
 else if(part<3.5){alb=uVisC;rgh=.06;met=.55;fold=0.;}
 else{alb=uSkin*.85;rgh=.55;fold=0.;if(b.y<68.6&&uBeard>.5)alb=mix(alb,vec3(.05,.035,.03),.75);if(length(vec2(ax-1.45,b.y-70.5))<.42&&b.z>3.)alb=vec3(.04);if(b.y>71.6)alb=vec3(.06);}
}
`;
// cloth folds as a small tiling texture of slopes: long soft creases that pull down and across
let NZ=null;function foldTex(){if(NZ)return NZ;const n=256,h=new Float32Array(n*n),R=(()=>{let s=77;return()=>{s=(s*16807)%2147483647;return s/2147483647}})();for(let k=0;k<150;k++){const cx=R()*n,cy=R()*n,a=(R()<.55?1.2:.35)+(R()-.5)*.9,l=26+R()*60,w=5+R()*9,g=(R()<.5?-1:1)*(.4+R()*.6),c=Math.cos(a),s=Math.sin(a),r=Math.ceil(l*1.7);
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const u=(i*c+j*s)/l,v=(-i*s+j*c+Math.sin(i*c*.05)*4)/w,e=u*u*2+v*v;if(e<6)h[((cy+j|0)%n+n)%n*n+((cx+i|0)%n+n)%n]+=g*Math.exp(-e)}}
  const d=new Uint8Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=(j*n+i)*4;d[o]=128+Math.max(-127,Math.min(127,(h[j*n+(i+1)%n]-h[j*n+(i+n-1)%n])*330));d[o+1]=128+Math.max(-127,Math.min(127,(h[(j+1)%n*n+i]-h[(j+n-1)%n*n+i])*330));d[o+2]=128;d[o+3]=255}
  NZ=new T.DataTexture(d,n,n);NZ.wrapS=NZ.wrapT=T.RepeatWrapping;NZ.magFilter=T.LinearFilter;NZ.minFilter=T.LinearMipmapLinearFilter;NZ.generateMipmaps=true;NZ.needsUpdate=true;return NZ}
const COL=['uJer','uTrim','uPant','uSock','uStripe','uStr2','uHel','uHStr','uHStr2','uMask','uSkin','uGlv','uShoe','uUnd','uNumC','uOut','uVisC'],FL=['uSlv','uBand','uBeard','uVisOn','uFold'];
export function kitMaterial(k,detail){const c=h=>h<0?new T.Vector3(-1,0,0):new T.Color(h),u={uNz:{value:foldTex()},uNum:{value:cache[k.num+k.name]||(cache[k.num+k.name]=numberTex(String(k.num),k.name))}};COL.forEach(n=>u[n]={value:k[n]==null?c('#111111'):k[n]===-1?c(-1):c(k[n])});FL.forEach(n=>u[n]={value:k[n]||0});u.uFold.value=detail?1:0;
  const m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.7,envMapIntensity:1});m.userData.u=u;m.defines={DETAIL:detail?1:0};m.customProgramCacheKey=()=>'kit'+(detail?1:0);
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 bp;attribute vec2 ex;varying vec3 vB;varying vec2 vEx;uniform float uVisOn;').replace('#include <begin_vertex>','#include <begin_vertex>\nvB=bp;vEx=ex;if(ex.x>130.&&ex.x<180.&&uVisOn<.5)transformed=vec3(0.,1.95,0.);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vB;varying vec2 vEx;uniform sampler2D uNum;uniform sampler2D uNz;uniform vec3 '+COL.join(',')+';uniform float '+FL.join(',')+';\n'+ZONES)
      .replace('#include <color_fragment>',`
 // four looks inside every pixel, so stripes, numbers and trim have smooth edges
 vec3 b=vB,gx=dFdx(vB),gy=dFdy(vB),alb=vec3(0.),za;float part=floor(vEx.x/50.+.5),rgh=0.,met,fold,zr;
 #if DETAIL
 // two looks first; only a pixel that sits on an edge pays for the other two
 vec3 a2;zone(b+gx*.125+gy*.375,part,gx,gy,za,zr,met,fold);alb=za;rgh=zr;zone(b-gx*.125-gy*.375,part,gx,gy,a2,zr,met,fold);vec3 df=abs(za-a2);alb+=a2;rgh+=zr;
 if(df.x+df.y+df.z>.004){zone(b-gx*.375+gy*.125,part,gx,gy,za,zr,met,fold);alb+=za;rgh+=zr;zone(b+gx*.375-gy*.125,part,gx,gy,za,zr,met,fold);alb=(alb+za)*.25;rgh=(rgh+zr)*.25;}else{alb*=.5;rgh*=.5;}
 #else
 zone(b+gx*.25+gy*.25,part,gx,gy,za,zr,met,fold);alb+=za;rgh+=zr;zone(b-gx*.25-gy*.25,part,gx,gy,za,zr,met,fold);alb=(alb+za)*.5;rgh=(rgh+zr)*.5;
 #endif
 float occ=vEx.y/255.;occ=occ*occ*.35+occ*.65;
`+'diffuseColor.rgb=alb;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>',`
#if DETAIL
 if(fold>0.){vec2 uv=vec2(b.x*.9+b.z*1.1+(b.z<0.?9.:0.),b.y)*.034;vec2 g=(texture2D(uNz,uv).rg-.5)*2.*fold;vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition);vec2 s0=dFdx(uv),s1=dFdy(uv);vec3 a1=cross(q1,normal),a0=cross(normal,q0);vec3 tt=a1*s0.x+a0*s1.x,bb=a1*s0.y+a0*s1.y;float dm=max(dot(tt,tt),dot(bb,bb)),sc=dm==0.?0.:inversesqrt(dm);normal=normalize(normal+(tt*g.x+bb*g.y)*sc*.85);}
#endif`)
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ*occ;reflectedLight.directDiffuse*=.35+.65*occ;reflectedLight.directSpecular*=occ;\n#if DETAIL\nfloat rimv=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);reflectedLight.indirectDiffuse+=alb*rimv*.5*occ;\n#endif')};
  return m}
const IB=[];// where each joint starts, to take a body point into its joint
export class Body{constructor(scene,man,kit,build){this.man=man;this.kit=kit;this.build=build;const J=GEO.J;this.sk=new T.Skeleton(Array.from({length:NB},()=>new T.Bone()),Array.from({length:NB},()=>new T.Matrix4()));this.sk.computeBoneTexture();this.sk.update=()=>{};
    this.mesh=new T.SkinnedMesh(GEO[build+'b'],kitMaterial(kit,true));this.mesh.bindMode='detached';this.mesh.bind(this.sk,new T.Matrix4());this.mesh.frustumCulled=false;this.mesh.matrixAutoUpdate=false;scene.add(this.mesh);this.mats={1:this.mesh.material};
    this.dep=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})}
  lod(l,detail){this.mesh.geometry=GEO[this.build+l];if(!this.mats[+detail])this.mats[+detail]=kitMaterial(this.kit,!!detail);this.mesh.material=this.mats[+detail]}
  sync(){boneMats(this.man,this.sk.boneMatrices);this.sk.boneTexture.needsUpdate=true}}
export function boneMats(man,o){const q=man.wq,p=man.wp,S=man.S,W=man.W||1,J=GEO.J;for(let j=0;j<NB;j++){const x=q[j*4],y=q[j*4+1],z=q[j*4+2],w=q[j*4+3],i=j*16,b=J[j],a=S;
    const m0=(1-2*(y*y+z*z))*a,m1=2*(x*y+w*z)*a,m2=2*(x*z-w*y)*a,m4=2*(x*y-w*z)*a,m5=(1-2*(x*x+z*z))*a,m6=2*(y*z+w*x)*a,m8=2*(x*z+w*y)*a,m9=2*(y*z-w*x)*a,m10=(1-2*(x*x+y*y))*a;
    o[i]=m0;o[i+1]=m1;o[i+2]=m2;o[i+3]=0;o[i+4]=m4;o[i+5]=m5;o[i+6]=m6;o[i+7]=0;o[i+8]=m8;o[i+9]=m9;o[i+10]=m10;o[i+11]=0;
    o[i+12]=p[j*3]-(m0*b[0]+m4*b[1]+m8*b[2]);o[i+13]=p[j*3+1]-(m1*b[0]+m5*b[1]+m9*b[2]);o[i+14]=p[j*3+2]-(m2*b[0]+m6*b[1]+m10*b[2]);o[i+15]=1}}
// a frozen man as plain geometry, for the players standing on the sideline
export function frozen(man,build,lod='c'){const g=GEO[build+lod],m=new Float32Array(NB*16);boneMats(man,m);const P=g.attributes.position,N=g.attributes.normal,K=g.attributes.skinIndex,W=g.attributes.skinWeight,n=P.count,op=new Float32Array(n*3),on=new Float32Array(n*3);
  for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),a=N.getX(i),b=N.getY(i),c=N.getZ(i);for(let k=0;k<4;k++){const w=W.getComponent(i,k);if(!w)continue;const j=K.getComponent(i,k)*16;for(let r=0;r<3;r++){op[i*3+r]+=w*(m[j+r]*x+m[j+4+r]*y+m[j+8+r]*z+m[j+12+r]);on[i*3+r]+=w*(m[j+r]*a+m[j+4+r]*b+m[j+8+r]*c)}}}
  const o=new T.BufferGeometry();o.setAttribute('position',new T.BufferAttribute(op,3));o.setAttribute('normal',new T.BufferAttribute(on,3));o.setAttribute('bp',g.attributes.bp);o.setAttribute('ex',g.attributes.ex);o.setIndex(g.index);return o}
export function ballMesh(){const pts=[];for(let i=0;i<=14;i++){const u=i/14*2-1;pts.push(new T.Vector2(Math.pow(Math.max(0,1-u*u),.62)*.094+.0005,u*.155))}const g=new T.LatheGeometry(pts,14),c=document.createElement('canvas');c.width=128;c.height=128;const x=c.getContext('2d');x.fillStyle='#6e3517';x.fillRect(0,0,128,128);x.fillStyle='#e9e4d8';x.fillRect(0,24,128,5);x.fillRect(0,99,128,5);x.fillRect(58,44,5,40);for(let i=0;i<7;i++)x.fillRect(52,46+i*6,17,2.5);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(g,new T.MeshStandardMaterial({map:t,roughness:.5}));m.castShadow=true;return m}
