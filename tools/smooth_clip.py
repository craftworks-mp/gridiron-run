"""Clip of consecutive real plays at 1x with what happens between them (12/24).
python3 tools/smooth_clip.py [--plays 4] [--out x.mp4]
Copy it into an older checkout's tools/ to record the same plays there for a before / after."""
import argparse, functools, http.server, json, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--plays', type=int, default=4)
ap.add_argument('--out', default='/tmp/smooth.mp4')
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
// consecutive real plays at 1x, one frame per 1/30 s on a made-up clock, with what happens between them
window.requestAnimationFrame=()=>1;let now=performance.now();const P0=performance.now.bind(performance);performance.now=()=>now;V.skip=false;V.auto=false;V.fast=false;V.intro=null;SAVE.speed=1;V.banner=null;V.cond=false;
const res=E.playAuto(gridRng(4242),V.my,V.opp,{diff:'pro',trk:true});const A0=res.events.filter(e=>e.kind==='play'&&e.type);let L=[];
for(let i=0;i+PLAYS<=A0.length;i++){const w=A0.slice(i,i+PLAYS);if(w.every(e=>e.trk&&!e.trick&&e.mine===w[0].mine&&!e.td&&!e.turnover&&!e.fumble)&&w.some(e=>e.type==='run'&&e.yards>4)&&w.some(e=>e.result==='complete')){L=w;break}}
const out=[];const grab=()=>out.push(cv.toDataURL('image/jpeg',.8)),fr=()=>{now+=1000/30;draw(now);grab()};window.__fr=out;const NEW=typeof walkTo==='function';
V.mine=L[0].mine;V.los=L[0].yl;V.togo=L[0].togo||10;V.down=L[0].down;V.pose=form(V.los);V.cam=V.camT=V.los-5;V.anim=null;
for(const e of L){V.los=e.yl;V.togo=e.togo||10;V.down=e.down;V.camT=e.yl-5;if(NEW)freezeWalk();const a=buildAnim(e);if(NEW&&a.meta.cut)cutCam(V.los-5);V.anim=Object.assign(a,{t0:now,done:()=>{}});let n=0;while(V.anim&&V.anim===a&&n++<600)fr();
 V.los=e.yl+(e.yards||0);V.camT=V.los-5;if(NEW)walkTo((typeof ready==="function"?ready:form)(V.los));for(let q=0;q<(NEW?21:34);q++)fr();if(!NEW)V.pose=form(V.los)}
return {n:out.length,plays:L.map(e=>e.type+' '+(e.result||'')+' '+e.yards)}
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
    R = ev(pg, AUDIT.replace('PLAYS', str(A.plays))); print(R)
    import base64
    d = tempfile.mkdtemp(prefix='gr-fr-')
    for i in range(0, R['n'], 40):
        for k, u in enumerate(pg.evaluate("i=>window.__fr.slice(i,i+40)", i)): open(f'{d}/{i + k:05d}.jpg', 'wb').write(base64.b64decode(u.split(',')[1]))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '30', '-i', d + '/%05d.jpg', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-crf', '21', A.out], check=True)
    print('frames', d, 'clip', A.out)
    b.close()
srv.shutdown()
print('page errors', errors[:3])
raise SystemExit(1 if errors else 0)
