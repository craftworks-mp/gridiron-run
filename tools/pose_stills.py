#!/usr/bin/env python3
"""Card-art pose stills (12/10, card 20261210-side-gridiron-card-poses): every picture-day pose in CARDP
at card size and card camera (yaw -.45, cam .12, the same call figOrRig makes for cardArt).

  python3 tools/pose_stills.py [--out DIR] [--scale 2] [--zoom 1]

Writes poses.png (one row per position, today's single CPOSE pose first, then every CARDP pose).
CARDP, CPOSE, RIGP and the kit helpers are lifted from index.html at run time, so the sheet is always the live code.
"""
import argparse, functools, http.server, os, re, socket, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-poses')
ap.add_argument('--scale', type=float, default=2)
ap.add_argument('--lefty', action='store_true', help='draw the QB row left-handed (Chat 4)')
ap.add_argument('--zoom', type=float, default=1, help='card art magnification (2 = phone-zoom close-up)')
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

src = open(os.path.join(ROOT, 'index.html')).read()
def grab(start, end):
    i = src.index(start); j = src.index(end, i); return src[i:j]
lifted = '\n'.join([
    grab('function shade(', '\n'), grab('const lum=', '\n'), grab('const TEAMC=', '\n'), grab('const kitC=', '\n'),
    grab('const lkGear=', '\n'), grab('const RIGP=', '\n'), grab('const CPOSE=', '\n'), grab('const CARDP=', 'const strH=')])
fonts = '\n'.join(re.findall(r'@font-face\{[^}]*\}', src))

PAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>FONTS
body{margin:0;background:#0d1117;color:#e8ecf2;font:600 14px BC,system-ui}
.sheet{padding:14px 16px;display:inline-block}h2{font:800 22px BC;margin:0 0 8px}
.row{display:flex;gap:6px;align-items:flex-end;margin-bottom:8px}.lab{width:44px;font:800 15px BC;color:#9aa4b2}
.cell{border-radius:8px;overflow:hidden}.cap{font:700 12px BC;color:#9aa4b2;text-align:center;margin-top:2px}
.now .cap{color:#f0b429}
</style><script src="/rig.js"></script><script>LIFTED</script></head><body></body>
<script>
const Z=ZOOM,DPR=window.devicePixelRatio||1;
const PL={QB:['TEN',76,225,8,'#e3b08a','short','stubble','clear'],RB:['JAX',70,215,22,'#6c432c','locks','none','smoke'],
 WR:['TEN',73,195,11,'#8d5a3b','twists','stubble','gold'],TE:['JAX',77,250,87,'#c98e66','short','full','none'],
 OL:['TEN',77,315,77,'#c98e66','short','full','none'],DEF:['JAX',75,255,null,'#5a3a28','short','full','smoke']};
function card(parent,cls,cap,pos,cp,arm){const [tm,ht,wt,num,skin,hair,beard,vis]=PL[pos],k=kitC(TEAMC[tm]);
 const w=226*Z,h=190*Z,d=document.createElement('div');d.className=cls;const cell=document.createElement('div');cell.className='cell';
 const c=document.createElement('canvas');c.width=w*DPR;c.height=h*DPR;c.style.width=w+'px';c.style.height=h+'px';cell.appendChild(c);d.appendChild(cell);
 const t=document.createElement('div');t.className='cap';t.textContent=cap;d.appendChild(t);parent.appendChild(d);
 const x=c.getContext('2d');x.scale(DPR*Z,DPR*Z);x.fillStyle=k.jer;x.fillRect(0,0,226,190);
 const g0=x.createRadialGradient(150,70,0,150,70,140);g0.addColorStop(0,'#ffffff33');g0.addColorStop(1,'#0000');x.fillStyle=g0;x.fillRect(0,0,226,190);
 const lk={skin,hc:'#16110d',hair,beard,vis,slv:'short',glv:'black',cleat:'#111',num};
 const nm=cp?cp[2]:RIGP[arm]||'set',ball=pos!=='OL'&&pos!=='DEF';
 const g=cp?{name:nm,arms:cp[3]||null,amp:cp[5]||0,ph:cp[4]==null?1.2:cp[4],noBall:!ball,live:false,pref:-.45,dt:0,prog:cp[6]||0}
  :{name:nm,amp:nm==='carry'?.9:0,ph:1.2,noBall:!ball,live:false,pref:-.45,dt:0,prog:0};
 if(window.LEFTY&&pos==='QB')g.lefty=1;
 RIG.rig(x,cpX(cp),194,cpS(cp),Object.assign({},k,{tag:'',face:1,ball,lk,ht,wt,num:pos==='DEF'?null:num,pose:RIG.motion({},g),yaw:cp&&cp[7]!=null?cp[7]:-.45,cam:.12,cage:nm==='stance3'}))}
const s=document.createElement('div');s.className='sheet';s.id='P';s.innerHTML='<h2>Card poses · first column = today (gold)</h2>';document.body.appendChild(s);
for(const pos of ['QB','RB','WR','TE','OL','DEF']){const r=document.createElement('div');r.className='row';r.innerHTML='<div class="lab">'+pos+'</div>';s.appendChild(r);
 card(r,'now','today: '+CPOSE[pos],pos,null,CPOSE[pos]);for(const cp of CARDP[pos])card(r,'',cp[1],pos,cp)}
window.__done=1;
</script></html>"""
PAGE = PAGE.replace('FONTS', fonts).replace('LIFTED', lifted).replace('ZOOM', str(A.zoom))

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={'width': 1600, 'height': 900}, device_scale_factor=A.scale)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.route('**/__poses.html', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        if A.lefty: pg.add_init_script('window.LEFTY=1')
        pg.goto(f'http://127.0.0.1:{port}/__poses.html')
        pg.wait_for_function('window.__done===1', timeout=15000)
        pg.evaluate('document.fonts.ready')
        pg.locator('#P').screenshot(path=os.path.join(A.out, 'poses.png'))
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors))
for e in errors: print('  ' + e[:300])
print('out:', A.out)
