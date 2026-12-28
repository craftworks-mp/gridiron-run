#!/usr/bin/env python3
"""Stadium look stills (12/24): the same night-game snap drawn four ways, from the game's own camera, players and scorebug.

  python3 tools/stadium_stills.py [--out DIR] [--looks now,prime,lights,snow,rain] [--scale 2]

  looks: now, prime, lights, snow, rain. Add +hud for the proposed HUD, :glass (timer in the play strip) or :dial (dial by the QB),
  and @.8 for how far the pocket has closed, e.g. --looks prime+hud:glass@.8

Boots the staged game, drafts a run from a fixed seed, builds one real pass play at the opponent's 24 with the play sim, freezes it
mid-route, then draws that frozen frame with each look in design/stadium-look/look.js. Nothing in the live game loads look.js.
"""
import argparse, base64, functools, http.server, os, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/stadium')
ap.add_argument('--looks', default='now,prime,lights,snow,rain')
ap.add_argument('--scale', type=float, default=2)
ap.add_argument('--play', default='')
ap.add_argument('--seed', type=int, default=11)
ap.add_argument('--at', type=float, default=1.35, help='seconds after the snap')
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True, stdout=subprocess.DEVNULL)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:800])
    return r


def wait(pg, expr, t=30):
    t0 = time.time()
    while time.time() - t0 < t:
        if ev(pg, "return (" + expr + ")"): return
        time.sleep(.05)
    raise TimeoutError(expr)


SEED = "(()=>{let s=%d;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()" % A.seed
# one real pass from the play sim at the 24: a completion 10-20 yards downfield, nothing edited
PLAY = r"""
const b0=buildAnim;window.__done=0;buildAnim=function(e){if(e.mine&&!window.__done&&e.g&&!e.trick&&e.kind==='play'&&(e.type==='pass'||e.type==='run')){
  window.__why={r:{},k:0};try{const R=gridRng(SEEDN),bk=PLAYID?{recent:[],book:[PLAYID]}:undefined;for(let i=0;i<4000;i++){const q=E.resolvePlay(R,V.my,V.opp.def,{down:1,togo:10,yl:76,q:2,lead:3,clock:500},'deep',{trk:true,side:bk});
    window.__why.r[q.type+q.result]=(window.__why.r[q.type+q.result]||0)+1;if(i===0)window.__why.k=[Object.keys(q).join(' '),q.tThrow,q.depth];if(q.type!=='pass'||q.result!=='complete'||q.escape||q.pressured||q.improv||q.blitz||q.loose||(q.depth||0)<9||(q.depth||0)>19||(q.tThrow||0)<ATN+.35||(q.tThrow||0)>ATN+1.5)continue;
    window.__why=1;const g=e.g;for(const x in e)delete e[x];Object.assign(e,q,{kind:'play',mine:true,team:'You',g,yl:76,down:1,togo:10,td:false});V.los=76;V.down=1;V.togo=10;V.camT=V.cam=71;V.cv=0;window.__done=1;window.__play=q.play;break}}catch(x){window.__why.err=String(x.stack)}
  const a=b0(e);if(window.__done===1&&a&&a.meta){a.meta.fid=1;window.__done=2}return a}return b0(e)};
""".replace('SEEDN', str(A.seed)).replace('PLAYID', repr(A.play)).replace('ATN', str(A.at))
# Nick's team at home at night: Titans colors for the still, a red visitor for contrast
DRESS = r"""
V.env=Object.assign({},V.env,{time:'night',home:true,wx:'clear'});YOU=['#0C2340','#4B92DB'];V.oc=['#A71930','#03202F'];V.oppAbbr="'08 HOU";V.opp.short='Houston';if(V.opp.ts)V.opp.ts=Object.assign({},V.opp.ts,{fk:'HOU',city:'Houston'});
V.myK=Object.assign({},V.myK,{jer:'#0C2340',trim:'#ffffff',pant:'#f2f4f7',hel:'#0C2340',sock:'#4B92DB',stripe:'#4B92DB',stripes:'single',decC:'#4B92DB',hfin:'gloss'});
V.opK=Object.assign({},kitC(V.oc),{jer:'#f4f5f7',trim:'#A71930',pant:'#A71930',hel:'#A71930',sock:'#A71930',stripe:'#ffffff',decC:'#ffffff'});
V.lkc=null;V.score=[17,14];V.q=2;V.clock=491;bgK='';V.banner=null;V.crowdT=0;
"""
t_all = time.time()
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=A.scale, is_mobile=True, has_touch=True, service_workers='block').new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.add_init_script(SEED)
        pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000)
        ev(pg, "SAVE.speed=3;save();newRun('pro','full',{})")
        for _ in range(40):
            if ev(pg, "return !openSlots().length"): break
            ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning")
            last = ev(pg, "return openSlots().length===1&&shown.length>0")
            ok = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
            if ok and last: pg.click('#cmX'); break
            if ok: ev(pg, "closeModal()")
        try: pg.wait_for_selector('#modal.on #cpGo', timeout=3000); pg.click('#cpGo')
        except Exception: pass
        pg.wait_for_selector('#hub.on')
        if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
        pg.click('#play'); pg.wait_for_timeout(300); pg.click('#cmX')
        ev(pg, PLAY)
        t0 = time.time()
        while time.time() - t0 < 90:
            if ev(pg, "return $('#prompt').classList.contains('on')"): ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
            if ev(pg, "return !!(window.__done===2&&V&&V.anim&&V.anim.meta.fid===1)"): break
            time.sleep(.03)
        else: pg.screenshot(path=A.out+'/stuck.png'); raise TimeoutError('play not reached: ' + str(ev(pg, "return [window.__done,window.__why||0]")))
        M = ev(pg, "SAVE.speed=1;const m=V.anim.meta;return{pre:m.pre,thr:m.thr,arr:m.arr,dur:V.anim.dur,play:window.__play,tg:m.tg}")
        print('play', M)
        ev(pg, DRESS)
        wait(pg, f"!V.anim||V.anim.tw>={M['pre'] + A.at}", 20)          # real speed up to the moment, so every stride is a real one
        ev(pg, "SAVE.speed=0.00001;V.banner=null;V.clock=491;V.q=2;V.score=[17,14]"); pg.wait_for_timeout(300)
        ev(pg, "stopLoop();const d0=drawFrame;window.__shot=()=>{V.lt=V.ct=performance.now()-16;V.shk=null;V.banner=null;d0(performance.now())}")
        print('booted', round(time.time() - t_all, 1), 's')
        pg.evaluate("Promise.all(['600','700','800','italic 800'].map(w=>document.fonts.load(w+' 14px BC')))")
        for k in A.looks.split(','):
            t1 = time.time()
            if k != 'now':
                src = open(os.path.join(ROOT, 'design', 'stadium-look', 'look.js')).read()
                if not ev(pg, "return !!window.LOOKS"): ev(pg, src)
                m = k.split('@')[0].split(':'); ev(pg, f"LOOKS.draw('{k.split('+')[0]}',{'true' if '+hud' in k else 'false'},{(k.split('@') + ['0'])[1]},'{m[1] if len(m) > 1 else 'ring'}')")
            else: ev(pg, "__shot()")
            pg.evaluate("document.querySelectorAll('#ctl,#clk').forEach(e=>e.style.visibility='')")
            pg.screenshot(path=os.path.join(A.out, k + '.png'))
            print(k, round(time.time() - t1, 1), 's')
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors)); [print(' ', e[:300]) for e in errors[:5]]
