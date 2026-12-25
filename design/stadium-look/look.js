// Stadium looks for the 12/24 stills. Not loaded by the game: tools/stadium_stills.py injects it into a frozen frame.
// It swaps four parts of drawFrame (backdrop, field, players, weather layer) and leaves the camera, players, overlays and HUD alone.
window.LOOKS=(()=>{
const D=()=>cv.width/W, mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c};
const rngOf=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hex=h=>{const n=parseInt(h.slice(1,7),16);return[n>>16,n>>8&255,n&255]},rgb=(c,k=1,a=1)=>`rgba(${c.map(v=>Math.max(0,Math.min(255,v*k|0))).join(',')},${a})`;
const cl=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const HOME=['#0C2340','#4B92DB','#f2f5fa'],AWAY=['#A71930','#f4f5f7'];

const LK={
  // 1 · clean network prime time: bright even light, fresh two-way mowing, full house in blocks of color
  prime:{sky:['#050b1e','#13275a'],grass:[[40,102,48],[60,134,64]],stripe:.17,cross:.035,wear:.12,mud:[116,104,62],paint:.95,
    light:'even',amb:[1.04,1.06,1.05],crowd:1.0,crowdBlur:.25,phones:0,secMix:.8,lamp:'#f4f8ff',glow:.8,beam:.05,haze:.05,
    sh:[[-.62,.30,.22],[.62,.30,.22],[-.42,-.2,.10],[.42,-.2,.10]],shBlur:.5,rim:.5,shine:.85,body:.16,vig:.2,led:'#5fb0ff',grade:null,ez:.92},
  // 2 · dark bowl, hard light: phones in the stands, light pools on the grass, long shadows, haze in the beams
  lights:{sky:['#010207','#050a1c'],grass:[[30,88,42],[50,134,62]],stripe:.13,cross:0,wear:.3,mud:[96,88,56],paint:.95,
    light:'pool',amb:[1.0,1.03,1.08],crowd:.34,crowdBlur:.4,phones:.05,secMix:.85,lamp:'#e8f1ff',glow:1.35,beam:.16,haze:.06,
    sh:[[-.42,1.0,.44],[.42,1.0,.44]],shBlur:.9,rim:1,shine:1.1,body:.42,vig:.62,led:'#4B92DB',grade:'#0a1c4a',ez:.88},
  // 3 · late December: chewed-up middle, mud and divots, warm older lamps, mist, a bundled-up crowd
  december:{sky:['#0a0b12','#2a2734'],grass:[[56,84,40],[82,116,54]],stripe:.07,cross:0,wear:1,mud:[94,74,52],paint:.74,
    light:'warm',amb:[1.04,.99,.90],crowd:.66,crowdBlur:.3,phones:.004,secMix:.55,lamp:'#ffe6b0',glow:1.15,beam:.11,haze:.20,
    sh:[[-.7,.55,.32],[.62,.5,.24]],shBlur:1.2,rim:.55,shine:.8,body:.26,vig:.42,led:'#ffb84a',grade:'#3a2508',ez:.7,breath:1,coats:1}};

// ---- ground helpers -------------------------------------------------------------------------------------------------
const inv=y=>{const b=BB(),h0=H0(),u=(b-y)/(b-h0),t=(1/(1-u/1.75)-1)/.9;return{f:32*t-8,w:W*1.436-W*.846*u}};
const vs=y=>{const s=(0.75+0.95*(y-H0())/(BB()-H0()))*Math.min(1.15,W/390)*.92;return s*37/2.05}; // upright pixels per yard, the players' own scale
const hsh=(x,y)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const noi=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),u=x-xi,v=y-yi,a=u*u*(3-2*u),b=v*v*(3-2*v);return mix(mix(hsh(xi,yi),hsh(xi+1,yi),a),mix(hsh(xi,yi+1),hsh(xi+1,yi+1),a),b)};
const fbm=(x,y)=>noi(x,y)*.5+noi(x*2.1+9,y*2.1+4)*.3+noi(x*4.3+3,y*4.3+7)*.2;

// white (and colored) paint in the game's own projection, kept apart from the grass so wear can chew through it
function paintLayer(L){const d=D(),c=mk(W*d,H*d),x=c.getContext('2d');x.scale(d,d);const cam=V.cam;
  const q=(x0,x1,a0,a1)=>{const p=[P(x0,a0-cam),P(x1,a0-cam),P(x1,a1-cam),P(x0,a1-cam)];x.beginPath();p.forEach((v,i)=>i?x.lineTo(...v):x.moveTo(...v));x.closePath();x.fill()};
  x.fillStyle=rgb(hex(V.mine?V.oc[0]:YOU[0]),1.05,L.ez);q(0,53.3,100,110);
  x.fillStyle='#fff';q(-2,0,cam-14,112);q(53.3,55.3,cam-14,112);q(-2,55.3,110,112);
  // end zone name: painted letters with an outline
  {const t=String(V.opp.short).toUpperCase(),[xl,y]=P(4,105-cam),[xr]=P(49.3,105-cam),[,y1]=P(C,101.4-cam),[,y2]=P(C,108.6-cam);x.save();x.font=BCF('italic 800',100);const tw=x.measureText(t).width,sy=(y1-y2)/72,sx=Math.min((xr-xl)/tw,sy*2.6);
    x.translate((xl+xr)/2,y);x.scale(sx,sy);x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.lineWidth=9;x.strokeStyle='#081226';x.strokeText(t,0,0);x.fillStyle='#fff';x.fillText(t,0,0);x.restore()}
  for(let ay=0;ay<=100;ay+=5){const f=ay-cam;if(f<-13)continue;const g=ay===0||ay===100,h=g?.24:.11;x.fillStyle='#fff';q(0,53.3,ay-h,ay+h);
    if(ay%10===0&&ay>0&&ay<100){const n=ay>50?100-ay:ay,[x1,y1]=P(6.5,f),[x2]=P(46.8,f),s=Math.max(11,(y1-H0())/(BB()-H0())*26+13);x.font=BCF('italic 800',s);x.textAlign='center';const nn=String(n).split('').join(' ');x.fillText(nn,x1,y1-3);x.fillText(nn,x2,y1-3)}}
  for(let ay=1;ay<100;ay++){if(ay%5===0||ay-cam<-13)continue;for(const hx of[.6,23.6,29.7,52.7])q(hx-.38,hx+.38,ay-.07,ay+.07)}
  // dashed team-area line
  x.fillStyle='#ffd23f';for(let a=Math.floor(cam)-12;a<80;a+=2){q(-3.1,-2.7,a,a+1.1);q(56,56.4,a,a+1.1)}
  return c}

// grass, per pixel: blades, mowing, wear, paint, light. In the game this would be baked once per field, not run per frame.
function turf(L){const d=D(),w=cv.width,yT=Math.floor(P(C,118-V.cam)[1]*d),yB=cv.height,h=yB-yT,im=new ImageData(w,h),o=im.data,pc=paintLayer(L).getContext('2d').getImageData(0,yT,w,h).data,cam=V.cam;
  const g0=L.grass[0],g1=L.grass[1],led=hex(L.led);
  for(let j=0;j<h;j++){const y=(j+yT)/d,{f,w:ww}=inv(y),ay=f+cam,yy=inv(y+1/d).f,fp=Math.abs(f-yy),near=cl((y-H0())/(BB()-H0()),0,1),far=cl(1-near,0,1);
    const st=Math.floor((ay+200)/5)%2,ed=Math.abs(((ay+200)%5)/5-.5)*2,sk=(st?1:-1)*ss(1.0,.93,ed);
    for(let i=0;i<w;i++){const fx=26.65+(i/d-W/2)*53.3/ww,k=(j*w+i)*4;
      // blades: tall thin cells near the camera, melting into a soft mottle far away
      const bl=(hsh(i,(j/ (2+near*5)+hsh(i,7)*9)|0)-.5)*(.06+.13*near),mot=(fbm(fx*.55,ay*.35)-.5)*.26+(noi(fx*2.6,ay*1.7)-.5)*.13;
      const cr=L.cross*((Math.floor((fx+40)/5.33)%2)?1:-1),v=1+bl+mot+sk*L.stripe+cr,t=.25+.6*near+(st?.1:0);
      let r=mix(g0[0],g1[0],t)*v,g=mix(g0[1],g1[1],t)*v,b=mix(g0[2],g1[2],t)*v;
      // wear: between the hashes, in front of the goal line, where the linemen dig in
      const n0=noi(fx*.12+3,ay*.16+8),inF=fx>-2&&fx<55.3&&ay<110,mid=Math.exp(-Math.pow((fx-26.65-(n0-.5)*9)/8.5,2)),gl=Math.exp(-Math.pow((ay-97)/6,2))*Math.exp(-Math.pow((fx-26.65)/14,2)),sd=Math.exp(-Math.pow((fx<26?fx+5:fx-58.3)/2.4,2))*.75;
      const n1=fbm(fx*.42+5,ay*.55+2),n2=noi(fx*3.1,ay*3.6);let wr=((mid*.72+gl*.5+sd)*L.wear)*1.35*ss(.40,.68,n1*.66+n2*.34+(mid+gl)*.06*L.wear);
      if(L.wear>.6){const dv=noi(fx*1.35+40,ay*1.9+11);if(dv>.76)wr=Math.max(wr,(dv-.76)*4*(.35+mid))}
      wr=cl(wr,0,.92);const mv=.74+.5*n2+bl*1.5;r=mix(r,L.mud[0]*mv,wr);g=mix(g,L.mud[1]*mv,wr);b=mix(b,L.mud[2]*mv,wr);
      if(!inF){const q=.72;r*=q;g*=q;b*=q}
      // paint: soaks into the blades, scuffed off where the grass is gone
      const pa=pc[k+3]/255;if(pa>0){const p=pa*L.paint*(1-wr*(L.wear>.6?.85:.5))*(.9+bl*1.3)*(.93+(n2-.5)*(.2+L.wear*.5));const pp=cl(p,0,1);r=mix(r,pc[k]*.96,pp);g=mix(g,pc[k+1]*.97,pp);b=mix(b,pc[k+2]*.98,pp)}
      // light
      let l=1,lr=L.amb[0],lg=L.amb[1],lb=L.amb[2];const cx0=(fx-26.65)/26.65;
      if(L.light==='even')l=1.05-.10*cx0*cx0-.06*far+.05*Math.exp(-Math.pow((ay-cam-14)/14,2));
      else if(L.light==='pool'){const a=ay-cam,p1=Math.exp(-(Math.pow((fx-15)/15,2)+Math.pow((a-13)/13,2))),p2=Math.exp(-(Math.pow((fx-39)/15,2)+Math.pow((a-13)/13,2))),p3=Math.exp(-(Math.pow((fx-26.6)/22,2)+Math.pow((a-32)/9,2)));l=.36+1.0*Math.min(1,(p1+p2)*.82+p3*.62)}
      else{const a=ay-cam,p=Math.exp(-(Math.pow((fx-20)/26,2)+Math.pow((a-12)/20,2)));l=.52+.52*p;const c=cl((fx+4)/60,0,1);lr*=1.05-.07*c;lb*=.94+.14*c}
      // the LED wall spills a little color on the grass behind the end line
      const sp=Math.exp(-Math.max(0,117.5-ay)/3.2)*.34;
      o[k]=r*l*lr+led[0]*sp*.5;o[k+1]=g*l*lg+led[1]*sp*.5;o[k+2]=b*l*lb+led[2]*sp*.5;o[k+3]=255}}
  const c=mk(w,h);c.getContext('2d').putImageData(im,0,0);return{c,yT}}

// ---- the bowl ---------------------------------------------------------------------------------------------------------
function wallPath(){const pts=[],x0=-10.5,x1=63.8,aB=118,r=7,cam=V.cam;for(let a=cam+2;a<aB-r;a+=.5)pts.push([x0,a,-1,0]);
  for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;pts.push([x0+r-r*Math.cos(t),aB-r+r*Math.sin(t),-Math.cos(t),Math.sin(t)])}
  for(let x=x0+r+.5;x<x1-r;x+=.5)pts.push([x,aB,0,1]);
  for(let i=0;i<=10;i++){const t=i/10*Math.PI/2;pts.push([x1-r+r*Math.sin(t),aB-r+r*Math.cos(t),Math.sin(t),Math.cos(t)])}
  for(let a=aB-r;a>cam+2;a-=.5)pts.push([x1,a,1,0]);return pts}
const up=(p,dep,z)=>{const[x,y]=P(p[0]+p[2]*dep,p[1]+p[3]*dep-V.cam);return[x,y-z*vs(P(p[0],p[1]-V.cam)[1])]};
function bowl(x,L){const R=rngOf(77),path=wallPath(),band=(d0,z0,d1,z1,fill)=>{x.beginPath();path.forEach((p,i)=>{const q=up(p,d0,z0);i?x.lineTo(...q):x.moveTo(...q)});path.slice().reverse().forEach(p=>x.lineTo(...up(p,d1,z1)));x.closePath();x.fillStyle=fill;x.fill()};
  const WZ=1.35,RISE=.225,DEP=.34,decks=[{n:15,d:0,z:WZ},{n:12,d:7.4,z:WZ+15*RISE+1.25}];
  const lit=L.crowd,fan=(X,Y,s,col,k,raise,skin)=>{x.fillStyle=rgb(col,k);x.beginPath();x.roundRect(X-s*.5,Y-s*.8,s,s*1.05,s*.32);x.fill();
    if(raise){x.strokeStyle=rgb(L.coats?col:skin,k);x.lineWidth=s*.24;x.beginPath();x.moveTo(X-s*.42,Y-s*.6);x.lineTo(X-s*.6,Y-s*1.75);x.moveTo(X+s*.42,Y-s*.6);x.lineTo(X+s*.55,Y-s*1.8);x.stroke()}
    x.fillStyle=rgb(skin,k*.82);x.beginPath();x.arc(X,Y-s*1.12,s*.34,0,7);x.fill()};
  const SK=[[236,190,155],[198,140,100],[141,90,59],[92,58,38]],COAT=[[70,74,86],[96,74,56],[44,52,70],[120,110,96],[38,40,46]],hc=HOME.map(hex),ac=AWAY.map(hex);const phones=[];
  // cumulative screen length, so fans sit at even gaps however the wall bends away
  const layer=(dk,di)=>{const zTop=dk.z+dk.n*RISE,dTop=dk.d+dk.n*DEP;band(dk.d-.4,dk.z-.2,dTop+.6,zTop+.35,rgb([16,24,46],.55+.5*lit));
    for(let r=dk.n-1;r>=0;r--){const pts=path.map(p=>up(p,dk.d+r*DEP,dk.z+r*RISE));let len=0,next=R()*2;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],sl=Math.hypot(b[0]-a[0],b[1]-a[1]);
        while(next<=len+sl){const t=(next-len)/(sl||1),X=mix(a[0],b[0],t),Y=mix(a[1],b[1],t),sz=mix(2.9,3.7,cl((Y-150)/200,0,1))*(di?.92:1);next+=sz*1.02;if(X<-4||X>W+4||Y<60)continue;
          // sections follow the wall; aisles between them
          const u=(i-1+t)/(pts.length-1),sec=u*27,sn=Math.floor(sec),fr=sec-sn;if(fr<.05)continue;
          const vis=sn>=19&&sn<=20&&di===0,blk=[0,1,0,2,1,0,1,2,0][(sn+di*4)%9];let col,q=R();
          if(vis)col=q<.8?ac[0]:ac[1];else if(q<L.secMix)col=hc[blk];else if(q<L.secMix+.1)col=hc[(blk+1)%3];else col=L.coats?COAT[R()*5|0]:[[210,214,222],[60,72,104],[36,46,74],[170,60,64]][R()*4|0];
          if(blk===0&&!vis&&col===hc[0])col=[28,62,122];
          const k=lit*(.72+.42*R())*(di?.78:1)*(.78+.3*r/dk.n);fan(X+(R()-.5)*.5,Y+(R()-.5)*1.7,sz,col,k,R()<(L.coats?.07:.13),SK[R()*4|0]);
          if(R()<L.phones)phones.push([X,Y-sz*1.4])}len+=sl}}};
  layer(decks[1],1);
  // upper-deck face with a ribbon board
  const zr=decks[0].z+15*RISE+.2;band(6.6,zr-.05,6.6,zr+.95,'#0a1226');band(6.6,zr+.18,6.6,zr+.74,L.led);
  layer(decks[0],0);
  // field wall with an LED board
  band(0,0,0,WZ,'#070d1c');band(0,.18,0,WZ-.22,'#0b1c3c');band(0,WZ-.14,0,WZ,rgb([190,200,220],.35+.6*lit));
  return{phones,zr,WZ}}
function ribbon(x,L,B){const txt=(s,fx,ay,z,dep,h,col)=>{const p=[fx,ay,0,1],[X,Y]=up(p,dep,z);x.font=BCF('italic 800',h);x.textAlign='center';x.textBaseline='middle';x.fillStyle=col;x.fillText(s,X,Y)};
  x.save();for(const[fx,s]of[[-1,'MAKE SOME NOISE'],[26.65,'GRIDIRON'],[54,'MAKE SOME NOISE']])txt(s,fx,118,B.zr+.45,6.6,6.6,'#06101f');
  for(const[fx,s]of[[5,'FIRST DOWN'],[26.65,'HOME OF THE GRIDIRON'],[48,'FIRST DOWN']])txt(s,fx,118,.66,0,9.5,L.led);x.restore()}

// ---- sprites: one player drawn alone, so it can cast a shadow and catch light -------------------------------------------
function sprite(a){const[,px,py,s,o]=a,d=D(),R=Math.ceil(62*s),c=mk(R*2*d,R*2*d),x=c.getContext('2d');x.scale(d,d);let hel=null;
  x.ellipse=()=>{delete x.ellipse}; // skip the rig's stock oval shadow (its first ellipse)
  const cr=x.createRadialGradient.bind(x);x.createRadialGradient=(x0,y0,r0,x1,y1,r1)=>{hel=[x1,y1,r1/1.05];return cr(x0,y0,r0,x1,y1,r1)};
  const ay=R*1.62;R0(x,R,ay,s,Object.assign({},o,{lod:false}));return{c,R,ay,px,py,s,hel,o}}
let R0=null;
const tmp=(w,h,f)=>{const c=mk(w,h);f(c.getContext('2d'));return c};
function lightUp(q,L){const d=D(),{c,R,ay,s,hel}=q,x=c.getContext('2d'),w=c.width,h=c.height;
  const rim=(dx,dy,col,al)=>{const r=tmp(w,h,t=>{t.drawImage(c,0,0);t.globalCompositeOperation='destination-out';t.drawImage(c,dx*d,dy*d);t.globalCompositeOperation='source-in';t.fillStyle=col;t.fillRect(0,0,w,h)});return[r,al]};
  const e=Math.max(.7,1.15*s),rims=[rim(e,e*.9,L.lamp,L.rim*.8),rim(-e,e*.9,L.lamp,L.rim*.8)];
  x.save();x.globalCompositeOperation='source-atop';const g=x.createLinearGradient(0,ay-40*s,0,ay);g.addColorStop(0,'rgba(4,8,24,0)');g.addColorStop(1,`rgba(4,8,24,${L.body})`);x.fillStyle=g;x.fillRect(0,0,w,h);
  if(L.grade){x.globalAlpha=.10;x.fillStyle=L.grade;x.fillRect(0,0,w,h);x.globalAlpha=1}x.restore();
  x.save();x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='lighter';for(const[r,al]of rims){x.globalAlpha=al*.48;x.drawImage(r,0,0)}x.restore();
  if(hel){const[hx,hy,hr]=hel,k=L.shine;x.save();x.globalCompositeOperation='source-atop';
    // sky-dark lower shell, then the light banks mirrored across the crown
    const dk=x.createLinearGradient(0,hy-hr,0,hy+hr);dk.addColorStop(.35,'rgba(0,0,8,0)');dk.addColorStop(1,`rgba(0,0,8,${.32*k})`);x.fillStyle=dk;x.fillRect(hx-hr,hy-hr,hr*2,hr*1.7);
    for(const sd of[-1,1]){const sx=hx+sd*hr*.42,sy=hy-hr*.5,gg=x.createRadialGradient(sx,sy,0,sx,sy,hr*.40);gg.addColorStop(0,rgb([255,255,255],1,cl(.9*k,0,1)));gg.addColorStop(.35,rgb(hex(L.lamp),1,.38*k));gg.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gg;x.fillRect(hx-hr*1.2,hy-hr*1.2,hr*2.4,hr*2.4)}
    x.strokeStyle=rgb([255,255,255],1,cl(.6*k,0,.9));x.lineWidth=Math.max(.5,hr*.10);x.lineCap='round';x.beginPath();x.ellipse(hx,hy,hr*.78,hr*.76,0,Math.PI*1.2,Math.PI*1.8);x.stroke();x.restore()}}
function shadows(list,L){const d=D();for(const[sx,sy,al]of L.sh){const lay=tmp(cv.width,cv.height,t=>{for(const q of list){t.save();const sil=q.sil||(q.sil=tmp(q.c.width,q.c.height,u=>{u.drawImage(q.c,0,0);u.globalCompositeOperation='source-in';u.fillStyle='#01060a';u.fillRect(0,0,q.c.width,q.c.height)}));
      // the body's up direction laid down on the grass, away from that bank of lights
      const spread=(q.px-W/2)/W*.7;t.setTransform(1,0,-(sx+spread*Math.sign(sy)),-sy*.62,q.px*d,q.py*d);t.drawImage(sil,-q.R*d,-q.ay*d);t.restore()}});
    cx.save();cx.setTransform(1,0,0,1,0,0);cx.filter=`blur(${L.shBlur*d}px)`;cx.globalAlpha=al;cx.drawImage(lay,0,0);cx.restore()}
  cx.save();for(const q of list){const g=cx.createRadialGradient(0,0,0,0,0,12*q.s);g.addColorStop(0,'rgba(0,4,2,.55)');g.addColorStop(1,'rgba(0,4,2,0)');cx.save();cx.translate(q.px,q.py);cx.scale(1,.3);cx.fillStyle=g;cx.fillRect(-13*q.s,-13*q.s,26*q.s,26*q.s);cx.restore()}cx.restore()}
const put=q=>{const d=D();cx.save();cx.drawImage(q.c,q.px-q.R,q.py-q.ay,q.c.width/d,q.c.height/d);cx.restore()};

// ---- sidelines ----------------------------------------------------------------------------------------------------------
function box(x,fx0,fx1,a0,a1,z0,z1,top,side,front){const cam=V.cam,g=(fx,a,z)=>{const[X,Y]=P(fx,a-cam);return[X,Y-z*vs(Y)]},poly=(p,f)=>{x.beginPath();p.forEach((v,i)=>i?x.lineTo(...v):x.moveTo(...v));x.closePath();x.fillStyle=f;x.fill()};
  const inx=fx1<26?fx1:fx0;poly([g(inx,a0,z0),g(inx,a1,z0),g(inx,a1,z1),g(inx,a0,z1)],side);poly([g(fx0,a0,z0),g(fx1,a0,z0),g(fx1,a0,z1),g(fx0,a0,z1)],front);poly([g(fx0,a0,z1),g(fx1,a0,z1),g(fx1,a1,z1),g(fx0,a1,z1)],top)}
function sideline(L){const R=rngOf(5),out=[],k=mix(.55,1,cl(L.crowd,0,1)),c=(h,m=1)=>rgb(hex(h),k*m);
  for(const s of[-1,1]){const X=v=>s<0?-v:53.3+v,col=s<0?HOME[1]:AWAY[0];
    for(let a=103;a>=74;a-=8.5){const a0=a-6.6,f=(u,v)=>s<0?[X(v),X(u)]:[X(u),X(v)];
      {const[p,q]=f(6.6,7.5);box(cx,p,q,a0,a,.0,.42,c('#dfe5ee'),c('#8d97a8'),c('#a9b3c4'))}
      {const[p,q]=f(7.5,7.8);box(cx,p,q,a0,a,.0,1.05,c(col,1.1),c(col,.85),c(col,.7))}
      {const[p,q]=f(5.3,5.9);box(cx,p,q,a0-1.4,a0-.8,0,.75,c('#ff8a2a'),c('#e8690f'),c('#ff7a1a'))}}}
  const kit=[V.myK,V.opK],skin=['#8d5a3b','#6c432c','#e3b08a','#c98e66','#4e3020'];
  for(const s of[-1,1])for(let i=0;i<17;i++){const a=108-i*2.05+R()*1.2;if(a<76)break;const off=2.9+R()*2.6,fx=s<0?-off:53.3+off,[px,py]=P(fx,a-V.cam);if(px<-14||px>W+14)continue;const sc=(0.75+0.95*(py-H0())/(BB()-H0()))*Math.min(1.15,W/390)*.92*.97,big=R()<.3;
    out.push({args:[null,px,py,sc,Object.assign({},kit[s<0?0:1],{num:10+(R()*88|0),lk:{skin:skin[R()*5|0],hc:'#16110d',hair:R()<.3?'locks':'short',beard:'none',vis:R()<.3?'smoke':'none',slv:L.coats?'long':'short',glv:'white',cleat:'#151515'},pose:R()<.2?'point':'set',ph:R()*6,yaw:(s<0?1:-1)*(1.15+R()*.7),cam:.32,ht:big?77:73,wt:big?305:205})]})}
  return out}
function pylons(){for(const a of[110,100])for(const fx of[-.25,53.55]){const[X,Y]=P(fx,a-V.cam),h=.78*vs(Y),w=h*.36;cx.fillStyle='#0005';cx.beginPath();cx.ellipse(X,Y,w*1.1,w*.4,0,0,7);cx.fill();const g=cx.createLinearGradient(X-w/2,0,X+w/2,0);g.addColorStop(0,'#ffb066');g.addColorStop(.5,'#ff7a1a');g.addColorStop(1,'#c24a00');cx.fillStyle=g;cx.beginPath();cx.roundRect(X-w/2,Y-h,w,h,.8);cx.fill();cx.fillStyle='#fff9';cx.fillRect(X-w/2,Y-h*.78,w,h*.14)}
  // first-down stick on the near sideline
  const f=V.los+V.togo;if(f<100){const[X,Y]=P(-2.6,f-V.cam),h=2.5*vs(Y);cx.strokeStyle='#ff7a1a';cx.lineWidth=2.4;cx.beginPath();cx.moveTo(X,Y);cx.lineTo(X,Y-h);cx.stroke();cx.fillStyle='#ff7a1a';cx.beginPath();cx.arc(X,Y-h-3.2,5,0,7);cx.fill();cx.fillStyle='#fff';cx.fillRect(X-1,Y-h-5.4,2,4.4)}}
function posts(){const gp=110.4-V.cam,[l,yb]=P(23.6,gp),[r]=P(29.7,gp),[m]=P(C,gp),v=vs(yb),bar=yb-2.2*v,top=bar-5.2*v,tube=(x0,y0,x1,y1,w)=>{for(const[c,k]of[['#8a6a00',1],['#ffd23f',.72],['#fff3b8',.25]]){cx.strokeStyle=c;cx.lineWidth=w*k;cx.lineCap='round';cx.beginPath();cx.moveTo(x0,y0);cx.lineTo(x1,y1);cx.stroke()}},e=6;
  tube(m,yb-1,m,bar,4.2);tube(l-e,bar,r+e,bar,3.4);tube(l-e,bar,l-e,top,2.6);tube(r+e,bar,r+e,top,2.6);cx.fillStyle='#1f4fa8';cx.beginPath();cx.roundRect(m-3.6,yb-1.25*v,7.2,1.25*v,2);cx.fill()}

// ---- light ----------------------------------------------------------------------------------------------------------------
const BANKS=()=>[[W*.075,95],[W*.30,92],[W*.70,92],[W*.925,95]];
function lamps(x){const L=cur;BANKS().forEach(([bx,by],n)=>{x.fillStyle='#0a0f1c';x.beginPath();x.roundRect(bx-18,by-9,36,17,2);x.fill();for(let i=0;i<6;i++)for(let j=0;j<3;j++){x.fillStyle='#fff';x.beginPath();x.arc(bx-14+i*5.6,by-5+j*5,1.9,0,7);x.fill()}})}
function glow(){const L=cur,c=hex(L.lamp);cx.save();cx.globalCompositeOperation='lighter';
  BANKS().forEach(([bx,by],n)=>{for(const[r,a]of[[W*.07,.75],[W*.2,.30],[W*.5,.12]]){const g=cx.createRadialGradient(bx,by,0,bx,by,r);g.addColorStop(0,rgb(c,1,cl(a*L.glow,0,1)));g.addColorStop(.4,rgb(c,1,a*L.glow*.32));g.addColorStop(1,rgb(c,1,0));cx.fillStyle=g;cx.fillRect(bx-r,by-r,r*2,r*2)}
    // lens streak
    const g=cx.createLinearGradient(bx-W*.3,0,bx+W*.3,0);g.addColorStop(0,rgb(c,1,0));g.addColorStop(.5,rgb(c,1,cl(.42*L.glow,0,1)));g.addColorStop(1,rgb(c,1,0));cx.fillStyle=g;cx.fillRect(bx-W*.3,by-.8,W*.6,1.6)});
  // beams, drawn small and scaled up so their edges stay soft
  const q=.25,b=tmp(W*q,H*q,t=>{t.scale(q,q);t.globalCompositeOperation='lighter';BANKS().forEach(([bx,by],n)=>{const tx=W*[.42,.62,.38,.58][n],ty=H*[.62,.52,.52,.62][n],dx=tx-bx,dy=ty-by,l=Math.hypot(dx,dy),nx=-dy/l,ny=dx/l,w1=W*.17,g=t.createLinearGradient(bx,by,tx,ty);g.addColorStop(0,rgb(c,1,L.beam*1.5));g.addColorStop(.5,rgb(c,1,L.beam*.6));g.addColorStop(1,rgb(c,1,0));t.fillStyle=g;t.beginPath();t.moveTo(bx-nx*9,by-ny*9);t.lineTo(bx+nx*9,by+ny*9);t.lineTo(tx+nx*w1,ty+ny*w1);t.lineTo(tx-nx*w1,ty-ny*w1);t.closePath();t.fill()})});
  cx.filter='blur(7px)';cx.drawImage(b,0,0,W,H);cx.filter='none';
  // haze hanging over the far end
  const n=tmp(W*q,H*q,t=>{const im=t.createImageData(Math.ceil(W*q),Math.ceil(H*q));for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){const Y=y/q/H,v=fbm(x*.045,y*.09+3),a=ss(.12,.27,Y)*(1-ss(.34,.66,Y)),k=(y*im.width+x)*4;im.data[k]=c[0];im.data[k+1]=c[1];im.data[k+2]=c[2];im.data[k+3]=255*L.haze*a*(.35+1.3*v)}t.putImageData(im,0,0)});
  cx.imageSmoothingQuality='high';cx.drawImage(n,0,0,W,H);cx.restore();
  // edges fall off
  const g=cx.createRadialGradient(W/2,H*.5,W*.35,W/2,H*.5,H*.62);g.addColorStop(0,'rgba(2,5,16,0)');g.addColorStop(1,`rgba(2,5,16,${L.vig})`);cx.fillStyle=g;cx.fillRect(0,0,W,H);
  if(L.breath){cx.save();cx.globalCompositeOperation='lighter';for(const q of queue.main){if(!q.hel||hsh(q.px|0,3)<.45)continue;const X=q.px-q.R+q.hel[0]+(hsh(q.px|0,9)-.5)*10*q.s,Y=q.py-q.ay+q.hel[1]+q.hel[2]*.4,r=9*q.s,h=cx.createRadialGradient(X,Y,0,X,Y,r);h.addColorStop(0,'rgba(255,246,228,.20)');h.addColorStop(1,'rgba(255,246,228,0)');cx.fillStyle=h;cx.fillRect(X-r,Y-r,r*2,r*2)}cx.restore()}}

let cur=null,queue={main:[]},B=null;
const H4={
  back(){const L=cur,d=D(),c=mk(cv.width,H*.42*d),x=c.getContext('2d');x.scale(d,d);const g=x.createLinearGradient(0,60,0,H*.26);g.addColorStop(0,L.sky[0]);g.addColorStop(1,L.sky[1]);x.fillStyle=g;x.fillRect(0,0,W,H*.42);B=bowl(x,L);
    cx.fillStyle='#04070f';cx.fillRect(0,0,W,H);cx.save();cx.filter=`blur(${L.crowdBlur*d}px)`;cx.drawImage(c,0,0,W,H*.42);cx.restore();
    lamps(cx);if(B.phones.length){cx.save();cx.globalCompositeOperation='lighter';for(const[X,Y]of B.phones){const g=cx.createRadialGradient(X,Y,0,X,Y,3.4);g.addColorStop(0,'rgba(235,244,255,.95)');g.addColorStop(.25,'rgba(190,215,255,.5)');g.addColorStop(1,'rgba(150,190,255,0)');cx.fillStyle=g;cx.fillRect(X-4,Y-4,8,8)}cx.restore()}},
  field(){const L=cur,d=D(),t=turf(L);
    // the wall hides grass outside the bowl
    const path=wallPath();cx.save();cx.beginPath();path.forEach((p,i)=>{const q=P(p[0],p[1]-V.cam);i?cx.lineTo(...q):cx.moveTo(...q)});cx.lineTo(W+400,H+20);cx.lineTo(-400,H+20);cx.closePath();cx.clip();cx.drawImage(t.c,0,t.yT/d,W,t.c.height/d);cx.restore();
    ribbon(cx,L,B);queue.side=sideline(L);queue.main=[]},
  players(){const L=cur,side=queue.side.map(q=>sprite(q.args)).sort((a,b)=>a.py-b.py),main=queue.list.map(a=>sprite(a));shadows([...side,...main],L);posts();pylons();
    side.forEach(q=>{lightUp(q,L);if(L.crowd<.5){const x=q.c.getContext('2d');x.globalCompositeOperation='source-atop';x.fillStyle='rgba(2,6,20,.42)';x.fillRect(0,0,q.c.width,q.c.height)}put(q)});main.forEach(q=>{lightUp(q,L);put(q)});queue.main=main;queue.list=[]}};

function patched(){let s=drawFrame0.toString();const cut=(a,b,to,keepB=true)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0||s.indexOf(a,i+1)>=0)throw Error('anchor '+a.slice(0,40));s=s.slice(0,i)+to+s.slice(keepB?j:j+b.length)};
  cut("cx.fillStyle='#0b1a3a';cx.fillRect(-10,0,W+20,H+10);","// crowd: bounce","LOOKS.h.back();\n");
  cut("quad(fyA,fyB);const fg=","const line=(ay,col)","LOOKS.h.field();\n");
  cut("if(live&&M.tackle&&car&&t>live.dur-.5)","{const e=(t-(live.dur-.5))","LOOKS.h.players();if(live&&M.tackle&&car&&t>live.dur-.5)");
  cut("weather(now);","\n","LOOKS.h.glow();");return s}
let drawFrame0=null;
return{h:Object.assign(H4,{glow}),LK,draw(k){cur=LK[k];if(!drawFrame0){drawFrame0=drawFrame;R0=RIG.rig}
  RIG.rig=(...a)=>{if(a[0]===cx)queue.list.push(a);else R0(...a)};queue={main:[],list:[],side:[]};
  const f=eval('('+patched()+')');V.lt=V.ct=performance.now()-16;V.shk=null;V.banner=null;f(performance.now());RIG.rig=R0}};
})();0
