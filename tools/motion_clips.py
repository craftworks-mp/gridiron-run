"""Phone-size motion clips of real plays, for judging how the players move (graphics pass part 2).

python3 tools/motion_clips.py [--out DIR] [--how runmove,stiff,...] [--cam 1,1.4] [--fps 30]
Starts a run, plays the first live game and forces your next plays into each outcome in --how (same forcing as
anim_strip.py). Each forced play is recorded from the snap at 1x on a frozen page clock stepped one frame at a time,
so the clip shows the animation exactly as a phone at 60 fps would, whatever this machine's speed.
Writes one MP4 per camera distance (--cam: 1 = today's camera, 1.4 = 1.4x closer) with every play back to back.
"""
import argparse, functools, http.server, os, shutil, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-clips')
ap.add_argument('--how', default='runmove,stiff,complete,throwaway,sack,int,redzone')
ap.add_argument('--cam', default='1,1.4')
ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--keep', action='store_true', help='keep the PNG frames (prints their folder)')
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)
LABEL = {'s_complete': 'Sim: completion', 's_incomplete': 'Sim: incompletion', 's_sack': 'Sim: sack', 's_scramble': 'Sim: scramble', 's_int': 'Sim: interception', 's_deep': 'Sim: deep completion', 's_td': 'Sim: touchdown pass', 's_move': 'Sim: move after the catch', 's_throwaway': 'Sim: throwaway', 's_any': 'Sim: pass play', 'runmove': 'Run: spin + hurdle', 'stiff': 'Run: stiff arm', 'juke': 'Run: juke', 'spin': 'Run: spin', 'truck': 'Run: truck', 'hurdle': 'Run: hurdle', 'mvfail': 'Run: juke stopped', 'yacmove': 'Catch: spin after the catch', 'complete': 'Pass: completion', 'throwaway': 'Pass: throwaway under pressure',
         'sack': 'Sack', 'int': 'Interception', 'redzone': 'Red-zone TD + celebration', 'run': 'Run', 'overthrow': 'Pass: overthrow',
         'drop': 'Pass: drop', 'c_hands': 'Catch: hands (bullet, in stride)', 'c_basket': 'Catch: basket', 'c_overshoulder': 'Catch: over the shoulder (lob)',
         'c_highpoint': 'Catch: high-point', 'c_contested': 'Catch: contested', 'c_diving': 'Catch: diving (long)', 'c_onehand': 'Catch: one-handed (Highlight Hands)',
         'c_toetap': 'Catch: sideline toe-tap', 'c_low': 'Catch: low scoop', 'c_behind': 'Catch: behind him', 'breakup': 'Pass: breakup', 'batted': 'Pass: batted at the line',
         'strip': 'Strip-sack (speed rush off the edge)', 'bull': 'Sack: bull rush up the middle', 'escape': 'Escape + scramble drill', 'covscr': 'Everyone covered: QB takes off',
         'improv': 'Escapes, throws on the run', 'recheck': 'Reads: back to the man he passed over', 'cutback': 'Run: press + cutback', 'bounce': 'Run: press + bounce outside'}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:500])
    return r


def ex(pg, expr): return ev(pg, "return (" + expr + ")")


def wait(pg, expr, t=20):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, expr): return True
        time.sleep(.1)
    raise TimeoutError(expr)


FORCE = open(os.path.join(ROOT, 'tools', 'anim_strip.py')).read().split('FORCE = r"""', 1)[1].split('"""', 1)[0]


def clip(cam):
    frames = tempfile.mkdtemp(prefix='gr-frames-'); n = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.clock.install()
        pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000); time.sleep(.3)
        ev(pg, f"SAVE.speed=3;SAVE.set.camZ={cam};save();newRun('pro','full',{{}})")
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
        ev(pg, FORCE); paused = False
        pg.evaluate("""()=>{const d=document.createElement('div');d.id='clipLab';d.style.cssText='position:fixed;left:8px;bottom:8px;z-index:99;font:800 13px system-ui;color:#fff;background:#000a;padding:4px 8px;border-radius:6px;pointer-events:none';document.body.appendChild(d)}""")
        for how in A.how.split(','):
            ev(pg, f"window.__force='{how}';window.__done=0;window.__fid=(window.__fid||0)+1")
            t0 = time.time(); got = False
            while time.time() - t0 < (420 if how[:2] == 's_' else 240):
                if ex(pg, "$('#fin').classList.contains('on')"): break
                if ex(pg, "$('#prompt').classList.contains('on')"): ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
                if ex(pg, "!!(window.__done&&V&&V.anim&&V.anim.meta&&V.anim.meta.fid===window.__fid&&V.anim.meta.type!=='kick')"): got = True; break
                if paused: pg.clock.run_for(50)
                else: time.sleep(.03)
            if not got: print(cam, how, 'not reached'); continue
            # freeze the page clock, rewind the play to the snap and step it one frame at a time at 1x
            if not paused:  # from here on the page clock only moves when this script steps it
                pg.clock.pause_at(int(pg.evaluate("Date.now()")) + 50); paused = True
            ev(pg, "SAVE.speed=1;V.fast=false;V.anim.tw=0;V.anim.ln=null;V.anim.fx={};if(V.anim.meta)V.anim.meta.downer=null")
            pg.evaluate("t=>{document.getElementById('clipLab').textContent=t}", f"{LABEL.get(how, how)} · {'today' if cam == 1 else str(cam) + 'x closer'} camera · 1x")
            tail, step = None, 1000 / A.fps
            for i in range(A.fps * 14):
                pg.clock.run_for(int(round(step * (i + 1))) - int(round(step * i)))
                ev(pg, "if(V)V.fast=false")
                pg.screenshot(path=os.path.join(frames, f'{n:05d}.png')); n += 1
                if tail is None and ex(pg, "!V||!V.anim||!window.__done"): tail = i
                if tail is not None and i - tail >= A.fps * (2.8 if how == 'redzone' else .7): break
            for _ in range(int(A.fps * .25)):  # a short hold between plays
                shutil.copy(os.path.join(frames, f'{n - 1:05d}.png'), os.path.join(frames, f'{n:05d}.png')); n += 1
            print(cam, how, 'frames', n)
            ev(pg, "SAVE.speed=3")
        b.close()
    out = os.path.join(A.out, f"gridiron-motion-{'today' if cam == 1 else str(cam).replace('.', '_') + 'x'}-camera.mp4")
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(A.fps), '-i', os.path.join(frames, '%05d.png'),
                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-vf', 'scale=720:-2', out], check=True)
    if A.keep: print('frames', frames)
    else: shutil.rmtree(frames)
    print('clip', out)


for c in A.cam.split(','): clip(float(c))
srv.shutdown()
print('errors:', len(errors)); [print(' ', e[:300]) for e in errors[:5]]
