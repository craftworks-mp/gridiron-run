#!/usr/bin/env python3
"""The 9 stills: python3 design/off-field-stills/shoot.py LABDIR OUTDIR (LABDIR from render.py). Prints text that is cut off or runs outside the screen."""
import functools, http.server, os, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(os.path.dirname(H)); S = tempfile.mkdtemp(); shutil.copytree(R + '/fonts', S + '/fonts'); shutil.copytree(sys.argv[1], S + '/lab'); shutil.copy(H + '/stills.html', S + '/index.html'); O = sys.argv[2]; os.makedirs(O, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=S)); threading.Thread(target=s.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2.5).new_page(); g.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text + str(m.location) and print('  ', m.text[:200])); g.on('pageerror', lambda e: print('  ', e))
    for n in [f'{i}-{k}' for i in (sys.argv[3] if len(sys.argv) > 3 else '1234') for k in ('home', 'draft', 'shop')]:
        g.goto(f'http://127.0.0.1:{s.server_port}/index.html?s={n}'); g.wait_for_function('window.ready', timeout=30000); g.screenshot(path=f'{O}/{n}.jpg', type='jpeg', quality=90)
        r = g.evaluate("""()=>{const o=[];const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const t=w.currentNode;if(!t.textContent.trim()||/SCRIPT|STYLE/.test(t.parentNode.tagName))continue;const g=document.createRange();g.selectNodeContents(t);const r=g.getBoundingClientRect();let p=t.parentNode.closest('.slab,.plate,.o,.btn,.go,.hud')||document.body;const q=p.getBoundingClientRect();if(r.left<q.left-1||r.right>q.right+1||r.bottom>q.bottom+2||r.right>412||r.left<0)o.push(t.textContent.trim().slice(0,30)+' '+[r.left,r.right,q.left,q.right].map(Math.round))}return o}"""); print(n, r)
    b.close()
