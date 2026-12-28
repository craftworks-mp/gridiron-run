"""Builds the on-field animation of every play in real games, plus every trick play, and reports any that crash (12/23).
python3 tools/build_check.py [--games 12]
"""
import argparse, functools, http.server, json, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--games', type=int, default=6)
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
const bad=[];let n=0;const opps=E.schedule(gridRng(31),'pro').concat(E.schedule(gridRng(32),'pro'));const keys=['flea','reverse','hook','philly','fakepunt','fakefg'];
for(let i=0;i<GAMES;i++){const o=opps[i%opps.length],r=E.playAuto(gridRng(900+i),V.my,o,{diff:'pro',trk:true,wx:[null,{wx:'rain',temp:55,mph:8,dir:1,int:.7},{wx:'snow',temp:24,mph:8,dir:2,int:.7},{wx:'rain',temp:27,mph:8,dir:3,int:.8},{wx:'wind',temp:60,mph:22,dir:4,int:.5}][i%5]});
 const L=r.events.filter(e=>e.kind==='play');const R9=gridRng(77+i);for(const k of keys)for(let j=0;j<25;j++)L.push(Object.assign(E.trickPlay?E.trickPlay(R9,V.my,o.def,{down:k==='fakepunt'||k==='fakefg'?4:1,togo:6,yl:45,q:2,clock:500,lead:0},k,3):{},{kind:'play',mine:true,team:'You',ctx:{}}));
 for(const e of L){if(!e.type)continue;n++;try{const a=buildAnim(e);for(let t=0;t<=a.dur;t+=.25){for(const id of ['QB','RB','WR1','CB0','S1']){const q=a.pos(id,t);if(!q||!isFinite(q[0])||!isFinite(q[1]))throw Error('bad position '+id)}a.ball(t)}}catch(x){const c={};for(const z of['type','result','how','slot','trick','trickFail','yards','fumble','loose','recBy','call'])c[z]=e[z];bad.push([String(x.message),c,e.trk?1:0])}}}
return {n,bad:bad.length,ex:bad.slice(0,6)}
"""


with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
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
    R = ev(pg, AUDIT.replace('GAMES', str(A.games)))
    print('plays built', R['n'], 'failed', R['bad']); [print(' ', x) for x in R['ex']]
    b.close()
srv.shutdown()
print('page errors', errors[:3])
raise SystemExit(1 if R['bad'] or errors else 0)
