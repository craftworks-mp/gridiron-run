#!/usr/bin/env python3
"""Stills of the clean-look page, tiled: python3 tools/clean_shot.py --at -.2,0,.2 --from tc [--cam close --yaw 1.2 --only FLEX,LB2] [--js '...'] --out /tmp/c.jpg
--from: start (page time), thr (release), arr (catch) or tc (hit)."""
import argparse, base64, functools, http.server, os, threading, cv2, numpy as np
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser()
for k, d in dict(at='0', cam='game', only='', js='', out='/tmp/c.jpg', who='').items(): a.add_argument('--' + k, default=d)
a.add_argument('--play', default='lead'); a.add_argument('--from', dest='fr', default='start'); a.add_argument('--yaw', type=float, default=0); a.add_argument('--pit', type=float, default=0); a.add_argument('--w', type=int, default=412); a.add_argument('--h', type=int, default=915); a.add_argument('--scale', type=float, default=1); a.add_argument('--cols', type=int, default=7); a.add_argument('--dir', default='clean-test'); A = a.parse_args()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=R + '/design/' + A.dir)); threading.Thread(target=s.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_context(viewport={'width': A.w, 'height': A.h}, device_scale_factor=A.scale).new_page(); g.set_default_timeout(90000); er = []
    g.on('pageerror', lambda e: er.append(str(e))); g.on('console', lambda m: m.type == 'error' and er.append(m.text[:900])); g.add_init_script('window.__still=1'); g.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded')
    try: g.wait_for_function('window.__t', polling=200, timeout=60000)
    except Exception: print('NOT READY', g.text_content('#msg'), er[:4]); raise SystemExit(1)
    g.evaluate('k=>__t.show(k)', A.play)
    if A.js: print(g.evaluate(A.js))
    F = []
    for t in A.at.split(','):
        d = g.evaluate("""([t,fr,cam,yaw,pit,only,who])=>{const T=__t,A=T.A,b={start:A.T0,thr:A.THR,arr:A.ARR,tc:A.TC}[fr];T.st.cam=cam;T.st.play=false;T.st.yaw=yaw;T.st.pit=pit;T.shade();if(only)for(const m of T.list){const v=only.split(',').includes(m.id);m.mesh.visible=m.ink.visible=v}
          const T1=b+t-A.T0;if(cam==='game'){T.C.init=true;for(let u=Math.max(0,T1-2);u<T1;u+=.05){T.st.T=u;T.pose(A.T0+u);T.camera(A.T0+u,.05)}}else T.C.init=true;T.st.T=T1;T.frame(0,.0001);return document.querySelector('#c').toDataURL('image/jpeg',.93)}""", [float(t), A.fr, A.cam, A.yaw, A.pit, A.only, A.who])
        i = cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]), np.uint8), 1); cv2.putText(i, t, (6, 18), 0, .5, (255, 255, 255), 1, cv2.LINE_AA); F.append(i)
    while len(F) % A.cols and len(F) > A.cols: F.append(F[0] * 0)
    n = min(A.cols, len(F)); cv2.imwrite(A.out, np.vstack([np.hstack(F[i:i + n]) for i in range(0, len(F), n)]))
    print(A.out, 'bake ms', g.evaluate('__t.bakeMs'), 'draws, triangles', g.evaluate('[__t.R.info.render.calls,__t.R.info.render.triangles]'), 'errors', [e for e in er if 'GPU stall' not in e][:3]); b.close()
