// Falls: a real body for the length of a tackle. Every bone is a solid piece with its own weight, held to the next one by a joint that only bends the
// way a real one does, on grass that grips. He starts with the exact position and speed every part of him had. From there a real recorded fall, dive,
// roll or get-up leads: his muscles follow it at full strength the whole way (Ref, plan). The hit, the grass and the other man only push him off it.
// Units: yards and seconds on a real-size man (the page draws everyone S0 times bigger, gravity included), one man's weight = about 1.
import{B,NB,qm,qcm,qv,qa,solve,level}from'./moves.js';
const{sin,cos,sqrt,atan2,hypot,exp,PI,abs,min,max}=Math,cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)};
export const FK={g:10.7,h:1/240,it:2,mu:.62,cleat:.95,grip:9,reach:4.2,drive:3.8,dep:.6,mus:1.25,tilt:7,lift:.95,let:.25,shock:.3};
// bone, share of his weight, radius, muscle group, how strong the joint above it is (torque for a man of weight 1)
const D=[[B.hip,.125,.150,'',0],[B.belly,.055,.135,'t',4.2],[B.ribs,.080,.135,'t',4.2],[B.chest,.185,.150,'t',4.2],[B.neck,.022,.075,'n',.9],[B.head,.078,.140,'n',.8],
  [B.lu,.122,.088,'l',5.6],[B.ll,.047,.062,'l',4.6],[B.lf,.019,.036,'l',2.2],[B.ru,.122,.088,'l',5.6],[B.rl,.047,.062,'l',4.6],[B.rf,.019,.036,'l',2.2],
  [B.la,.030,.066,'a',1.5],[B.le,.027,.050,'a',1.1],[B.ra,.030,.066,'a',1.5],[B.re,.027,.050,'a',1.1]];
const N=D.length,IX={};D.forEach((d,i)=>IX[d[0]]=i);
const KID={[B.belly]:B.ribs,[B.ribs]:B.chest,[B.chest]:B.neck,[B.neck]:B.head,[B.lu]:B.ll,[B.ll]:B.lf,[B.ru]:B.rl,[B.rl]:B.rf,[B.la]:B.le,[B.le]:B.lh,[B.ra]:B.re,[B.re]:B.rh,[B.lf]:B.lt,[B.rf]:B.rt};
// how far each joint swings (around a middle direction, in the bone above) and twists, in radians
const LIM={[B.belly]:[[0,1,.18],.42,.30],[B.ribs]:[[0,1,.16],.36,.26],[B.chest]:[[0,1,.12],.34,.26],[B.neck]:[[0,1,.12],.48,.6],[B.head]:[[0,1,.1],.42,.6],[B.lu]:[[.24,-.72,.66],1.22,.62],[B.ru]:[[-.24,-.72,.66],1.22,.62],[B.lf]:[null,.62,.35],[B.rf]:[null,.62,.35],[B.la]:[[.62,-.12,.78],1.72,1.3],[B.ra]:[[-.62,-.12,.78],1.72,1.3]};
const HINGE={[B.ll]:[.02,2.45],[B.rl]:[.02,2.45],[B.le]:[.03,2.5],[B.re]:[.03,2.5]};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nz=a=>{const l=hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]};
const rot=(q,v)=>{const o=[0,0,0];qv(o,0,q,0,v[0],v[1],v[2]);return o},irot=(q,v)=>rot([-q[0],-q[1],-q[2],q[3]],v),mul=(a,b)=>{const o=[0,0,0,1];qm(o,0,a,0,b,0);return o},cmul=(a,b)=>{const o=[0,0,0,1];qcm(o,0,a,0,b,0);return o};
const mixq=(a,b,t)=>{const d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],s=d<0?-t:t,o=[0,1,2,3].map(i=>a[i]*(1-t)+b[i]*s),l=hypot(...o)||1;return o.map(v=>v/l)};

const twistY=q=>{const a=2*atan2(q[1],q[3]);return a>PI?a-2*PI:a<-PI?a+2*PI:a},conj=q=>[-q[0],-q[1],-q[2],q[3]],yq=a=>[0,sin(a/2),0,cos(a/2)],wrap=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a};
// ---- the recordings he follows ----
const BY=new WeakMap(),book=L=>{let b=BY.get(L);if(b)return b;b={};for(const[n,t,s,l,t0]of L.clips)if(t==='down'||t==='back'){const Y=new Float32Array(l),ms=new Float32Array(l);for(let i=1;i<l;i++){Y[i]=Y[i-1]+(L.v[(s+i)*3+2]+L.v[(s+i-1)*3+2])/2/L.fps;let e=0;for(let j=1;j<NB;j++)if(j!==B.lt&&j!==B.rt&&j!==B.lh&&j!==B.rh){let d=0;for(let m=0;m<4;m++)d+=L.q[((s+i)*NB+j)*4+m]*L.q[((s+i-1)*NB+j)*4+m];e+=2*Math.acos(min(1,abs(d)))*L.fps}ms[i]=e/15}
    // how fast he plays a get-up: an athlete doesn't linger where the man in the recording did
    const rate=new Float32Array(l);for(let i=0;i<l;i++){let e=0,k=0;for(let d=-6;d<=6;d++){const x=i+d;if(x>0&&x<l){e+=ms[x];k++}}rate[i]=cl(2.0/(e/k),1.2,2.7)}b[n]={tag:t,s,l,t0:t0||0,Y,ms,rate}}BY.set(L,b);return b};
// parts: [{n: recording, mir, keys: [[seconds after the hit, seconds into the recording], ...], x: seconds to flow into it}]
class Ref{constructor(L,parts){this.L=L;this.b=book(L);this.parts=parts;this.yo=0;this.lq=new Float32Array(NB*4);this.root=[0,0,0,1];this.hy=1;this.t=0}
  clip(p,ct,o){const L=this.L,c=this.b[p.n],q=this.tmp||(this.tmp=new Float32Array(NB*4)),mq_=this.tm2||(this.tm2=new Float32Array(NB*4));q.fill(0);let hy=0;const W=[.12,.23,.30,.23,.12],R=[0,0,0,0];for(let k=0;k<5;k++){const x=cl((ct[k]-c.t0)*L.fps,0,c.l-1.001),i=Math.floor(x),u=x-i,a=(c.s+i)*NB*4,d=a+NB*4;for(let j=0;j<NB*4;j+=4){let v;if(j===0){v=mul(yq(c.Y[i]+(c.Y[i+1]-c.Y[i])*u),mixq([L.q[a],L.q[a+1],L.q[a+2],L.q[a+3]],[L.q[d],L.q[d+1],L.q[d+2],L.q[d+3]],u))}else v=[0,1,2,3].map(m=>L.q[a+j+m]*(1-u)+L.q[d+j+m]*u);const g=v[0]*q[j]+v[1]*q[j+1]+v[2]*q[j+2]+v[3]*q[j+3]<0?-W[k]:W[k];for(let m=0;m<4;m++)q[j+m]+=v[m]*g}hy+=(L.hy[c.s+i]*(1-u)+L.hy[c.s+i+1]*u)*W[k]}
    for(let j=0;j<NB*4;j+=4){const l=1/(hypot(q[j],q[j+1],q[j+2],q[j+3])||1);for(let m=0;m<4;m++)q[j+m]*=l}if(p.mir){mirrored(q,mq_);o.q.set(mq_)}else o.q.set(q);o.hy=hy;return o}
  static key(K,t){if(t<=K[0][0])return K[0][1]+(t-K[0][0])*0;const n=K.length;for(let i=1;i<n;i++)if(t<K[i][0]){const u=(t-K[i-1][0])/(K[i][0]-K[i-1][0]);return K[i-1][1]+(K[i][1]-K[i-1][1])*u}return K[n-1][1]}
  sample(p,t,o){return this.clip(p,[-.05,-.025,0,.025,.05].map(d=>Ref.key(p.keys,t+d)),o)}
  // live: what the running animation would be doing now
  to(t,live){this.t=t;if(live)this.live=live;const v=this.live,o=this.lq;o.set(v.q);let R=[v.q[0],v.q[1],v.q[2],v.q[3]],hy=v.hy;const S=this.S||(this.S={q:new Float32Array(NB*4),hy:1});for(const p of this.parts){const t0=p.keys[0][0],w=ss(t0,t0+p.x,t);if(w<=0)continue;this.sample(p,t,S);const r=[S.q[0],S.q[1],S.q[2],S.q[3]];if(p.yo==null)p.yo=twistY(mul(R,conj(r)));R=mixq(R,mul(yq(p.yo),r),w);for(let j=4;j<NB*4;j+=4){const m=mixq([o[j],o[j+1],o[j+2],o[j+3]],[S.q[j],S.q[j+1],S.q[j+2],S.q[j+3]],w);o[j]=m[0];o[j+1]=m[1];o[j+2]=m[2];o[j+3]=m[3]}hy+=(S.hy-hy)*w}
    this.r0=R;this.hy=hy}
  // he follows it the way he is really turned by now: only which way is up comes from the recording, not which way he faces
  turn(f,dt,face){const Rw=mul(yq(this.yo),this.r0),H=f.b[0].q,u=rot(Rw,[0,1,0]),b=rot(H,[0,1,0]);let d=0;if(u[1]>.55&&b[1]>.3)d=twistY(mul(H,conj(Rw)));else if(u[1]>-.35&&hypot(u[0],u[2])>.6&&hypot(b[0],b[2])>.5)d=wrap(atan2(b[0],b[2])-atan2(u[0],u[2]));d=cl(d,-1.2,1.2);this.yo+=d*(1-exp(-dt/.06));
    if(face!=null&&u[1]>.3){const g=rot(Rw,[0,0,1]);this.yo+=cl(wrap(face-atan2(g[0],g[2])),-.6,.6)*(1-exp(-dt/.05))*.8}this.root=mul(yq(this.yo),this.r0)}
  chest(){let q=this.root;for(const j of[B.belly,B.ribs,B.chest])q=mul(q,[this.lq[j*4],this.lq[j*4+1],this.lq[j*4+2],this.lq[j*4+3]]);return q}}

class Bone{// one solid piece
  constructor(m,j,mass,r,axis,L,ends,com){this.m=m;this.j=j;this.r=r;this.im=1/mass;this.mass=mass;this.ax=axis;this.com=com;this.ends=ends;
    const wide=j===B.hip||j===B.chest||j===B.ribs||j===B.belly,Ia=wide?mass*.022:mass*r*r*.6,It=wide?mass*.022:mass*(L*L/12+r*r*.3);const f=.00016;this.ia=1/max(Ia,f);this.it=1/max(It,f*1.5);
    this.x=[0,0,0];this.q=[0,0,0,1];this.v=[0,0,0];this.w=[0,0,0];this.xp=[0,0,0];this.qp=[0,0,0,1];this.a=[0,0,0]}
  pt(l){const o=rot(this.q,[l[0]-this.com[0],l[1]-this.com[1],l[2]-this.com[2]]);return[this.x[0]+o[0],this.x[1]+o[1],this.x[2]+o[2]]}
  ptp(l){const o=rot(this.qp,[l[0]-this.com[0],l[1]-this.com[1],l[2]-this.com[2]]);return[this.xp[0]+o[0],this.xp[1]+o[1],this.xp[2]+o[2]]}
  loc(p){const o=irot(this.q,[p[0]-this.x[0],p[1]-this.x[1],p[2]-this.x[2]]);return[o[0]+this.com[0],o[1]+this.com[1],o[2]+this.com[2]]}
  // how easily it turns: less about its long way than end over end
  iI(v){const a=this.a,d=(this.ia-this.it)*dot(a,v),t=this.it;return[v[0]*t+a[0]*d,v[1]*t+a[1]*d,v[2]*t+a[2]*d]}
  wAt(r,n){const c=cross(r,n);return this.im+dot(c,this.iI(c))}
  push(p,r,s){this.x[0]+=p[0]*this.im*s;this.x[1]+=p[1]*this.im*s;this.x[2]+=p[2]*this.im*s;const c=cross(r,p),d=this.iI(c);this.turn(d,s)}
  turn(d,s){const q=this.q,x=d[0]*s*.5,y=d[1]*s*.5,z=d[2]*s*.5,a=q[0],b=q[1],c=q[2],w=q[3];q[0]=a+x*w+y*c-z*b;q[1]=b+y*w+z*a-x*c;q[2]=c+z*w+x*b-y*a;q[3]=w-x*a-y*b-z*c;const l=1/hypot(q[0],q[1],q[2],q[3]);q[0]*=l;q[1]*=l;q[2]*=l;q[3]*=l}
  axis(){this.a=rot(this.q,this.ax)}}

export class FallMan{
  // man: where he is now. was: {wp,wq,dt} where every bone was a moment ago
  constructor(man,was,S0,rnd,ballArm){this.man=man;this.S0=S0;this.s=man.S/S0;this.ballArm=ballArm;const o=man.off,s=this.s,off=j=>[o[j*3]*s,o[j*3+1]*s,o[j*3+2]*s];this.off=off;const wt=.62+.38*(man.wt||1);this.wt=man.wt||1;
    this.rnd=[0,1,2,3,4,5,6,7].map(()=>rnd());this.J=0;this.t=0;this.down=null;this.rest=0;
    this.b=D.map(([j,mf,r])=>{const w=j===B.hip||j===B.chest||j===B.ribs||j===B.belly;let e;const k=KID[j]!=null?off(KID[j]):null;
      if(j===B.hip)e=[[.085*s,-.03*s,0],[-.085*s,-.03*s,0]];else if(j===B.chest)e=[[.125*s,.12*s,0],[-.125*s,.12*s,0]];else if(j===B.ribs||j===B.belly)e=[[.05*s,.09*s,.01*s],[-.05*s,.09*s,.01*s]];else if(j===B.head)e=[[0,.135*s,.02*s],[0,.135*s,.02*s]];
      else if(j===B.lf||j===B.rf)e=[[0,-.058*s,-.055*s],[0,-.058*s,.20*s]];else if(j===B.le||j===B.re)e=[[0,0,0],k.map(v=>v*1.22)];else e=[[0,0,0],k];
      const com=[0,1,2].map(i=>(e[0][i]+e[1][i])/2),L=hypot(e[1][0]-e[0][0],e[1][1]-e[0][1],e[1][2]-e[0][2]),b=new Bone(this,j,mf*this.wt,r*s*(w?.94+.06*this.wt:1),w?[0,1,0]:L>1e-3?nz([0,1,2].map(i=>e[1][i]-e[0][i])):[0,1,0],max(L,.1),e,com);
      const p=man.wp,q=man.wq;b.q=[q[j*4],q[j*4+1],q[j*4+2],q[j*4+3]];const at=(P,Q)=>{const c=rot([Q[j*4],Q[j*4+1],Q[j*4+2],Q[j*4+3]],com);return[P[j*3]/S0+c[0],P[j*3+1]/S0+c[1],P[j*3+2]/S0+c[2]]};b.x=at(p,q);const x0=at(was.wp,was.wq);b.v=[0,1,2].map(i=>(b.x[i]-x0[i])/was.dt);
      const q0=[was.wq[j*4],was.wq[j*4+1],was.wq[j*4+2],was.wq[j*4+3]],dq=mul(b.q,[-q0[0],-q0[1],-q0[2],q0[3]]),sg=dq[3]<0?-2:2;b.w=[0,1,2].map(i=>cl(dq[i]*sg/was.dt,-14,14));return b});
    // no part may start wildly faster than he is (a blend between two recordings can look like that for one frame)
    if(was.v){const m=this.mid();for(const b of this.b)for(const i of[0,2])b.v[i]+=was.v[i]-m.v[i]}
    const vh=this.b[0].v;for(const b of this.b){const d=[0,1,2].map(i=>b.v[i]-vh[i]),l=hypot(...d);if(l>6)for(let i=0;i<3;i++)b.v[i]=vh[i]+d[i]*6/l}
    this.jt=D.slice(1).map(([j,,,g,tq],n)=>{const pj=man.L.par[j],A=this.b[IX[pj]],C=this.b[n+1],J={j,A,C,g,tq,la:off(j),lb:[0,0,0],rel:cmul(A.q,C.q),qt:cmul(A.q,C.q),lim:null,hg:null};const cd=C.ax;
      if(HINGE[j]){// the way this knee or elbow bends: from how it is bent now, or the normal way when it is straight
        const d1=rot(A.q,A.ax),d2=rot(C.q,C.ax),leg=g==='l',sd=j===B.ll||j===B.le?1:-1,df=leg?rot(A.q,[cos(PI/9),sd*sin(PI/9),0]):rot(A.q,[0,-sd,0]);let h=cross(d1,d2),k=ss(.12,.4,hypot(...h));h=nz(h);if(dot(h,df)<-.2&&leg)k=0;h=nz([0,1,2].map(i=>h[i]*k+df[i]*(1-k)));h=nz([0,1,2].map(i=>h[i]-d1[i]*dot(h,d1)));
        J.hg={a:irot(A.q,h),c:irot(C.q,h),r:HINGE[j]}}
      else{const L=LIM[j],mid=L[0]?nz(L[0]):irot(A.q,rot(C.q,cd)),now=irot(A.q,rot(C.q,cd)),sw=Math.acos(cl(dot(mid,now),-1,1)),tw=this.twist(J.rel,cd);const lat=dot(rot(A.q,[j===B.lu?1:-1,0,0]),rot(C.q,cd));J.lim={out:max(.50,Math.asin(cl(lat,-1,1))+.03),mid,sw:max(L[1],sw+.05),tw:max(L[2],abs(tw)+.08),cd}}
      return J})}
  twist(q,d){const a=2*atan2(q[0]*d[0]+q[1]*d[1]+q[2]*d[2],q[3]);return a>PI?a-2*PI:a<-PI?a+2*PI:a}
  // his muscles follow the recording. The arm with the ball stays wrapped round it
  mineBall(J){return this.ballArm&&(J.j===(this.ballArm>0?B.la:B.ra)||J.j===(this.ballArm>0?B.le:B.re))}
  aim(){const q=this.ref.lq;for(const J of this.jt){const j=J.j*4;J.qt=this.mineBall(J)?J.rel:[q[j],q[j+1],q[j+2],q[j+3]]}}
  // strength in each part of him: all of it, less a jolt right at the hit
  power(J){const m=FK.mus*this.force;if(this.mineBall(J))return 2.2;if(J.g==='n')return 1.1*m;return(J.g==='a'?this.arm:J.g==='l'?this.leg:1)*m}
  mid(){let m=0,x=[0,0,0],v=[0,0,0];for(const b of this.b){m+=b.mass;for(let i=0;i<3;i++){x[i]+=b.x[i]*b.mass;v[i]+=b.v[i]*b.mass}}return{x:x.map(a=>a/m),v:v.map(a=>a/m),m}}
  face(){return rot(this.b[0].q,[0,0,1])[1]*.5+rot(this.b[3].q,[0,0,1])[1]*.5}// -1 face down, 1 on his back
  bone(j){return this.b[IX[j]]}
  write(rem=0){const m=this.man,wq=m.wq,wp=m.wp,S0=this.S0,par=m.L.par,q=new Array(NB);for(let i=0;i<N;i++){const b=this.b[i],k=b.q.slice();if(rem){const w=b.w,x=w[0]*rem*.5,y=w[1]*rem*.5,z=w[2]*rem*.5,[a,c,d,e]=k;k[0]=a+x*e+y*d-z*c;k[1]=c+y*e+z*a-x*d;k[2]=d+z*e+x*c-y*a;k[3]=e-x*a-y*c-z*d;const l=hypot(...k);for(let n=0;n<4;n++)k[n]/=l}wq.set(k,D[i][0]*4)}
    if(!this.hq)this.hq=[0,1].map(i=>{const e=[B.le,B.re][i]*4,h=[B.lh,B.rh][i]*4;return cmul([wq[e],wq[e+1],wq[e+2],wq[e+3]],[m.wq0[h],m.wq0[h+1],m.wq0[h+2],m.wq0[h+3]])});
    for(const[j,h]of[[B.lh,this.hq[0]],[B.rh,this.hq[1]]]){const e=par[j]*4;wq.set(mul([wq[e],wq[e+1],wq[e+2],wq[e+3]],h),j*4)}
    for(const j of[B.lt,B.rt]){const e=par[j]*4;wq.set(wq.slice(e,e+4),j*4)}
    const b=this.b[0],c=rot(b.q,b.com);for(let i=0;i<3;i++)wp[i]=(b.x[i]+b.v[i]*rem-c[i])*S0;const t=[0,0,0];for(let j=1;j<NB;j++){const p=par[j],o=m.off;qv(t,0,wq,p*4,o[j*3],o[j*3+1],o[j*3+2]);for(let i=0;i<3;i++)wp[j*3+i]=wp[p*3+i]+t[i]*m.S}level(m)}
}

// closest points of two pieces (each a rounded stick)
const segseg=(p,q,r,s)=>{const d1=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],d2=[s[0]-r[0],s[1]-r[1],s[2]-r[2]],w=[p[0]-r[0],p[1]-r[1],p[2]-r[2]],a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,w);let u,v;if(a<1e-8&&e<1e-8){u=v=0}else if(a<1e-8){u=0;v=cl(f/e,0,1)}else{const c=dot(d1,w);if(e<1e-8){v=0;u=cl(-c/a,0,1)}else{const b=dot(d1,d2),n=a*e-b*b;u=n>1e-9?cl((b*f-c*e)/n,0,1):.5;v=(b*u+f)/e;if(v<0){v=0;u=cl(-c/a,0,1)}else if(v>1){v=1;u=cl((b-c)/a,0,1)}}}
  return[[p[0]+d1[0]*u,p[1]+d1[1]*u,p[2]+d1[2]*u],[r[0]+d2[0]*v,r[1]+d2[1]*v,r[2]+d2[2]*v]]};

export class Pile{
  // a: the man with the ball. b: the man who brings him down (or null: he lost his feet on his own)
  constructor(a,b,rnd){this.a=a;this.b=b;this.men=b?[a,b]:[a];this.acc=0;this.t=0;this.R=rnd;this.grab=[];this.log={hit:0,maxGrab:0};for(const m of this.men){m.legs=m.force=m.arm=m.leg=1;m.up=0}
}
  // round him: how far below his hips the hands go, and how strong the hold is
  wrap(low,grip=1){const{a,b}=this,rnd=this.R;this.low=low;this.gr=grip;this.grab=[];const o=a.bone(B.hip).x,s=b.bone(B.chest).x,l=hypot(o[0]-s[0],o[2]-s[2])||1,dx=(o[0]-s[0])/l,dz=(o[2]-s[2])/l;for(const j of[B.le,B.re]){// round him: one arm each side, hands past his far hip
        const f=b.bone(j),sd=j===B.le?1:-1,tg=[o[0]+dx*.16+dz*sd*.20,o[1]-this.low-.05*rnd(),o[2]+dz*.16-dx*sd*.20];this.grab.push({f,on:this.near(tg,a),held:false,F:0,off:0})}}
  near(p,m){let bd=9,o=null;for(const j of[B.hip,B.belly,B.ribs,B.chest,B.lu,B.ru,B.ll,B.rl]){const b=m.bone(j),e0=b.pt(b.ends[0]),e1=b.pt(b.ends[1]),[c]=segseg(e0,e1,p,p),n=[p[0]-c[0],p[1]-c[1],p[2]-c[2]],d=hypot(...n)||1e-6,g=d-b.r;if(g<bd){bd=g;o={b,l:b.loc([0,1,2].map(i=>c[i]+n[i]/d*b.r)),d:g}}}return o}
  step(dt){this.acc+=dt;const h=FK.h;let n=0;while(this.acc>=h&&n++<60){this.acc-=h;this.sub(h)}}
  sub(h){this.t+=h;const G=FK.g;this.hit=[];this.net=[0,0,0];for(const m of this.men){m.t+=h;if(m.up)continue;this.mind(m,h);for(const b of m.b){b.axis();b.v[1]-=G*h;for(let i=0;i<3;i++){b.xp[i]=b.x[i];b.x[i]+=b.v[i]*h}for(let i=0;i<4;i++)b.qp[i]=b.q[i];b.turn(b.w,h);b.axis()}}
    this.cons=this.pairs();for(let k=0;k<FK.it;k++){for(const m of this.men)if(!m.up)this.joints(m,h,k);this.hands(h,k);this.touch(h);for(const m of this.men)if(!m.up)this.grass(m,h)}
    for(const m of this.men){if(m.up)continue;for(const b of m.b){for(let i=0;i<3;i++)b.v[i]=(b.x[i]-b.xp[i])/h;const p=b.qp,d=mul(b.q,[-p[0],-p[1],-p[2],p[3]]),s=(d[3]<0?-2:2)/h;for(let i=0;i<3;i++)b.w[i]=d[i]*s;const l=hypot(...b.w);if(l>22)for(let i=0;i<3;i++)b.w[i]*=22/l}
      }
    this.settle();
    // what the tackle has done to each of them so far: the whole push, not every little contact
    {const F=this.fl||(this.fl=[0,0,0]);for(let i=0;i<3;i++)F[i]+=(this.net[i]/h-F[i])*min(1,h/.03);const l=hypot(...F);if(this.t<.5)this.log.hit=max(this.log.hit,l);if(this.b){this.a.J+=l*h/this.a.wt;this.b.J+=l*h*.45/this.b.wt}}
    for(const m of this.men){if(m.up)continue;
      // flesh and muscle soak up motion between neighbours; lying still soaks up the rest
      for(const J of m.jt){const{A,C}=J,c=J.g==='t'?14:J.g==='n'?16:J.g==='l'?7:8,k=min(.5,c*h),d=[0,1,2].map(i=>C.w[i]-A.w[i]),wa=A.it,wc=C.it,f=k/(wa+wc);for(let i=0;i<3;i++){C.w[i]-=d[i]*f*wc;A.w[i]+=d[i]*f*wa}}
      if(m.down!=null&&!m.tumble){const k=exp(-h*.9);for(const b of m.b)if(b.x[1]<.45)for(let i=0;i<3;i++){b.w[i]*=k;if(i!==1)b.v[i]*=1-(1-k)*.35}}}}
  // ---- what each man adds to the recording: his weight is carried by his legs while they are under him, and both drive their feet ----
  mind(m,h){const c=m.mid(),hd=m.bone(B.hip),ch=m.bone(B.chest),mine=m===this.b,o=mine?this.a:this.b,R=m.ref;
    const tall=rot(ch.q,[0,1,0])[1];if(m.down==null&&(min(hd.x[1],ch.x[1])<.34||tall<.4&&max(hd.x[1],ch.x[1])<.62))m.down=m.t;
    m.force=1-FK.shock*exp(-((m.t-.07)**2)/.004);const held=mine&&this.grab.some(g=>g.on);m.arm=held?.35:1;
    /* his feet stay under him on the way down: he doesn't pull his knees up while nothing is holding him */{let lo=9;for(const j of[B.lf,B.rf]){const b=m.bone(j);for(const e of b.ends)lo=min(lo,b.pt(e)[1]-b.r)}m.leg=m.t<.6&&m.down==null&&!m.free?1-.88*ss(.015,.05,lo):1}
    {// his hips come down when the recording's do: legs, knees and hands take his weight, never more than a strong man can push
      const y=hd.pt([0,0,0])[1],want=R.hy*m.s,vw=cl((want-(R.py==null?want:R.py))/h,-4,4);R.vy=(R.vy||0)+(vw-(R.vy||0))*min(1,h/.03);R.py=want;const f=cl(170*(want-y)+20*(R.vy-c.v[1])+FK.g*.9,-FK.g*.8,FK.g*(1+FK.lift))-(m.free||m.t<.12?0:30*max(0,c.v[1]-.15));/* going down, he doesn't bounce back up */for(const b of m.b)b.v[1]+=f*h}
    // where the sim has him down: a nudge that way for the two of them, no more than a step's worth
    if(this.spot&&this.a.down==null){const x=this.a.bone(B.chest).x,a=this.a.mid().v,T=max(.25,.75-this.t);let ex=(this.spot[0]-x[0]-a[0]*T*.7)*2/(T*T),ez=(this.spot[1]-x[2]-a[2]*T*.7)*2/(T*T);const l=hypot(ex,ez),k=l>2.6?2.6/l:1;for(const b of m.b){b.v[0]+=ex*k*h;b.v[2]+=ez*k*h}}
    if(!m.go){const v=c.v,l=hypot(v[0],v[2])||1;m.go=[v[0]/l,v[2]/l,min(1,l/3)]}
    const f=ss(.45,.85,hd.x[1])*ss(.1,.6,tall)*exp(-m.t/.45),k=FK.drive*f*h;
    // the man with the ball keeps driving the way he was going, on the same terms as the tackler, who runs his feet through him
    if(m.down==null&&o){let d;if(mine){const x=o.bone(B.hip).x,a=x[0]-hd.x[0],b=x[2]-hd.x[2],l=hypot(a,b)||1;d=[a/l,b/l]}else d=[m.go[0]*m.go[2],m.go[1]*m.go[2]];for(const b of m.b){b.v[0]+=d[0]*k;b.v[2]+=d[1]*k}}}
  joints(m,h,k){const h2=h*h,rev=k&1;for(let n=0;n<m.jt.length;n++){const J=m.jt[rev?m.jt.length-1-n:n],{A,C}=J;
      if(k===0&&n===0&&m.ref){this.angW(m.b[0],m.ref.root,FK.tilt*.45*h2*m.wt);this.angW(m.b[3],m.QC,FK.tilt*.55*h2*m.wt)}
      if(k===0){// muscle: turn toward the recording, with only so much torque
        const T=J.tq*m.power(J)*h2*m.wt;let e=mul(mul(A.q,J.qt),[-C.q[0],-C.q[1],-C.q[2],C.q[3]]);if(e[3]<0)e=e.map(v=>-v);const l=hypot(e[0],e[1],e[2]);if(l>1e-5&&T>0){const th=2*atan2(l,e[3]),n_=[e[0]/l,e[1]/l,e[2]/l];this.ang(A,C,n_,th,.20/(T||1e-9),T)}}
      // the joint only bends so far
      if(J.hg){const a=rot(A.q,J.hg.a),c=rot(C.q,J.hg.c),x=cross(c,a),l=hypot(...x);if(l>1e-4)this.ang(A,C,[x[0]/l,x[1]/l,x[2]/l],Math.asin(min(1,l)),0,1e9,.6);const d1=rot(A.q,A.ax),d2=rot(C.q,C.ax),ax=rot(A.q,J.hg.a);let f=atan2(dot(cross(d1,d2),ax),dot(d1,d2));if(f<-1.9)f+=2*PI;const[lo,hi]=J.hg.r;if(f<lo)this.ang(A,C,ax,lo-f,0,1e9);else if(f>hi)this.ang(A,C,ax,hi-f,0,1e9)}
      else{const L=J.lim,d=rot(C.q,L.cd),mi=rot(A.q,L.mid),a=Math.acos(cl(dot(d,mi),-1,1));if(a>L.sw){const x=nz(cross(d,mi));this.ang(A,C,x,a-L.sw,0,1e9,.7)}
        if(J.j===B.lu||J.j===B.ru){/* no splits: a leg only opens so far to the side */const X=rot(A.q,[J.j===B.lu?1:-1,0,0]),q=Math.asin(cl(dot(d,X),-1,1)),e=q>L.out?q-L.out:q<-.42?q+.42:0;if(e)this.ang(A,C,nz(cross(X,d)),e,0,1e9,.7)}const q=cmul(A.q,C.q),tw=m.twist(q,L.cd);if(abs(tw)>L.tw)this.ang(A,C,d,(tw>0?L.tw:-L.tw)-tw,0,1e9,.7)}
      // and it never comes apart
      const pa=A.pt(J.la),pc=C.pt(J.lb),dx=[pa[0]-pc[0],pa[1]-pc[1],pa[2]-pc[2]],l=hypot(...dx);if(l>1e-7){const n_=[dx[0]/l,dx[1]/l,dx[2]/l],ra=[pa[0]-A.x[0],pa[1]-A.x[1],pa[2]-A.x[2]],rc=[pc[0]-C.x[0],pc[1]-C.x[1],pc[2]-C.x[2]],w=A.wAt(ra,n_)+C.wAt(rc,n_),s=l/w,p=[n_[0]*s,n_[1]*s,n_[2]*s];C.push(p,rc,1);A.push(p,ra,-1)}}}
  // turn C (and A the other way) by up to th about n
  ang(A,C,n,th,al,mx,f=1){const a=A.iI(n),c=C.iI(n),w=dot(n,a)+dot(n,c),l=cl(th*f/(w+al),-mx,mx);C.turn(c,l);A.turn(a,-l)}
  // turn one piece toward where the recording has it in the world: which way is up, as he feels it
  angW(C,Q,T){let e=mul(Q,conj(C.q));if(e[3]<0)e=e.map(v=>-v);const l=hypot(e[0],e[1],e[2]);if(l<1e-5||!(T>0))return;const th=2*atan2(l,e[3]),n=[e[0]/l,e[1]/l,e[2]/l],c=C.iI(n),w=dot(n,c);C.turn(c,cl(th/(w+.25/T),-T,T))}
  aimDir(A,C,to,h2,T){const d=C.a=rot(C.q,C.ax),x=cross(d,to),l=hypot(...x);if(l<1e-4)return;this.ang(A,C,[x[0]/l,x[1]/l,x[2]/l],atan2(l,dot(d,to)),.25/T,T)}
  // arms out to the spot he is going for, on their own strength
  reachFor(g,q,h2){const m=this.b,L=g.f.j===B.le,u=m.bone(L?B.la:B.ra),ch=m.bone(B.chest),sd=L?1:-1,sh=ch.pt(m.off(L?B.la:B.ra)),lat=rot(ch.q,[sd,0,0]),s=solve(sh,q,[lat[0],-.6,lat[2]],.325*m.s,.285*m.s),T=2.0*h2*m.wt;this.aimDir(ch,u,s.d1,h2,T);this.aimDir(u,g.f,s.d2,h2,T)}
  // ---- the tackler's hands: they go to him, take hold, and hold on until it is more than a grip can take. Then they slide down him to the next thing ----
  hands(h,k){const h2=h*h;for(const g of this.grab){if(!g.on)continue;const f=g.f,p=f.pt(f.ends[1]),b=g.on.b,q=b.pt(g.on.l),d=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],l=hypot(...d);if(!g.held&&l<.11)g.held=true;if(!g.held){if(k===0)this.reachFor(g,q,h2);if(l>.24){if(k===0&&this.t>.12){const r=this.near(p,this.a);g.on=r.d<.75?r:null}continue}}if(l<1e-5)continue;const n=[d[0]/l,d[1]/l,d[2]/l],rf=[p[0]-f.x[0],p[1]-f.x[1],p[2]-f.x[2]],rb=[q[0]-b.x[0],q[1]-b.x[1],q[2]-b.x[2]],w=f.wAt(rf,n)+b.wAt(rb,n),mx=(g.held?FK.grip*this.gr:FK.reach)*this.b.wt*h2/FK.it,al=(g.held?.03:.16)/mx,s=min(l/(w+al),mx),v=[n[0]*s,n[1]*s,n[2]*s];f.push(v,rf,1);b.push(v,rb,-1);
      {if(k===0)g.F=0;g.F+=s/h2;for(let i=0;i<3;i++)this.net[i]-=v[i]/h;if(g.held)this.log.maxGrab=max(this.log.maxGrab,g.F);if(k)continue;if(g.held&&l>.17){const r=this.near(p,this.a);if(r.d<.10){g.on=r;g.slid=(g.slid||0)+1}else if(l>.42){g.on=null;g.held=false}}}
      // he lets go as soon as his man is down
      const dn=this.a.down;if(g.on&&dn!=null&&this.t-dn>FK.let+(g===this.grab[0]?.05:0)){g.on=null;g.held=false;g.done=1}}}
  // ---- two bodies can't be in the same place ----
  pairs(){const o=[],add=(x,y)=>{const R=x.r+y.r,d=hypot(x.x[0]-y.x[0],x.x[1]-y.x[1],x.x[2]-y.x[2]);if(d<R+.75)o.push([x,y])};if(this.b&&!this.a.up&&!this.b.up)for(const x of this.a.b)for(const y of this.b.b){if((x.j===B.neck||y.j===B.neck))continue;const g=this.grab.find(g=>g.f===y&&g.on);if(g&&(x===g.on.b))continue;add(x,y)}
    for(const m of this.men){if(m.up)continue;const p=(a,b)=>add(m.bone(a),m.bone(b));p(B.lu,B.ru);p(B.ll,B.rl);p(B.ll,B.ru);p(B.rl,B.lu);p(B.lf,B.rl);p(B.rf,B.ll);for(const[f,u,s]of[[B.le,B.la,1],[B.re,B.ra,-1]]){if(m.ballArm===s)continue;p(f,B.hip);p(f,B.ribs);p(f,B.chest);p(f,B.head);p(f,B.lu);p(f,B.ru);p(u,B.ribs)}p(B.lu,B.ribs);p(B.ru,B.ribs)}return o}
  touch(h){for(const[x,y]of this.cons){const a0=x.pt(x.ends[0]),a1=x.pt(x.ends[1]),b0=y.pt(y.ends[0]),b1=y.pt(y.ends[1]),[p,q]=segseg(a0,a1,b0,b1),d=[p[0]-q[0],p[1]-q[1],p[2]-q[2]],l=hypot(...d)||1e-6,R=x.r+y.r,pen=R-l;if(pen<=0)continue;const n=[d[0]/l,d[1]/l,d[2]/l],pa=[p[0]-n[0]*x.r,p[1]-n[1]*x.r,p[2]-n[2]*x.r],pb=[q[0]+n[0]*y.r,q[1]+n[1]*y.r,q[2]+n[2]*y.r],ra=[pa[0]-x.x[0],pa[1]-x.x[1],pa[2]-x.x[2]],rb=[pb[0]-y.x[0],pb[1]-y.x[1],pb[2]-y.x[2]];
      // how much of it is this instant's closing, and how much was there already (that part eases out)
      const la=x.ptp(x.loc(pa)),lb=y.ptp(y.loc(pb)),mv=[0,1,2].map(i=>pa[i]-la[i]-pb[i]+lb[i]),clo=max(0,-dot(mv,n)),c=min(pen,clo+FK.dep*h),w=x.wAt(ra,n)+y.wAt(rb,n),s=c/w,v=[n[0]*s,n[1]*s,n[2]*s];x.push(v,ra,1);y.push(v,rb,-1);
      this.hit.push({x,y,n,ra,rb,s:s/h});if(x.m!==y.m)for(let i=0;i<3;i++)this.net[i]+=v[i]/h;
      const vn=dot(mv,n),tg=[mv[0]-n[0]*vn,mv[1]-n[1]*vn,mv[2]-n[2]*vn],tl=hypot(...tg);if(tl>1e-7){const t=[tg[0]/tl,tg[1]/tl,tg[2]/tl],wt=x.wAt(ra,t)+y.wAt(rb,t),k=min(tl/wt,.35*s),u=[-t[0]*k,-t[1]*k,-t[2]*k];x.push(u,ra,1);y.push(u,rb,-1);if(x.m!==y.m)for(let i=0;i<3;i++)this.net[i]+=u[i]/h}}}
  grass(m,h){for(const b of m.b){if(b.j===B.neck||b.x[1]>.75)continue;const foot=b.j===B.lf||b.j===B.rf;let E=b.ends;if(m.ballArm&&b.j===B.chest)E=[...E,[.225*m.ballArm*m.s,-.135*m.s,.125*m.s,.10*m.s]];for(let i=0;i<E.length;i++){if(i===1&&E[1]===E[0])break;const e=E[i],r=e[3]||b.r+(b.j===B.chest?.045:b.j===B.head?.025:0)*m.s,c=b.pt(e),pen=r-c[1];if(pen<=0)continue;const p=[c[0],c[1]-r,c[2]],R=[p[0]-b.x[0],p[1]-b.x[1],p[2]-b.x[2]],l=b.loc(p),o=b.ptp(l),n=[0,1,0],clo=max(0,o[1]-p[1]),w=b.wAt(R,n),s=min(pen,clo+FK.dep*h)/w;b.push([0,s,0],R,1);this.hit.push({x:b,y:null,n,ra:R,s:s/h});
        const mx=p[0]-o[0],mz=p[2]-o[2],tl=hypot(mx,mz);if(tl>1e-7){const t=[mx/tl,0,mz/tl],k=min(tl/b.wAt(R,t),(foot&&m.down==null?FK.mu+(FK.cleat-FK.mu)*m.legs:FK.mu)*s);b.push([-t[0]*k,0,-t[2]*k],R,1)}}}}
  // easing two overlapping bodies apart must not fling them: whatever speed that gave them along the contact is taken back out
  settle(){for(const c of this.hit){const{x,y,n,ra,rb}=c,at=(b,r)=>dot(b.v,n)+dot(cross(b.w,r),n),vn=at(x,ra)-(y?at(y,rb):0);if(vn<=0)continue;const w=x.wAt(ra,n)+(y?y.wAt(rb,n):0),k=min(vn/w,c.s),kick=(b,r,s)=>{for(let i=0;i<3;i++)b.v[i]+=n[i]*s*b.im;const d=b.iI(cross(r,n));for(let i=0;i<3;i++)b.w[i]+=d[i]*s};kick(x,ra,-k);if(y){kick(y,rb,k);if(x.m!==y.m)for(let i=0;i<3;i++)this.net[i]-=n[i]*k}}}
  // how fast anything on him still moves
  still(m){let e=0,n=0;for(const b of m.b){e+=(dot(b.v,b.v)+dot(b.w,b.w)*.02)*b.mass;n+=b.mass}return sqrt(e/n)}
}

// ---- one tackle from the hit to both men on their feet ----------------------------------------------------------------------------
const RU=[];// the recorded get-ups, from the belly, either side or the back, and the end of a roll: every moment he could join one, as it is and mirrored
const ups=lib=>{if(RU.length)return RU;const bk=book(lib);for(const n in bk){const{s,l,rate}=bk[n];if(bk[n].tag!=='down')continue;let e=s+l-1;for(let f=s;f<s+l;f++)if(lib.hy[f]>.94&&f>s+l*.45){e=min(s+l-1,f+4);break}if(lib.hy[e]<.86)continue;let i0=s,lo=9;for(let f=s;f<e;f++)if(lib.hy[f]<lo-.01){lo=lib.hy[f];i0=f}if(lib.hy[s]<.4)i0=s;let T=0;const left=[];for(let f=e;f>=i0;f--){T+=1/lib.fps/rate[f-s];left[f]=T}
  for(let f=i0;f<e-8;f++)if(lib.hy[f]<.80)for(const mir of[0,1])RU.push({f,mir,end:e,n,left:left[f],b:bk[n]})}return RU};
// The falls. Each is a recording on the clock of a tackle: [seconds after the hit, seconds into the recording]. Falling forward and sideways without a
// roll has no recording at speed, so there he goes down through the same places a man passes getting up, the other way round and as fast as he falls.
// Hips only ever come down, so a stretch where he pushes back up is stepped over: the second part of a fall picks the recording up again past it.
const two=(n,a,b)=>[{n,x:.24,keys:a},{n,x:.20,keys:b}];
const FALLS={
  knee:[two('77_16',[[.04,3.6],[.30,3.2]],[[.24,2.45],[.44,2.1],[.58,1.85],[.76,1.55],[.95,1.1]]),two('77_17',[[.04,5.0],[.30,4.5]],[[.24,2.8],[.44,2.4],[.60,2.0],[.78,1.6],[.95,1.2]])],// slow: a knee, a hand, then his chest
  belly:[two('77_16',[[.06,3.55],[.28,3.2]],[[.22,2.45],[.42,2.1],[.56,1.85],[.74,1.5],[.92,1.1]]),two('140_01',[[.06,4.3],[.30,3.75]],[[.22,2.95],[.42,2.5],[.58,2.15],[.74,1.75],[.92,1.2]]),two('140_02',[[.06,4.9],[.30,4.45]],[[.22,3.1],[.42,2.65],[.58,2.3],[.74,1.85],[.92,1.4]])],
  side:[two('77_18',[[.05,4.5],[.26,4.3]],[[.16,3.4],[.36,3.14],[.47,2.95],[.58,2.7],[.78,1.6],[.96,.95]])],
  back:[[{n:'90_18',x:.20,keys:[[.04,.56],[.86,1.38],[1.5,1.7]]}]],
  roll:[[{n:'128_11',x:.24,keys:[[.04,.32],[.90,1.16],[2,2.2]]}],[{n:'127_24',x:.24,keys:[[.04,.24],[.92,1.10],[2,2.1]]}],[{n:'128_10',x:.24,keys:[[.04,.30],[.95,1.18],[2,2.1]]}]],
  // the tackler: a dive off a running step, or his level dropped where he stands
  dive:[[{n:'127_23',x:.16,keys:[[0,.12],[.42,.54]]},{n:'140_02',x:.20,keys:[[.34,3.35],[.52,2.45],[.70,1.8],[.92,1.4]]}],[{n:'127_24',x:.16,keys:[[0,.12],[.42,.52]]},{n:'140_01',x:.20,keys:[[.34,3.05],[.52,2.4],[.70,1.75],[.92,1.2]]}]],
  drop:[two('140_02',[[0,5.1],[.32,4.4]],[[.26,3.1],[.46,2.7],[.62,2.3],[.80,1.8],[.98,1.45]]),two('140_01',[[0,4.4],[.32,3.7]],[[.26,2.95],[.46,2.5],[.62,2.15],[.80,1.7],[.98,1.25]])]};
const MIR=[0,5,6,7,8,1,2,3,4,9,10,11,12,13,17,18,19,14,15,16];
export const mirrored=(q,o)=>{for(let j=0;j<NB;j++){const a=MIR[j]*4,b=j*4;o[b]=q[a];o[b+1]=-q[a+1];o[b+2]=-q[a+2];o[b+3]=q[a+3]}return o};
const lay=(m,o)=>{const q=[m.wq[0],m.wq[1],m.wq[2],m.wq[3]],u=rot(q,[0,1,0]),f=rot(q,[0,0,1]);return hypot(u[0],u[2])>.35?atan2(u[0],u[2]):atan2(f[0],f[2])};
// a copy of a man that can live on by himself: the tackle runs on copies, in even steps, so it comes out the same however fast the phone draws
const twin=m=>{const o=Object.assign(Object.create(Object.getPrototypeOf(m)),m);for(const k in o)if(ArrayBuffer.isView(o[k]))o[k]=o[k].slice();o.lock=m.lock.map(v=>v&&v.slice());o.foff=m.foff.map(v=>v.slice());o.hp=m.hp.map(v=>v&&v.slice());o.ht=m.ht.slice();if(m.st3)o.st3=m.st3.slice();if(m.ft)o.ft=m.ft.map(v=>({...v}));o.body=null;o.real=m;return o};
export const TICK=1/60;
class Rec{get end(){return this.t0+this.t}
  get done(){return this.t>=this.len}
  // what everyone saw the first time is what a replay shows
  save(t){const e={t};for(const m of this.ids)e[m.id]=[m.wp.slice(),m.wq.slice(),m.own?{...m.own}:null];this.rec.push(e)}
  show(t){const R=this.rec;let a=0,b=R.length-1;if(t>=R[b].t)a=b;else while(b-a>1){const c=a+b>>1;if(R[c].t<=t)a=c;else b=c}const A=R[a],Z=R[Math.min(a+1,R.length-1)],u=Z===A?0:cl((t-A.t)/(Z.t-A.t||1),0,1);for(const m of this.real){const p=A[m.id],q=Z[m.id];const jn=!m.down;if(jn){m.wp0_=m.wp.slice();m.wq0_=m.wq.slice()}for(let i=0;i<NB*3;i++)m.wp[i]=p[0][i]+(q[0][i]-p[0][i])*u;for(let i=0;i<NB*4;i+=4)m.wq.set(mixq(p[1].subarray(i,i+4),q[1].subarray(i,i+4),u),i);m.k={x:p[2]&&p[2].fall&&p[2].x!=null?p[2].x:m.wp[0],z:p[2]&&p[2].fall&&p[2].x!=null?p[2].z:m.wp[2],vx:0,vz:0,yaw:p[2]?p[2].yaw:m.k?m.k.yaw:0,up:p[2]&&!p[2].fall?1:0};m.down=1;
      // a replay reaches the hit a hair differently: that much is carried over and eased away
      if(jn){const d=new Float32Array(NB*4);for(let i=0;i<NB*4;i+=4){const r=m.wq0_.subarray(i,i+4),n=m.wq.subarray(i,i+4);d.set(mul([r[0],r[1],r[2],r[3]],[-n[0],-n[1],-n[2],n[3]]),i)}m.from=[m.wp0_.map((v,i)=>v-m.wp[i]),d,t]}
      const w=1-ss(0,.22,t-m.from[2]);if(w>0){for(let i=0;i<NB*3;i++)m.wp[i]+=m.from[0][i]*w;for(let i=0;i<NB*4;i+=4){const d=mixq([0,0,0,1],m.from[1].subarray(i,i+4),w),n=m.wq.subarray(i,i+4);m.wq.set(mul(d,[n[0],n[1],n[2],n[3]]),i)}}}}
}
export class Tackle extends Rec{
  constructor(a,b,S0,seed,ballArm,was,t0,len,spot){super();let s=seed||1;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};for(let i=0;i<4;i++)rnd();this.S0=S0;this.ids=[a,b].filter(Boolean).map(twin);this.real=[a,b].filter(Boolean);for(const m of this.ids)m.wq0=m.wq.slice();const[A,Z]=this.ids;
    this.P=new Pile(new FallMan(A,was[a.id],S0,rnd,ballArm),b?new FallMan(Z,was[b.id],S0,rnd,0):null,rnd);this.F=this.P.men;this.F.forEach((f,i)=>{f.wait=rnd();f.pace=.95+rnd()*.2;f.ph='fall';f.plan=this.pick(f,this.F[1-i],i,rnd);f.ref=new Ref(f.man.L,f.plan.parts);f.free=/dive|roll|back/.test(f.plan.kind)});if(b){const roll=this.F[0].plan.kind==='roll';this.P.wrap(roll?.34+.12*rnd():.03+.17*rnd(),roll?.45:1);if(roll)for(const p of this.F[1].ref.parts)p.keys=p.keys.map(k=>[k[0]*.82,k[1]])}this.P.spot=spot&&[spot[0]/S0,spot[1]/S0];this.rec=[];this.t=0;this.t0=t0;this.len=len;this.save(t0)}
  // on to time t. anim: what the running animation would be doing now, for the muscles to follow while they still can
  to(t,most,G,Man){let n=0;while(this.end<t&&!this.done&&n++<most){const T=this.end+TICK;this.carry(TICK);let aw=null;for(const m of this.ids){if(!m.own&&this.t>.45)continue;if(m.aw&&!m.own){m.wq.set(m.aw[0]);m.wp.set(m.aw[1])}Man.left=1;m.step(T,TICK,G);if(!m.own){m.aw=[m.wq.slice(),m.wp.slice()];(aw||(aw={}))[m.id]=m.aw[0]}}this.step(TICK,aw);this.save(T)}}
  // which way he goes down: from the speed the two of them share, the way the tackler drives, and the way he faces
  pick(f,o,i,rnd){const L=f.man.L,fw=rot(f.b[3].q,[0,0,1]),fa=atan2(fw[0],fw[2]),v=f.mid().v,sp=hypot(v[0],v[2]);let name,parts;const cp=P=>P.map(p=>({...p}));
    if(i===1){const a=o.b[0].x,b=f.b[0].x,og=rot(o.b[3].q,[0,0,1]);if(sp<2.6&&o.plan.kind!=='back'&&hypot(a[0]-b[0],a[2]-b[2])<.75){/* chest to chest already: he hugs him and pulls him down with him, the way his man is headed */name='pull';parts=cp(FALLS.side[0]);const m=wrap(atan2(og[0],og[2])-fa)>0?1:0;for(const p of parts)p.mir=m}
      else{name=sp>2.4?'dive':'drop';parts=cp(FALLS[name][rnd()<.5?0:1])}}
    else{let V=[v[0],v[2]];if(o){const w=o.mid().v,a=f.b[0].x,b=o.b[0].x,l=hypot(a[0]-b[0],a[2]-b[2])||1;V=[(v[0]*f.wt+w[0]*o.wt)/(f.wt+o.wt)+(a[0]-b[0])/l*1.3,(v[2]*f.wt+w[2]*o.wt)/(f.wt+o.wt)+(a[2]-b[2])/l*1.3]}
      const d=wrap(atan2(V[0],V[1])-fa),ad=abs(d);this.push=[d,hypot(...V)];name=ad<.75?(sp>4.2&&o&&rnd()<.5?'roll':sp<2.5?'knee':'belly'):ad>2.2?'back':'side';const P=FALLS[name];parts=cp(P[Math.floor(rnd()*P.length)]);
      if(name==='side'){/* 77_18 goes down to his right */const m=d>0?1:0;for(const p of parts)p.mir=m}}
    // the way round (as recorded, or mirrored) that fits where his legs are now
    if(parts[0].mir==null){const q=new Float32Array(NB*4),wq=f.man.wq,par=L.par;let bd=9e9,bm=0;const R=new Ref(L,[]);for(const mir of[0,1]){const p={...parts[0],mir},S=R.sample(p,p.keys[0][0]+p.x*.6,{q,hy:1});let e=0;for(const j of[B.lu,B.ll,B.ru,B.rl]){const c=cmul([0,1,2,3].map(k=>wq[par[j]*4+k]),[0,1,2,3].map(k=>wq[j*4+k]));let g=0;for(let k=0;k<4;k++)g+=c[k]*S.q[j*4+k];e+=1-g*g}if(e<bd){bd=e;bm=mir}}for(const p of parts)p.mir=bm}
    return{push:this.push&&this.push.map(v=>+v.toFixed(2)),name:name+' '+parts.map(p=>p.n).join('+')+(parts[0].mir?'m':''),kind:name,parts}}
  // one frame: aw = what the running animation would be doing now, until the recording has taken over
  step(dt,aw){this.t+=dt;for(const f of this.F)if(!f.up){const q=aw&&aw[f.man.id];let live=null;if(q||!f.ref.live){const m=f.man,w=q||m.wq,l={q:new Float32Array(NB*4),hy:(q?m.aw[1][1]:m.wp[1])/m.S};l.q.set(w.subarray(0,4));for(let j=1;j<NB;j++)qcm(l.q,j*4,w,m.L.par[j]*4,w,j*4);live=l}
      const o=this.other(f);/* the recording waits for him: if the other man holds him up, he doesn't lie down in the air */{const y=f.b[0].pt([0,0,0])[1]/f.s,up=rot(f.b[3].q,[0,1,0])[1],ru=f.QC?rot(f.QC,[0,1,0])[1]:up,lag=max(0,y-f.ref.hy-.03)*((f.clk||0)<.34?8:3.2)+max(0,up-ru-.15)*1.3;f.clk=(f.clk||0)+dt*(f.tumble?1:cl(1-lag,.25,1)*(o&&f===this.F[1]&&o.down==null&&!o.tumble&&!o.up?cl(1-(o.b[0].x[1]-f.b[0].x[1]-.05)*3,.45,1):1))}f.ref.to(f.clk,live);let face=null;if(o&&f===this.F[1]&&f.down==null&&this.t<.45){const a=f.b[3].x,b=o.b[0].x;face=atan2(b[0]-a[0],b[2]-a[2])}f.ref.turn(f,dt,face);f.QC=f.ref.chest();f.tumble=f.plan.kind==='roll';f.aim()}
    this.P.step(dt);for(const f of this.F)this.next(f,dt);if(!this.dn&&this.F[0].down!=null)this.dn=this.F[0].bone(B.chest).x.map(v=>v*this.S0);for(const f of this.F)if(!f.up)f.write(this.P.acc)}
  other(f){return this.F.find(g=>g!==f)}
  // he is down: as soon as the slide is about over he gets up, and never later than half a second after he lands. Out of a roll he comes straight up
  next(f,dt){if(f.up)return;
    // his man is down and he is still over him: he lets go and straightens up from there
    if(f.down==null){const o=this.other(f);if(o&&f===this.F[1]&&o.down!=null&&this.t-o.down>.32&&f.b[0].x[1]>.42)this.rise(f);return}
    const P=this.P,lying=f.t-f.down;if(f.plan.kind==='roll'){if(f.clk>f.plan.parts[0].keys[1][0]+.04)this.rise(f);return}
    const held=P.grab.some(g=>g.on&&g.held);if(lying>.52||f.clk>.72&&(lying>.40+.08*f.wait||lying>.15+.2*f.wait&&!held&&P.still(f)<1))this.rise(f)}
  rise(f){const m=f.man,L=m.L;f.write(0);f.up=1;f.ph='rise';let best=1e9,c=null;const mv=f.mid().v,q=new Float32Array(NB*4),W=[0,1,.6,.2,0,1,.6,.2,0,.8,.8,.8,.3,.3,.9,.7,.1,.9,.7,.1],lq=new Float32Array(NB*4),T=new Float32Array(4);
    for(let j=1;j<NB;j++)qcm(lq,j*4,m.wq,L.par[j]*4,m.wq,j*4);const Q0=[m.wq[0],m.wq[1],m.wq[2],m.wq[3]],y0=lay(m);
    for(const u of ups(L)){const s=L.q.subarray(u.f*NB*4,(u.f+1)*NB*4);if(u.mir)mirrored(s,q);else q.set(s);const r=[q[0],q[1],q[2],q[3]],up=rot(r,[0,1,0]),fw=rot(r,[0,0,1]),yc=hypot(up[0],up[2])>.35?atan2(up[0],up[2]):atan2(fw[0],fw[2]),yaw=y0-yc,g=mul(qa(0,1,0,yaw),r),an=(a,b)=>{const d=abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]);return 2*Math.acos(min(1,d))};const vi=u.f*3,mk=u.mir?-1:1,rt=u.b.rate[u.f-u.b.s],vx=(L.v[vi]*mk*cos(yaw)+L.v[vi+1]*sin(yaw))*rt,vz=(-L.v[vi]*mk*sin(yaw)+L.v[vi+1]*cos(yaw))*rt;let e=1.6*an(g,Q0)**2+.25*u.left+.10*((vx-mv[0])**2+(vz-mv[2])**2)+30*(L.hy[u.f]*f.s-m.wp[1]/this.S0)**2;for(let j=1;j<NB&&e<best;j++)if(W[j]){const k=j*4;e+=W[j]*an([lq[k],lq[k+1],lq[k+2],lq[k+3]],[q[k],q[k+1],q[k+2],q[k+3]])**2}if(e<best){best=e;c={...u,yaw,vx,vz}}}
    const Y=qa(0,1,0,-c.yaw),r=mul(Y,Q0);lq.set(r,0);m.pq.set(lq);m.ph=m.wp[1]/m.S;m.mode='fall';m.first=false;m.f=c.f;m.mir=c.mir;m.lock=[null,null];m.foff=[[0,0,0],[0,0,0]];m.ft=null;m.swap=false;m.pfw=null;m.lx=m.lz=0;m.spw=0;m.tkOn=false;m.lift=0;
    f.t2=f.t;m.own={x:m.wp[0],z:m.wp[2],yaw:c.yaw,f:c.f,end:c.end,pace:f.pace,up:0,t:0,cost:best,src:c.n+(c.mir?'m':'')+' '+(c.b.t0+(c.f-c.b.s)/L.fps).toFixed(1),b:c.b,vx:mv[0]-c.vx,vz:mv[2]-c.vz}}
  // carries a rising man along his recording, and a step clear of the other one
  carry(dt){for(const f of this.F){const m=f.man,o=m.own;if(!o)continue;o.t+=dt;if(!o.up){const i=Math.floor(o.f)*3,L=m.L,k=m.mir?-1:1,c=cos(o.yaw),s=sin(o.yaw),a=L.v[i]*k,b=L.v[i+1],pc=o.pace*(o.b?o.b.rate[Math.floor(o.f)-o.b.s]:1),r=pc*dt*m.S,g=exp(-o.t/.16)*dt*this.S0;/* what is left of his slide runs out */o.x+=(a*c+b*s)*r+o.vx*g;o.z+=(-a*s+b*c)*r+o.vz*g;o.yaw+=L.v[i+2]*k*pc*dt;o.f=min(o.f+dt*L.fps*pc,o.end);if(o.f>=o.end-.01){o.up=1;o.upAt=o.t}}
      // he keeps out of the other man's way: off whatever part of him is nearest
      const g=this.other(f);if(g){const w=g.man.wp,both=o.up&&g.man.own&&g.man.own.up;let b=9e9,dx=0,dz=0;for(const j of[B.hip,B.chest,B.head,B.ll,B.rl,B.lf,B.rf])for(const i of[B.hip,B.ll,B.rl,B.chest]){const x=m.wp[i*3]-w[j*3],z=m.wp[i*3+2]-w[j*3+2],l=hypot(x,z);if(l<b){b=l;dx=x;dz=z}}const n=.48*this.S0;if(b<n&&!both){const seg=(a,c)=>[w[a*3+c],w[B.chest*3+c]],[ax,bx]=seg(0,0),[az,bz]=seg(0,2),ex=bx-ax,ez=bz-az,u=cl(((o.x-ax)*ex+(o.z-az)*ez)/(ex*ex+ez*ez||1),0,1);dx=o.x-ax-ex*u;dz=o.z-az-ez*u;b=min(b,n);const v=min(3,(n-b)*10)*dt*ss(0,.15,o.t),l=hypot(dx,dz)||1;o.x+=dx/l*v;o.z+=dz/l*v}}}}
}
// ---- a tackle as two real recordings, on screen exactly as they were recorded -------------------------------------------------------
// Nothing moves a joint but the recordings: no muscles, no limp bodies. Physics is only the travel (whose weight and speed carries the two of them
// where) and a short give at the hit. The tackler is timed to his man and holds on with both hands. Head-on hits only so far (Beaten).
//   the runner: his own stride, two quick steps back as he is driven (35_01), a real fall onto his back (90_18), a real get-up from there (140_09)
//   the tackler: his own stride, a real low drive (127_23), down on his hands and knees over him, and up off him from there (140_02)
export class Duet extends Rec{
  constructor(a,b,S0,ballArm,t0,len,pa,pb){super();this.S0=S0;this.ids=[a,b].map(twin);this.real=[a,b];this.t0=t0;this.t=0;this.len=len;this.rec=[];this.pa=pa;this.pb=pb;const L=a.L;
    let c=this.soon_;for(;c<this.late_;c+=1/120){const p=pa(t0+c),q=pb(t0+c);if(hypot(p[0]-q[0],p[1]-q[1])<this.reach_*S0)break}const C=this.C=c,p=pa(t0+c),q=pb(t0+c),q0=pb(t0+c-.1),p0=pa(t0+c-.1),d=[p[0]-q[0],p[1]-q[1]],v=[(q[0]-q0[0])/.1,(q[1]-q0[1])/.1],dl=hypot(...d)||1,vl=hypot(...v)||1;
    const vw=.7*ss(.6,1.8,vl/S0);let D=[d[0]/dl+v[0]/vl*vw,d[1]/dl+v[1]/vl*vw];const l=hypot(...D);D=this.D=D.map(x=>x/l);this.left=[D[1],-D[0]];this.sd=(-d[0]*this.left[0]-d[1]*this.left[1])>=0?1:-1;this.v0=[(p[0]-p0[0])/.1,(p[1]-p0[1])/.1];
    // the two weights and speeds: how fast they go on together
    const wa=a.wt,wb=b.wt,al=v[0]*D[0]+v[1]*D[1],av=this.v0[0]*D[0]+this.v0[1]*D[1];this.back=cl((al*wb+av*wa)/(wa+wb)/S0+1.6,1.5,2.3);
    this.script(a,b);const{N,U,X}=this;
    this.F=this.ids.map((m,i)=>{const R=new Ref(L,this.pl[i]),k=m.kin(t0),y=k.yaw;const w=m.wq,lv={q:new Float32Array(NB*4),hy:m.wp[1]/m.S};lv.q.set(w.subarray(0,4));for(let j=1;j<NB;j++)qcm(lv.q,j*4,w,L.par[j]*4,w,j*4);m.own=null;return{man:m,ref:R,live:lv,x:m.wp[0],z:m.wp[2],yaw:y,plan:{name:this.pl[i].map(q=>q.n+(q.mir?'m':'')).join('+'),kind:'duet'},t2:i?X:U,down:i?this.db||C+.66:N-.04,weak:1,force:1}});
    this.P={grab:[],b:this.F[1]};this.dn=null;this.save(t0)}
  get reach_(){return .72}
  get soon_(){return .30}
  get late_(){return .62}
  // turning eases in and out: he never starts to spin in a single frame
  spin(f,y,dt,mx=7){const w=cl(wrap(y-f.yaw)*9,-mx,mx);f.wy=(f.wy||0)+(w-(f.wy||0))*(1-exp(-dt/.05));f.yaw+=f.wy*dt}
  get car_(){return 0}// which of the two has the ball
  // head-on: he is driven back, falls on his back, the tackler comes down over him
  script(a,b){
    const C=this.C,F=C+.17,N=this.N=C+.76,U=this.U=N+.36,X=this.X=N+.24;this.fs=F;
    const step=this.first(a,'35_01',.4,1.9);
    this.pl=[[{n:'35_01',mir:0,x:.16,keys:[[C-.04,step],[C+.6,step+.64*this.back/1.4]]},{n:'90_18',mir:0,x:.20,keys:[[F-.06,.50],[N,1.12],[N+.30,1.42]]},{n:'140_09',mir:0,x:.42,keys:[[U-.10,.92],[U+.35,1.35],[U+.80,1.95],[U+1.15,2.60],[U+1.55,3.20],[U+1.85,3.60],[U+2.35,4.30],[U+2.75,4.95]]}],
      [{n:'127_23',x:.32,keys:[[.03,.0],[C,.33],[C+.28,.52]]},{n:'140_02',x:.38,keys:[[C+.30,2.85],[C+.80,3.00],[X,3.30],[X+.50,4.05],[X+.92,4.75],[X+1.22,5.15]]}]];
    const mir=this.side(b,'127_23',.12);for(const q of this.pl[1])q.mir=mir;}
  // the moment of a recording whose legs look most like his do now
  dist(m,f,mir){const L=m.L,q=new Float32Array(NB*4);if(mir)mirrored(L.q.subarray(f*NB*4,(f+1)*NB*4),q);else q.set(L.q.subarray(f*NB*4,(f+1)*NB*4));let e=0;for(const j of[B.lu,B.ll,B.ru,B.rl]){const p=L.par[j]*4,c=cmul([m.wq[p],m.wq[p+1],m.wq[p+2],m.wq[p+3]],[m.wq[j*4],m.wq[j*4+1],m.wq[j*4+2],m.wq[j*4+3]]);let g=0;for(let k=0;k<4;k++)g+=c[k]*q[j*4+k];e+=1-g*g}return e}
  first(m,n,a,b){const c=book(m.L)[n];let bd=9e9,bt=a;for(let u=a;u<b;u+=1/30){const e=this.dist(m,c.s+Math.round((u-c.t0)*m.L.fps),0);if(e<bd){bd=e;bt=u}}return bt}
  side(m,n,u){const c=book(m.L)[n],f=c.s+Math.round((u-c.t0)*m.L.fps);return this.dist(m,f,1)<this.dist(m,f,0)?1:0}
  own(m,o){m.own=o}
  to(t,most,G,Man){let n=0;while(this.end<t&&!this.done&&n++<most){const T=this.end+TICK;
      // what his running would be doing now, until the recording has him
      for(const f of this.F)if(this.t<this.C+.2){const m=f.man;if(f.aw){m.wq.set(f.aw[0]);m.wp.set(f.aw[1])}const o=m.own;m.own=null;Man.left=1;m.step(T,TICK,G);f.aw=[m.wq.slice(),m.wp.slice()];const w=m.wq,l=f.live;l.q.set(w.subarray(0,4));for(let j=1;j<NB;j++)qcm(l.q,j*4,w,m.L.par[j]*4,w,j*4);l.hy=m.wp[1]/m.S;f.hx=m.wp[0];f.hz=m.wp[2];f.keep=o}
      this.t+=TICK;this.move(TICK);for(let i=0;i<2;i++)this.put(i,T,G);if(!this.dn&&this.t>=this.N){const w=this.ids[this.car_].wp;this.dn=[w[B.chest*3],w[B.chest*3+1],w[B.chest*3+2]]}this.save(T)}}
  // where the two of them go
  move(dt){const t=this.t,{C,N,X,S0,D,left:Lf,sd}=this,[a,b]=this.F,Ta=this.t0+t;
    if(t<C){a.x=a.hx;a.z=a.hz}else{const w=ss(C-.02,C+.13,t),v=this.back*S0*(1-ss(this.fs+.02,N+.22,t));a.x+=(this.v0[0]*(1-w)+D[0]*v*w)*dt;a.z+=(this.v0[1]*(1-w)+D[1]*v*w)*dt}
    const A=(.68-.20*ss(C+.1,N,t))*S0,W=(.17+(this.wide||0)+.13*ss(C+.05,N,t))*S0*sd,gx=a.x-D[0]*A+Lf[0]*W,gz=a.z-D[1]*A+Lf[1]*W,w=ss(C-.2,C+.03,t);
    if(t<X){b.x=b.hx+(gx-b.hx)*w;b.z=b.hz+(gz-b.hz)*w;if(t>C+.03){b.x=gx;b.z=gz}}
    const go=(f,on)=>{if(t<on)return;const p=f.ref.parts[f.ref.parts.length-1],c=f.ref.b[p.n],L=f.man.L,k=p.mir?-1:1,u=Ref.key(p.keys,t),u0=Ref.key(p.keys,t-dt),i=(c.s+Math.floor(cl((u-c.t0)*L.fps,0,c.l-1)))*3,r=(u-u0)*f.man.S,s=sin(f.yaw),q=cos(f.yaw),vx=L.v[i]*k,vz=L.v[i+1];f.x+=(vx*q+vz*s)*r;f.z+=(-vx*s+vz*q)*r};
    go(a,N+.36);go(b,X);
    // he gives the man room to get up: a step or two back once he is on his feet
    if(b.man.own&&b.man.own.up){const v=1.15*S0*ss(0,.25,t-b.upt)*(1-ss(.70,1.15,t-b.upt))*dt;b.x+=(-D[0]*.8+Lf[0]*sd*.6)*v;b.z+=(-D[1]*.8+Lf[1]*sd*.6)*v}
    // which way each faces: the runner has come round to meet him, the tackler points through him
    const turn=(f,y,r)=>{if(this.soft){if(t>C-.05)this.spin(f,r?y:f.yaw,dt);return}f.yaw+=cl(wrap(y-f.yaw),-9*dt,9*dt)*(t>C-.1?1:0)*r},fy=atan2(D[0],D[1]);turn(a,fy+PI+(this.short||0),t<N?1:0);turn(b,fy-sd*.20*ss(C,N,t),t<X?1:0)}
  // the recording, straight on to his joints
  put(i,T,G){const t=this.t,f=this.F[i],m=f.man;if(i===0&&t<this.C-.06){/* still running with it: exactly his own stride */m.wq.set(f.aw[0]);m.wp.set(f.aw[1]);f.last=f.aw[0].slice();const k=m.kin(T);f.yaw=k.yaw;f.t=t;m.own=null;f.kk={x:k.x,z:k.z,yaw:k.yaw,fall:1};if(this.soft&&(this.car_||this.C>.6))this.flow(f);/* not while he is still catching it: his hands stay on the ball */return}f.kk=null;const R=f.ref,L=m.L,ends=R.parts[R.parts.length-1].keys,last=ends[ends.length-1][0];f.t=t;
    if(i===0&&t>=f.t2||i===1&&t>=f.t2)f.up=1;
    R.to(t,f.live);// facing comes from the travel, the rest of him from the recording
    // which way his hips point, the same formula standing, bent over or on his back, so it never jumps
    const up=rot(R.r0,[0,1,0]),fw=rot(R.r0,[0,0,1]),h=atan2(fw[0]*up[1]-up[0]*fw[1],fw[2]*up[1]-up[2]*fw[1]),pre=t<this.C-.1&&i===1;
    if(pre)f.yaw=this.yawOf(f);if(pre||f.h==null){f.h=h;f.offs=wrap(h-f.yaw);f.offT=t}else f.h+=wrap(h-f.h)*(1-exp(-TICK/.05));
    const r=mul(yq(-f.h+f.offs*(1-ss(0,.34,t-f.offT))),R.r0),lq=R.lq,o=f.o||(f.o={}),q=f.lq||(f.lq=new Float32Array(NB*4));q.set(lq);q.set(r,0);
    // hit from the side he goes down that way: the fall leans over to it and he comes down on that hip and shoulder
    if(i===0&&this.short){const l=this.short*ss(this.fs,this.fs+.3,t)*(1-ss(this.U-.05,this.U+.55,t));if(Math.abs(l)>.001)q.set(mul(mul(yq(-l),[q[0],q[1],q[2],q[3]]),yq(l)),0)}
    let P=null;for(const p of R.parts)if(t>=p.keys[0][0]+p.x*.5)P=p;let ct=0;if(P){const c=R.b[P.n];ct=L.ct[c.s+Math.round(cl((Ref.key(P.keys,t)-c.t0)*L.fps,0,c.l-1))]&3;if(P.mir)ct=(ct&1)<<1|ct>>1}
    const e=(t-this.C)/.10,g=e>0?e*exp(1-e):0,e2=(t-this.C+.02)/.17,g2=e2>0?e2*exp(1-e2):0;Object.assign(o,{x:f.x,z:f.z,yaw:f.yaw,t:max(0,t-f.t2),up:t>=last?1:0,upAt:last-f.t2,fall:t<f.t2,raw:t<last?{lq:q,hy:R.hy,ct}:null,give:this.give(i,g,g2),hands:[]});if(o.up&&f.upt==null)f.upt=t;
        this.grips(i,o,t);
    m.own=o;m.k=m.kin(T);if(o.raw&&f.lk==null){f.lk=1;m.lock=[null,null];m.lift=0;m.lx=m.lz=0;m.spw=0;m.tkOn=false;m.ft=null;m.swap=false;m.pfw=null;m.sxw=0}
    m.step(T,TICK,G);this.flow(f)}
  // joints flow: no arm, leg or head changes how it is turning in a single frame. Each one eases through two short lags against the bone it hangs from
  flow(f){const m=f.man,par=m.L.par,w=m.wq,n=new Float32Array(NB*4),first=!f.s1;if(first){f.s1=new Float32Array(NB*4);f.s2=new Float32Array(NB*4);const a=f.aw?f.aw[1]:m.wp,q=f.last||w;for(let j=1;j<NB;j++)qcm(f.s1,j*4,q,par[j]*4,q,j*4);f.s2.set(f.s1)}
    const LAG=[0,.018,.018,.022,.022,.018,.018,.022,.022,.012,.012,.012,.035,.035,.045,.045,.045,.045,.045,.045];n.set(w.subarray(0,4));
    for(let j=1;j<NB;j++){const k=j*4,u=1-exp(-TICK/LAG[j]),l=[0,0,0,1];qcm(l,0,w,par[j]*4,w,k);const e=(s,v)=>{const g=mixq([s[k],s[k+1],s[k+2],s[k+3]],v,u);s.set(g,k);return g};const z=e(f.s2,e(f.s1,l));qm(n,k,n,par[j]*4,z,0)}
    w.set(n);const p=m.wp,off=m.off,T3=[0,0,0];for(let j=1;j<NB;j++){qv(T3,0,w,par[j]*4,off[j*3],off[j*3+1],off[j*3+2]);for(let c=0;c<3;c++)p[j*3+c]=p[par[j]*3+c]+T3[c]*m.S}
    // nothing goes under the grass: a hand that would is held on top of it, a foot comes up until its toes clear
    if(this.soft){/* a toe under the grass lifts all of him a hair, instead of snapping one knee */let e=0;for(const j of[B.lf,B.rf])e=max(e,max(.07*m.S,p[j*3+1]-p[j*3+4]+.03*m.S)-p[j*3+1]);f.up_=(f.up_||0)+(min(e,.09*m.S)-(f.up_||0))*(1-exp(-TICK/.02));for(let j=0;j<NB;j++)p[j*3+1]+=f.up_}
    for(const sd of[1,-1]){const h=(sd>0?B.lh:B.rh)*3;if(p[h+1]<.06*m.S)m.pin(sd,[p[h],.06*m.S,p[h+2]]);const f=(sd>0?B.lf:B.rf),y=max(.07*m.S,p[f*3+1]-p[f*3+4]+.03*m.S)-(this.soft?.03*m.S:0);if(p[f*3+1]<y-(this.soft?0:.002))m.leg(f-2,sd,p[f*3],y,p[f*3+2])}level(m)}
  give(i,g,g2){return i?[-.10*g,this.sd*.20*g,0]:[.62*g2,-this.sd*.22*g2,0]}
  // both hands locked round him, his free hand on the tackler's shoulder
  grips(i,o,t){const{C,N,X,D,left:Lf,sd}=this,A=this.ids[0],Z=this.ids[1],S=A.S;
    if(i===1){const w=ss(C-.14,C+.03,t)*(1-ss(X-.04,X+.20,t));if(w>0){const u=ss(C+.25,N,t);for(const s of[1,-1])o.hands.push({s,p:[A.wp[0]+Lf[0]*s*(.15+.09*u)*S+D[0]*(.12-.06*u)*S,max(.10*S,A.wp[1]+(-.08+.02*u)*S),A.wp[2]+Lf[1]*s*(.15+.09*u)*S+D[1]*(.12-.06*u)*S],w,ease:30,pole:[.8,-.5,-.2],curl:-.9})}}
    else{const w=.85*ss(C-.10,C+.02,t)*(1-ss(C+.26,C+.50,t));if(w>0){const c=B.chest*3;o.hands.push({s:-1,p:[Z.wp[c]+D[0]*.05*S,Z.wp[c+1]+.16*S,Z.wp[c+2]+D[1]*.05*S],w,ease:30,pole:[.8,-.4,-.2],curl:-.5})}}}
  yawOf(f){return f.man.yaw(this.t0+this.t)}
  save(t){super.save(t);const e=this.rec[this.rec.length-1];for(const f of this.F||[]){const m=f.man,o=f.kk||m.own;e[m.id][2]=o?{yaw:o.yaw,fall:o.fall,x:o.x,z:o.z}:{yaw:f.yaw,fall:1}}}
}
// Hit from the side: it turns him part of the way round to the tackler, and he goes over away from him on to his hip and shoulder
export class SideHit extends Duet{
  script(a,b){this.back=min(this.back,1.15);this.wide=.08;super.script(a,b);const U=this.U,y=a.yaw(this.t0+this.C),f=atan2(-this.D[0],-this.D[1]),d=wrap(f-y);this.short=-Math.sign(d)*min(.85,abs(d)*.45);
    this.pl[0][2]={n:'140_08',mir:0,x:.46,keys:[[U-.10,1.35],[U+.40,1.85],[U+.75,2.35],[U+1.10,3.10],[U+1.50,3.75],[U+1.95,4.40],[U+2.45,4.95],[U+2.80,5.45]]}}
}
// Run down from the side at speed: the tackler dives and gets his legs, he goes over his shoulder with his own speed and comes up out of the roll.
// One real take from the hit until he stands (128_11 or 127_24); the tackler lands on his chest, slides and pushes himself up (140_02)
export class Trip extends Duet{
  get reach_(){return .86}
  script(a,b){const C=this.C,L=a.L;this.fs=C;const N=this.N=C+.66;this.U=C+1.08;const X=this.X=C+1.12;this.db=C+.66;const h=hypot(...this.v0)||1,H=this.H=[this.v0[0]/h,this.v0[1]/h],D=this.D;
    // which take, which way round, which moment: the one whose legs are where his are
    let bd=9e9,c={n:'128_11',mir:0,u:.12};for(const n of['128_11','127_24'])for(const mir of[0,1])for(let u=.04;u<.24;u+=1/30){const b_=book(L)[n],e=this.dist(a,b_.s+Math.round((u-b_.t0)*L.fps),mir);if(e<bd){bd=e;c={n,mir,u}}}
    this.pl=[[{n:c.n,mir:c.mir,x:.26,keys:[[C-.05,c.u],[C+2.40,c.u+2.40]]}],
      [{n:'127_23',x:.30,keys:[[C-.30,.02],[C,.36],[C+.26,.56]]},{n:'140_02',x:.42,keys:[[C+.24,1.55],[C+.85,1.60],[X,1.75],[X+.40,2.45],[X+.80,3.25],[X+1.20,4.05],[X+1.60,4.75],[X+1.90,5.15]]}]];
    const mir=this.side(b,'127_23',.12);for(const q of this.pl[1])q.mir=mir;
    // he dives across at him, more the way they are both running than square at him
    const F=[H[0]*.85+D[0]*.75,H[1]*.85+D[1]*.75],l=hypot(...F);this.aim=[F[0]/l,F[1]/l]}
  give(i,g,g2){return i?[0,this.sd*.15*g,0]:[.20*g2,0,0]}
  move(dt){const t=this.t,{C,X,S0,H,D,aim}=this,[a,b]=this.F;
    const clip=f=>{const p=f.ref.parts[f.ref.parts.length-1],c=f.ref.b[p.n],L=f.man.L,k=p.mir?-1:1,u=Ref.key(p.keys,t),u0=Ref.key(p.keys,t-dt),i=(c.s+Math.floor(cl((u-c.t0)*L.fps,0,c.l-1)))*3,r=(u-u0)/dt*f.man.S,s=sin(f.yaw),q=cos(f.yaw),vx=L.v[i]*k,vz=L.v[i+1];return[(vx*q+vz*s)*r,(-vx*s+vz*q)*r]};
    if(t<C){a.x=a.hx;a.z=a.hz}else{const k=exp(-(t-C)/.15),v=clip(a),push=1.1*S0*ss(C,C+.08,t)*exp(-(t-C)/.35);a.x+=(v[0]*(1-k)+this.v0[0]*k+D[0]*push)*dt;a.z+=(v[1]*(1-k)+this.v0[1]*k+D[1]*push)*dt}
    const A=(.62+.22*ss(C+.05,C+.40,t))*S0,gx=a.x-aim[0]*A-H[0]*.20*S0,gz=a.z-aim[1]*A-H[1]*.20*S0,/* his head goes behind the runner's legs, not through them */w=ss(C-.22,C+.03,t),off=C+.34;
    if(t<off){const x=b.x,z=b.z;b.x=b.hx+(gx-b.hx)*w;b.z=b.hz+(gz-b.hz)*w;if(t>C+.03){b.x=gx;b.z=gz}this.vb=[(b.x-x)/dt,(b.z-z)/dt]}
    else{const k=1-ss(off,off+.75,t);b.x+=this.vb[0]*k*dt;b.z+=this.vb[1]*k*dt;if(t>X){const v=clip(b);b.x+=v[0]*dt;b.z+=v[1]*dt}}
    const turn=(f,y)=>{f.yaw+=cl(wrap(y-f.yaw),-7*dt,7*dt)};if(t>C-.1)turn(a,atan2(H[0]+D[0]*.22,H[1]+D[1]*.22));if(t>C-.3&&t<C+.5)turn(b,atan2(aim[0],aim[1]))}
  // one arm across his thighs, one behind them; they pull free as he goes over
  grips(i,o,t){if(i===0)return;const{C,aim}=this,A=this.ids[0],S=A.S,w=ss(C-.14,C+.02,t)*(1-ss(C+.26,C+.44,t)),lf=[aim[1],-aim[0]];if(w<=0)return;const at=(j,k)=>[0,1,2].map(m=>A.wp[B.hip*3+m]*(1-k)+A.wp[j*3+m]*k);
    for(const s of[1,-1]){const L=at(B.ll,.55),R=at(B.rl,.55),p=[0,1,2].map(m=>(L[m]+R[m])/2);o.hands.push({s,p:[p[0]+lf[0]*s*.15*S+aim[0]*.08*S,max(.10*S,p[1]),p[2]+lf[1]*s*.15*S+aim[1]*.08*S],w,ease:34,pole:[.8,-.5,-.2],curl:-.9})}}
}
// Grabbed from behind, hardly moving (Hitch, Tight): the push sends him forward, he goes down over his own feet on to his hands and knees (the real
// going down of 128_09) with the tackler hanging on round his hips, down on a knee behind him. The tackler lets go and gets up off him (140_01), then
// he gets up from his hands and knees (140_02)
export class Behind extends Duet{
  get reach_(){return .62}
  get soft(){return 1}
  get soon_(){return .36}
  get late_(){return .78}
  script(a,b){const C=this.C;this.fs=C;const N=this.N=C+.56,X=this.X=C+.86,U=this.U=C+1.12;this.db=C+.55;this.lead=C>.6?.62:.30;
    const c=book(a.L)['128_09'];let mr=0,u0=.45,bd=9e9;/* the way round and the moment his legs fit best */for(const mir of[0,1])for(let u=.37;u<.60;u+=1/30){const e=this.dist(a,c.s+Math.round((u-c.t0)*a.L.fps),mir);if(e<bd){bd=e;mr=mir;u0=u}}
    this.pl=[[{n:'128_09',mir:mr,x:.24,keys:[[C-.08,u0],[C+.46,.96]]},{n:'140_02',mir:mr,x:.34,keys:[[C+.30,2.60],[C+.75,2.85],[U,3.15],[U+.45,3.95],[U+.85,4.70],[U+1.18,5.15]]}],
      [{n:'127_23',x:.32,keys:[[max(.02,C-.40),.0],[C,.34],[C+.26,.48]]},{n:'140_01',x:.40,keys:[[C+.20,2.95],[C+.70,3.10],[X,3.25],[X+.40,3.75],[X+.78,4.20],[X+1.10,4.62]]}]];
    const mir=this.side(b,'127_23',.12);for(const q of this.pl[1])q.mir=mir}
  give(i,g,g2){return i?[-.08*g,this.sd*.12*g,0]:[-.26*g2,this.sd*.10*g2,0]}
  trip(f,dt,ps){const t=this.t,p=ps||f.ref.parts[f.ref.parts.length-1],c=f.ref.b[p.n],L=f.man.L,k=p.mir?-1:1,u=Ref.key(p.keys,t),i=(c.s+Math.floor(cl((u-c.t0)*L.fps,0,c.l-1)))*3,r=(u-Ref.key(p.keys,t-dt))/dt*f.man.S,s=sin(f.yaw),q=cos(f.yaw),vx=L.v[i]*k,vz=L.v[i+1];return[(vx*q+vz*s)*r,(-vx*s+vz*q)*r]}
  move(dt){const t=this.t,{C,N,X,U,S0,D,left:Lf,sd}=this,[a,b]=this.F;
    if(t<C){a.x=a.hx;a.z=a.hz}else{const k=exp(-(t-C)/.10),v=this.trip(a,dt,a.ref.parts[0]),m=.62*(1-ss(C+.30,N,t));a.x+=(this.v0[0]*k+v[0]*(1-k)*m)*dt;a.z+=(this.v0[1]*k+v[1]*(1-k)*m)*dt;if(t>U){const g=this.trip(a,dt);a.x+=g[0]*dt;a.z+=g[1]*dt}}
    const A=(.55+.11*ss(C+.05,N,t))*S0,W=(.23+.07*ss(C,N,t))*S0*sd,gx=a.x-D[0]*A+Lf[0]*W,gz=a.z-D[1]*A+Lf[1]*W,w=ss(C-this.lead,C+.02,t);
    if(t<X){b.x=b.hx+(gx-b.hx)*w;b.z=b.hz+(gz-b.hz)*w;if(t>C+.02){b.x=gx;b.z=gz}}else{const g=this.trip(b,dt);b.x+=g[0]*dt;b.z+=g[1]*dt}
    if(b.man.own&&b.man.own.up){const v=1.35*S0*ss(0,.25,t-b.upt)*(1-ss(.80,1.2,t-b.upt))*dt;b.x+=(-D[0]*.75+Lf[0]*sd*.65)*v;b.z+=(-D[1]*.75+Lf[1]*sd*.65)*v}
    const fy=atan2(D[0],D[1]),turn=(f,y)=>this.spin(f,y,dt);if(t>C-.05)turn(a,t<N?fy:a.yaw);if(t>C-this.lead)turn(b,t<X?fy-sd*.16*ss(C,N,t):b.yaw)}
  // both arms round his waist from behind
  grips(i,o,t){if(!i)return;const{C,N,X,D,left:Lf}=this,A=this.ids[0],S=A.S,w=ss(C-.14,C+.03,t)*(1-ss(X-.10,X+.12,t));if(w<=0)return;const u=ss(C+.1,N,t);
    for(const s of[1,-1])o.hands.push({s,p:[A.wp[0]+Lf[0]*s*(.13+.06*u)*S+D[0]*.17*S,max(.10*S,A.wp[1]+(.04-.06*u)*S),A.wp[2]+Lf[1]*s*(.13+.06*u)*S+D[1]*.17*S],w,ease:30,pole:[.8,-.5,-.2],curl:-.9})}
}
// He runs straight through a man who is standing still (Deep): his weight wins. The tackler holds on, is driven back and goes over on his back
// (35_01, 90_18, up with 140_08); the runner drops his shoulder (127_24), comes down over him on his hands and knees and gets up first (140_02)
export class Through extends Duet{
  constructor(a,b,S0,ballArm,t0,len,pa,pb){super(b,a,S0,ballArm,t0,len,pb,pa)}// the one who goes back comes first
  get reach_(){return .80}
  get car_(){return 1}
  get soft(){return 1}
  script(a,b){this.back=min(this.back,1.9);this.wide=.09;super.script(a,b);const{C,N,X,U}=this,[A,Z]=this.pl;A[2]={n:'140_08',mir:0,x:.46,keys:[[U-.10,1.35],[U+.40,1.85],[U+.75,2.35],[U+1.10,3.10],[U+1.50,3.75],[U+1.95,4.40],[U+2.45,4.95],[U+2.80,5.45]]};
    Z[0]={...Z[0],n:'127_24'};const m=this.side(b,'127_24',.12);for(const q of Z)q.mir=m}
  give(i,g,g2){return i?[-.10*g,this.sd*.12*g,0]:[.50*g2,-this.sd*.18*g2,0]}
  // the tackler has him round the ribs all the way down; the runner has the ball, not him
  grips(i,o,t){if(i)return;const{C,N,D,left:Lf}=this,R=this.ids[1],S=R.S,w=ss(C-.12,C+.05,t)*(1-ss(N+.10,N+.34,t));if(w<=0)return;const c=B.ribs*3;
    for(const s of[1,-1])o.hands.push({s:-s,p:[R.wp[c]+Lf[0]*s*.19*S-D[0]*.08*S,R.wp[c+1]+.04*S,R.wp[c+2]+Lf[1]*s*.19*S-D[1]*.08*S],w,ease:30,pole:[.8,-.4,-.2],curl:-.8})}
}
