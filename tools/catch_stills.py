#!/usr/bin/env python3
"""Catch-system stills (12/10): every catch pose from the broadcast camera (behind the offense) and from the side.

  python3 tools/catch_stills.py [--out DIR]

Writes catch-poses.png: one row per catch type (hands, basket, over the shoulder, one-handed, behind, high,
high-point, contested, low, diving, toe-tap), each at 3 body turns, drawn through the live rig.js motion layer.
"""
import argparse, functools, http.server, os, socket, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/gr-catch'); A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
PAGE = r"""<!doctype html><html><body style="margin:0;background:#2f7a37"><canvas id=c></canvas><script src="rig.js"></script><script>
const T=[['hands','run','cHands'],['basket','run','cBasket'],['over the shoulder','run','cOver'],['one-handed','run','cOne'],['behind','run','cBehind'],
 ['high','c_high'],['high-point','c_highpoint'],['contested','c_contested'],['low','c_low'],['diving','c_dive'],['toe-tap','c_toetap']];
const Y=[[Math.PI,'camera (behind)'],[Math.PI-.8,'3/4'],[Math.PI/2,'side']];
const cw=190,ch=230,c=document.getElementById('c');c.width=cw*Y.length*2+10;c.height=Math.ceil(T.length/2)*ch;const x=c.getContext('2d');
x.font='700 14px system-ui';
T.forEach(([lab,name,arms],i)=>{const col=i%2,row=Math.floor(i/2);
 Y.forEach(([yaw,cap],j)=>{const ox=col*(cw*Y.length+10)+j*cw,oy=row*ch;x.fillStyle=(i+j)%2?'#2c7434':'#317e3a';x.fillRect(ox,oy,cw,ch);
  const m={};const p=RIG.motion(m,{name,arms,amp:.8,reset:1,v:0,live:false,ph:.9});
  RIG.rig(x,ox+cw/2,oy+ch-18,4,{pose:p,yaw,cam:.3,ht:74,wt:205,jer:'#1d3a8a',pant:'#e8e8e8',hel:'#1d3a8a',trim:'#ffffff',sock:'#1d3a8a',num:11});
  x.fillStyle='#fff';x.fillText(j?cap:lab+' · '+cap,ox+6,oy+16)})});
window.done=1;</script></body></html>"""
open(os.path.join(ROOT, '_catch_stills.html'), 'w').write(PAGE)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1200, 'height': 1400})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/_catch_stills.html'); pg.wait_for_function('window.done', timeout=20000)
        pg.locator('#c').screenshot(path=os.path.join(A.out, 'catch-poses.png')); b.close()
finally:
    srv.shutdown(); os.remove(os.path.join(ROOT, '_catch_stills.html'))
print('errors:', len(errs)); [print(' ', e[:300]) for e in errs]
print(os.path.join(A.out, 'catch-poses.png'))
