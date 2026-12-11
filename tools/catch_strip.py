#!/usr/bin/env python3
"""Catch fluidity strips (12/10, card 20261210-side-gridiron-catch-fluidity): one receiver running through a catch,
drawn every frame (30 fps) through the live rig.js motion layer, old way (snap into the catch pose, snap to the carry)
next to the new way (rigGoal's eased reach -> secure -> tuck mix).

  python3 tools/catch_strip.py [--out DIR] [--types hands,highpoint,overshoulder,toetap] [--every 2]

The catch window (w0 before arrival, w1 after) and CRIG are lifted from index.html so the strip matches the game.
Writes catch-strip.png: per type, an OLD row and a NEW row; the frame at the ball's arrival is outlined gold.
"""
import argparse, functools, http.server, os, re, socket, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-catchstrip')
ap.add_argument('--types', default='hands,highpoint,overshoulder,toetap')
ap.add_argument('--every', type=int, default=2)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
src = open(os.path.join(ROOT, 'index.html')).read()
crig = re.search(r'const CRIG=\{.*?\};', src).group(0)
win = re.search(r"const ct=M\.ct,(w0=.*?),(w1=.*?);", src)
assert win, 'catch window not found in index.html'
w0, w1 = win.group(1)[3:], win.group(2)[3:].replace('M.drop', 'false')

PAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#0d1117;color:#9aa4b2;font:700 13px system-ui}
.sheet{padding:12px;display:inline-block}.row{display:flex;gap:2px;margin-bottom:4px;align-items:center}.lab{width:120px}
canvas{background:#2f7d3a;border-radius:4px}canvas.arr{outline:3px solid #ffd23f}</style><script src="/rig.js"></script></head><body><div class="sheet" id="S"></div>
<script>CRIG_SRC
const TYPES=TYPES_JSON,EVERY=__EV__,DPR=2,K={jer:'#0b2a5b',pant:'#f2f2f2',hel:'#0b2a5b',trim:'#c8102e',sock:'#0b2a5b',face:0};
const ss=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
function goal(mode,t,arr,ct,v){const W0=(c=>W0_SRC)(ct),W1=(c=>W1_SRC)(ct),cr=CRIG[ct];const g={live:true,v,dt:1/30,pref:-1.25};let name='run';
 if(t>arr-W0&&t<arr+W1){if(mode==='old'){g.bt=.1;name=cr[0];if(cr[1])g.arms=cr[1]}
  else{const u=(t-arr+W0)/(W0+W1),ca=W0/(W0+W1),w=ss(u/ca),sc=ss((u-ca)/(1-ca));g.mix=[[cr[0],cr[1]||null,w],['carry',null,sc]]}}
 else if(t>=arr+W1)name='carry';
 const a=v<.8?v/.8*.35:Math.min(1,.35+v/7);g.amp=a;g.lean=.16*a;g.name=name;g.noBall=name!=='carry';return g}
for(const ct of TYPES){const arr=.6,v=ct==='toetap'?1.2:6;for(const mode of ['old','new']){const r=document.createElement('div');r.className='row';r.innerHTML='<div class="lab">'+ct+' · '+mode.toUpperCase()+'</div>';S.appendChild(r);
 const m={};for(let f=0;f<=42;f++){const t=f/30,g=goal(mode,t,arr,ct,v),pose=RIG.motion(m,g);if(f%EVERY)continue;
  const c=document.createElement('canvas');c.width=96*DPR;c.height=150*DPR;c.style.width='96px';c.style.height='150px';if(Math.abs(t-arr)<EVERY/60)c.className='arr';r.appendChild(c);
  const x=c.getContext('2d');x.scale(DPR,DPR);RIG.rig(x,50,146,3.5,Object.assign({},K,{pose,yaw:m.yaw,cam:.12,ht:73,wt:200,num:11,ball:g.name==='carry',lk:{skin:'#8d5a3b',hc:'#16110d',hair:'short',vis:'none',slv:'short',glv:'black',cleat:'#111',num:11}}))}}}
window.__done=1;</script></body></html>"""
PAGE = (PAGE.replace('CRIG_SRC', crig).replace('TYPES_JSON', repr(A.types.split(','))).replace('__EV__', str(A.every))
        .replace('W0_SRC', w0.replace('ct===', 'c===')).replace('W1_SRC', w1.replace('ct===', 'c===')))

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1800, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('**/__cs.html', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        pg.goto(f'http://127.0.0.1:{port}/__cs.html'); pg.wait_for_function('window.__done===1', timeout=15000)
        pg.locator('#S').screenshot(path=os.path.join(A.out, 'catch-strip.png')); b.close()
finally:
    srv.shutdown()
print('errors:', len(errors))
for e in errors: print('  ' + e[:300])
print('out:', A.out)
