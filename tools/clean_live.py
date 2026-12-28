#!/usr/bin/env python3
"""Clean look, live: starts a real season on the exact files that get published and lets a game run through the real event pump, answering every question.
  python3 tools/clean_live.py [--secs 120] [--shots 8] [--speed 3] [--out /tmp/cl]      prints how each snap was drawn, how long each cut waited, and any errors"""
import argparse, functools, http.server, json, os, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser(); a.add_argument('--secs', type=int, default=120); a.add_argument('--shots', type=int, default=8); a.add_argument('--speed', type=int, default=3); a.add_argument('--out', default='/tmp/cl'); a.add_argument('--scale', type=float, default=1); a.add_argument('--full', type=int, default=0); a.add_argument('--vw', type=int, default=412); a.add_argument('--vh', type=int, default=915); A = a.parse_args(); os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-clean-'); subprocess.run(['sh', R + '/tools/stage_site.sh', SITE], check=True, stdout=subprocess.DEVNULL)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=s.serve_forever, daemon=True).start(); er = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_context(viewport={'width': A.vw, 'height': A.vh}, device_scale_factor=A.scale, is_mobile=True, has_touch=True, service_workers='block').new_page()
    pg.on('pageerror', lambda e: er.append('page: ' + str(e) + str(getattr(e, 'stack', ''))[:400])); pg.on('console', lambda m: m.type == 'error' and er.append(m.text[:300]))
    def ev(c):
        r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + c + "})()")
        if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:900])
        return r
    def wait(x, t=30):
        t0 = time.time()
        while time.time() - t0 < t:
            if ev('return (' + x + ')'): return
            time.sleep(.05)
        raise TimeoutError(x)
    pg.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded'); pg.wait_for_selector('#home.on', timeout=60000)
    ev(f"SAVE.speed={A.speed};SAVE.set.full={'true' if A.full else 'false'};save();newRun('pro','full',{{}})")
    for _ in range(40):
        if ev("return !openSlots().length"): break
        ev("if(!SAVE.run.spin)doSpin()"); wait("!spinning"); last = ev("return openSlots().length===1&&shown.length>0"); ok = ev("if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
        if ok and last: pg.click('#cmX'); break
        if ok: ev("closeModal()")
    try: pg.wait_for_selector('#modal.on #cpGo', timeout=3000); pg.click('#cpGo')
    except Exception: pass
    pg.wait_for_selector('#hub.on')
    if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
    ev("""window.__log=[];const a0=animate;animate=a=>{const e=LASTEV||{},t0=performance.now();window.__log.push([a.cg?'clean':'OLD',e.kind,e.type||'',e.result||'',e.trick||'',e.kneel?'kneel':'',V.mine?'me':'them',a.cg?a.cg.waited||0:'',V.cond?'fast':'key',V.skip?'skip':'',V.auto?'auto':'',lsGet('gr_err')?1:0,V.cgn?'next':'',V.los]);return a0(a)}""")
    pg.click('#play'); pg.wait_for_timeout(300); pg.click('#cmX'); t0 = time.time(); k = 0; seen = 0
    while time.time() - t0 < A.secs:
        try: st = ev("return{p:$('#prompt').classList.contains('on'),fin:$('#fin').classList.contains('on'),v:!!V}")
        except RuntimeError as e: print(e); break
        if st['p']:
            if k < A.shots and seen % 3 == 0: pg.screenshot(path=f'{A.out}/prompt{k}.png')
            seen += 1; ev("const c=$('#fgC');if(c){const r=c.getBoundingClientRect();window.__fg=[r.left+r.width/2,r.top+190]}else window.__fg=null;const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()"); f = ev('return window.__fg')
            if f: pg.mouse.move(*f); pg.mouse.down(); pg.mouse.move(f[0], f[1] + 92, steps=4); pg.mouse.up()
        if st['fin']: print('game over at', round(time.time() - t0)); break
        if time.time() - t0 > k * A.secs / A.shots + 3 and k < A.shots: pg.screenshot(path=f'{A.out}/{k}.png'); k += 1
        z = ev("if(!V||V.auto)return 0;const w=cv.width,h=cv.height,d=w&&h?cx.getImageData(w>>1,30,1,1).data[3]:0;return d?0:{at:Date.now()%1e6|0,w,h,k:LASTEV&&LASTEV.kind,cgc:!!V.cgc,cls:$('#game').className,intro:!!V.intro,anim:V.anim&&V.anim.meta&&V.anim.meta.type,vis:V.sd,err:lsGet('gr_err')&&lsGet('gr_err').msg}")
        if z: print('BLANK', z)
        time.sleep(.15)
    # the end of the night: sim the rest, then the slow-mo replay from the final screen, and a kick in the old view
    if ev("return !!V&&!$('#fin').classList.contains('on')"):
        ev("$('#simEnd').click()")
        try: wait("$('#fin').classList.contains('on')", 60); ev("$('#hlBest').click()"); time.sleep(9); pg.screenshot(path=f'{A.out}/replay.png'); ev("V.reelSkip=true;V.replay=false;V.skip=false;V.anim=null;cgOff();animate(kickAnim(62,110,true,true));0"); time.sleep(1); pg.screenshot(path=f'{A.out}/kick.png'); print('replay ran:', True)
        except TimeoutError as e: print('no final screen', e)
    L = ev('return window.__log'); print(len(L), 'drawn'); C = {}
    for x in L: C[(x[0], x[1], x[2], x[3], x[4], x[5])] = C.get((x[0], x[1], x[2], x[3], x[4], x[5]), 0) + 1
    for q, n in sorted(C.items()): print(n, *q)
    [print('old view:', x) for x in L if x[0] == 'OLD' and x[1] != 'driveEnd'][:12]; w = [x[7] for x in L if x[0] == 'clean']; print('waited at the cut (ms):', w); print(ev("return V?{q:V.q,clock:V.clock,score:V.score,ms:CG&&CG.ms.map(Math.round).slice(-12),sharp:CG&&CG.sharp}:0")); print('crash log', ev("return JSON.stringify(lsGet('gr_err')||0)")[:900]); print('errors', [e for e in er if 'GPU stall' not in e][:5]); b.close()
