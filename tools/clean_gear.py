#!/usr/bin/env python3
"""Clean look gear sheet: the same man in every helmet finish, stripe, decal, mask, visor, hair, beard, sleeve and glove. python3 tools/clean_gear.py --out /tmp/gear.jpg [--set fin,visor,hair,sleeve] [--yaw .6]"""
import argparse, base64, functools, http.server, os, subprocess, tempfile, threading, cv2, numpy as np
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser(); a.add_argument('--out', default='/tmp/gear.jpg'); a.add_argument('--set', default='fin,visor,hair,sleeve'); a.add_argument('--yaw', default=''); a.add_argument('--cols', type=int, default=8); a.add_argument('--size', type=int, default=220); A = a.parse_args()
B = {'hfin': 'gloss', 'stripes': 'single', 'decal': 'bolt', 'mstyle': 'std', 'visor': None, 'vart': None, 'hst': 'none', 'beard': '', 'long': False, 'bands': None}
S = {'fin': [(dict(hfin=f), .9, 1) for f in ('gloss', 'matte', 'chrome', 'flake')] + [(dict(hfin=f, hel=c, hs='#ffffff', decal=d), .9, 1) for f, c, d in (('chrome', '#d4af37', 'star'), ('chrome', '#c8102e', 'wing'), ('flake', '#1f4fa0', 'num'), ('matte', '#111111', 'num'))] + [(dict(stripes=s, decal='none'), 2.9, 1) for s in ('none', 'single', 'double', 'triple')] + [(dict(mstyle=m, decal='wing', mask=c), .35, 1) for m, c in (('2bar', '#d4af37'), ('std', '#cfd4dc'), ('cage', '#151515'))] + [(dict(decal='num'), -1.5, 1)],
     'visor': [(dict(visor=v), .3, 1) for v in ('clear', 'smoke', 'gold', 'mirror', 'redm', 'iri', 'rainbow')] + [(dict(visor='smoke', vart='snake'), .2, 1), (dict(visor='mirror', vart='flame'), .2, 1), (dict(visor='smoke', vart='flame'), .5, 1), (dict(visor='rainbow', hfin='chrome'), .7, 1)],
     'hair': [(dict(hst=h), 2.6, .8) for h in ('none', 'short', 'locks', 'flow', 'pony', 'twists')] + [(dict(beard=b), .2, 1) for b in ('', 'stubble', 'full')],
     'sleeve': [(dict(long=True), .4, 0), (dict(bands='#ffffff'), .4, 0), (dict(glove='#1b1d25', gcuff='#c9ced6'), .4, 0), (dict(glove='#f3f4f6', gcuff='#0c1d4a'), .4, 0), (dict(hst='locks', visor='gold', bands='#c9ced6'), 2.6, 0)]}
SITE = tempfile.mkdtemp(prefix='gr-gear-'); subprocess.run(['sh', R + '/tools/clean_stage.sh', SITE], check=True, stdout=subprocess.DEVNULL)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=s.serve_forever, daemon=True).start(); er = []; F = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_context(viewport={'width': 412, 'height': 915}, service_workers='block').new_page(); g.on('pageerror', lambda e: er.append(str(e))); g.on('console', lambda m: m.type == 'error' and er.append(m.text[:600]))
    g.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded'); g.wait_for_selector('#home.on', timeout=60000); ev = lambda c, x=None: g.evaluate("async([c,x])=>{window.__x=x;return await window.__gr(c)}", ["(async()=>{" + c + "})()", x])
    ev("await cgBoot();window.__pc=document.createElement('canvas')")
    for k in A.set.split(','):
        for ch, yaw, zoom in S[k]:
            d = ev(f"const n={A.size};__pc.width=__pc.height=n;const lk=lookOf(null,'YOU|WR1','WR'),k=Object.assign(cgKit(teamKit('home'),lk,'#fff'),{{name:'RIVERS',num:'84',skin:'#8d5a3b',hair:'#2d1f16'}},__x.b,__x.c);CG3.studio(__pc,k,{{yaw:{A.yaw or yaw},zoom:{zoom}}});return __pc.toDataURL('image/jpeg',.93)", {'b': B, 'c': ch}); i = cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]), np.uint8), 1); cv2.putText(i, ' '.join(str(v) for v in ch.values())[:30], (5, 14), 0, .42, (0, 0, 0), 1, cv2.LINE_AA); F.append(i)
        while len(F) % A.cols: F.append(F[0] * 0 + 255)
    cv2.imwrite(A.out, np.vstack([np.hstack(F[i:i + A.cols]) for i in range(0, len(F), A.cols)])); print(A.out, 'errors', [e for e in er if 'GPU stall' not in e][:4]); b.close()
