#!/usr/bin/env python3
"""Stills of the 3D phone test with its loop stopped: python3 tools/shot_3d.py --at 0.5,2,4 [--cam game|close|side] [--q high] [--yaw r] [--out /tmp/s3d]"""
import argparse, functools, http.server, os, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--at', default='0.5'); ap.add_argument('--cam', default='game'); ap.add_argument('--q', default='high'); ap.add_argument('--yaw', type=float, default=0); ap.add_argument('--out', default='/tmp/s3d'); ap.add_argument('--scale', type=float, default=1.5); ap.add_argument('--js', default=''); ap.add_argument('--ui', action='store_true'); ap.add_argument('--w', type=int, default=412); ap.add_argument('--h', type=int, default=915); ap.add_argument('--play', default='hitch'); ap.add_argument('--only', default='', help='show only these men'); ap.add_argument('--who', default=''); ap.add_argument('--rel', action='store_true', help='--at counts from the catch')
A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/design/3d-test')); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_context(viewport={'width': A.w, 'height': A.h}, device_scale_factor=A.scale).new_page(); pg.set_default_timeout(120000)
    er = []; pg.on('pageerror', lambda e: er.append(str(e))); pg.on('console', lambda m: m.type in ('error', 'warning') and 'ERR_' not in m.text and er.append(m.text[:900]))
    pg.add_init_script('window.__still=1'); t0 = time.time(); pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html', wait_until='domcontentloaded')
    try: pg.wait_for_function('window.__t', timeout=90000)
    except Exception: print('NOT READY', pg.text_content('#msg'), er[:4]); raise SystemExit(1)
    print('ready', round(time.time() - t0, 1)); pg.evaluate(f"__t.st.cam='{A.cam}';__t.st.q='{A.q}';__t.st.yaw={A.yaw};__t.quality();__t.setPlay('{A.play}');__t.st.who='{A.who}';")
    if A.only: pg.evaluate("o=>{for(const m of __t.list)if(!o.includes(m.id)){m.body.mesh.visible=false;m.hid=1}}", A.only.split(','))
    t_c = pg.evaluate('__t.play.arr-__t.SN+__t.HOLD') if A.rel else 0
    if not A.ui: pg.add_style_tag(content='#top,#bar{display:none!important}')
    if A.js: print(pg.evaluate(A.js))
    last = 0
    for i, t in enumerate(float(v) + t_c for v in A.at.split(',')):
        pg.evaluate("([a,b])=>{const n=Math.max(1,Math.round((b-a)*30));for(let i=1;i<=n;i++){const T=a+(b-a)*i/n;__t.st.T=T;__t.stepTo(T);if(i>n-1){__t.st.play=false;for(let k=0;k<(__t.st.cam==='game'?40:20);k++){}}}__t.st.play=false;__t.C.init=true;__t.frame(performance.now(),.016)}", [last, t]); last = t
        d = pg.evaluate("(()=>{__t.frame(performance.now(),.016);return document.querySelector('#c').toDataURL('image/jpeg',.92)})()") if not A.ui else None
        f = f'{A.out}/{A.cam}_{t:05.2f}.jpg'
        if d: import base64; open(f, 'wb').write(base64.b64decode(d.split(',')[1]))
        else: pg.screenshot(path=f, type='jpeg')
    print('info', pg.evaluate("(()=>{const i=__t.R.info;return [i.render.calls,i.render.triangles]})()"), 'errors', len(er)); [print(' ', e[:700]) for e in er[:4]]; b.close()
