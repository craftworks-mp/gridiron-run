#!/usr/bin/env python3
"""Phone stills: python3 design/off-field-mut/shoot.py LABDIR OUTDIR. 412x915 at 2.5x."""
import functools, http.server, os, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(os.path.dirname(H)); S = tempfile.mkdtemp(); shutil.copytree(R + '/fonts', S + '/fonts'); shutil.copytree(sys.argv[1], S + '/lab'); shutil.copy(H + '/stills.html', S + '/index.html'); O = sys.argv[2]; os.makedirs(O, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=S)); threading.Thread(target=s.serve_forever, daemon=True).start()
NAMES = ['home', 'roster', 'challenges', 'start', 'get', 'loan', 'pack', 'sets', 'draft', 'gauntlet']
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2.5).new_page(); g.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text + str(m.location) and print('  ', m.text[:200])); g.on('pageerror', lambda e: print('  ', e))
    for n in NAMES:
        g.goto(f'http://127.0.0.1:{s.server_port}/index.html?s={n}'); g.wait_for_function('window.ready', timeout=30000); g.screenshot(path=f'{O}/{n}.jpg', type='jpeg', quality=90)
        r = g.evaluate("""()=>{const o=[];const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const t=w.currentNode;if(!t.textContent.trim()||/SCRIPT|STYLE/.test(t.parentNode.tagName))continue;const g=document.createRange();g.selectNodeContents(t);const r=g.getBoundingClientRect();if(r.right>412||r.left<0||r.bottom>915||r.top<0)o.push(t.textContent.trim().slice(0,42)+' '+[r.left,r.right,r.top,r.bottom].map(Math.round))}return o}""")
        print(n, r)
    b.close()
