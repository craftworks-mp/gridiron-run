// Falls: a real body for the length of a tackle. Every bone is a solid piece with its own weight, held to the next one by a joint that only bends the
// way a real one does, on grass that grips. Nothing here is a pose or a timeline: he starts with the exact position and speed every part of him had,
// the tackler's hands pull where they really are, his muscles do what they can, and where he ends up is whatever comes out of that.
// Units: yards and seconds on a real-size man (the page draws everyone S0 times bigger, gravity included), one man's weight = about 1.
import{B,NB,qm,qcm,qv,qa,solve,level}from'./moves.js';
const{sin,cos,sqrt,atan2,hypot,exp,PI,abs,min,max}=Math,cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)};
export const FK={g:10.7,h:1/240,it:2,mu:.62,cleat:.95,legJ:2.1,legT:1.2,grip:9,reach:3.2,drive:5.5,dep:.6};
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
      return J});
    this.soft=this.relaxed()}
  twist(q,d){const a=2*atan2(q[0]*d[0]+q[1]*d[1]+q[2]*d[2],q[3]);return a>PI?a-2*PI:a<-PI?a+2*PI:a}
  // what his muscles settle toward once the fight is over: a loose, slightly curled body, different for every man and every fall
  relaxed(){const m=this.man,r=this.rnd,keep=m.lq.slice(),L=r[0]<.5?1:-1;m.lq.fill(0);for(let i=0;i<NB;i++)m.lq[i*4+3]=1;m.pose({lean:.35+r[1]*.35,hip:.80+r[2]*.12,lf:[.12+r[3]*.12,L*(.10+r[4]*.22),.06],rf:[.12+r[4]*.12,-L*(.04+r[3]*.24),.04],la:[.7+r[5]*.8,.9+r[6]*.4,.8+r[7]*.7],ra:[.7+r[6]*.8,.9+r[5]*.4,.8+r[2]*.7],nod:.1},1,.9);const o=m.lq.slice();m.lq.set(keep);return o}
  // what the running or tackling body would be doing this instant: his legs keep churning for as long as they have anything left
  aim(wq,k){for(const J of this.jt){const pj=this.man.L.par[J.j]*4,j=J.j*4,s=this.soft,f=[s[j],s[j+1],s[j+2],s[j+3]];if(this.ballArm&&(J.j===(this.ballArm>0?B.la:B.ra)||J.j===(this.ballArm>0?B.le:B.re))){J.qt=J.rel;continue}
      if(k>0&&wq){const p=[wq[pj],wq[pj+1],wq[pj+2],wq[pj+3]],c=[wq[j],wq[j+1],wq[j+2],wq[j+3]];J.qt=mixq(f,cmul(p,c),k)}else J.qt=f}}
  // strength left in each part of him
  power(J,T){if(J.g==='l')return this.legs;if(J.g==='a')return this.ballArm&&(J.j===(this.ballArm>0?B.la:B.ra)||J.j===(this.ballArm>0?B.le:B.re))?2.2:this.arm;if(J.g==='n')return .85;return this.trunk}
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
  constructor(a,b,rnd){this.a=a;this.b=b;this.men=b?[a,b]:[a];this.acc=0;this.t=0;this.R=rnd;this.grab=[];this.log={hit:0,maxGrab:0};for(const m of this.men){m.legs=m.trunk=1;m.arm=1;m.up=0;m.pre=0}
    if(b){// his hands go for what is in front of them: the nearest part of the man from each hand, a little lower the faster they come together
      const va=a.mid().v,vb=b.mid().v,rel=hypot(va[0]-vb[0],va[2]-vb[2]);for(const j of[B.le,B.re]){const f=b.bone(j),h=f.pt(f.ends[1]),tg=[h[0],h[1]-.05-.05*min(rel,4)*(.5+rnd()),h[2]];this.grab.push({f,on:this.near(tg,a),held:false,F:0,off:0})}}}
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
      if(m.down!=null&&!m.roll){const k=exp(-h*(.9+2.2*ss(0,.5,m.t-m.down)));for(const b of m.b)if(b.x[1]<.45)for(let i=0;i<3;i++){b.w[i]*=k;if(i!==1)b.v[i]*=1-(1-k)*.35}}}}
  // ---- what each man is trying to do: hold his feet, get a hand down, hang on, drive through him ----
  mind(m,h){const c=m.mid(),hd=m.bone(B.hip),ch=m.bone(B.chest),mine=m===this.b,o=mine?this.a:this.b;
    m.legs=max(.05,exp(-m.J/FK.legJ-m.t/FK.legT));m.trunk=.30+.70*exp(-m.J/3.2-m.t/1.3);
    const tall=rot(ch.q,[0,1,0])[1];if(m.down==null&&(min(hd.x[1],ch.x[1])<.34||tall<.4&&max(hd.x[1],ch.x[1])<.62))m.down=m.t;
    const tone=m.down!=null?ss(.1,.7,m.t-m.down):0;m.trunk*=1-.55*tone;m.legs*=1-.4*tone;
    // time until his chest is on the grass, the way he is moving now
    const y=ch.x[1]-.22,v=-ch.v[1],T=y>0?(-v+sqrt(v*v+2*FK.g*y))/FK.g:0,fall=v>.15?1:0;m.brace=0;const bl=m.ballArm;
    const held=mine&&this.grab.some(g=>g.on),lean=1-rot(ch.q,[0,1,0])[1];const want=fall*ss(.62,.22,T)*ss(.05,.30,lean)*(m.down!=null?1-ss(.0,.35,m.t-m.down):1);
    if(!held&&want>0)m.brace=want;m.arm=(.55+.6*m.brace)*(1-.88*tone);if(mine&&held)m.arm=.35;
    if(!m.go){const v=m.mid().v,l=hypot(v[0],v[2])||1;m.go=[v[0]/l,v[2]/l,min(1,l/3)]}
    // the man with the ball keeps driving the way he was going, on the same terms
    if(!mine&&o&&m.down==null){const f=ss(.45,.85,hd.x[1])*ss(.1,.6,tall)*m.legs,k=FK.drive*f*m.go[2]*h;for(const b of m.b){b.v[0]+=m.go[0]*k;b.v[2]+=m.go[1]*k}}
    // the tackler runs his feet through the man for as long as they are under him: real push, limited by his grip on the grass
    if(mine&&m.down==null&&o){const f=ss(.45,.85,hd.x[1])*ss(.1,.6,tall)*m.legs,ox=o.bone(B.hip).x,d=[ox[0]-hd.x[0],0,ox[2]-hd.x[2]],l=hypot(d[0],d[2])||1,k=FK.drive*f*h;for(const b of m.b){b.v[0]+=d[0]/l*k;b.v[2]+=d[2]/l*k}}
    if(m.roll){// getting his belly under him, or off the man below: he turns about his own length
      const up=nz([0,1,2].map(i=>ch.x[i]-hd.x[i])),w=m.roll.s*m.roll.w;for(const j of[B.hip,B.belly,B.ribs,B.chest,B.lu,B.ru]){const b=m.bone(j),r=dot(b.w,up),k=cl((w-r)*.5,-1,1)*h*(j===B.lu||j===B.ru?110:190);for(let i=0;i<3;i++)b.w[i]+=up[i]*k}
      if(m.roll.p)for(const b of m.b){b.v[0]+=m.roll.p[0]*h;b.v[2]+=m.roll.p[1]*h}}}
  joints(m,h,k){const h2=h*h,rev=k&1;for(let n=0;n<m.jt.length;n++){const J=m.jt[rev?m.jt.length-1-n:n],{A,C}=J;
      if(k===0){// muscle: turn toward what he wants, with only so much torque
        const T=J.tq*m.power(J)*h2*m.wt;let e=mul(mul(A.q,J.qt),[-C.q[0],-C.q[1],-C.q[2],C.q[3]]);if(e[3]<0)e=e.map(v=>-v);const l=hypot(e[0],e[1],e[2]);if(l>1e-5&&T>0){const th=2*atan2(l,e[3]),n_=[e[0]/l,e[1]/l,e[2]/l];this.ang(A,C,n_,th,.32/(T||1e-9),T)}
        if(m.brace>0&&(J.j===B.la||J.j===B.ra||J.j===B.le||J.j===B.re)){const L=J.j===B.la||J.j===B.le,sd=L?1:-1;if(!(m.ballArm&&(m.ballArm>0)===L))this.catchFall(m,J,sd,h2)}}
      // the joint only bends so far
      if(J.hg){const a=rot(A.q,J.hg.a),c=rot(C.q,J.hg.c),x=cross(c,a),l=hypot(...x);if(l>1e-4)this.ang(A,C,[x[0]/l,x[1]/l,x[2]/l],Math.asin(min(1,l)),0,1e9,.6);const d1=rot(A.q,A.ax),d2=rot(C.q,C.ax),ax=rot(A.q,J.hg.a);let f=atan2(dot(cross(d1,d2),ax),dot(d1,d2));if(f<-1.9)f+=2*PI;const[lo,hi]=J.hg.r;if(f<lo)this.ang(A,C,ax,lo-f,0,1e9);else if(f>hi)this.ang(A,C,ax,hi-f,0,1e9)}
      else{const L=J.lim,d=rot(C.q,L.cd),mi=rot(A.q,L.mid),a=Math.acos(cl(dot(d,mi),-1,1));if(a>L.sw){const x=nz(cross(d,mi));this.ang(A,C,x,a-L.sw,0,1e9,.7)}
        if(J.j===B.lu||J.j===B.ru){/* no splits: a leg only opens so far to the side */const X=rot(A.q,[J.j===B.lu?1:-1,0,0]),q=Math.asin(cl(dot(d,X),-1,1)),e=q>L.out?q-L.out:q<-.42?q+.42:0;if(e)this.ang(A,C,nz(cross(X,d)),e,0,1e9,.7)}const q=cmul(A.q,C.q),tw=m.twist(q,L.cd);if(abs(tw)>L.tw)this.ang(A,C,d,(tw>0?L.tw:-L.tw)-tw,0,1e9,.7)}
      // and it never comes apart
      const pa=A.pt(J.la),pc=C.pt(J.lb),dx=[pa[0]-pc[0],pa[1]-pc[1],pa[2]-pc[2]],l=hypot(...dx);if(l>1e-7){const n_=[dx[0]/l,dx[1]/l,dx[2]/l],ra=[pa[0]-A.x[0],pa[1]-A.x[1],pa[2]-A.x[2]],rc=[pc[0]-C.x[0],pc[1]-C.x[1],pc[2]-C.x[2]],w=A.wAt(ra,n_)+C.wAt(rc,n_),s=l/w,p=[n_[0]*s,n_[1]*s,n_[2]*s];C.push(p,rc,1);A.push(p,ra,-1)}}}
  // turn C (and A the other way) by up to th about n
  ang(A,C,n,th,al,mx,f=1){const a=A.iI(n),c=C.iI(n),w=dot(n,a)+dot(n,c),l=cl(th*f/(w+al),-mx,mx);C.turn(c,l);A.turn(a,-l)}
  aimDir(A,C,to,h2,T){const d=C.a=rot(C.q,C.ax),x=cross(d,to),l=hypot(...x);if(l<1e-4)return;this.ang(A,C,[x[0]/l,x[1]/l,x[2]/l],atan2(l,dot(d,to)),.25/T,T)}
  // a hand goes out to the grass he is about to land on
  catchFall(m,J,sd,h2){const ch=m.bone(B.chest),sh=ch.pt(m.off(sd>0?B.la:B.ra)),v=ch.v,vl=hypot(v[0],v[2]),lat=rot(ch.q,[sd,0,0]),up=rot(ch.q,[0,1,0]),ul=hypot(up[0],up[2])||1,r=m.rnd[sd>0?5:6],g=[sh[0]+cl(v[0]*.10,-.3,.3)+up[0]/ul*(.10+.16*r)+lat[0]*(.10+.12*m.rnd[7]),.04,sh[2]+cl(v[2]*.10,-.3,.3)+up[2]/ul*(.10+.16*r)+lat[2]*(.10+.12*m.rnd[7])],l1=.325*m.s,l2=.285*m.s,s=solve(sh,g,[lat[0]*.7+up[0]*-.3,.5,lat[2]*.7+up[2]*-.3],l1,l2);
    this.aimDir(J.A,J.C,J.j===B.la||J.j===B.ra?s.d1:s.d2,h2,(J.j===B.la||J.j===B.ra?2.6:2.0)*m.brace*h2*m.wt)}
  // arms out to the spot he is going for, on their own strength
  reachFor(g,q,h2){const m=this.b,L=g.f.j===B.le,u=m.bone(L?B.la:B.ra),ch=m.bone(B.chest),sd=L?1:-1,sh=ch.pt(m.off(L?B.la:B.ra)),lat=rot(ch.q,[sd,0,0]),s=solve(sh,q,[lat[0],-.6,lat[2]],.325*m.s,.285*m.s),T=2.0*h2*m.wt;this.aimDir(ch,u,s.d1,h2,T);this.aimDir(u,g.f,s.d2,h2,T)}
  // ---- the tackler's hands: they go to him, take hold, and hold on until it is more than a grip can take. Then they slide down him to the next thing ----
  hands(h,k){const h2=h*h;for(const g of this.grab){if(!g.on)continue;const f=g.f,p=f.pt(f.ends[1]),b=g.on.b,q=b.pt(g.on.l),d=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],l=hypot(...d);if(!g.held&&l<.11)g.held=true;if(!g.held){if(k===0)this.reachFor(g,q,h2);if(l>.24){if(k===0&&this.t>.12){const r=this.near(p,this.a);g.on=r.d<.75?r:null}continue}}if(l<1e-5)continue;const n=[d[0]/l,d[1]/l,d[2]/l],rf=[p[0]-f.x[0],p[1]-f.x[1],p[2]-f.x[2]],rb=[q[0]-b.x[0],q[1]-b.x[1],q[2]-b.x[2]],w=f.wAt(rf,n)+b.wAt(rb,n),mx=(g.held?FK.grip:FK.reach)*this.b.wt*h2/FK.it,al=(g.held?.03:.16)/mx,s=min(l/(w+al),mx),v=[n[0]*s,n[1]*s,n[2]*s];f.push(v,rf,1);b.push(v,rb,-1);
      {if(k===0)g.F=0;g.F+=s/h2;for(let i=0;i<3;i++)this.net[i]-=v[i]/h;if(g.held)this.log.maxGrab=max(this.log.maxGrab,g.F);if(k)continue;if(g.held&&l>.17){const r=this.near(p,this.a);if(r.d<.10){g.on=r;g.slid=(g.slid||0)+1}else if(l>.42){g.on=null;g.held=false}}}
      // he lets go once they are both down and it is over
      const dn=this.a.down;if(g.on&&dn!=null&&this.b.down!=null&&this.t-max(dn,this.b.down)>.2+.35*this.b.rnd[3]){g.on=null;g.held=false}}}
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
const RU=[];// the recorded get-ups, face down to standing: every moment he could join one, as it is and mirrored
const ups=lib=>{if(RU.length)return RU;for(const[n,t,s,l]of lib.clips)if(t==='down'){let e=s;while(e<s+l-1&&!(lib.hy[e]>.94&&lib.hy[Math.min(s+l-1,e+4)]>.93))e++;for(let f=s+24;f<e;f+=2)if(lib.hy[f]<.22)for(const mir of[0,1])RU.push({f,mir,end:Math.min(s+l-2,e+10)})}return RU};
const MIR=[0,5,6,7,8,1,2,3,4,9,10,11,12,13,17,18,19,14,15,16];
export const mirrored=(q,o)=>{for(let j=0;j<NB;j++){const a=MIR[j]*4,b=j*4;o[b]=q[a];o[b+1]=-q[a+1];o[b+2]=-q[a+2];o[b+3]=q[a+3]}return o};
const lay=(m,o)=>{const q=[m.wq[0],m.wq[1],m.wq[2],m.wq[3]],u=rot(q,[0,1,0]),f=rot(q,[0,0,1]);return hypot(u[0],u[2])>.35?atan2(u[0],u[2]):atan2(f[0],f[2])};
// a copy of a man that can live on by himself: the tackle runs on copies, in even steps, so it comes out the same however fast the phone draws
const twin=m=>{const o=Object.assign(Object.create(Object.getPrototypeOf(m)),m);for(const k in o)if(ArrayBuffer.isView(o[k]))o[k]=o[k].slice();o.lock=m.lock.map(v=>v&&v.slice());o.foff=m.foff.map(v=>v.slice());o.hp=m.hp.map(v=>v&&v.slice());o.ht=m.ht.slice();if(m.st3)o.st3=m.st3.slice();if(m.ft)o.ft=m.ft.map(v=>({...v}));o.body=null;o.real=m;return o};
export const TICK=1/60;
export class Tackle{
  constructor(a,b,S0,seed,ballArm,was,t0,len){let s=seed||1;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};for(let i=0;i<4;i++)rnd();this.S0=S0;this.ids=[a,b].filter(Boolean).map(twin);this.real=[a,b].filter(Boolean);for(const m of this.ids)m.wq0=m.wq.slice();const[A,Z]=this.ids;
    this.P=new Pile(new FallMan(A,was[a.id],S0,rnd,ballArm),b?new FallMan(Z,was[b.id],S0,rnd,0):null,rnd);this.F=this.P.men;this.F.forEach(f=>{f.wait=.15+rnd()*.55;f.pace=1.45+rnd()*.35;f.side=rnd()<.5?-1:1;f.ph='fall'});this.rec=[];this.t=0;this.t0=t0;this.len=len;this.save(t0)}
  get end(){return this.t0+this.t}
  get done(){return this.t>=this.len}
  // on to time t. anim: what the running animation would be doing now, for the muscles to follow while they still can
  to(t,most,G,Man){let n=0;while(this.end<t&&!this.done&&n++<most){const T=this.end+TICK;this.carry(TICK);let aw=null;for(const m of this.ids){if(!m.own&&this.t>.8)continue;if(m.aw&&!m.own){m.wq.set(m.aw[0]);m.wp.set(m.aw[1])}Man.left=1;m.step(T,TICK,G);if(!m.own){m.aw=[m.wq.slice(),m.wp.slice()];(aw||(aw={}))[m.id]=m.aw[0]}}this.step(TICK,aw);this.save(T)}}
  // one frame: aw = what the running animation would be doing now, for the muscles to follow while they still can
  step(dt,aw){this.t+=dt;for(const f of this.F)if(!f.up)f.aim(aw&&aw[f.man.id],aw?.75*exp(-f.J/1.6-f.t/.35):0);this.P.step(dt);for(const f of this.F)this.next(f,dt);if(!this.dn&&this.F[0].down!=null)this.dn=this.F[0].bone(B.chest).x.map(v=>v*this.S0);for(const f of this.F)if(!f.up)f.write(this.P.acc)}
  other(f){return this.F.find(g=>g!==f)}
  // how close the two trunks are, seen from above
  over(f,o){const p=f.bone(B.hip).x,q=f.bone(B.chest).x,r=o.bone(B.hip).x,s=o.bone(B.chest).x,flat=v=>[v[0],0,v[2]],[a,b]=segseg(flat(p),flat(q),flat(r),flat(s));return{d:hypot(a[0]-b[0],a[2]-b[2]),v:[a[0]-b[0],a[2]-b[2]]}}
  next(f,dt){const o=this.other(f),P=this.P;if(f.up||f.down==null)return;const lying=f.t-f.down,calm=P.still(f)<.55;f.rest=calm?f.rest+dt:max(0,f.rest-dt);
    const ov=o&&!o.up?this.over(f,o):null,close=ov&&ov.d<.46,hi=g=>g.bone(B.hip).x[1]+g.bone(B.chest).x[1],top=close&&hi(f)>hi(o)+.02;
    if(f.ph==='fall'){if((f.rest>.05+f.wait*.3||lying>.45+f.wait*.6)&&(!close||top||lying>1.25)&&!(P.grab.some(g=>g.on&&g.held)&&f.man===this.ids[1]&&lying<.9))f.ph='turn',f.t1=f.t;else return}
    if(f.ph==='turn'){const y=f.face(),want=1-ss(-.80,-.5,y)<1&&y>-.78;const fw=rot(f.bone(B.chest).q,[1,0,0])[1];// roll toward the side that is already lower
      if(!f.rs){f.rs=abs(fw)>.12?(fw>0?-1:1):f.side;if(close&&top){const up=nz([0,1,2].map(i=>f.bone(B.chest).x[i]-f.bone(B.hip).x[i]));f.rs=(up[2]*ov.v[0]-up[0]*ov.v[1])>0?1:-1}}
      const e=ss(0,.22,f.t-f.t1);let l=1;if(close)l=hypot(...ov.v)||1;f.roll=want||close?{s:f.rs,w:want?6.2*e:close?1.2*e:0,p:close?[ov.v[0]/l*4.2*e,ov.v[1]/l*4.2*e]:null}:null;
      if((!want&&(!close||f.t-f.t1>.9))||f.t-f.t1>1.15){f.roll=null;this.rise(f)}}}
  rise(f){const m=f.man,L=m.L;f.write(0);f.up=1;f.ph='rise';let best=1e9,c=null;const q=new Float32Array(NB*4),W=[0,1,.6,.2,0,1,.6,.2,0,.8,.8,.8,.3,.3,.9,.7,.1,.9,.7,.1],lq=new Float32Array(NB*4),T=new Float32Array(4);
    for(let j=1;j<NB;j++)qcm(lq,j*4,m.wq,L.par[j]*4,m.wq,j*4);const Q0=[m.wq[0],m.wq[1],m.wq[2],m.wq[3]],y0=lay(m);
    for(const u of ups(L)){const s=L.q.subarray(u.f*NB*4,(u.f+1)*NB*4);if(u.mir)mirrored(s,q);else q.set(s);const r=[q[0],q[1],q[2],q[3]],up=rot(r,[0,1,0]),fw=rot(r,[0,0,1]),yc=hypot(up[0],up[2])>.35?atan2(up[0],up[2]):atan2(fw[0],fw[2]),yaw=y0-yc,g=mul(qa(0,1,0,yaw),r),an=(a,b)=>{const d=abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]);return 2*Math.acos(min(1,d))};let e=1.6*an(g,Q0)**2;for(let j=1;j<NB&&e<best;j++)if(W[j]){const k=j*4;e+=W[j]*an([lq[k],lq[k+1],lq[k+2],lq[k+3]],[q[k],q[k+1],q[k+2],q[k+3]])**2}if(e<best){best=e;c={...u,yaw}}}
    const Y=qa(0,1,0,-c.yaw),r=mul(Y,Q0);lq.set(r,0);m.pq.set(lq);m.ph=m.wp[1]/m.S;m.mode='fall';m.first=false;m.f=c.f;m.mir=c.mir;m.lock=[null,null];m.foff=[[0,0,0],[0,0,0]];m.ft=null;m.swap=false;m.pfw=null;m.lx=m.lz=0;m.spw=0;m.tkOn=false;m.lift=0;
    f.t2=f.t;m.own={x:m.wp[0],z:m.wp[2],yaw:c.yaw,f:c.f,end:c.end,pace:f.pace,up:0,t:0,cost:best}}
  // carries a rising man along his recording, and a step clear of the other one
  carry(dt){for(const f of this.F){const m=f.man,o=m.own;if(!o)continue;o.t+=dt;if(!o.up){const i=Math.floor(o.f)*3,L=m.L,k=m.mir?-1:1,c=cos(o.yaw),s=sin(o.yaw),a=L.v[i]*k,b=L.v[i+1],r=o.pace*dt*m.S*ss(0,.4,o.t);o.x+=(a*c+b*s)*r;o.z+=(-a*s+b*c)*r;o.yaw+=L.v[i+2]*k*o.pace*dt;o.f=min(o.f+dt*L.fps*o.pace,o.end);if(o.f>=o.end-.01){o.up=1;o.upAt=o.t}}
      // he keeps out of the other man's way: off whatever part of him is nearest
      const g=this.other(f);if(g){const w=g.man.wp,both=o.up&&g.man.own&&g.man.own.up;let b=9e9,dx=0,dz=0;for(const j of[B.hip,B.chest,B.head,B.ll,B.rl,B.lf,B.rf])for(const i of[B.hip,B.ll,B.rl,B.chest]){const x=m.wp[i*3]-w[j*3],z=m.wp[i*3+2]-w[j*3+2],l=hypot(x,z);if(l<b){b=l;dx=x;dz=z}}const n=.48*this.S0;if(b<n&&!both){const seg=(a,c)=>[w[a*3+c],w[B.chest*3+c]],[ax,bx]=seg(0,0),[az,bz]=seg(0,2),ex=bx-ax,ez=bz-az,u=cl(((o.x-ax)*ex+(o.z-az)*ez)/(ex*ex+ez*ez||1),0,1);dx=o.x-ax-ex*u;dz=o.z-az-ez*u;b=min(b,n);const v=min(3,(n-b)*10)*dt*ss(0,.15,o.t),l=hypot(dx,dz)||1;o.x+=dx/l*v;o.z+=dz/l*v}}}}
  // what everyone saw the first time is what a replay shows
  save(t){const e={t};for(const m of this.ids)e[m.id]=[m.wp.slice(),m.wq.slice(),m.own?{...m.own}:null];this.rec.push(e)}
  show(t){const R=this.rec;let a=0,b=R.length-1;if(t>=R[b].t)a=b;else while(b-a>1){const c=a+b>>1;if(R[c].t<=t)a=c;else b=c}const A=R[a],Z=R[Math.min(a+1,R.length-1)],u=Z===A?0:cl((t-A.t)/(Z.t-A.t||1),0,1);for(const m of this.real){const p=A[m.id],q=Z[m.id];const jn=!m.down;if(jn){m.wp0_=m.wp.slice();m.wq0_=m.wq.slice()}for(let i=0;i<NB*3;i++)m.wp[i]=p[0][i]+(q[0][i]-p[0][i])*u;for(let i=0;i<NB*4;i+=4)m.wq.set(mixq(p[1].subarray(i,i+4),q[1].subarray(i,i+4),u),i);m.k={x:m.wp[0],z:m.wp[2],vx:0,vz:0,yaw:p[2]?p[2].yaw:m.k?m.k.yaw:0,up:p[2]?1:0};m.down=1;
      // a replay reaches the hit a hair differently: that much is carried over and eased away
      if(jn){const d=new Float32Array(NB*4);for(let i=0;i<NB*4;i+=4){const r=m.wq0_.subarray(i,i+4),n=m.wq.subarray(i,i+4);d.set(mul([r[0],r[1],r[2],r[3]],[-n[0],-n[1],-n[2],n[3]]),i)}m.from=[m.wp0_.map((v,i)=>v-m.wp[i]),d,t]}
      const w=1-ss(0,.22,t-m.from[2]);if(w>0){for(let i=0;i<NB*3;i++)m.wp[i]+=m.from[0][i]*w;for(let i=0;i<NB*4;i+=4){const d=mixq([0,0,0,1],m.from[1].subarray(i,i+4),w),n=m.wq.subarray(i,i+4);m.wq.set(mul(d,[n[0],n[1],n[2],n[3]]),i)}}}}
}
