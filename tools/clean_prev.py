#!/usr/bin/env python3
"""The Look and Kit screens with the clean look's 3D preview: python3 tools/clean_prev.py --out /tmp/prev.jpg   opens both, taps through helmet, hair and gear, and tiles phone screenshots"""
import argparse, functools, http.server, os, subprocess, tempfile, threading, cv2, numpy as np
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser(); a.add_argument('--out', default='/tmp/prev.jpg'); A = a.parse_args(); SITE = tempfile.mkdtemp(prefix='gr-prev-'); subprocess.run(['sh', R + '/tools/clean_stage.sh', SITE], check=True, stdout=subprocess.DEVNULL)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=s.serve_forever, daemon=True).start(); er = []; F = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_context(viewport={'width': 412, 'height': 915}, is_mobile=True, has_touch=True, service_workers='block').new_page(); g.set_default_timeout(20000); g.on('pageerror', lambda e: er.append(str(e))); g.on('console', lambda m: m.type == 'error' and er.append(m.text[:400]))
    g.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded'); g.wait_for_selector('#home.on', timeout=60000); ev = lambda c: g.evaluate("c=>window.__gr(c)", "(()=>{" + c + "})()")
    def shot():
        g.wait_for_timeout(1500); F.append(cv2.imdecode(np.frombuffer(g.screenshot(), np.uint8), 1))
    ev("kitModal('home')"); g.wait_for_timeout(2500); shot(); g.tap('[data-kt=hel]'); g.tap('[data-kf-decal=star]'); shot(); g.tap('[data-ks=away]'); g.tap('[data-kf-mstyle=cage]'); shot()
    ev("const p=E.P.find(q=>q.pos==='WR'&&q.ovr>90);lookModal(p.name,p)"); shot(); g.tap('[data-lk-hair=locks]'); shot(); g.tap('[data-lt=gear]'); g.tap('[data-lk-vis=gold]'); shot(); g.tap('[data-lk-slv=bands]'); shot()
    x = g.locator('#lkC').bounding_box(); g.mouse.move(x['x'] + 60, x['y'] + 90); g.mouse.down(); g.mouse.move(x['x'] + 220, x['y'] + 90, steps=8); g.mouse.up(); shot()
    cv2.imwrite(A.out, np.vstack([np.hstack(F[:4]), np.hstack(F[4:8])])); print(A.out, 'errors', [e for e in er if 'GPU stall' not in e][:4]); b.close()
