#!/usr/bin/env python3
"""Card frame stills for Gridiron Run: real draft cards at full size (232 x 352) wearing pack frames,
plus the style-sheet swatches. Two shots per call: motion at rest, and mid-motion (glint / sheen / flicker).

  python3 tools/frame_stills.py --frames gold,carbon [--out DIR] [--scale 3]
"""
import argparse, functools, http.server, os, socket, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--frames', default='gold,carbon')
ap.add_argument('--out', default='/tmp/gr-frames')
ap.add_argument('--scale', type=float, default=3)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True, stdout=subprocess.DEVNULL)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()

BUILD = """(()=>{const ids=IDS;
 const pool=[];for(const fk of Object.keys(E.DATA.teams).filter(k=>E.DATA.teams[k].seasons[2019]).slice(0,8)){try{pool.push(...E.draftPool(E.rng(7+pool.length),fk,'2019'))}catch(e){}}
 const pick=pool.filter(p=>p&&p.ovr).sort((a,b)=>b.ovr-a.ovr);
 const box=document.createElement('div');box.id='frStill';box.style.cssText='position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 30%,#1a2442,#070b16);display:flex;flex-wrap:wrap;gap:26px;align-content:flex-start;justify-content:center;padding:26px 10px';
 document.body.appendChild(box);const h=SAVE.hk||(SAVE.hk={});h.cc=h.cc||{};
 ids.forEach((f,k)=>{const p=Object.assign({},pick[k*3%pick.length]);p.hid=0;p.tier=['allpro','probowl','legend'][k%3];p.abil=(E.ABIL[p.pos]||[]).slice(0,p.tier==='probowl'?1:2).map(x=>x[0]);h.cc[GM.pid(p)]={fx:null,lv:{},fr:f};box.insertAdjacentHTML('beforeend',tcard(p,k,'big'));const c=box.lastElementChild;cardArt(c.querySelector('canvas'),p);c.querySelectorAll('.bar i').forEach(i=>i.style.width=i.dataset.w+'%')});
 box.insertAdjacentHTML('beforeend','<div style="flex-basis:100%;height:0"></div>'+ids.map(f=>`<div class="frT on" style="width:76px">${'<span class="frSw fr-'+f+(FR_SVG[f]?' frv':'')+'"><i></i>'+frSvg(f)+'</span>'}${frName(f)}</div>`).join(''));
 return pick.length})()"""

errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ids = A.frames.split(',')
        w = 26 + len(ids) * 258
        ctx = b.new_context(viewport={'width': max(412, w), 'height': 560}, device_scale_factor=A.scale)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000)
        n = pg.evaluate("c=>window.__gr(c)", BUILD.replace('IDS', repr(ids)))
        pg.wait_for_timeout(500)
        for name, t in (('rest', 0), ('motion', None)):
            # rest: every frame animation at 0; motion: each at its own mid-sweep / flicker moment
            pg.evaluate("""t=>document.getAnimations().forEach(a=>{const e=a.effect&&a.effect.target;if(!e||!e.closest||!e.closest('.frSvg,.tcard'))return;a.pause();const d=a.effect.getTiming().duration;a.currentTime=t===null?d*.78:0})""", t)
            pg.wait_for_timeout(120)
            f = os.path.join(A.out, f'frames-{"-".join(ids)}-{name}.png'); pg.screenshot(path=f); print(f)
        b.close()
finally:
    srv.shutdown()
print('cards:', n, '| errors:', len(errors))
for e in errors: print('  ' + e[:300])
