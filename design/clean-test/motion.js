// How they move. The whole play is known before it starts, so every step and every pose is worked out first, 60 times a second, and then only played
// back. A foot is put down on one spot and stays there until it lifts. Every action is one short designed move: wind up, go, settle.
// No recordings of people, no physics. The sim still decides where everyone goes and what happens; this only draws it.
import{BN,NB,D}from'./guys.js';
import{X,Z,KX}from'./field.js';
const{sin,cos,sqrt,atan2,hypot,exp,abs,min,max,floor,round,PI,sign}=Math,cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)},lp=(a,b,t)=>a+(b-a)*t,wrap=a=>atan2(sin(a),cos(a));
export const S0=1.4,HOLD=1.4,HZ=60;
// ---- small vector and turn helpers
const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],cj=q=>[-q[0],-q[1],-q[2],q[3]];
const rot=(q,v)=>{const[x,y,z,w]=q,a=2*(y*v[2]-z*v[1]),b=2*(z*v[0]-x*v[2]),c=2*(x*v[1]-y*v[0]);return[v[0]+w*a+y*c-z*b,v[1]+w*b+z*a-x*c,v[2]+w*c+x*b-y*a]};
const rx=a=>[sin(a/2),0,0,cos(a/2)],ry=a=>[0,sin(a/2),0,cos(a/2)],rz=a=>[0,0,sin(a/2),cos(a/2)];
const nl=(a,b,t)=>{const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-t:t,o=[0,1,2,3].map(i=>a[i]*(1-t)+b[i]*s),l=hypot(...o)||1;return o.map(v=>v/l)};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],ad=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nz=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)},mx=(a,b,t)=>a.map((v,i)=>lp(v,b[i],t));
// a turn from which way its long side points (down the limb) and which way its front faces
const face3=(dn,f)=>{const y=nz([-dn[0],-dn[1],-dn[2]]);let z=ad(f,y,-dot(f,y));if(hypot(...z)<1e-3)z=ad([0,0,1],y,-y[2]);z=nz(z);const x=crs(y,z),m=[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]],t=m[0]+m[4]+m[8];let q;
  if(t>0){const s=sqrt(t+1)*2;q=[(m[7]-m[5])/s,(m[2]-m[6])/s,(m[3]-m[1])/s,s/4]}else if(m[0]>m[4]&&m[0]>m[8]){const s=sqrt(1+m[0]-m[4]-m[8])*2;q=[s/4,(m[1]+m[3])/s,(m[2]+m[6])/s,(m[7]-m[5])/s]}else if(m[4]>m[8]){const s=sqrt(1+m[4]-m[0]-m[8])*2;q=[(m[1]+m[3])/s,s/4,(m[5]+m[7])/s,(m[2]-m[6])/s]}else{const s=sqrt(1+m[8]-m[0]-m[4])*2;q=[(m[2]+m[6])/s,(m[5]+m[7])/s,s/4,(m[3]-m[1])/s]}return q};
// knee and elbow: where the middle joint goes so the end lands on its target
const two=(a,b,l1,l2,pole)=>{let v=sub(b,a),d=hypot(...v)||1e-6;const m=(l1+l2)*.997,u=v.map(n=>n/d);if(d>m)d=m;d=max(d,abs(l1-l2)*1.05+.01);const c=cl((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1);let p=nz(ad(pole,u,-dot(pole,u)));const k=a.map((n,i)=>n+u[i]*l1*c+p[i]*l1*sqrt(1-c*c));return[k,a.map((n,i)=>n+u[i]*d)]};
// a smooth line through a list of [time, value or values]: it passes each one without stopping
export const curve=(K,t)=>{const n=K.length;if(t<=K[0][0])return K[0][1];if(t>=K[n-1][0])return K[n-1][1];let i=0;while(K[i+1][0]<t)i++;const a=K[i],b=K[i+1],h=b[0]-a[0],u=(t-a[0])/h,g=(v,j)=>{const p=K[j-1],q=K[j+1];if(!p||!q)return 0;const f=x=>v==null?x:x[v],d0=(f(K[j][1])-f(p[1]))/(K[j][0]-p[0]),d1=(f(q[1])-f(K[j][1]))/(q[0]-K[j][0]);return d0*d1<=0?0:2*d0*d1/(d0+d1)},H=v=>{const A=v==null?a[1]:a[1][v],Bv=v==null?b[1]:b[1][v],u2=u*u,u3=u2*u;return A*(2*u3-3*u2+1)+g(v,i)*h*(u3-2*u2+u)+Bv*(3*u2-2*u3)+g(v,i+1)*h*(u3-u2)};return Array.isArray(a[1])?a[1].map((_,v)=>H(v)):H(null)};
const gauss=(a,s)=>{const r=Math.ceil(s*3),k=[];let m=0;for(let i=-r;i<=r;i++){const v=exp(-i*i/(2*s*s));k.push(v);m+=v}const n=a.length,o=new Float32Array(n);for(let i=0;i<n;i++){let v=0;for(let j=-r;j<=r;j++)v+=a[cl(i+j,0,n-1)]*k[j+r];o[i]=v/m}return o};
const role=id=>/^OL/.test(id)?'ol':/^DL/.test(id)?'dl':id==='QB'?'qb':id==='RB'?'rb':/^LB/.test(id)?'lb':/^(CB|S)/.test(id)?'db':'wr';
const hsh=(n,k)=>{const v=sin(n*127.1+k*311.7)*43758.5;return v-floor(v)};

// set positions before the snap: hip height, hip and chest lean, where the hands rest (his left, up, ahead, from the waist), feet [out, ahead]
const SETS={ol:{h:.70,p:.85,c:1.16,l:[.22,.03,.26],r:[-.12,.10,.50],g:1,f:[[.21,.10],[.21,-.20]]},dl:{h:.68,p:.92,c:1.26,l:[.24,.04,.24],r:[-.12,.12,.50],g:1,f:[[.21,.14],[.20,-.26]]},wr:{h:.93,p:.22,c:.42,l:[.21,-.06,.30],r:[-.20,-.10,.22],f:[[.09,.26],[.10,-.24]]},db:{h:.88,p:.30,c:.52,l:[.21,-.02,.32],r:[-.21,-.02,.32],f:[[.19,.08],[.19,-.08]]},lb:{h:.84,p:.36,c:.62,l:[.22,.0,.31],r:[-.22,.0,.31],f:[[.22,.03],[.22,-.04]]},qb:{h:.92,p:.16,c:.30,l:[.075,.10,.40],r:[-.075,.10,.40],f:[[.17,.06],[.17,-.08]]},rb:{h:.86,p:.42,c:.72,l:[.19,-.06,.28],r:[-.19,-.06,.28],f:[[.18,.03],[.18,-.05]]}};
const STANDL=[.285,-.175,.07],STANDR=[-.285,-.175,.07];

export function bake(play){
  const N=play.dur,SN=play.pre,THR=play.thr,ARR=play.arr,CAR=play.car,BY=play.by,END=SN+play.end,HAND=play.hand||1,MEN=play.men,ids=MEN.map(m=>m.id),T0=SN-HOLD;
  // ---- where everyone goes, from the sim ----
  const paths={};for(const id of ids){const a=play.p[id],n=a.length/2;const at=t=>{const u=cl(max(t,SN)*30,0,n-1.001),i=floor(u),f=u-i;return[X(lp(a[i*2],a[i*2+2],f)),Z(lp(a[i*2+1],a[i*2+3],f))]},e=at(N),e0=at(N-.1),v=[(e[0]-e0[0])/.1,(e[1]-e0[1])/.1];paths[id]=t=>{if(t<=N)return at(t);const k=.32*(1-exp(-(t-N)/.32));return[e[0]+v[0]*k,e[1]+v[1]*k]}}
  const GUN=paths.QB(SN)[1]-Z(play.los)>3;{const q0=paths.QB,z1=Z(60);paths.QB=t=>{const q=q0(t);return[q[0],max(q[1],z1)]}}
  // two things only the sim's top-down view gets away with: the back standing on the passer's spot, and men closer together than two bodies
  const stay={};for(const id of['RB','TE']){const a=paths[id](SN),b=paths[id](THR);stay[id]=hypot(b[0]-a[0],b[1]-a[1])<1.5}
  {const p0=paths.RB,A=[X(28.75),Z(58.15)],a=p0(THR),b=paths.QB(THR);if(stay.RB&&hypot(a[0]-b[0],a[1]-b[1])<1.2)paths.RB=t=>{const q=p0(t),w=ss(SN+.15,SN+1.15,t);return[lp(q[0],A[0],w),lp(q[1],A[1],w)]}}
  const nT=Math.ceil((HOLD+N-SN+4)*HZ),tk=i=>T0+i/HZ,ix=t=>cl((t-T0)*HZ,0,nT-1.001);
  const tab={};for(const id of ids){const x=new Float32Array(nT),z=new Float32Array(nT);for(let i=0;i<nT;i++){const q=paths[id](tk(i));x[i]=q[0];z[i]=q[1]}tab[id]={x,z}}
  const ln=id=>/^(OL|DL)/.test(id);
  const apart=()=>{const off={};for(const id of ids)off[id]=[new Float32Array(nT),new Float32Array(nT)];for(let i=0;i<nT;i+=2)for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++){const A=ids[a],Q=ids[b];if((A===CAR&&Q===BY||A===BY&&Q===CAR)&&tk(i)>ARR)continue;const p=tab[A],q=tab[Q],dx=p.x[i]-q.x[i],dz=p.z[i]-q.z[i],d=hypot(dx,dz)||.01,m=(ln(A)&&ln(Q)?(A[0]===Q[0]?.66:.82):.78)*S0;if(d<m){const u=(m-d)/d*.5;for(const j of[i,min(nT-1,i+1)]){off[A][0][j]+=dx*u;off[A][1][j]+=dz*u;off[Q][0][j]-=dx*u;off[Q][1][j]-=dz*u}}}
    for(const id of ids){const X_=gauss(off[id][0],9),Z_=gauss(off[id][1],9);for(let i=0;i<nT;i++){tab[id].x[i]+=X_[i];tab[id].z[i]+=Z_[i]}}};
  for(let r=0;r<4;r++)apart();
  const at=(id,t)=>{const u=ix(t),i=floor(u),f=u-i,p=tab[id];return[lp(p.x[i],p.x[i+1],f),lp(p.z[i],p.z[i+1],f)]};
  // the hit: the moment the tackler can get his shoulder into him
  let TC=END;for(let t=max(ARR+.5,END-.8);t<END+.4;t+=1/60){const a=at(CAR,t),b=at(BY,t);if(hypot(a[0]-b[0],a[1]-b[1])<.80*S0){TC=t;break}}
  const vel=(id,t)=>{const a=at(id,t-.12),b=at(id,t);return[(b[0]-a[0])/.12,(b[1]-a[1])/.12]},C0=at(CAR,TC),V0=vel(CAR,TC),v0=hypot(...V0)||1,VB=vel(BY,TC),B0=at(BY,TC),H=(()=>{const x=V0[0]+VB[0]*.35,z=V0[1]+VB[1]*.35,l=hypot(x,z);return[x/l,z/l]})(),HY=atan2(H[0],H[1]),HL=[H[1],-H[0]],SD=(B0[0]-C0[0])*HL[0]+(B0[1]-C0[1])*HL[1]>=0?1:-1;
  // they go down together and slide to a stop where the sim has the ball down (his chest and the ball are about half a yard ahead of his hips)
  const E1=paths[CAR](END),need=(E1[0]-C0[0])*H[0]+(E1[1]-C0[1])*H[1]-.42*S0,GO=max(need,v0*.30),KG=v0/GO,slide=t=>t<0?v0*t:GO*(1-exp(-t*KG)),O=t=>[C0[0]+H[0]*slide(t-TC),C0[1]+H[1]*slide(t-TC)];
  const TEND=TC+3.4,nE=min(nT,Math.ceil((TEND-T0)*HZ));
  // everybody else pulls up short of the pile
  {const P=O(TC+.6);for(const id of ids)if(id!==CAR&&id!==BY){const p=tab[id];for(let i=0;i<nT;i++){const w=ss(TC-1,TC+.5,tk(i));if(!w)continue;const dx=p.x[i]-P[0],dz=p.z[i]-P[1],l=hypot(dx,dz)||.01,n=1.9*S0;if(l<n){const k=(n-l)/l*w;p.x[i]+=dx*k;p.z[i]+=dz*k}}}apart();apart()}
  // the close camera swings round to the side with the clearest look at the tackle
  let SWING=0;{let bc=1e9;const P=O(TC+.5);for(let i=0;i<15;i++){const o=(i%2?1:-1)*Math.ceil(i/2)*.42,y=.42+o;let c=abs(o)*.30;for(const t of[TC,TC+.5,TC+1.4])for(const id of ids)if(id!==CAR&&id!==BY){const q=at(id,t),x=q[0]-P[0],z=q[1]-P[1],al=x*sin(y)+z*cos(y),la=abs(x*cos(y)-z*sin(y));if(al>-.5&&al<11)c+=max(0,1.9+al*.05-la)}if(c<bc){bc=c;SWING=o}}}
  // ---- the ball, as the sim has it ----
  const ballAt=t=>{const u=cl(t*30,0,play.ball.length/3-1.001),i=floor(u),f=u-i,b=play.ball;return[0,1,2].map(k=>lp(b[i*3+k],b[i*3+3+k],f))},ballXZ=t=>{const b=ballAt(max(t,SN));return[X(b[0]),Z(b[1])]};
  const b0=ballAt(ARR),q0=at('QB',THR),AIM=(a=>a<0?a+2*PI:a)(atan2(X(b0[0])-q0[0],Z(b0[1])-q0[1]));
  // the passer steps into it
  {const p=tab.QB;for(let i=0;i<nT;i++){const f=curve([[-.6,0],[-.34,-.05],[-.12,.12],[.06,.28],[.3,.34]],tk(i)-THR)*S0;p.x[i]+=sin(AIM)*f;p.z[i]+=cos(AIM)*f}}

  // ---- one man at a time: speed, facing, steps ----
  const M={};MEN.forEach((m,n)=>{const id=m.id,r=role(id),S=S0*m.bh,p=tab[id],off=m.s==='o',x=gauss(p.x,ln(id)?7:5),z=gauss(p.z,ln(id)?7:5),vx=new Float32Array(nT),vz=new Float32Array(nT);for(let i=0;i<nT;i++){const a=max(0,i-1),b=min(nT-1,i+1);vx[i]=(x[b]-x[a])*HZ/(b-a);vz[i]=(z[b]-z[a])*HZ/(b-a)}
    M[id]={id,m,n,r,S,off,x,z,vx,vz,st:SETS[r],turn:hsh(n+1,4)}});
  const dif=(a,b)=>abs(wrap(a-b));
  for(const id of ids){const m=M[id],r=m.r,off=m.off,a=new Float32Array(nT);let last=off?PI:0;for(let i=0;i<nT;i++){const t=tk(i),v=hypot(m.vx[i],m.vz[i]),mv=atan2(m.vx[i],m.vz[i]),b=t<ARR?ballXZ(t):at(CAR,min(t,TC+.5)),tb=atan2(b[0]-m.x[i],b[1]-m.z[i]);let y=last;
      if(t<SN+.05)y=off?PI:0;else if(r==='qb'){const e=t-THR,O_=PI-HAND*1.0;y=e<-.6?lp(PI,O_,ss(SN+.35,SN+.9,t)):AIM+HAND*curve([[-.6,-1.15],[-.36,-1.40],[-.20,-1.0],[-.07,-.28],[0,.02],[.12,.28],[.34,.22],[.8,0]],e)}
      else if(r==='ol'||r==='dl'){let o=null,bd=9;for(const q of ids){if(role(q)!==(r==='ol'?'dl':'ol'))continue;const d=hypot(M[q].x[i]-m.x[i],M[q].z[i]-m.z[i]);if(d<bd){bd=d;o=M[q]}}m.opp=m.opp||[];m.opp[i]=bd<2.6?o.id:null;const to=o?atan2(o.x[i]-m.x[i],o.z[i]-m.z[i]):tb;y=t<THR+.6?(r==='ol'?PI+cl(wrap(to-PI),-.5,.5):cl(wrap(to),-.55,.55)):v>1.6?mv:tb}
      else if(stay[id])y=t<THR+.5?PI:tb;
      else if(id===CAR)y=v>1?mv:last;
      else if(off)y=v>1.4?mv:t>THR?tb:v<.8?last:mv;
      else{const aw=dif(mv,tb);y=v<1?tb:t<THR&&aw>1.1&&v<4.6?tb+(aw<2.2?sign(sin(mv-tb))*.5:0):v<2.6&&aw>.9?tb:mv}
      last=y;a[i]=y}
    for(let i=1;i<nT;i++){let d=a[i]-a[i-1];while(d>PI){a[i]-=2*PI;d-=2*PI}while(d<-PI){a[i]+=2*PI;d+=2*PI}}m.yaw=gauss(a,r==='qb'?2.2:6.5);
    // steps: how far through a stride he is, when each foot is down, and the one spot it is down on
    const S=m.S,ph=new Float32Array(nT),run=new Float32Array(nT),go=new Float32Array(nT),duty=new Float32Array(nT),down=[[],[]];let f=m.turn<.5?.04:.54;for(let i=0;i<nT;i++){const v=hypot(m.vx[i],m.vz[i]),yr=i?(m.yaw[i]-m.yaw[i-1])*HZ:0,ve=hypot(v,yr*.34),k=ss(1.8,4.8,v);run[i]=k;duty[i]=lp(.63,.27,k);const on=j=>((f+j*.5)%1)<duty[i];let q=ve/(.55+.46*ve);if(ve<.24)q=on(0)&&on(1)?0:1.7;else q=max(q,.55);f=(f+q/HZ)%1;ph[i]=f;go[i]=ve>.24?1:0;for(const j of[0,1])down[j].push(((f+j*.5)%1)<duty[i])}
    m.ph=ph;m.run=gauss(run,5);m.go=gauss(go,6);m.duty=duty;
    m.step=[0,1].map(j=>{const s=j?-1:1,L=[];let a=-1;for(let i=0;i<=nT;i++){const d=i<nT&&down[j][i];if(d&&a<0)a=i;if(!d&&a>=0){if(i-a>1||!L.length)L.push({a,b:i});a=-1}}
      for(let n=0;n<L.length-1;n++)if(L[n+1].a-L[n].b<9)L[n].b=max(L[n].a+2,L[n+1].a-9);/* no step is quicker than a real one */
      L.forEach((q,n)=>{const c=round(min(q.a+(q.b-q.a)*lp(.5,.40,m.run[q.a]),q.a+13)),y=m.yaw[c],wide=r==='ol'||r==='dl'?(tk(c)<THR+.8?.20:.13):r==='qb'&&tk(c)<THR+.4?.25:lp(m.off||tk(c)>THR?.125:.17,.075,m.run[c]),fo=r==='qb'?0:0;let w=wide,g=fo;if(n===0){w=m.st.f[j][0];g=m.st.f[j][1]}q.x=m.x[c]+cos(y)*s*w*S+sin(y)*g*S;q.z=m.z[c]-sin(y)*s*w*S+cos(y)*g*S;q.yaw=y+s*.10});return L})}
  const footAt=(m,j,i)=>{const L=m.step[j],S=m.S,R=m.run[i];let n=m['c'+j]||0;if(n&&L[n].a>i)n=0;while(n<L.length-1&&L[n+1].a<=i)n++;m['c'+j]=n;const q=L[n],toe=.125*S,A=D.ank*S,roll=(pt,q)=>{/* the heel comes up around the ball of the foot */const c=cos(pt),s=sin(pt),fy=.055*S,up=pt>0?s*toe+(A-fy)*c+fy:A,fw=pt>0?toe-toe*c+(A-fy)*s:0;return[q.x+sin(q.yaw)*fw,up,q.z+cos(q.yaw)*fw]};
    const nx=L[n+1],offP=k=>(.55+.55*k)*(nx?1:0);if(i<q.b||!nx){const u=(i-q.a)/(q.b-q.a),pt=i<q.b?ss(lp(.60,.42,R),1,u)*offP(R)*m.go[i]:0,ld=n?(1-ss(0,.22,u))*-.22*(1-R*.6):0,p=roll(pt,q);return{p,yaw:q.yaw,pit:pt+ld,dn:1}}
    const u=(i-q.b)/(nx.a-q.b),p0=roll(offP(R)*m.go[q.b],q),e=ss(0,1,u)*.72+u*.28,hi=S*lp(.075,.30,R)*Math.pow(sin(PI*Math.pow(u,lp(.95,.78,R))),1.25),yw=q.yaw+wrap(nx.yaw-q.yaw)*e;return{p:[lp(p0[0],nx.x,e),lp(p0[1],A,e)+hi,lp(p0[2],nx.z,e)],yaw:yw,pit:curve([[0,offP(R)*m.go[q.b]],[.35,lp(.5,1.15,R)],[.8,lp(-.1,.05,R)],[1,-.22*(1-R*.6)]],u),dn:0}};

  // ---- the body on top of the steps ----
  const PO=(id,i)=>M[id].pel?M[id].pel[i]:null;
  for(const id of ids){const m=M[id],S=m.S,n=nT,h=new Float32Array(n),cap=new Float32Array(n),af=new Float32Array(n),al=new Float32Array(n);const ax=gauss(m.vx.map((v,i)=>i?(v-m.vx[i-1])*HZ:0),7),az=gauss(m.vz.map((v,i)=>i?(v-m.vz[i-1])*HZ:0),7);m.feet=[];m.pose=[];
    for(let i=0;i<n;i++){const t=tk(i),y=m.yaw[i],R=m.run[i],go=m.go[i],F=[footAt(m,0,i),footAt(m,1,i)];m.feet.push(F);af[i]=ax[i]*sin(y)+az[i]*cos(y);al[i]=ax[i]*cos(y)-az[i]*sin(y);
      const r=m.r,s0=1-ss(SN+.04,SN+(r==='ol'||r==='dl'?.34:.42),t),line=r==='ol'||r==='dl'||stay[id],blk=line?ss(SN+.04,SN+.34,t)*(1-ss(THR+.55,THR+1.2,t)):0,crouch=(!m.off&&!line?.055*(1-ss(THR,THR+.5,t))+.02:0)+(r==='qb'?.045*(1-ss(THR+.2,THR+.7,t)):0),dy=m.duty[i];
      const P={s0,blk,hh:lp(1-.012-.055*R-.02*go-crouch,m.st.h,s0),pp:0,cc:0};P.hh=lp(P.hh,r==='dl'?.84:.86,blk);h[i]=D.hip*S*P.hh-lp(-.010,.036,R)*S*go*cos(4*PI*(m.ph[i]-dy/2));
      let c=99;for(const j of[0,1]){const f=F[j];if(!f.dn)continue;const s=j?-1:1,qx=m.x[i]+cos(y)*s*D.hx*S-f.p[0],qz=m.z[i]-sin(y)*s*D.hx*S-f.p[2],d2=(.985*(D.th+D.sh)*S)**2-qx*qx-qz*qz;c=min(c,f.p[1]+sqrt(max(.04,d2)))}cap[i]=min(h[i],c);
      const ln_=.055+.020*hypot(m.vx[i],m.vz[i])+cl(af[i]*.026,-.20,.30)+(r==='db'||r==='lb'?.16*(1-ss(THR,THR+.4,t))*(1-R):0);P.cc=lp(lp(ln_,m.st.c,s0),r==='dl'?.56:.40,blk);P.pp=lp(lp(ln_*.6,m.st.p,s0),r==='dl'?.34:.24,blk);P.roll=-cl(al[i]*.024,-.26,.26);P.sw=go*cos(2*PI*m.ph[i]);P.tp=-P.sw*lp(.06,.12,R);P.tc=P.sw*lp(.09,.22,R)*(1-blk);m.pose.push(P)}
    let g=gauss(cap,2.5);for(let i=0;i<n;i++)g[i]=min(g[i],cap[i]+.02);m.h=gauss(g,1.6)}
  // the chest, before the arms: everything else hangs off it
  const chestOf=(m,i,ex)=>{const P=m.pose[i],y=m.yaw[i],S=m.S,Qp=mul(ry(y+P.tp),mul(rx(P.pp),rz(P.roll*.6))),pel=[m.x[i],m.h[i],m.z[i]],Qc=mul(ry(y+P.tc+(ex?ex.tw:0)),mul(rx(P.cc+(ex?ex.ln:0)),rz(P.roll+(ex?ex.rl||0:0)))),c=ad(pel,rot(Qp,[0,D.waist*S,0]));return{pel,Qp,Qc,c}};

  // ---- the catch: his hands meet the ball where the sim has it, in front of him ----
  const cm=M[CAR],iA=round(ix(ARR)),sp=play.catch.at,simP=[X(sp[0]),sp[2]*S0,Z(play.los+sp[1])];
  const opn=t=>{const w=ss(ARR-.55,ARR-.12,t)*(1-ss(ARR+.08,ARR+.45,t));if(!w)return{tw:0,ln:0};const i=round(ix(min(t,ARR))),a=wrap(atan2(q0[0]-cm.x[i],q0[1]-cm.z[i])-cm.yaw[i]);return{tw:cl(a,-.75,.75)*w,ln:-.04*w}};
  const cA=chestOf(cm,iA,opn(ARR)),loc=(c,p,S)=>rot(cj(c.Qc),sub(p,c.c)).map(v=>v/S),wor=(c,l,S)=>ad(c.c,rot(c.Qc,l.map(v=>v*S)));
  let cl0=loc(cA,simP,cm.S);cl0=[cl(cl0[0],-.10,.16),cl(cl0[1],.20,.62),cl(cl0[2],.36,.46)];const CP=wor(cA,cl0,cm.S);
  const TUCK=[.262,.085,.105],TAX=nz([-.10,.22,1]),carry=(t,c,S)=>{const w=ss(ARR+.07,ARR+.42,t),l=mx(cl0,TUCK,w);l[2]+=sin(PI*w)*.07;return{p:wor(c,l,S),w}};

  // ---- tackle and getting up: one move, made for the two of them together. Times are seconds from the hit; places are his own size ----
  // [side, ahead] from the middle of the pair, which way he faces, hip height, hip lean, chest lean, roll, then his feet from under his hips [out, up, ahead]
  const s=SD,RUNR=[[0,[0,0, 0,.86,.26,.34,0, .11,.10,-.10,-.12,.22,-.42]],[.13,[0,.02,-.05*s,.79,.46,.60,-.10*s, .12,.11,-.36,-.13,.20,-.50]],[.27,[-.02*s,.05,-.14*s,.58,.84,1.02,-.20*s, .13,.13,-.52,-.14,.17,-.62]],[.41,[-.05*s,.07,-.24*s,.33,1.22,1.36,-.26*s, .13,.12,-.70,-.15,.13,-.76]],[.54,[-.07*s,.08,-.30*s,.190,1.45,1.50,-.24*s, .13,.10,-.80,-.17,.11,-.84]],[.66,[-.08*s,.08,-.32*s,.205,1.46,1.47,-.20*s, .13,.12,-.82,-.18,.16,-.84]],[.82,[-.08*s,.08,-.33*s,.180,1.50,1.51,-.17*s, .13,.095,-.83,-.18,.10,-.85]],[1.35,[-.08*s,.08,-.33*s,.180,1.50,1.46,-.12*s, .13,.095,-.83,-.18,.10,-.85]],
    [1.66,[-.08*s,.08,-.32*s,.30,1.20,1.10,-.03*s, .13,.10,-.66,-.19,.13,-.40]],[1.98,[-.08*s,.08,-.30*s,.46,.72,.66,0, .13,.11,-.52,-.16,.085,.20]],[2.32,[-.08*s,.12,-.28*s,.70,.42,.52,0, .13,.13,-.24,-.16,.085,.17]],[2.62,[-.08*s,.18,-.26*s,.90,.12,.18,0, .13,.085,.10,-.16,.085,.11]],[2.9,[-.08*s,.20,-.26*s,.975,.03,.05,0, .13,.085,.09,-.16,.085,.09]]];
  const TKLR=[[0,[.62*s,-.30,-.95*s,.72,.52,.82,0, .13,.10,.02,-.13,.20,-.52]],[.13,[.53*s,-.27,-1.02*s,.63,.72,1.02,.06*s, .14,.13,-.34,-.14,.16,-.56]],[.27,[.47*s,-.28,-1.08*s,.49,.94,1.18,.08*s, .15,.14,-.50,-.15,.14,-.64]],[.41,[.42*s,-.32,-1.14*s,.32,1.16,1.24,.08*s, .15,.12,-.66,-.16,.12,-.74]],[.54,[.40*s,-.35,-1.18*s,.215,1.30,1.17,.06*s, .15,.10,-.76,-.17,.10,-.80]],[.66,[.40*s,-.36,-1.20*s,.225,1.28,1.16,.05*s, .15,.12,-.78,-.17,.13,-.81]],[.82,[.41*s,-.36,-1.20*s,.205,1.30,1.15,.04*s, .15,.095,-.78,-.17,.10,-.81]],[1.02,[.43*s,-.36,-1.20*s,.23,1.22,1.02,.02*s, .15,.10,-.72,-.17,.10,-.70]],
    [1.30,[.50*s,-.36,-1.18*s,.42,.80,.74,0, .15,.11,-.52,-.17,.12,-.10]],[1.58,[.58*s,-.36,-1.15*s,.62,.48,.58,0, .15,.12,-.34,-.16,.085,.14]],[1.86,[.66*s,-.37,-1.10*s,.84,.20,.28,0, .15,.12,.02,-.16,.085,.10]],[2.16,[.72*s,-.38,-1.05*s,.96,.05,.09,0, .15,.085,.06,-.16,.085,.03]],[2.5,[.74*s,-.38,-1.02*s,.98,.03,.05,0, .15,.085,.05,-.16,.085,.03]]];
  const fallOf=(id,t)=>{const e=t-TC,k=curve(id===CAR?RUNR:TKLR,e),m=M[id],S=m.S,o=O(t),y=HY+k[2],cx=cos(y),sy=sin(y),x=o[0]+(HL[0]*k[0]+H[0]*k[1])*S0,z=o[1]+(HL[1]*k[0]+H[1]*k[1])*S0,ft=(a,b,c)=>[x+(cx*a+sy*c)*S,b*S,z+(-sy*a+cx*c)*S];return{x,z,y,h:k[3]*D.hip*S,pp:k[4],cc:k[5],rl:k[6],f:[ft(k[7],k[8],k[9]),ft(k[10],k[11],k[12])]}};
  const footPit=(p,S)=>/* toes down whenever the heel is off the grass and he is on his knees or his front */p;

  // ---- put it all together, tick by tick ----
  const out={};for(const id of ids)out[id]={P:new Float32Array(nE*NB*3),Q:new Float32Array(nE*NB*4),S:M[id].S};
  const ball={p:new Float32Array(nE*3),q:new Float32Array(nE*4)},order=['QB',CAR,BY,...ids.filter(q=>q!=='QB'&&q!==CAR&&q!==BY)];let rel=null;const chest={};
  const bq=(d,sp)=>{const y=nz(d),h=abs(y[1])<.95?[0,1,0]:[1,0,0],q=face3([-y[0],-y[1],-y[2]],h);return mul(q,ry(sp))};
  // the ball first in the passer's hands, then in the air, then in the runner's
  const iR=round(ix(THR));
  for(let i=0;i<nE;i++){const t=tk(i);let bp=null,bd=[0,.12,1],bs=0;
    for(const id of order){const m=M[id],S=m.S,r=m.r,P=m.pose[i],R=m.run[i],go=m.go[i],y=m.yaw[i];let F=m.feet[i],ex=id===CAR?opn(t):r==='qb'?{tw:HAND*curve([[-.40,0],[-.20,-.30],[-.06,.02],[.05,.26],[.25,.18],[.6,0]],t-THR),ln:curve([[-.4,0],[-.2,-.10],[0,.14],[.14,.30],[.4,.10],[.8,0]],t-THR),rl:HAND*curve([[-.4,0],[-.18,.10],[0,.16],[.2,.05],[.6,0]],t-THR)}:null,c=chestOf(m,i,ex),yw=y,fw=0,K=null;
      // a man in the tackle leaves his stride for the fall over the first moments of it
      if(id===CAR||id===BY){fw=id===CAR?ss(-.02,.15,t-TC):ss(-.26,.06,t-TC);if(fw>0){K=fallOf(id,max(t,TC-.26));if(t<TC){/* reaching in: he is still running up to him */}
        const a=y+wrap(K.y-y)*fw,pp=lp(P.pp,K.pp,fw),cc=lp(P.cc,K.cc,fw),rl=lp(P.roll,K.rl,fw),pel=[lp(m.x[i],K.x,fw),lp(m.h[i],K.h,fw),lp(m.z[i],K.z,fw)],Qp=mul(ry(a+P.tp*(1-fw)),mul(rx(pp),rz(rl*.8))),Qc=mul(ry(a+P.tc*(1-fw)),mul(rx(cc),rz(rl)));c={pel,Qp,Qc,c:ad(pel,rot(Qp,[0,D.waist*S,0]))};yw=a;
        F=F.map((f,j)=>{const g=K.f[j],lift=max(0,g[1]/S-D.ank),pr=ss(.9,1.4,K.pp),gp=lp(cl(lift*7,0,1.15),1.35,pr);return{p:mx(f.p,g,fw),yaw:f.yaw+wrap(K.y+(j?-1:1)*.12-f.yaw)*fw,pit:lp(f.pit,gp,fw)}})}}
      chest[id]=c;
      // --- arms: they swing against the legs, unless he has a job for them
      const br=sin(t*2.2+m.n)*.006,hands=[1,-1].map(s=>{const g=(1-s*cos(2*PI*m.ph[i]))/2,ru=mx([s*.305,.015,-.17],[s*.135,.235,.33],g),wa=mx([s*.30,-.15,-.08],[s*.255,-.10,.21],g),st=[s*.288,-.175+br,.075];let q=mx(mx(st,wa,go),ru,R*go);const S1=m.st;q=mx(q,s>0?S1.l:S1.r,P.s0);return{q,pole:[s*lp(.55,.75,R),-.35,-1]}});
      const put=(s,q,w,pole)=>{if(w<=0)return;const h=hands[s>0?0:1];h.q=mx(h.q,q,w);if(pole)h.pole=mx(h.pole,pole,w)},putW=(s,p,w,pole)=>put(s,loc(c,p,S),w,pole);
      if(m.st.g&&P.s0>0)putW(-1,[c.pel[0]+(sin(y)*.62+cos(y)*-.06)*S,.055*S,c.pel[2]+(cos(y)*.62-sin(y)*-.06)*S],P.s0,[-.6,-.1,-.8]);
      if(P.blk>0){const o=m.opp&&m.opp[i]?M[m.opp[i]]:null,pm=k=>sin(t*(4.6+m.turn*1.6)+k*2.1+m.n)*.028;for(const s of[1,-1]){put(s,[s*.17,.20+pm(s),.34],P.blk,[s*.9,-.8,-.3]);if(o){const dx=m.x[i]-o.x[i],dz=m.z[i]-o.z[i],d=hypot(dx,dz)||1,w=P.blk*(1-ss(1.35,1.9,d/S0));putW(s,[o.x[i]+dx/d*.20*S+cos(y)*s*.17*S,(1.10+(r==='dl'?.05:0)+pm(s))*S,o.z[i]+dz/d*.20*S-sin(y)*s*.17*S],w,[s*.9,-.8,-.3])}}}
      if(!m.off&&r!=='dl'&&t<THR+.3){const w=(1-P.s0)*(1-R)*(1-ss(THR,THR+.3,t))*.8;for(const s of[1,-1])put(s,[s*.215,.06,.28],w)}
      let look=null,lw=0;
      if(r==='qb'){const e=t-THR,w=ss(SN+.06,SN+.30,t),a=-HAND;/* a: the side he throws from */
        const hold=[a*.02,.235,.265],sq=1-ss(-.40,-.30,e);if(sq>0)for(const s of[1,-1])put(s,[hold[0]+s*.055,hold[1]+(P.s0>.5?-.1:0)*0,hold[2]],w*sq,[s*.9,-.9,-.3]);
        if(e>-.42&&e<.9){const k=1-ss(.45,.85,e),kw=ss(-.42,-.32,e)*k;put(a,curve([[-.42,[a*.075,.235,.265]],[-.28,[a*.33,.40,.06]],[-.16,[a*.43,.56,-.10]],[-.07,[a*.36,.70,.02]],[0,[a*.20,.76,.30]],[.08,[a*.04,.50,.50]],[.20,[-a*.12,.10,.40]],[.42,[-a*.10,-.05,.26]]],e),kw,curve([[-.3,[a*1,-.2,-.5]],[-.1,[a*1,.1,-.2]],[.05,[a*1,.2,.1]],[.3,[a*.8,-.4,-.6]]],e));
          put(-a,curve([[-.42,[-a*.04,.235,.265]],[-.24,[-a*.20,.36,.44]],[-.10,[-a*.26,.30,.34]],[.04,[-a*.20,.12,.16]],[.3,[-a*.22,.02,.12]]],e),kw,[-a*.9,-.8,-.4])}
        look=[X(b0[0]),1.9,Z(b0[1])];lw=.85*ss(SN+.3,SN+.6,t)}
      if(id===CAR){if(t<ARR){const w=ss(ARR-.44,ARR-.07,t),wd=lp(.13,.072,ss(ARR-.10,ARR,t));for(const s of[1,-1])putW(s,ad(CP,rot(c.Qc,[s*wd*S,-.02*S,-.03*S])),w,[s*.9,-.8,-.4]);if(m.ballp){look=m.ballp;lw=ss(ARR-1,ARR-.7,t)*.95}}
        else{const b=carry(t,c,S),bl=loc(c,b.p,S),w=b.w;put(1,mx([bl[0]+.072,bl[1]-.02,bl[2]-.03],[bl[0]+.004,bl[1]-.075,bl[2]+.125],w),1,mx([.9,-.8,-.4],[.75,-.45,-1],w));put(-1,[bl[0]-.072,bl[1]-.02,bl[2]-.03],1-ss(.35,.85,w),[-.9,-.8,-.4]);bp=b.p;bd=rot(c.Qc,mx([.15,.2,.9],TAX,w));if(t<ARR+.2){look=b.p;lw=1-ss(ARR+.02,ARR+.2,t)}}
        const e=t-TC;if(e>.1){/* the free hand goes down to break the fall, then pushes him back up */const o=fallOf(CAR,t),g=(a,f)=>[o.x+(cos(o.y)*a+sin(o.y)*f)*S,.055*S,o.z+(-sin(o.y)*a+cos(o.y)*f)*S],w=ss(.12,.34,e)*(1-ss(1.95,2.25,e));putW(-1,g(-.34,curve([[.1,.70],[.5,.74],[1.3,.62],[1.8,.55]],e)),w,[-1,.1,-.4])}}
      if(id===BY){look=ad(chest[CAR].c,[0,.25,0]);lw=.8*(1-ss(TC-.1,TC+.15,t));const q=chest[CAR],w=ss(TC-.30,TC-.02,t)*(1-ss(TC+.86,TC+1.06,t));for(const s of[1,-1]){const fr=s===SD?1:-1,p=ad(q.pel,rot(q.Qp,[-SD*.13*S,.06*S,fr*.185*S]));p[1]=max(p[1],.07*S);putW(s,p,w,[s*.8,-.3,-.4])}
        const e=t-TC;if(e>.8){const o=fallOf(BY,t),w2=ss(.92,1.10,e)*(1-ss(1.35,1.62,e));for(const s of[1,-1]){const a=s*.26,f=.50;putW(s,[o.x+(cos(o.y)*a+sin(o.y)*f)*S,max(.055,s===SD?.055:.055)*S,o.z+(-sin(o.y)*a+cos(o.y)*f)*S],w2,[s,.1,-.4])}}}
      {const T_=ln(id)||stay[id]?.075:id===CAR?(t>TC-.05?.05:0):id===BY?.035:r==='qb'?0:.04;if(T_){m.hs=m.hs||hands.map(h=>h.q.slice());const k=1-exp(-1/HZ/T_);hands.forEach((h,j)=>{m.hs[j]=mx(m.hs[j],h.q,k);h.q=m.hs[j].slice()})}}
      if(!look&&t>SN-1){look=t<ARR?[ballXZ(t)[0],1.9,ballXZ(t)[1]]:ad(chest[CAR]?chest[CAR].c:[0,1.6,0],[0,.3,0]);lw=(m.off&&t<THR?.0:.7)*(r==='ol'&&t<THR+.7?0:1)}
      // --- joints
      const o=out[id],p3=i*NB*3,p4=i*NB*4,w=(b,p,q)=>{o.P.set(p,p3+b*3);o.Q.set(q,p4+b*4)};w(0,c.pel,c.Qp);w(1,c.c,c.Qc);
      {const hp=ad(c.c,rot(c.Qc,[0,D.neck*S,0])),prone=ss(.9,1.35,K?lp(0,K.cc,fw):0);let f=rot(c.Qc,[0,0,1]),fl=nz([f[0],0,f[2]]);if(prone>0)fl=nz(mx(fl,rot(c.Qc,[0,.75,.65]),prone));if(look&&lw>0){const g=nz(sub(look,hp));fl=nz(mx(fl,[g[0],cl(g[1],-.5,.45),g[2]],lw*(1-prone)))}
        const up=mx([0,1,0],rot(c.Qc,[0,.6,-.8]),prone),z=fl,q=face3(ad(up,z,-dot(up,z)).map(v=>-v),z);let l=mul(cj(c.Qc),q);if(l[3]<0)l=l.map(v=>-v);const a=2*Math.acos(min(1,l[3])),mxa=1.15;if(a>mxa)l=nl([0,0,0,1],l,mxa/a);m.hl=m.hl?nl(m.hl,l,1-exp(-1/HZ/.07)):l;w(2,hp,mul(c.Qc,m.hl))}
      for(const j of[0,1]){const s=j?-1:1,f=F[j],hj=ad(c.pel,rot(c.Qp,[s*D.hx*(1+(m.fat-1||0)*0)*S,0,0])),kn=K?ss(.7,1.2,K.pp)*fw:0,fd=rot(ry(yw+s*.10),[0,0,1]),pole0=nz(ad(mx(fd,rot(c.Qp,[s*.12,0,1]),kn),[0,.15*(1-kn),0]));let pole=pole0,[k,a]=two(hj,f.p,D.th*S,D.sh*S,pole);if(k[1]<.085*S){/* a knee rests on the grass, never under it */const sd=rot(ry(yw),[s*.5,1,0]);let lo=0,hi=3;for(let n=0;n<9;n++){const u=(lo+hi)/2;pole=nz(ad(pole0,sd,u));[k,a]=two(hj,f.p,D.th*S,D.sh*S,pole);if(k[1]<.085*S)lo=u;else hi=u}}const b=j?6:3;w(b,hj,face3(sub(k,hj),pole));w(b+1,k,face3(sub(a,k),pole));w(b+2,a,mul(ry(f.yaw),rx(f.pit)))}
      for(const j of[0,1]){const s=j?-1:1,h=hands[j],sh=ad(c.c,rot(c.Qc,[s*D.sx*S,D.sy*S,0])),tg=wor(c,h.q,S),pole=rot(c.Qc,nz(h.pole));if(tg[1]<.05*S)tg[1]=.05*S;const[e,a]=two(sh,tg,D.ua*S,D.fa*S,pole),b=j?12:9,fr=nz(pole.map(v=>-v));w(b,sh,face3(sub(e,sh),fr));const Qf=face3(sub(a,e),fr);w(b+1,e,Qf);w(b+2,a,Qf);h.w=a}
      if(r==='qb'){m.hw=hands.map(h=>h.w);const e=t-THR,a=HAND>0?1:0;if(t>=SN+.30&&t<THR){const two_=mx(m.hw[0],m.hw[1],.5),w=ss(-.42,-.30,e),one=ad(m.hw[a],rot(c.Qc,[0,.05*S,.045*S]));bp=mx(two_,one,w);const f=rot(c.Qc,[0,.25,1]);bd=nz(mx(rot(c.Qc,[.9*-HAND,.25,.2]),mx(f,[sin(AIM),.25,cos(AIM)],ss(-.12,0,e)),w));rel=bp}}
    }
    // ball in flight, and the snap
    if(t<=SN){bp=[X(26.65),.13*S0,Z(play.los)+.05];bd=[0,0,1]}
    else if(t<SN+.30){const u=(t-SN)/.30,h=mx(M.QB.hw[0],M.QB.hw[1],.5),y0=.13*S0;bp=[lp(X(26.65),h[0],u),lp(y0,h[1],u)+.55*u*(1-u),lp(Z(play.los),h[2],u)];bs=t*26}
    else if(t>=THR&&t<ARR){const ft=ARR-THR,u=(t-THR)/ft,h=10.7*ft*ft/8*S0;bp=[lp(rel[0],CP[0],u),lp(rel[1],CP[1],u)+4*h*u*(1-u),lp(rel[2],CP[2],u)];bd=[CP[0]-rel[0],CP[1]-rel[1]+4*h*(1-2*u),CP[2]-rel[2]];bs=t*40}
    M[CAR].ballp=bp;ball.p.set(bp,i*3);ball.q.set(bq(bd,bs),i*4)}
  // the ball must not turn round in one frame when it changes hands
  for(let k=0;k<3;k++)for(let i=1;i<nE-1;i++){const t=tk(i);if(t>THR-.05&&t<ARR-.03||t<SN+.3)continue;const a=[...ball.q.subarray(i*4-4,i*4)],b=[...ball.q.subarray(i*4+4,i*4+8)];ball.q.set(nl([...ball.q.subarray(i*4,i*4+4)],nl(a,b,.5),.6),i*4)}
  return{T0,nE,men:out,M,ball,SN,THR,ARR,TC,END,CAR,BY,CP,TEND:tk(nE-1),steps:M,down:TC+.54,spot:E1,SWING,O,HAND,GUN,GO,need}}

// read a moment back: smooth at any speed
export function read(b,i,f,o){const n=NB;for(let j=0;j<n*3;j++)o.p[j]=lp(b.P[i*n*3+j],b.P[(i+1)*n*3+j],f);qread(b.Q,i*n*4,(i+1)*n*4,n,f,o.q)}
export function qread(Q,a,b,n,f,o){for(let j=0;j<n*4;j+=4){let d=0;for(let k=0;k<4;k++)d+=Q[a+j+k]*Q[b+j+k];const s=d<0?-f:f;let l=0;for(let k=0;k<4;k++){const v=Q[a+j+k]*(1-f)+Q[b+j+k]*s;o[j+k]=v;l+=v*v}l=1/sqrt(l);for(let k=0;k<4;k++)o[j+k]*=l}}
