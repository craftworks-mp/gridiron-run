const N=__N__,out={},err={};const kinds=Object.keys(__K).filter(k=>!['any','big','run2','qbhit','oobhit','moves'].includes(k));const med=a=>{a=a.slice().sort((x,y)=>x-y);return a.length?+a[Math.floor(a.length/2)].toFixed(2):null},p95=a=>{a=a.slice().sort((x,y)=>x-y);return a.length?+a[Math.floor(a.length*.95)].toFixed(2):null};
const S0=CG.S0,NB=15;let ms0=CG.ms.length;
for(const k of kinds){const L=__L.filter(e=>(cgCan(e)||cgKCan(e))&&__K[k](e)).slice(0,N),R={n:0,fail:0,slide:[],low:[],ballJump:[],ballJumpT:{},hipJump:[],yaw:[],endOff:[],who:{}};out[k]=R;
  for(const e of L){V.mine=true;V.los=e.yl;const h=cgKCan(e)?cgKick(e,e.yl):cgBuild(e);if(!h){R.fail++;continue}try{await h.ready}catch(x){R.fail++;const m=String(x).slice(0,160);err[m]=(err[m]||0)+1;continue}R.n++;const c=h.clip,HZ=60;let bj=0,bt=0,hj=0,hw='';
    for(let i=1;i<c.nE;i++){const a=c.ball.p,d=Math.hypot(a[i*3]-a[i*3-3],a[i*3+1]-a[i*3-2],a[i*3+2]-a[i*3-1])*HZ;const t=i/HZ;if(d>bj&&!(c.MODE==='pass'&&t>=c.THR-.02&&t<=c.ARR+.02)&&t>c.SN+.02&&t<c.LT){bj=d;bt=t}if(!isFinite(d)){bj=999;bt=t}}
    R.ballJump.push(bj);if(bj>22){const q=(bt-c.SN<.4?'snap':Math.abs(bt-c.ARR)<.2?'take':Math.abs(bt-c.TC)<.5?'hit':'other');R.ballJumpT[q]=(R.ballJumpT[q]||0)+1}
    let sl=[],low=0;for(const id in c.men){const P=c.men[id].P;for(let i=1;i<c.nE;i++){const d=Math.hypot(P[i*45]-P[i*45-45],P[i*45+2]-P[i*45-43])*HZ;if(d>hj){hj=d;hw=id+'@'+(i/HZ-c.SN).toFixed(1)}}
      let s=0;for(const j of[5,8]){for(let i=1;i<c.nE;i++){const y=P[(i*NB+j)*3+1],y0=P[((i-1)*NB+j)*3+1];if(y<.13&&y0<.13&&i/HZ<c.TC-.3)s+=Math.hypot(P[(i*NB+j)*3]-P[((i-1)*NB+j)*3],P[(i*NB+j)*3+2]-P[((i-1)*NB+j)*3+2])}}sl.push(s);
      for(let i=0;i<c.nE;i+=3)for(let j=0;j<NB;j++)low=Math.min(low,P[(i*NB+j)*3+1])}
    R.slide.push(med(sl));R.low.push(low);R.hipJump.push(hj);if(hj>17)R.who[hw]=1;
    if(c.HIT){const i=Math.min(c.nE-1,Math.round((c.TC+1)*HZ));const nl=e.yl+(e.yards||0);R.endOff.push(Math.abs((62-c.ball.p[i*3+2])-nl))}}
  out[k]={n:R.n,fail:R.fail,'feet slide med':med(R.slide),'lowest':Math.min(0,...R.low).toFixed(2),'ball yd/s med,p95':[med(R.ballJump),p95(R.ballJump)],'fast ball at':R.ballJumpT,'hips yd/s med,p95':[med(R.hipJump),p95(R.hipJump)],'fast hips':Object.keys(R.who).slice(0,4),'ball off spot med,p95':[med(R.endOff),p95(R.endOff)]}}
return {out,err,ms:[med(CG.ms),p95(CG.ms)]}
