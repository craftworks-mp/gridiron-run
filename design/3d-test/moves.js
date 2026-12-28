// The movement: picks real recorded motion for each man from where he is going, keeps his planted feet planted, and adds the football parts
// (ball in the arm, hands to the ball, blocks, stances, the tackle). Body space is yards on a 6'2" man, +z is the way he faces, +x his left.
export const NB=20,B={hip:0,lu:1,ll:2,lf:3,lt:4,ru:5,rl:6,rf:7,rt:8,belly:9,ribs:10,chest:11,neck:12,head:13,la:14,le:15,lh:16,ra:17,re:18,rh:19};
const cl=(v,a,b)=>v<a?a:v>b?b:v,{sin,cos,sqrt,atan2,hypot,exp,PI}=Math;
const bytes=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
export const dec={i16:s=>new Int16Array(bytes(s)),i8:s=>new Int8Array(bytes(s)),u8:s=>new Uint8Array(bytes(s)),u16:s=>new Uint16Array(bytes(s))};

// ---- small quaternion kit: arrays [x,y,z,w] with offsets, no garbage in the frame loop --------------------------------------------
export const qm=(o,oi,a,ai,b,bi)=>{const ax=a[ai],ay=a[ai+1],az=a[ai+2],aw=a[ai+3],bx=b[bi],by=b[bi+1],bz=b[bi+2],bw=b[bi+3];o[oi]=aw*bx+ax*bw+ay*bz-az*by;o[oi+1]=aw*by-ax*bz+ay*bw+az*bx;o[oi+2]=aw*bz+ax*by-ay*bx+az*bw;o[oi+3]=aw*bw-ax*bx-ay*by-az*bz};
export const qcm=(o,oi,a,ai,b,bi)=>{const ax=-a[ai],ay=-a[ai+1],az=-a[ai+2],aw=a[ai+3],bx=b[bi],by=b[bi+1],bz=b[bi+2],bw=b[bi+3];o[oi]=aw*bx+ax*bw+ay*bz-az*by;o[oi+1]=aw*by-ax*bz+ay*bw+az*bx;o[oi+2]=aw*bz+ax*by-ay*bx+az*bw;o[oi+3]=aw*bw-ax*bx-ay*by-az*bz}; // conj(a)*b
export const qv=(o,oi,q,qi,x,y,z)=>{const a=q[qi],b=q[qi+1],c=q[qi+2],w=q[qi+3],tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);o[oi]=x+w*tx+b*tz-c*ty;o[oi+1]=y+w*ty+c*tx-a*tz;o[oi+2]=z+w*tz+a*ty-b*tx};
const qn=(q,i)=>{const l=1/(hypot(q[i],q[i+1],q[i+2],q[i+3])||1);q[i]*=l;q[i+1]*=l;q[i+2]*=l;q[i+3]*=l};
export const qa=(x,y,z,a)=>{const s=sin(a/2),l=hypot(x,y,z)||1;return[x/l*s,y/l*s,z/l*s,cos(a/2)]};
const qe=(rx,ry,rz)=>{const a=qa(0,1,0,ry),b=qa(1,0,0,rx),c=qa(0,0,1,rz),o=[0,0,0,1],p=[0,0,0,1];qm(o,0,a,0,b,0);qm(p,0,o,0,c,0);return p}; // yaw, then pitch, then roll
const qbt=(ax,ay,az,bx,by,bz)=>{const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,w=1+ax*bx+ay*by+az*bz;if(w<1e-5)return[1,0,0,0];const l=1/hypot(x,y,z,w);return[x*l,y*l,z*l,w*l]}; // turns unit a onto unit b
const slerpTo=(o,oi,b,bi,t)=>{let d=o[oi]*b[bi]+o[oi+1]*b[bi+1]+o[oi+2]*b[bi+2]+o[oi+3]*b[bi+3],s=d<0?-t:t;for(let k=0;k<4;k++)o[oi+k]=o[oi+k]*(1-t)+b[bi+k]*s;qn(o,oi)};

// a smooth curve through keys [time, ...values]: it keeps its speed through every key, so nothing stops along the way
export const curve=(K,t)=>{const n=K.length;if(t<=K[0][0])return K[0].slice(1);if(t>=K[n-1][0])return K[n-1].slice(1);let i=0;while(t>K[i+1][0])i++;const a=K[i],b=K[i+1],p=K[Math.max(0,i-1)],q=K[Math.min(n-1,i+2)],h=b[0]-a[0],u=(t-a[0])/h,u2=u*u,u3=u2*u;
  return a.slice(1).map((v,j)=>{j++;const m0=i?(b[j]-p[j])/(b[0]-p[0])*h:b[j]-a[j],m1=i<n-2?(q[j]-a[j])/(q[0]-a[0])*h:b[j]-a[j];return(2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[j]+(u3-u2)*m1})};
// The pass, in seconds from the release (a right-hander; a left-hander is the mirror). It runs from the ground up the way a real one does:
// weight back, step at the target, hips open, then the shoulders, then the elbow, and the hand last, whipping over the top and across.
const D2=PI/180,THROW={
  // hips turn, shoulders turn (degrees right of the target), lean toward the target, lean away from the arm, hip height, body moves forward
  body:[[-.75,-58,-60,2,0,.97,0],[-.55,-72,-80,-3,0,.96,-.03],[-.38,-80,-96,-8,0,.94,-.06],[-.24,-62,-98,-7,3,.91,.03],[-.14,-30,-80,0,9,.90,.12],[-.06,-8,-38,8,14,.92,.18],[0,4,2,15,16,.93,.22],[.07,12,28,23,13,.93,.26],[.17,16,46,31,8,.92,.30],[.34,12,40,27,3,.94,.33],[.58,4,16,13,0,.98,.33],[.95,0,0,7,0,1,.33]],
  // hinged a little over his toes while he loads (degrees: hips, chest), gone as the hips open: bolt upright over bent knees reads as a swayed back
  hinge:[[-.75,7,12],[-.55,9,14],[-.38,10,16],[-.24,9,15],[-.14,6,10],[-.06,2,4],[0,0,0],[.95,0,0]],
  // throwing arm: where the upper arm points, then the forearm (his left, up, ahead of his chest), and the wrist
  arm:[[-.75,-.35,-.86,.36,.84,.16,.60,.1],[-.55,-.55,-.76,.30,.62,.55,.62,.1],[-.42,-.85,-.38,-.12,.10,.92,.36,-.2],[-.30,-.95,.02,-.32,-.22,.96,-.06,-.4],[-.20,-.96,.12,-.24,-.18,.72,-.62,-.6],[-.12,-.93,.20,.12,-.10,.34,-.93,-.7],[-.06,-.82,.30,.44,-.05,.42,-.90,-.6],[-.025,-.74,.36,.55,.0,.88,-.40,-.35],[0,-.66,.40,.63,.04,.95,.28,0],[.035,-.56,.36,.74,.14,.62,.77,.5],[.09,-.38,.08,.92,.34,-.10,.93,.8],[.18,-.06,-.42,.90,.66,-.60,.46,.7],[.32,.16,-.72,.67,.86,-.48,.16,.4],[.58,-.10,-.92,.36,.62,-.30,.70,.2],[.95,-.28,-.95,.10,.05,-.72,.68,.1]],
  // the other arm: holds the ball, points at the target, then pulls in tight to turn him
  off:[[-.75,.35,-.86,.36,-.84,.16,.60],[-.55,.55,-.72,.40,-.62,.45,.66],[-.38,.94,-.16,.30,.40,.10,.90],[-.24,.98,-.04,.18,.72,-.02,.68],[-.12,.92,-.34,.14,.20,-.10,.96],[-.02,.66,-.74,-.08,-.40,.22,.88],[.12,.52,-.82,-.24,-.62,.34,.70],[.34,.46,-.86,-.16,-.58,.18,.78],[.95,.28,-.95,.10,-.05,-.72,.68]]};
const m2q=(x,y,z)=>{const m=[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]],tr=m[0]+m[4]+m[8];if(tr>0){const s=.5/sqrt(tr+1);return[(m[7]-m[5])*s,(m[2]-m[6])*s,(m[3]-m[1])*s,.25/s]}if(m[0]>m[4]&&m[0]>m[8]){const s=2*sqrt(1+m[0]-m[4]-m[8]);return[.25*s,(m[1]+m[3])/s,(m[2]+m[6])/s,(m[7]-m[5])/s]}if(m[4]>m[8]){const s=2*sqrt(1+m[4]-m[0]-m[8]);return[(m[1]+m[3])/s,.25*s,(m[5]+m[7])/s,(m[2]-m[6])/s]}const s=2*sqrt(1+m[8]-m[0]-m[4]);return[(m[2]+m[6])/s,(m[5]+m[7])/s,.25*s,(m[3]-m[1])/s]};
const nz=v=>{const l=hypot(...v)||1;return v.map(x=>x/l)},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mq=(a,b)=>{const o=[0,0,0,1];qm(o,0,a,0,b,0);return o},cq=(a,b)=>{const o=[0,0,0,1];qcm(o,0,a,0,b,0);return o},sl=(a,b,t)=>{const o=a.slice();slerpTo(o,0,b,0,t);return o};
// an arm bone from where it points and the hinge it bends on (the palm follows the hinge)
const armQ=(d,hinge,sd)=>{const x=nz(d).map(v=>v*sd);let p=cr(hinge,nz(d));const k=p[0]*x[0]+p[1]*x[1]+p[2]*x[2];p=nz(p.map((v,i)=>v-k*x[i]));const y=p.map(v=>-v);return m2q(x,y,cr(x,y))};

export class Library{
  constructor(d){this.fps=d.fps;this.n=d.n;this.nf=d.nf;this.clips=d.clips;this.par=d.bones.map(b=>b[1]);this.off=new Float32Array(d.bones.flatMap(b=>b.slice(2)));
    const q=dec.i16(d.q);this.q=new Float32Array(q.length);for(let i=0;i<q.length;i++)this.q[i]=q[i]/32767;
    this.hy=Float32Array.from(dec.i16(d.hy),v=>v/8192);this.ct=dec.u8(d.ct);this.f=Float32Array.from(dec.i16(d.f),v=>v/4096);this.v=Float32Array.from(dec.i16(d.v),v=>v/1024);
    this.cyc=d.cyc.map(c=>({...c,q:Float32Array.from(dec.i16(c.q),v=>v/32767)}));this.clip=new Int16Array(d.n);this.end=new Int32Array(d.n);this.tag=[];d.clips.forEach(([n,t,s,l],i)=>{for(let k=s;k<s+l;k++){this.clip[k]=i;this.end[k]=s+l-1}});
    // frames he may jump to: every other one, not the last few of a clip, never the throw or the men on the ground
    const c=[];d.clips.forEach(([n,t,s,l],i)=>{if(t==='throw'||t==='down')return;for(let k=s;k<s+l-4;k+=2)if(!(this.ct[k]&12))c.push(k)});this.cand=Int32Array.from(c);
    this.drib=Uint8Array.from(d.clips,x=>x[1]==='drib'?1:0);this.def=Uint8Array.from(d.clips,x=>x[1]==='def'?1:0)}
  // one stride at any point (0 = left foot lands) and any speed: the jog and the sprint are in step with each other, so they mix cleanly
  stride(o,ph,w){const n=this.cyc[0].n,x=((ph%1)+1)%1*n,i=Math.floor(x)%n,j=(i+1)%n,u=x-Math.floor(x),[a,b]=this.cyc,A=i*NB*4,C=j*NB*4;for(let k=0;k<NB*4;k+=4){let d=0,e=0,g=0;for(let m=0;m<4;m++){d+=a.q[A+k+m]*a.q[C+k+m];e+=a.q[A+k+m]*b.q[A+k+m];g+=b.q[A+k+m]*b.q[C+k+m]}d=d<0?-1:1;e=e<0?-1:1;g=g<0?-1:1;for(let m=0;m<4;m++)o[k+m]=(a.q[A+k+m]*(1-u)+a.q[C+k+m]*u*d)*(1-w)+(b.q[A+k+m]*(1-u)+b.q[C+k+m]*u*g)*w*e;qn(o,k)}
    return[(a.hy[i]*(1-u)+a.hy[j]*u)*(1-w)+(b.hy[i]*(1-u)+b.hy[j]*u)*w,w>.5?b.ct[i]:a.ct[i],(a.v*a.T*(1-w)+b.v*b.T*w)/2]}
  find(tag){return this.clips.filter(c=>c[1]===tag)}
  // q: 26 numbers in the same order as the stored features. want: hip height he should be near. arms: dribbling arms are fine (he has the ball)
  search(q,cur,want,arms,low,tall){const{f,nf,cand,hy,clip,drib,def}=this;let best=1e9,bi=cur;const vx=q[12],vz=q[13],slow=1.2+3*exp(-(vx*vx+vz*vz)*40);// a slow man must get a slow recording: no running in place
    const cost=(i,lim)=>{const o=i*nf;let c=0,e;for(let k=12;k<nf;k++){e=f[o+k]-q[k];c+=e*e}e=f[o+12]-vx;c+=e*e*slow;e=f[o+13]-vz;c+=e*e*slow;if(c>lim)return c;for(let k=0;k<12;k++){e=f[o+k]-q[k];c+=e*e*.55}e=hy[i]-want;c+=e*e*(low?14:tall?60:8);if(drib[clip[i]]&&!arms)c+=.12;if(low&&!def[clip[i]])c+=.05;return c};
    if(cur>=0&&cur<this.end[cur]-3){best=cost(cur,1e9)*.82-.012}
    for(let j=0;j<cand.length;j++){const i=cand[j],c=cost(i,best);if(c<best){best=c;bi=i}}return bi}
}

// how high the middle of each joint is when that part lies on the grass
const GR=[.145,.13,.075,0,0,.13,.075,0,0,.14,.15,.17,.13,.13,.13,.06,.045,.13,.06,.045];
const MIR=[0,5,6,7,8,1,2,3,4,9,10,11,12,13,17,18,19,14,15,16];// left and right swapped
// ---- one man ----------------------------------------------------------------------------------------------------------------------
const T4=new Float32Array(4),T3=new Float32Array(3),QF=new Float32Array(26);
export class Man{
  constructor(lib,o){this.L=lib;Object.assign(this,o);/* id, side, S (size), path(t)->[x,z], yaw(t), role */
    this.lq=new Float32Array(NB*4);this.wq=new Float32Array(NB*4);this.wp=new Float32Array(NB*3);this.pq=new Float32Array(NB*4);this.oq=new Float32Array(NB*4);
    this.off=new Float32Array(lib.off);this.reset()}
  reset(){this.f=-1;this.next=0;this.oh=0;this.lock=[null,null];this.foff=[[0,0,0],[0,0,0]];this.first=true;this.own=null;this.ap=null;this.ao=0;this.lw=this.la=0;this.lookAt=null;this.mir=0;this.lift=0;this.tkOn=false;this.spw=0;this.sa=this.sx=null;this.sxw=0;this.hp=[null,null];this.ht=[-9,-9];this.mate=null;this.pfw=null;this.ffOn=0;this.mode='';this.ft=null;this.swap=false;for(let i=0;i<NB;i++)this.oq.set([0,0,0,1],i*4)}
  // where he is and how he moves, in his own size
  kin(t){if(this.own){const o=this.own;return{x:o.x,z:o.z,vx:0,vz:0,yaw:o.yaw}}const p=this.path(t),a=this.path(t-.05),b=this.path(t+.05);return{x:p[0],z:p[1],vx:(b[0]-a[0])/.1/this.S,vz:(b[1]-a[1])/.1/this.S,yaw:this.yaw(t)}}
  query(t,k){const L=this.L,q=QF,nf=L.nf,c=cos(k.yaw),s=sin(k.yaw),lx=(x,z)=>x*c-z*s,lz=(x,z)=>x*s+z*c;if(this.ffOn){this.ffOn=0;for(let i=0;i<12;i++)q[i]=this.ff[i]}else if(this.f>=0){const o=Math.round(this.f)*nf;for(let i=0;i<12;i++)q[i]=L.f[o+i]}else q.fill(0,0,12);
    q[12]=lx(k.vx,k.vz)*.16;q[13]=lz(k.vx,k.vz)*.16;const w=[1,.75,.45];[.2,.4,.7].forEach((d,i)=>{const p=this.path(t+d),X=(p[0]-k.x)/this.S,Z=(p[1]-k.z)/this.S,y=this.yaw(t+d)-k.yaw;q[14+i*2]=lx(X,Z)*w[i];q[15+i*2]=lz(X,Z)*w[i];q[20+i*2]=sin(y)*.45;q[21+i*2]=cos(y)*.45});return q}
  sample(f){const L=this.L,i=Math.floor(f),e=L.end[i],j=Math.min(i+1,e),u=f-i,a=i*NB*4,b=j*NB*4,o=this.lq;for(let k=0;k<NB*4;k+=4){for(let m=0;m<4;m++)o[k+m]=L.q[a+k+m]*(1-u)+L.q[b+k+m]*u;qn(o,k)}if(this.mir){const c=o.slice();for(let j=0;j<NB;j++){const s=MIR[j]*4,k=j*4;o[k]=c[s];o[k+1]=-c[s+1];o[k+2]=-c[s+2];o[k+3]=c[s+3]}}return L.hy[i]*(1-u)+L.hy[j]*u}
  // switch to another moment of motion: remember the difference and let it fade, so nothing pops
  jump(nf){const old=this.pq,h0=this.ph;const h=this.sample(nf);for(let k=0;k<NB*4;k+=4){qcm(T4,0,this.lq,k,old,k);if(T4[3]<0)for(let m=0;m<4;m++)T4[m]*=-1;this.oq.set(T4,k)}this.oh=h0-h;this.f=nf}
  step(t,dt,G){const L=this.L,k=this.kin(t),sp=hypot(k.vx,k.vz);this.k=k;this.sp=sp;const c=this.cue=this.cues(t,G);
    if(c.line){let o;if(c.line.th){if(!this.ft)this.set(c.line,t,0,k);c.foot=this.passFeet(c.line.th,k);o={...c.line}}else{this.pf=null;o=this.set(c.line,t,dt,k)}const sub=!!c.line.th;if((this.mode!=='line'||sub!==this.sub)&&!this.first)this.carry(o);this.sub=sub;this.mode='line';this.hold(k,o,c,t,dt);return}
    if(this.mode==='line')this.swap=true;
    // running at speed, the way he faces: his own stride instead of recordings. Step rate and step length both grow with his speed
    const wsp=sp*this.S,fdir=sp>.3?(k.vx*sin(k.yaw)+k.vz*cos(k.yaw))/sp:0,inRun=this.mode==='run';
    if(c.clip==null&&!c.fall&&!c.tall&&!c.st&&wsp>(inRun?3.0:3.7)&&fdir>(inRun?.72:.86)){this.rs=inRun?this.rs+(wsp-this.rs)*Math.min(1,dt*6):wsp;const w=(x=>x*x*(3-2*x))(cl((this.rs-3.6)/4,0,1)),rate=2.6+.24*this.rs;
      if(!inRun){let bd=1e9;const o=new Float32Array(NB*4);for(let i=0;i<48;i++){L.stride(o,i/48,w);let e=0;for(const b of[1,2,5,6])for(let m=0,s=0;m<4;m++){s+=o[b*4+m]*this.pq[b*4+m];if(m===3)e+=1-s*s}if(e<bd){bd=e;this.ph_=i/48}}}else this.ph_+=dt*rate/2;
      const[h1,ct,len]=L.stride(this.lq,this.ph_,w);let h=h1;this.cf=ct;this.sr=cl(sp/rate/len,.55,1.3);if(!inRun&&!this.first){for(let i=0;i<NB*4;i+=4){qcm(T4,0,this.lq,i,this.pq,i);if(T4[3]<0)for(let m=0;m<4;m++)T4[m]*=-1;this.oq.set(T4,i)}this.oh=this.ph-h}
      if(!inRun&&!this.first&&!this.swap)this.keepFeet();this.mode='run';const d=exp(-dt*10);for(let i=0;i<NB*4;i+=4){const o=this.oq;for(let m=0;m<3;m++)o[i+m]*=d;o[i+3]=sqrt(Math.max(0,1-o[i]*o[i]-o[i+1]*o[i+1]-o[i+2]*o[i+2]));qm(T4,0,this.lq,i,o,i);this.lq.set(T4,i)}this.oh*=d;h+=this.oh;this.pq.set(this.lq);this.ph=h;
      this.fk(k,h,c,t,dt);this.first=false;const f=this.ff||(this.ff=new Float32Array(12)),cy=cos(k.yaw),sy=sin(k.yaw);[B.lf,B.rf].forEach((b,i)=>{const p=b*3,g=this.wp,x=((g[p]+g[p+3])/2-g[0])/this.S,y=(g[p+1]+g[p+4])/2/this.S,z=((g[p+2]+g[p+5])/2-g[2])/this.S,lx=x*cy-z*sy,lz=x*sy+z*cy,o=i*6;f[o+3]=(lx-f[o])/dt*.1;f[o+4]=(y-f[o+1])/dt*.1;f[o+5]=(lz-f[o+2])/dt*.1;f[o]=lx;f[o+1]=y;f[o+2]=lz});return}
    if(inRun){this.ffOn=1;this.f=-1;this.keepFeet()}
    // a recording goes straight on to his joints: every angle as it was recorded
    if(c.raw){this.mode='clip';this.lq.set(c.raw.lq);this.rawct=c.raw.ct;this.pq.set(this.lq);this.ph=c.raw.hy;this.fk(k,c.raw.hy,c,t,dt);this.first=false;return}this.rawct=null;
    if(c.clip!=null){const f=c.clip;if(this.mode!=='clip'&&!this.first)this.jump(f);else this.f=f;this.mode='clip'}
    else{const was=this.mode;this.mode='move';const must=this.first||was==='clip'||was==='line'||was==='run'||this.f<0||this.f>=L.end[Math.floor(this.f)]-1.5;if(must||t>=this.next&&Man.left>0){Man.left--;this.next=t+.1+.05*((this.n*7%5)/5);const b=L.search(this.query(t,k),this.first||was==='line'||was==='run'?-1:Math.round(this.f),c.hip||.985,c.arms,c.low,c.tall);
        if(this.first)this.f=b;else if(was==='line'||was==='run'||Math.abs(b-this.f)>2.5)this.jump(b)}
      const fi=Math.floor(this.f),vx=L.v[fi*3],vz=L.v[fi*3+1],cv=hypot(vx,vz),r=cv>1.1&&sp>.5?cl(sp/cv,.72,1.32):sp<.35&&cv<.6?.7:1;this.f=Math.min(this.f+dt*L.fps*r,L.end[fi]-.01)}
    let h=this.sample(this.f);
    // fade out what the last switch left behind
    const d=c.keep!=null?c.keep:exp(-dt*(this.mode==='clip'?9:13));for(let i=0;i<NB*4;i+=4){const o=this.oq;for(let m=0;m<3;m++)o[i+m]*=d;o[i+3]=sqrt(Math.max(0,1-o[i]*o[i]-o[i+1]*o[i+1]-o[i+2]*o[i+2]));qm(T4,0,this.lq,i,o,i);this.lq.set(T4,i)}this.oh*=d;h+=this.oh;
    if(c.st>0)h=this.pose(c.pose,c.st,h);
    this.pq.set(this.lq);this.ph=h;
    this.fk(k,h,c,t,dt);this.first=false}
  // his feet carry on from where they are when he changes gait
  keepFeet(){const w=this.wp;this.pfw=[w[B.lf*3],w[B.lf*3+2],w[B.rf*3],w[B.rf*3+2]]}
  // ---- standing his ground: stances, pass sets, waiting. The pose is built from numbers and he moves his feet himself: a foot steps when his body
  // has left it behind, and a man in a fight keeps chopping, each on his own rhythm --------------------------------------------------------
  rnd(){this.sd=((this.sd||(this.n+3)*7919)*16807)%2147483647;return this.sd/2147483647}
  set(P,t,dt,k){const S=this.S,c=cos(k.yaw),s=sin(k.yaw),home=(i,ld)=>{const f=i?P.rf:P.lf,lx=f[0]*(i?-1:1)*S,lz=(f[1]-(P.back||0)*.3)*S;return[k.x+lx*c+lz*s+k.vx*S*ld,k.z-lx*s+lz*c+k.vz*S*ld]};
    if(!this.ft){const w=this.wp;this.ft=[0,1].map(i=>{const h=home(i,0),f=(i?B.rf:B.lf)*3,on=!this.first;return{x:on?w[f]:h[0],z:on?w[f+2]:h[1],u:1,y:on?Math.max(0,w[f+1]-.095*S):0}});this.chop=t+.25+this.rnd()*.6}
    const f=this.ft,d=f.map((q,i)=>{const h=home(i,.06);return hypot(h[0]-q.x,h[1]-q.z)});
    if(f[0].u>=1&&f[1].u>=1){const i=d[0]>d[1]?0:1,fight=t>this.chop;if(d[i]>.15*S||fight){const j=fight&&d[i]<.1*S?(this.lf_=1-(this.lf_||0)):i;const q=f[j];q.u=0;q.a=q.x;q.b=q.z;q.d=P.chop?.17:.24;q.jx=(this.rnd()-.5)*(P.chop?.10:.15)*S;q.jz=(this.rnd()-.5)*(P.chop?.12:.18)*S;this.chop=t+(P.chop?.30+this.rnd()*.34:.75+this.rnd()*1.1)}}
    f.forEach((q,i)=>{if(q.u<1){q.u=Math.min(1,q.u+dt/q.d);const h=home(i,.10),e=q.u*q.u*(3-2*q.u);q.x=q.a+(h[0]+q.jx-q.a)*e;q.z=q.b+(h[1]+q.jz-q.b)*e;q.y=sin(q.u*PI)*.075*S}else q.y*=exp(-dt*14)});
    const lo=i=>{const x=f[i].x-k.x,z=f[i].z-k.z;return[(x*c-z*s)/S*(i?-1:1),(x*s+z*c)/S+(P.back||0)]},ph=this.n*1.7,br=sin(t*2.1+ph)*.006,fi=P.chop?1:0;
    return{...P,lean:P.lean+sin(t*(1.3+fi*2.3)+ph)*(.012+.03*fi),hip:P.hip+br+(fi?sin(t*5.3+ph*2)*.012:0),lf:lo(0),rf:lo(1)}}
  // ---- the pass: T={e: seconds from release, A: the way to the target, hand: 1 right, -1 left} ----
  shape(o){const h=this.pose(o,1,o.hip);if(!o.th)return h;const{e,A,hand:H}=o.th,Bd=curve(THROW.body,e),Q=this.lq,k=this.k,d=[sin(A),cos(A)],tilt=a=>qa(d[1],0,-d[0],a),roll=a=>qa(-d[0],0,-d[1],a),Y=a=>qa(0,1,0,a);
    const hg_=curve(THROW.hinge,e),fa=A+H*Bd[0]*D2,toe=a=>qa(cos(fa),0,-sin(fa),a*D2),P=mq(toe(hg_[0]),mq(tilt(Bd[2]*.4*D2),Y(A+H*Bd[0]*D2))),C=mq(mq(mq(toe(hg_[1]),tilt(Bd[2]*D2)),roll(H*Bd[3]*D2)),Y(A+H*Bd[1]*D2)),W1=sl(P,C,.34),W2=sl(P,C,.68),Hd=mq(tilt(Bd[2]*.25*D2),Y(A)),N=sl(C,Hd,.5);
    const put=(b,q)=>Q.set(q,b*4);const ph=[Q[0],Q[1],Q[2],Q[3]],hipQ=cq(Y(k.yaw),P);put(0,hipQ);put(B.belly,cq(P,W1));put(B.ribs,cq(W1,W2));put(B.chest,cq(W2,C));put(B.neck,cq(C,N));put(B.head,cq(N,Hd));
    const arm=(b,sd,v,w)=>{const m=x=>[x[0]*H,x[1],x[2]],u=m(v.slice(0,3)),f=m(v.slice(3,6)),hg=[1,0,0],qu=armQ(u,hg,sd),qf=armQ(f,hg,sd);put(b,qu);put(b+1,cq(qu,qf));put(b+2,qa(0,0,1,-sd*(w||0)))},a=curve(THROW.arm,e),f=curve(THROW.off,e);
    arm(H>0?B.ra:B.la,H>0?-1:1,a,a[6]);arm(H>0?B.la:B.ra,H>0?1:-1,f,.2);return h}
  // his feet through the throw: back foot plants, front foot steps at the target, back foot comes through
  passFeet(T,k){const S=this.S,{e,A,hand:H}=T,d=[sin(A),cos(A)],lt=[cos(A)*H,-sin(A)*H],bk=H>0?1:0,fr=1-bk;if(!this.pf||this.pf.e>e){const b=this.ft[bk],g=this.ft[fr];this.pf={bx:b.x,bz:b.z,gx:g.x,gz:g.z}}const p=this.pf;p.e=e;
    const u=cl((e+.44)/.24,0,1),s=u*u*(3-2*u),w=cl((e-.05)/.36,0,1),v=w*w*(3-2*w),F=this.ft[fr],K=this.ft[bk],at=(x,z,a,b)=>[x+d[0]*a*S+lt[0]*b*S,z+d[1]*a*S+lt[1]*b*S],t1=at(p.bx,p.bz,.70,.05),t2=at(p.bx,p.bz,.46,-.17);
    F.u=K.u=1;F.x=p.gx+(t1[0]-p.gx)*s;F.z=p.gz+(t1[1]-p.gz)*s;F.y=sin(u*PI)*.10*S;K.x=p.bx+(t2[0]-p.bx)*v;K.z=p.bz+(t2[1]-p.bz)*v;K.y=sin(w*PI)*.07*S+cl((e+.18)/.2,0,1)*(1-w)*.07*S;
    const fy=[0,0],fp=[0,0];fy[fr]=A-H*(.9-.7*s);fy[bk]=A-H*(1.35-1.0*cl((e+.2)/.5,0,1));fp[bk]=.75*cl((e+.18)/.2,0,1)*(1-v);fp[fr]=-.25*sin(u*PI);return{fy,fp}}
  // keep the look of the last moment and let it fade into the new pose
  carry(o){if(this.tkOn)for(const b of[0,B.lu,B.ru,B.belly,B.ribs,B.chest,B.neck,B.head])for(let m=0;m<4;m++)this.pq[b*4+m]=this.tk[b*4+m]; // from the back he really showed, not the clip's
    const h=this.shape(o);for(let i=0;i<NB*4;i+=4){qcm(T4,0,this.lq,i,this.pq,i);if(T4[3]<0)for(let m=0;m<4;m++)T4[m]*=-1;this.oq.set(T4,i)}this.oh=this.ph-h}
  hold(k,o,c,t,dt){let h=this.shape(o);const d=exp(-dt*9);for(let i=0;i<NB*4;i+=4){const q=this.oq;for(let m=0;m<3;m++)q[i+m]*=d;q[i+3]=sqrt(Math.max(0,1-q[i]*q[i]-q[i+1]*q[i+1]-q[i+2]*q[i+2]));qm(T4,0,this.lq,i,q,i);this.lq.set(T4,i)}this.oh*=d;h+=this.oh;this.pq.set(this.lq);this.ph=h;c.back=o.back||0;this.fk(k,h,c,t,dt);this.first=false}
  // a hand-built pose (stances): hips, spine and both feet given, legs solved
  pose(P,w,h){const o=new Float32Array(NB*4);for(let i=0;i<NB;i++)o[i*4+3]=1;const hq=qe(P.lean*.62,0,0);o.set(hq,0);const sq=qe(P.lean*.16,0,0);[B.belly,B.ribs,B.chest].forEach(b=>o.set(sq,b*4));o.set(qe(-P.lean*.5,0,0),B.neck*4);o.set(qe(-P.lean*.42+(P.nod||0),0,0),B.head*4);
    const hip=[0,P.hip,0],leg=(u,sd,f)=>{const a=new Float32Array(3);qv(a,0,hq,0,this.L.off[u*3],this.L.off[u*3+1],this.L.off[u*3+2]);a[1]+=P.hip;const r=solve(a,[f[0]*sd,.095+(f[2]||0),f[1]],[sd*.25,0,1],.48,.47),rest=qa(0,0,1,-sd*20*PI/180);
      const up=limbQ(r.d1,r.pole,sd),lo=limbQ(r.d2,r.pole,sd),t=[0,0,0,1];qcm(o,u*4,hq,0,up,0);qcm(o,(u+1)*4,up,0,lo,0);const fq=qa(0,1,0,sd*.18);qcm(o,(u+2)*4,lo,0,fq,0)};
    leg(B.lu,1,P.lf);leg(B.ru,-1,P.rf);const arm=(b,sd,a)=>{o.set(qe(0,0,0),b*4);const q1=qa(0,0,1,-sd*a[1]),q2=qa(1,0,0,-a[0]),q=[0,0,0,1];qm(q,0,q2,0,q1,0);o.set(q,b*4);o.set(qa(0,1,0,-sd*a[2]),(b+1)*4)};arm(B.la,1,P.la);arm(B.ra,-1,P.ra);
    for(let i=0;i<NB*4;i+=4)slerpTo(this.lq,i,o,i,w);return h+(P.hip-h)*w}
  fk(k,h,c,t,dt){const S=this.S,wq=this.wq,wp=this.wp,lq=this.lq,off=this.off,par=this.L.par;
    // he leans into a turn: sideways pull over gravity
    const a=this.kin2(t),cy=cos(k.yaw),sy=sin(k.yaw),ax=cl((a[0]*cy-a[1]*sy)/10.7,-.5,.5),az=cl((a[0]*sy+a[1]*cy)/10.7,-.35,.35),w=c.clip!=null||c.line||c.st>.5?0:1;
    this.lx=(this.lx||0)+(ax*.46*w-(this.lx||0))*Math.min(1,dt*9);this.lz=(this.lz||0)+(az*.42*w-(this.lz||0))*Math.min(1,dt*9);
    let R=qe(this.lz+(c.lean||0),k.yaw,-this.lx),y0=0;R=(()=>{const y=qa(0,1,0,k.yaw),t_=qe(this.lz+(c.lean||0),0,-this.lx),o=[0,0,0,1];qm(o,0,y,0,t_,0);return o})();
    let hx=0,hyy=h,hz=0;qv(T3,0,R,0,0,h,0);hx=T3[0];hyy=T3[1];hz=T3[2];
    if(c.fall){const F=c.fall,q=qa(F.ax,0,F.az,F.a),o=[0,0,0,1];qm(o,0,q,0,R,0);R=o;qv(T3,0,q,0,hx,hyy,hz);hx=T3[0]*.8;hz=T3[2]*.8;hyy=Math.max(.17,T3[1]*(1-.12*F.u)+F.up)}
    if(c.air)hyy+=c.air; // off the ground
    if(c.back){hx-=sin(k.yaw)*c.back;hz-=cos(k.yaw)*c.back}
    // how upright he runs. Hips, chest and head each have their own tilt to hold: at speed the whole trunk tips forward as one piece, the chest a
    // touch more than the hips (never less: that is an arched back), eyes level. The stride still moves it; only the average is steered
    if((this.mode==='move'||this.mode==='run')&&!c.fall){const tip=q=>atan2(2*(q[1]*q[2]+q[3]*q[0]),1-2*(q[0]*q[0]+q[2]*q[2])),rx=a=>qa(1,0,0,a),L=b=>[lq[b*4],lq[b*4+1],lq[b*4+2],lq[b*4+3]],slow=1-cl((this.sp-1.8)/1.6,0,1);
      const drive=cl(az,0,.35)*.7,W=.20+.014*this.sp+drive-this.lz,lowW=Math.max(W,(c.crouch||.2)-this.lz),hipT=(W*.8)*(1-slow)+lowW*.7*slow,chT=(W*1.12)*(1-slow)+lowW*1.2*slow,hdT=(c.look?0:.09)-this.lz*.0;
      const chain=(q0,bs)=>{let q=q0;for(const b of bs)q=mq(q,L(b));return q},g=1-exp(-dt*5),P0=L(0),st=this.st3||(this.st3=[null,null,null]),ease=(n,v)=>st[n]=st[n]==null?v:st[n]+(v-st[n])*g;
      const dP=cl(ease(0,tip(P0)-hipT),-.5,.8),P1=mq(rx(-dP),P0);for(const u of[B.lu,B.ru])lq.set(cq(P1,mq(P0,L(u))),u*4);lq.set(P1,0);
      const C0=chain(P1,[B.belly,B.ribs,B.chest]),dC=cl(ease(1,tip(C0)-chT),-.6,.9);let pw=P1;for(const b of[B.belly,B.ribs,B.chest]){const w=mq(pw,L(b)),n=cq(pw,mq(rx(-dC/3),w));lq.set(n,b*4);pw=mq(pw,n)}
      // the head stays level with the ground whatever the back does
      const H0=chain(pw,[B.neck,B.head]),dH=cl(ease(2,tip(H0)-(.10-this.lz)),-.9,.9);for(const b of[B.neck,B.head]){const w=mq(pw,L(b)),n=cq(pw,mq(rx(-dH/2),w));lq.set(n,b*4);pw=mq(pw,n)}
    }else this.st3=null;
    // a straight back, held at a set tilt: C.spine=[hips, chest]. The belly and ribs share the bend evenly, so it can't sway in or arch
    const sw=c.spine&&(this.mode==='move'||this.mode==='run')?1:0;this.spw=this.first?sw:(this.spw||0)+(sw-(this.spw||0))*(1-exp(-dt*(sw?14:10)));if(c.spine)this.spt=c.spine;
    if(this.spw>.01&&!c.fall&&this.mode!=='line'){const tip=q=>atan2(2*(q[1]*q[2]+q[3]*q[0]),1-2*(q[0]*q[0]+q[2]*q[2])),rx=a=>qa(1,0,0,a),L=b=>[lq[b*4],lq[b*4+1],lq[b*4+2],lq[b*4+3]],P0=L(0),C0=mq(mq(mq(P0,L(B.belly)),L(B.ribs)),L(B.chest)),N0=mq(C0,L(B.neck)),H0=mq(N0,L(B.head)),v=this.spw,P1=mq(rx((this.spt[0]-tip(P0))*v),P0),C1=mq(rx((this.spt[1]-tip(C0))*v),C0),e1=sl(P1,C1,.34),e2=sl(P1,C1,.68),b1=sl(mq(P1,L(B.belly)),e1,v),b2=sl(mq(mq(P1,L(B.belly)),L(B.ribs)),e2,v);
      for(const u of[B.lu,B.ru])lq.set(cq(P1,mq(P0,L(u))),u*4);lq.set(P1,0);lq.set(cq(P1,b1),B.belly*4);lq.set(cq(b1,b2),B.ribs*4);lq.set(cq(b2,C1),B.chest*4);lq.set(cq(C1,N0),B.neck*4);lq.set(cq(N0,H0),B.head*4);if(v>.5)(this.tk||(this.tk=new Float32Array(NB*4))).set(lq);this.tkOn=v>.5}else this.tkOn=false;
    qm(wq,0,R,0,lq,0);wp[0]=k.x+hx*S;wp[1]=hyy*S;wp[2]=k.z+hz*S;
    if(c.grab)c.chest=this.stretch(c.grab,c.chest,dt);else if(this.sx&&this.sxw>.01){this.sxw*=exp(-dt*9);c.chest=[0,1,2].map(i=>((c.chest||[0,0,0])[i]||0)+this.sx[i]*this.sxw)}
    if(c.chest)for(const b of[B.belly,B.ribs,B.chest]){const q=qe(c.chest[0]/3,c.chest[1]/3,(c.chest[2]||0)/3);qm(T4,0,lq,b*4,q,0);lq.set(T4,b*4)}
    for(let j=1;j<NB;j++){const p=par[j];qm(wq,j*4,wq,p*4,lq,j*4);qv(T3,0,wq,p*4,off[j*3],off[j*3+1],off[j*3+2]);wp[j*3]=wp[p*3]+T3[0]*S;wp[j*3+1]=wp[p*3+1]+T3[1]*S;wp[j*3+2]=wp[p*3+2]+T3[2]*S}
    if(c.up){// getting up: whatever is lowest rests on the grass, not under it and not above it (the recording's own floor is a little off)
      let n=-9,g=-9;for(let j=0;j<NB;j++){const e=GR[j]*S-wp[j*3+1];if(j===3||j===4||j===7||j===8)g=Math.max(g,(j===4||j===8?.035:.075)*S-wp[j*3+1]);else n=Math.max(n,e)}if(g>0)n=Math.max(n,g);if(n<0){const u=cl((hyy-.70)/.2,0,1);n=Math.min(0,Math.max(n,g))*(1-u*u*(3-2*u))}
      if(n>this.lift)this.lift=n>0&&this.lift>=0?n:this.lift+(n-this.lift)*(1-exp(-dt*25));else this.lift+=(n-this.lift)*(1-exp(-dt*14));for(let j=0;j<NB;j++)wp[j*3+1]+=this.lift}
    if(c.up&&hyy<.62)this.lowFeet(dt);else if(c.line&&!c.fall)this.ft.forEach((q,i)=>{this.foff[i]=[0,0,0];this.lock[i]=null;this.leg(i?B.ru:B.lu,i?-1:1,q.x,.095*S+q.y,q.z);if(c.foot){const f=i?B.rf:B.lf;wq.set(mq(qa(0,1,0,c.foot.fy[i]),qa(1,0,0,c.foot.fp[i])),f*4);const n=(f+1)*3;qv(T3,0,wq,f*4,off[n],off[n+1],off[n+2]);for(let m=0;m<3;m++)wp[n+m]=wp[f*3+m]+T3[m]*S;wq.set(wq.subarray(f*4,f*4+4),(f+1)*4)}});else if(!c.fall&&!(c.air>.02))this.feet(c,dt);else{for(let s=0;s<2;s++){const f=s?B.rf:B.lf,o=this.foff[s],d=exp(-dt*10);o[0]*=d;o[1]*=d;o[2]*=d;this.lock[s]=null;this.leg(f-2,s?-1:1,wp[f*3]+o[0],wp[f*3+1]+o[1],wp[f*3+2]+o[2])}let lo=c.fall?1:0;if(c.fall)for(let j=0;j<NB;j++)lo=Math.min(lo,wp[j*3+1]-.1*S);if(lo<0)for(let j=0;j<NB;j++)wp[j*3+1]-=lo}
    if(c.look){this.lookAt=[c.look[0],c.look[1],c.look[2]];this.look(c.look,c.lookW==null?1:c.lookW,dt,c.lookSide)}else if(this.lw>.01&&this.lookAt)this.look(this.lookAt,0,dt);// done looking: his head comes back round, it doesn't snap
    if(c.hands)for(const H of c.hands){if(H.p&&H.ease){const i=H.s>0?0:1,q=this.hp[i];if(q&&t-this.ht[i]<.1){const u=1-exp(-dt*H.ease);for(let m=0;m<3;m++)q[m]+=(H.p[m]-q[m])*u;H.p=q}else this.hp[i]=H.p.slice();this.ht[i]=t}this.reach(H)}this.arms(dt,c.hands&&c.hands.length>0);if(c.up)level(this)}
  // on his knees or his belly: the feet come up off the grass as far as his toes need, nothing is held in place
  lowFeet(dt){const wp=this.wp,S=this.S;for(let s=0;s<2;s++){const f=s?B.rf:B.lf,i=f*3,y=Math.max(.075*S,wp[i+1]-wp[i+4]+.04*S);const o=this.foff[s],d=exp(-dt*11);o[0]*=d;o[1]=0;o[2]*=d;this.lock[s]=null;if(wp[i+1]<y||hypot(o[0],o[2])>.002)this.leg(f-2,s?-1:1,wp[i]+o[0],Math.max(y,wp[i+1]),wp[i+2]+o[2])}}
  // his arms are only so long: when the ball is farther than that he bends, turns and tips his back just enough for both hands to get there.
  // G={p: the ball, w: how much}. Finds the smallest bend that does it, starting from last frame's, so it moves smoothly
  stretch(G,had,dt){const S=this.S,wq=this.wq,wp=this.wp,lq=this.lq,off=this.off,L=.545,base=had||[0,0],o=(b,q,v)=>{qv(T3,0,q,0,off[b*3],off[b*3+1],off[b*3+2]);return[v[0]+T3[0]*S,v[1]+T3[1]*S,v[2]+T3[2]*S]};
    const cost=a=>{const b=qe((base[0]+a[0])/3,(base[1]+a[1])/3,a[2]/3);let q=[wq[0],wq[1],wq[2],wq[3]],v=[wp[0],wp[1],wp[2]];for(const j of[B.belly,B.ribs,B.chest]){v=o(j,q,v);q=mq(mq(q,[lq[j*4],lq[j*4+1],lq[j*4+2],lq[j*4+3]]),b)}
      let e=.018*(a[0]*a[0]+.6*a[1]*a[1]+1.6*a[2]*a[2]);for(const j of G.s?[G.s>0?B.la:B.ra]:[B.la,B.ra]){const u=o(j,q,v),d=hypot(G.p[0]-u[0],G.p[1]-u[1],G.p[2]-u[2])/S-L;if(d>0)e+=d*d}return e};
    const a=this.sa||(this.sa=[0,0,0]),lim=[[-.45,1.05],[-1.0,1.0],[-.6,.6]];for(let n=0;n<7;n++){const c0=cost(a);let step=[0,0,0];for(let i=0;i<3;i++){const h=.02,b=a.slice();b[i]+=h;const c1=cost(b);b[i]-=2*h;const c2=cost(b),g=(c1-c2)/(2*h),k=(c1+c2-2*c0)/(h*h);step[i]=cl(-g/Math.max(k,.03),-.25,.25)}
      let f=.8;for(let m=0;m<4;m++,f*=.5){const b=a.map((v,i)=>cl(v+step[i]*f,...lim[i]));if(cost(b)<c0){for(let i=0;i<3;i++)a[i]=b[i];break}}}
    const s=this.sx||(this.sx=[0,0,0]);if(!(this.sxw>0)||this.sxw<.02){s[0]=a[0];s[1]=a[1];s[2]=a[2]}else{const u=1-exp(-dt*22);for(let i=0;i<3;i++)s[i]+=(a[i]-s[i])*u}this.sxw=G.w;return[base[0]+s[0]*G.w,base[1]+s[1]*G.w,s[2]*G.w]}
  kin2(t){if(this.own)return[0,0];const e=.09,a=this.path(t-e),b=this.path(t),c=this.path(t+e);return[(a[0]-2*b[0]+c[0])/(e*e)/this.S,(a[1]-2*b[1]+c[1])/(e*e)/this.S]}
  feet(c,dt){const wp=this.wp,wq=this.wq,S=this.S,run=this.mode==='run',ct=run?this.cf:this.rawct!=null?this.rawct:this.mode==='clip'||c.st<=0?(x=>this.mir?(x&~3)|(x&1)<<1|(x&2)>>1:x)(this.L.ct[Math.min(this.L.n-1,Math.round(this.f))]):3;
    if(this.swap&&this.ft){this.swap=false;this.ft.forEach((q,s)=>{const i=(s?B.rf:B.lf)*3;this.foff[s]=[q.x-wp[i],0,q.z-wp[i+2]];this.lock[s]=null});this.ft=null}
    for(let s=0;s<2;s++){const f=s?B.rf:B.lf,u=f-2,i=f*3,fo=run?((wp[i]-wp[0])*sin(this.k.yaw)+(wp[i+2]-wp[2])*cos(this.k.yaw))*(this.sr-1):0,tx=wp[i]+sin(this.k.yaw)*fo,ty=Math.max(.075*S,wp[i+1]),tz=wp[i+2]+cos(this.k.yaw)*fo,on=ct&(1<<s),o=this.foff[s];let L=this.lock[s];if(this.pfw){o[0]=this.pfw[s*2]-tx;o[2]=this.pfw[s*2+1]-tz;this.lock[s]=L=null;if(s)this.pfw=null}
      if(on&&!L)L=this.lock[s]=[tx+o[0],tz+o[2]];
      if(L&&(!on||hypot(L[0]-tx,L[1]-tz)>.34*S)){this.lock[s]=L=null}
      if(L){o[0]=L[0]-tx;o[2]=L[1]-tz}else{const d=exp(-dt*11);o[0]*=d;o[2]*=d}
      o[1]=ty-wp[i+1];this.leg(u,s?-1:1,tx+o[0],ty,tz+o[2])}}
  leg(u,sd,x,y,z){const wp=this.wp,wq=this.wq,S=this.S,a=[wp[u*3],wp[u*3+1],wp[u*3+2]],kn=[wp[u*3+3]-a[0],wp[u*3+4]-a[1],wp[u*3+5]-a[2]];
    // the knee keeps pointing where the recording had it
    const r=solve(a,[x,y,z],kn,.48*S,.47*S),q=(b,d)=>{const o=this.L.off,ci=(b+1)*3,l=hypot(o[ci],o[ci+1],o[ci+2]);qv(T3,0,wq,b*4,o[ci]/l,o[ci+1]/l,o[ci+2]/l);const t=qbt(T3[0],T3[1],T3[2],d[0],d[1],d[2]);qm(T4,0,t,0,wq,b*4);wq.set(T4,b*4)};
    q(u,r.d1);q(u+1,r.d2);wp[u*3+3]=a[0]+r.d1[0]*.48*S;wp[u*3+4]=a[1]+r.d1[1]*.48*S;wp[u*3+5]=a[2]+r.d1[2]*.48*S;const f=u+2,ox=wp[f*3],oy=wp[f*3+1],oz=wp[f*3+2];wp[f*3]=wp[u*3+3]+r.d2[0]*.47*S;wp[f*3+1]=wp[u*3+4]+r.d2[1]*.47*S;wp[f*3+2]=wp[u*3+5]+r.d2[2]*.47*S;for(let m=0;m<3;m++)wp[f*3+3+m]+=wp[f*3+m]-[ox,oy,oz][m]}
  // side: he looks back over that shoulder (1 left, -1 right) for a ball coming from behind him, and never swaps shoulders
  look(p,w,dt,side){const wp=this.wp,wq=this.wq,yw=this.k.yaw,x=p[0]-wp[B.head*3],y=p[1]-wp[B.head*3+1]-.1,z=p[2]-wp[B.head*3+2];let a=atan2(x,z)-yw;a=atan2(sin(a),cos(a));const e=cl(-atan2(y,hypot(x,z)),-.5,.4);if(side&&Math.abs(a)>1.2)a=side*Math.abs(a);else if(!side&&Math.abs(a)>2.3)w*=.35;a=cl(a,-1.55,1.55);
    this.la=(this.la||0)+(a*w-(this.la||0))*Math.min(1,dt*8);this.lw=(this.lw||0)+(w-(this.lw||0))*Math.min(1,dt*8);
    const yq=qa(0,1,0,yw+this.la),pq=qa(1,0,0,e),t=[0,0,0,1];qm(t,0,yq,0,pq,0);const h=B.head;for(let m=0;m<4;m++)T4[m]=wq[h*4+m];slerpTo(T4,0,t,0,this.lw*.8);wq.set(T4,h*4);const n=B.neck;slerpTo(wq,n*4,t,0,this.lw*.35);qv(T3,0,wq,n*4,this.off[h*3],this.off[h*3+1],this.off[h*3+2]);for(let m=0;m<3;m++)wp[h*3+m]=wp[n*3+m]+T3[m]*this.S}
  // a point held against his chest, in the world
  grip(hand){const b=hand>0?B.rh:B.lh,sd=hand>0?-1:1,S=this.S;qv(T3,0,this.wq,b*4,sd*.105,-.075,0);const p=[0,1,2].map(m=>this.wp[b*3+m]+T3[m]*S);qv(T3,0,this.wq,b*4,0,0,1);return[p,[T3[0],T3[1],T3[2]]]}
  at(x,y,z){const c=B.chest,S=this.S;qv(T3,0,this.wq,c*4,x,y,z);return[this.wp[c*3]+T3[0]*S,this.wp[c*3+1]+T3[1]*S,this.wp[c*3+2]+T3[2]*S]}
  // elbows swing, they don't flip: which way each arm bends, and how each hand is turned, ease from one frame to the next. The hands stay where they are
  arms(dt,on){this.ao=on?.35:Math.max(0,(this.ao||0)-dt);if(this.ao<=0){this.ap=null;return}const wp=this.wp,wq=this.wq,S=this.S,k=cl(this.ao/.35,.05,1),u=1-exp(-dt/(.032*k)),v=1-exp(-dt/(.024*k)),new_=!this.ap;if(new_)this.ap=[0,1].map(()=>({a:null,b:null,h:null,g:null}));const cq_=[wq[44],wq[45],wq[46],wq[47]],iq=[-cq_[0],-cq_[1],-cq_[2],cq_[3]];
    for(let i=0;i<2;i++){const sd=i?-1:1,a=i?B.ra:B.la,e=a+1,h=a+2,st=this.ap[i],A=[0,1,2].map(m=>wp[a*3+m]),d=[0,1,2].map(m=>wp[h*3+m]-A[m]),l=hypot(...d)||1,q=[0,1,2].map(m=>wp[e*3+m]-A[m]),t=(q[0]*d[0]+q[1]*d[1]+q[2]*d[2])/(l*l),p=q.map((x,m)=>x-d[m]*t),pl=hypot(...p);
      if(pl>.02*S){qv(T3,0,iq,0,p[0]/pl,p[1]/pl,p[2]/pl);const n=[T3[0],T3[1],T3[2]];if(!st.a){st.a=n.slice();st.b=n.slice()}for(let m=0;m<3;m++){st.a[m]+=(n[m]-st.a[m])*u;st.b[m]+=(st.a[m]-st.b[m])*u}}
      if(st.b){qv(T3,0,cq_,0,st.b[0],st.b[1],st.b[2]);const r=solve(A,[A[0]+d[0],A[1]+d[1],A[2]+d[2]],[T3[0],T3[1],T3[2]],.325*S,.285*S),H=[wq[h*4],wq[h*4+1],wq[h*4+2],wq[h*4+3]],turn=(b,w)=>{qv(T3,0,wq,b*4,sd,0,0);const z=qbt(T3[0],T3[1],T3[2],w[0],w[1],w[2]);qm(T4,0,z,0,wq,b*4);wq.set(T4,b*4)};turn(a,r.d1);turn(e,r.d2);for(let m=0;m<3;m++){wp[e*3+m]=A[m]+r.d1[m]*.325*S;wp[h*3+m]=wp[e*3+m]+r.d2[m]*.285*S}
        // and the sleeve doesn't spin: each bone keeps last frame's twist, turns with its new direction, then eases to the twist it should have
        [a,e].forEach((b,n)=>{const c=[0,0,0,1],o=st.t||(st.t=[]);qm(c,0,iq,0,wq,b*4);if(o[n]){qv(T3,0,o[n],0,sd,0,0);const x=[T3[0],T3[1],T3[2]];qv(T3,0,c,0,sd,0,0);const z=mq(qbt(x[0],x[1],x[2],T3[0],T3[1],T3[2]),o[n]);slerpTo(z,0,c,0,u*.6);o[n]=z}else o[n]=c;qm(T4,0,cq_,0,o[n],0);wq.set(T4,b*4)});
        const hc=[0,0,0,1];qm(hc,0,iq,0,H,0);if(!st.h){st.h=hc.slice();st.g=hc.slice()}slerpTo(st.h,0,hc,0,v);slerpTo(st.g,0,st.h,0,v);qm(wq,h*4,cq_,0,st.g,0)}}}
  // a hand held at a point with the elbow left on the side it is already on
  pin(sd,P){const wp=this.wp,wq=this.wq,S=this.S,a=sd>0?B.la:B.ra,e=a+1,h=a+2,A=[wp[a*3],wp[a*3+1],wp[a*3+2]],r=solve(A,P,[wp[e*3]-A[0],wp[e*3+1]-A[1],wp[e*3+2]-A[2]],.325*S,.285*S),turn=(b,w)=>{qv(T3,0,wq,b*4,sd,0,0);const z=qbt(T3[0],T3[1],T3[2],w[0],w[1],w[2]);qm(T4,0,z,0,wq,b*4);wq.set(T4,b*4)};turn(a,r.d1);turn(e,r.d2);for(let m=0;m<3;m++){wp[e*3+m]=A[m]+r.d1[m]*.325*S;wp[h*3+m]=wp[e*3+m]+r.d2[m]*.285*S}}
  // on its way there a hand goes round his body, never through it: pushed out to his own side of the trunk
  round(p,sd){const c=B.chest*4,S=this.S,q=this.wq,b=B.chest*3,iq=[-q[c],-q[c+1],-q[c+2],q[c+3]];qv(T3,0,iq,0,(p[0]-this.wp[b])/S,(p[1]-this.wp[b+1])/S,(p[2]-this.wp[b+2])/S);const y=T3[1],k=cl((y+.72)/.12,0,1)*cl((.24-y)/.12,0,1);if(k<=0)return;const x=T3[0]+sd*.10,z=T3[2]-.02,l=hypot(x/.33,z/.19);if(l>=1)return;const f=1+(1/Math.max(l,.05)-1)*k;qv(T3,0,q,c,x*f-sd*.10,y,z*f+.02);for(let m=0;m<3;m++)p[m]=this.wp[b+m]+T3[m]*S}
  // a hand goes to a point: H={s:side 1 left/-1 right, p:[x,y,z] world or c:[x,y,z] from the chest, w, pole, palm}
  reach(H){if(H.w<=.01)return;const wp=this.wp,wq=this.wq,S=this.S,a=H.s>0?B.la:B.ra,e=a+1,h=a+2,A=[wp[a*3],wp[a*3+1],wp[a*3+2]];let P=H.p;if(!P){qv(T3,0,wq,B.chest*4,H.c[0]*H.s,H.c[1],H.c[2]);P=[wp[B.chest*3]+T3[0]*S,wp[B.chest*3+1]+T3[1]*S,wp[B.chest*3+2]+T3[2]*S]}
    const w=H.w,go=[0,1,2].map(m=>wp[h*3+m]+(P[m]-wp[h*3+m])*w),g=m=>go[m],pl=H.pole||[.7,-.7,-.35];qv(T3,0,wq,B.chest*4,pl[0]*H.s,pl[1],pl[2]);const kn=[wp[e*3]-A[0],wp[e*3+1]-A[1],wp[e*3+2]-A[2]],kl=hypot(...kn)||1;for(let m=0;m<3;m++)kn[m]=kn[m]/kl*(1-w)+T3[m]*w;
    this.round(go,H.s);const r=solve(A,[g(0),g(1),g(2)],kn,.325*S,.285*S),turn=(b,d)=>{qv(T3,0,wq,b*4,H.s,0,0);const t=qbt(T3[0],T3[1],T3[2],d[0],d[1],d[2]);qm(T4,0,t,0,wq,b*4);wq.set(T4,b*4)};turn(a,r.d1);turn(e,r.d2);
    for(let m=0;m<3;m++){wp[e*3+m]=A[m]+r.d1[m]*.325*S;wp[h*3+m]=wp[e*3+m]+r.d2[m]*.285*S}
    const hq=new Float32Array(4);hq.set(wq.subarray(e*4,e*4+4));if(H.roll){qm(T4,0,hq,0,qa(1,0,0,H.roll*H.s),0);hq.set(T4)}if(H.curl){qm(T4,0,hq,0,qa(0,0,1,-H.curl*H.s),0);hq.set(T4)}if(H.wf){const x=nz(H.wf).map(v=>v*H.s);let p=H.wn;const d=p[0]*x[0]+p[1]*x[1]+p[2]*x[2];p=nz(p.map((v,i)=>v-d*x[i]));const y=p.map(v=>-v);hq.set(m2q(x,y,cr(x,y)))}if(H.fing){const x=nz(H.fing).map((v,i)=>(i?v:v*H.s)*H.s);let p=[H.palm[0]*H.s,H.palm[1],H.palm[2]];const d=p[0]*x[0]+p[1]*x[1]+p[2]*x[2];p=nz(p.map((v,i)=>v-d*x[i]));const y=p.map(v=>-v);qm(hq,0,wq,B.chest*4,m2q(x,y,cr(x,y)),0)}
    slerpTo(wq,h*4,hq,0,w)}
}
// a hand can't point into the ground: lay it flat on the grass instead
export function level(m){for(const[h,sd]of[[B.lh,1],[B.rh,-1]]){const y=m.wp[h*3+1]/m.S;qv(T3,0,m.wq,h*4,sd,0,0);const lo=cl((.03-y)/.19,-1,1);if(T3[1]<lo){const c=sqrt(Math.max(0,1-lo*lo)),l=hypot(T3[0],T3[2])||1,q=qbt(T3[0],T3[1],T3[2],T3[0]/l*c,lo,T3[2]/l*c);qm(T4,0,q,0,m.wq,h*4);m.wq.set(T4,h*4)}}}
// two-bone solve: root a, target b, bend toward the pole; returns both directions
function solve(a,b,pole,l1,l2){let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=hypot(x,y,z)||1e-6;const D=cl(d,Math.abs(l1-l2)+.01,(l1+l2)*.996);x/=d;y/=d;z/=d;let p=pole[0]*x+pole[1]*y+pole[2]*z,px=pole[0]-p*x,py=pole[1]-p*y,pz=pole[2]-p*z,l=hypot(px,py,pz);if(l<1e-4){px=0;py=0;pz=1;l=1}px/=l;py/=l;pz/=l;
  const c=(l1*l1+D*D-l2*l2)/(2*l1*D),s=sqrt(Math.max(0,1-c*c)),d1=[x*c+px*s,y*c+py*s,z*c+pz*s],e=[x*D-d1[0]*l1,y*D-d1[1]*l1,z*D-d1[2]*l1],m=hypot(...e)||1;return{d1,d2:[e[0]/m,e[1]/m,e[2]/m],pole:[px,py,pz]}}
// a leg bone's rotation from its direction and the way the knee points (the skeleton rests with legs 20 degrees out)
function limbQ(d,pole,sd){const y=[-d[0],-d[1],-d[2]];let k=pole[0]*y[0]+pole[1]*y[1]+pole[2]*y[2],z=[pole[0]-k*y[0],pole[1]-k*y[1],pole[2]-k*y[2]],l=hypot(...z)||1;z=z.map(v=>v/l);const x=[y[1]*z[2]-y[2]*z[1],y[2]*z[0]-y[0]*z[2],y[0]*z[1]-y[1]*z[0]];
  const m=[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]],tr=m[0]+m[4]+m[8];let q;if(tr>0){const s=.5/sqrt(tr+1);q=[(m[7]-m[5])*s,(m[2]-m[6])*s,(m[3]-m[1])*s,.25/s]}else if(m[0]>m[4]&&m[0]>m[8]){const s=2*sqrt(1+m[0]-m[4]-m[8]);q=[.25*s,(m[1]+m[3])/s,(m[2]+m[6])/s,(m[7]-m[5])/s]}else if(m[4]>m[8]){const s=2*sqrt(1+m[4]-m[0]-m[8]);q=[(m[1]+m[3])/s,.25*s,(m[5]+m[7])/s,(m[2]-m[6])/s]}else{const s=2*sqrt(1+m[8]-m[0]-m[4]);q=[(m[2]+m[6])/s,(m[5]+m[7])/s,.25*s,(m[3]-m[1])/s]}
  const o=[0,0,0,1];qm(o,0,q,0,qa(0,0,1,-sd*20*PI/180),0);return o}
Man.left=99;
export{solve};
