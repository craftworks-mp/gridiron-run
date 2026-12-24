"""Smoothness audit (12/24): steps the real draw() on a made-up clock and counts what looks jerky on screen.
python3 tools/smooth_audit.py [--plays 60]
Pose switches and flickers, body twist reversals, limb snaps, sudden speed kicks, jumps between plays, uneven camera."""
import argparse, functools, http.server, json, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--plays', type=int, default=60)
ap.add_argument('--json', default='')
A = ap.parse_args()
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)
KMH = 1 / 3.6 / 0.9144
NGS = {'QB': (25.9, 28.5), 'RB': (29.4, 29.8), 'WR': (30.7, 32.5), 'TE': (27.8, 31.9), 'OL': (20.4, 22.5),
       'DL': (24.1, 25.9), 'LB': (29.2, 31.1), 'CB': (31.4, 33.0), 'S': (30.8, 33.0)}
CEIL = 23.24 * 1760 / 3600


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:800])
    return r


def ex(pg, expr): return ev(pg, "return (" + expr + ")")


def wait(pg, expr, t=20):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, expr): return True
        time.sleep(.1)
    raise TimeoutError(expr)


AUDIT = r"""
// steps the real draw() with a made-up clock and reads what every player's body did each frame
const RAF=window.requestAnimationFrame;window.requestAnimationFrame=()=>1;V.skip=false;V.auto=false;V.fast=false;V.intro=null;SAVE.speed=1;V.banner=null;V.cond=false;
const RG=RIG.rig;let rigN=0,rigMs=0;RIG.rig=function(){rigN++;if(rigN%40)return;const q=performance.now();RG.apply(RIG,arguments);rigMs+=performance.now()-q};
const RM0=RIG.motion;RIG.motion=function(m,g){m.gB=g.back?1:0;m.gA=g.amp;m.gM=g.mix?1:0;m.gF=g.faceYaw!=null?1:0;return RM0.call(RIG,m,g)};
const step=()=>{};const O2={cuts:0,why:{},plays:0,ps:0,keySw:0,flick:0,yawFlip:0,yawCap:0,jump:0,jmpBy:{},kick:0,kickBy:{},tele:[],reset:0,cam:{},ms:0,fr:0,sw:{},lineSw:0,lineS:0,yf:{}};
const g=id=>/^(CB|S)/.test(id)?'DB':/^LB/.test(id)?'LB':/^DL/.test(id)?'DL':/^OL/.test(id)?'OL':id==='RB'||id==='QB'?id:'WR/TE';
let now=performance.now()+1e6;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const res=E.playAuto(gridRng(4242),V.my,V.opp,{diff:'pro',trk:true});const L=res.events.filter(e=>e.kind==='play'&&e.type&&e.trk&&!e.trick).slice(0,PLAYS);
let prev=null;V.pose=form(L[0].yl);V.anim=null;
for(const e of L){const sw=prev&&prev.mine!==e.mine||prev&&(prev.td||prev.turnover);V.mine=e.mine;V.los=e.yl;V.togo=e.togo||10;
 if(typeof walkTo==='function'){if(sw){cutCam(e.yl-5);V.pose=form(e.yl)}else if(prev){walkTo((typeof ready==="function"?ready:form)(e.yl));for(let q=0;q<54;q++){now+=1000/60;draw(now);step(V.anim,q)}}freezeWalk()}else if(prev)V.pose=form(e.yl);
 prev=e;const before=Object.assign({},V.pose);let a;try{a=buildAnim(e)}catch(x){continue}O2.plays++;if(a.meta.cut)O2.cuts++;
 if(!a.meta.cut)[...OFF,...DEF].forEach(id=>{const p=a.pos(id,0),q=before[id];if(q)O2.tele.push([g(id),Math.hypot(p[0]-q[0],p[1]-q[1])])});
 if(a.meta.cut&&typeof cutCam==='function')cutCam(V.los-5);V.anim=Object.assign(a,{t0:now,done:()=>{}});const last={},hist={};let n=0;
 while(V.anim&&n<1500){n++;now+=1000/60;const t0=performance.now();draw(now);O2.ms+=performance.now()-t0;O2.fr++;const t=a.tw||0;if(!V.anim)break;
  for(const [k,m] of Object.entries(V.mo||{})){const id=k.slice(1);if(!m.out)continue;O2.ps+=1/60;const p=a.pos(id,t),L0=last[id],post=t>a.meta.pre+.05;
   if(/^(OL|DL)/.test(id)&&post)O2.lineS+=1/60;
   if(L0){const dt=t-L0.t;if(m.key!==L0.key){O2.keySw++;const kk=L0.key.split('|')[0]+'>'+m.key.split('|')[0];O2.sw[kk]=(O2.sw[kk]||0)+1;const h=hist[id]||(hist[id]=[]);if(h.length&&t-h[h.length-1][0]<.25&&h[h.length-1][1]===m.key)O2.flick++;h.push([t,L0.key]);if(/^(OL|DL)/.test(id)&&post)O2.lineSw++}
     if(dt>1e-4){const w=wrap(m.yaw-L0.yaw)/dt;if(Math.abs(w)>9)O2.yawCap++;if(Math.abs(w)>2&&Math.abs(L0.w||0)>2&&Math.sign(w)!==Math.sign(L0.w)){O2.yawFlip++;O2.yf[g(id)]=(O2.yf[g(id)]||0)+1}
      let mj=0,mk='';for(const l of['L','R','aL','aR'])for(const j of['hf','kf','sf','ef','sa']){const x=(m.out[l]||{})[j],y=(L0.out[l]||{})[j];if(x!=null&&y!=null){const d=Math.abs(x-y)/dt;if(d>mj){mj=d;mk=l+'.'+j}}}
      if(mj>26){O2.jump++;const kk=L0.key.split('|')[0]+'>'+m.key.split('|')[0];O2.jmpBy[kk]=(O2.jmpBy[kk]||0)+1;const w2=m.gB!==L0.gB?'backpedal flip':m.key!==L0.key?'pose switch':Math.abs((m.gA||0)-(L0.gA||0))>.12?'effort jump':m.gM!==L0.gM?'catch blend':'other '+mk;O2.why[w2]=(O2.why[w2]||0)+1}
      const vx=(p[0]-L0.p[0])/dt,vy=(p[1]-L0.p[1])/dt;if(L0.v){const ac=Math.hypot(vx-L0.v[0],vy-L0.v[1]);if(ac>1.2){O2.kick++;const kk=g(id)+(t<a.meta.pre?' pre':Math.abs(t-a.meta.pre)<.35?' snap':(e.trk.end!=null&&t>a.meta.pre+e.trk.end-.05)?' end':' play');O2.kickBy[kk]=(O2.kickBy[kk]||0)+1}}
      last[id]={t,yaw:m.yaw,w,out:JSON.parse(JSON.stringify(m.out)),key:m.key,p,v:[vx,vy],gB:m.gB,gA:m.gA,gM:m.gM,gF:m.gF};continue}}
   last[id]={t,yaw:m.yaw,out:JSON.parse(JSON.stringify(m.out)),key:m.key,p,gB:m.gB,gA:m.gA,gM:m.gM,gF:m.gF}}}
}
// camera: same play, steady 60 fps vs a phone that alternates 16 / 33 ms and a 120 Hz one. How unevenly the field scrolls per ms
const pe=res.events.filter(e=>e.kind==='play'&&e.trk&&!e.trick&&e.yl<60).sort((x,y)=>y.yards-x.yards)[0];for(const [nm,seq] of [['60 steady',[16.67]],['uneven 16/33',[16.67,33.3,16.67,16.67,50]],['120 steady',[8.33]],['30 steady',[33.3]]]){V.mine=pe.mine;V.los=pe.yl;V.pose=form(pe.yl);const a=buildAnim(pe);V.anim=Object.assign(a,{t0:now,done:()=>{}});V.cam=V.camT=pe.yl-5;V.cv=0;V.ct=now;V.skip=false;V.intro=null;let n=0,lc=V.cam,lv=null,j=0,c=0,lagMax=0,at1=null;while(V.anim&&n<3000){const d=seq[n%seq.length];n++;now+=d;draw(now);const v=(V.cam-lc)/d*1000;if(lv!=null){j+=Math.abs(v-lv);c++}lv=v;lc=V.cam;lagMax=Math.max(lagMax,Math.abs(V.camT-V.cam))}O2.cam[nm]=[+(j/c).toFixed(3),+lagMax.toFixed(1)]}
window.requestAnimationFrame=RAF;RIG.rig=RG;RIG.motion=RM0;O2.rig=rigMs/Math.max(1,Math.floor(rigN/40));
const T=O2.tele.map(x=>x[1]).sort((x,y)=>x-y);O2.tele={n:T.length,med:T[T.length>>1],p90:T[T.length*.9|0],over1:T.filter(x=>x>1).length/T.length};
return O2
"""


with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.add_init_script('{Date.now=()=>1766500000000;let s=12345;Math.random=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}')  # same roster every run
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
    pg.wait_for_selector('#home.on', timeout=60000); time.sleep(.3)
    ev(pg, "SAVE.speed=3;save();newRun('pro','full',{})")
    for _ in range(40):
        if ex(pg, "!openSlots().length"): break
        ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning")
        last = ex(pg, "openSlots().length===1&&shown.length>0")
        ok = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
        if ok and last: pg.click('#cmX'); break
        if ok: ev(pg, "closeModal()")
    try: pg.wait_for_selector('#modal.on #cpGo', timeout=3000); pg.click('#cpGo')
    except Exception: pass
    pg.wait_for_selector('#hub.on')
    if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
    pg.click('#play'); pg.wait_for_timeout(400); pg.click('#cmX')
    wait(pg, "!!(V&&V.my&&V.opp)")
    ev(pg, "V.skip=true")
    R = ev(pg, AUDIT.replace('PLAYS', str(A.plays)))
    ps = R['ps']
    print('plays', R['plays'], 'cuts between plays', R['cuts'], 'player-seconds', round(ps), 'draw ms/frame', round(R['ms'] / R['fr'], 2))
    print('per player per minute: pose switches %.1f, back-and-forth flickers %.1f, body twist reversals %.1f, limb snaps %.1f, sudden speed kicks %.1f' % tuple(60 * R[k] / ps for k in ('keySw', 'flick', 'yawFlip', 'jump', 'kick')))
    print('ms to draw one player here', round(R['rig'], 3)); print('line pose switches per min', round(60 * R['lineSw'] / max(1, R['lineS']), 1), 'yaw at cap share', round(100 * R['yawCap'] / (ps * 60), 2), '%')
    top = lambda d: sorted(d.items(), key=lambda x: -x[1])[:10]
    print('switches', top(R['sw'])); print('snaps', top(R['jmpBy']), 'why', top(R['why'])); print('kicks', top(R['kickBy'])); print('twists', top(R['yf']))
    print('jump between plays (yd)', R['tele']); print('camera unevenness (yd/s change per frame, max lag yd)', R['cam'])
    b.close()
srv.shutdown()
print('page errors', errors[:3])
raise SystemExit(1 if errors else 0)
