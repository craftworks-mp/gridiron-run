#!/usr/bin/env python3
"""Signature Moment card + mastery medallion stills (12/10, card 20261210-side-gridiron-card-poses).

  python3 tools/hl_stills.py [--out DIR] [--scale 2] [--frame-ms 0]

Boots the real game (index.html), then draws Signature Moment cards for a few real player-seasons through
window.__hl (the live hlCard/hlArt code) plus the 6 mastery medallions and a locked card.
Writes hl.png. --frame-ms pauses the CSS foil/sweep animations at that time so the shine can be checked.
"""
import argparse, functools, http.server, os, socket, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-hl')
ap.add_argument('--scale', type=float, default=2)
ap.add_argument('--frame-ms', type=int, default=1200)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

SAMPLES = [['Randy Moss', 'WR', 2007, 'NE'], ['Plaxico Burress', 'WR', 2007, 'NYG'], ['Adrian Peterson', 'RB', 2012, 'MIN'],
           ['Tom Brady', 'QB', 2016, 'NE'], ['Stefon Diggs', 'WR', 2017, 'MIN'], ['Travis Kelce', 'TE', 2020, 'KC']]
JS = """async ([S,ms])=>{await window.__hl.loadHL();const H=window.__hl;
 [...document.body.children].forEach(e=>{if(e.tagName!=='STYLE'&&e.tagName!=='SCRIPT')e.style.display='none'});document.body.style.cssText='margin:0;background:#0d1117;overflow:visible';
 const sh=document.createElement('div');sh.id='HL';sh.style.cssText='display:inline-block;padding:18px;font:700 13px BC;color:#9aa4b2';document.body.appendChild(sh);
 const row=()=>{const r=document.createElement('div');r.style.cssText='display:flex;gap:16px;margin-bottom:14px;align-items:flex-start';sh.appendChild(r);return r};
 let r=row(),miss=[];
 for(const [name,pos,season,fk] of S){const p={name,pos,season,fk},h=H.hlOf(p);if(!h){miss.push(name);continue}
  const w=document.createElement('div');w.innerHTML=H.hlCard(p,h,false)+'<div style="margin-top:4px;text-align:center">'+name+' '+season+' · pose '+H.hlPose(p,h)[0]+'</div>';r.appendChild(w);H.hlArt(w.querySelector('canvas'),p,h)}
 r=row();{const p={name:'Randy Moss',pos:'WR',season:2007,fk:'NE'},w=document.createElement('div');w.innerHTML=H.hlCard(p,H.hlOf(p),true)+'<div style="text-align:center;margin-top:4px">locked</div>';r.appendChild(w);H.hlArt(w.querySelector('canvas'),p,H.hlOf(p))}
 const md=document.createElement('div');md.style.cssText='display:flex;gap:14px;align-items:center;padding:20px;background:#13213a;border-radius:12px';
 for(let t=1;t<=6;t++){const c=document.createElement('div');c.style.cssText='position:relative;width:80px;height:80px';c.innerHTML=H.mMed(t).replace('class="mmed"','class="mmed" style="position:static;width:80px;height:80px"');md.appendChild(c)}r.appendChild(md);
 document.getAnimations().forEach(a=>{a.pause();a.currentTime=ms});await document.fonts.ready;return miss}"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={'width': 1700, 'height': 1000}, device_scale_factor=A.scale)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.route('**/sw.js', lambda r: r.fulfill(body='', content_type='text/javascript'))
        pg.goto(f'http://127.0.0.1:{port}/index.html')
        pg.wait_for_function('window.__hl&&window.RIG', timeout=20000)
        miss = pg.evaluate(JS, [SAMPLES, A.frame_ms])
        pg.wait_for_timeout(300)
        pg.locator('#HL').screenshot(path=os.path.join(A.out, 'hl.png'))
        b.close()
finally:
    srv.shutdown()
print('missing highlights:', miss if 'miss' in dir() else '?')
print('errors:', len(errors))
for e in errors: print('  ' + e[:300])
print('out:', A.out)
