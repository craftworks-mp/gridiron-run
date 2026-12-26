(()=>{// Every tackle on the 3D page, from the hit until both men stand: through the grass, through each other, joints past their limit, pops, still moving at the end.
// python3 tools/shot_3d.py --at 0.1 --js "$(cat tools/fall_check_3d.js)". Lengths are yards on a real-size man.
const t=__t,o=[],S0=1.4,H=Math.hypot,low=m=>{const g=m.body.mesh.geometry,P=g.attributes.position,K=g.attributes.skinIndex,W=g.attributes.skinWeight,b=m.body.sk.boneMatrices;m.body.sync();let lo=9,at='';for(let i=0;i<P.count;i+=2){let y=0;for(let k=0;k<4;k++){const w=W.getComponent(i,k);if(w){const j=K.getComponent(i,k)*16;y+=w*(b[j+1]*P.getX(i)+b[j+5]*P.getY(i)+b[j+9]*P.getZ(i)+b[j+13])}}if(y<lo){lo=y;at=K.getComponent(i,0)}}return[lo/S0,at]};
const seg=(m,a,b)=>[[0,1,2].map(i=>m.wp[a*3+i]/S0),[0,1,2].map(i=>m.wp[b*3+i]/S0)],near=(A,B)=>{let d=9;for(let i=0;i<=8;i++)for(let k=0;k<=8;k++){const p=A[0].map((v,n)=>v+(A[1][n]-v)*i/8),q=B[0].map((v,n)=>v+(B[1][n]-v)*k/8);d=Math.min(d,H(p[0]-q[0],p[1]-q[1],p[2]-q[2]))}return d};
const PARTS=[['trunk',0,11,.13],['head',12,13,.10],['thighL',1,2,.075],['thighR',5,6,.075],['shinL',2,3,.05],['shinR',6,7,.05]];
for(const[k]of t.PLAYS){t.setPlay(k);const P=t.play;if(!t.TC){o.push(k+': no tackle');continue}const C=t.men[P.car],D=t.men[P.by],r={lo:[0,'',0],sunk:0,n:0,thru:0,worst:[0,'',0],bend:0,pop:[0,'',0],ball:9,down:null};let pv=null;
 for(let T=1/60;T<t.LEN;T+=1/60){t.stepTo(T);const g=T+t.SN-t.HOLD;if(g<t.TC-.1){pv=null;continue}const u=+(g-t.TC).toFixed(2);r.n++;const F=t.TK&&t.TK.F;if(F&&F[0].down!=null)r.down=F[0].down.toFixed(2);
  for(const m of[C,D]){if(r.n%3===0){const[l,a]=low(m);if(l<-.05)r.sunk++;if(l<r.lo[0])r.lo=[+l.toFixed(3),m.id+' bone '+a,u]}
   for(const[a,b,c,lim]of[[1,2,3,.62],[5,6,7,.62],[14,15,16,.30],[17,18,19,.30]]){const d=H(...[0,1,2].map(i=>m.wp[a*3+i]-m.wp[c*3+i]))/m.S;if(d<lim*.42)r.bend++}
   if(pv){const q=pv[m.id];for(let j=0;j<20;j++){const v=H(...[0,1,2].map(i=>m.wp[j*3+i]-q[j*3+i]))*60/S0;if(v>r.pop[0])r.pop=[+v.toFixed(1),m.id+' joint '+j,u]}}}
  let bad=0;for(const[n,a,b,x]of PARTS)for(const[q,c,d,y]of PARTS){const e=x+y-near(seg(C,a,b),seg(D,c,d));if(e>.05)bad=1;if(e>r.worst[0])r.worst=[+e.toFixed(2),n+' in '+q,u]}r.thru+=bad;
  r.ball=Math.min(r.ball,t.G.ball.y/S0);pv={[C.id]:C.wp.slice(),[D.id]:D.wp.slice()}}
 const s=t.spot(t.END),R=t.RUNS[k],up=R.ids.map((m,i)=>'getting up from '+(R.F[i].t2||0).toFixed(1)+' '+(m.own&&m.own.up?'up '+(R.t-m.own.t+(m.own.upAt||0)).toFixed(1)+'s':'NOT UP'));
 o.push(k+': down '+r.down+'s after the hit, '+up.join(' / ')+' | lowest '+r.lo.join(' ')+', sunk over .05 '+Math.round(300*r.sunk/r.n/2)+'% | through each other '+Math.round(100*r.thru/r.n)+'%, worst '+r.worst.join(' ')+' | over-bent '+r.bend+' | fastest part '+r.pop.join(' ')+' | ball lowest '+r.ball.toFixed(2)+' | yards from the sim spot '+((s[1]-R.dn[2])).toFixed(1))}
return o.join('\n')})()
