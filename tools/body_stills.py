#!/usr/bin/env python3
"""Body proportion stills (12/10, card 20261210-side-gridiron-body-proportions): real NFL builds from 4 sides,
main's rig.js ('before') next to the working copy ('after').

  python3 tools/body_stills.py [--out DIR] [--base origin/main]

Writes A-views.png (5 builds x front / 3/4 / side / back, standing, card camera), B-game.png (the same builds at
the broadcast camera in run / throw / block) and C-close.png (big torso close-ups, 3/4 + side)."""
import argparse, functools, http.server, os, re, socket, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-body')
ap.add_argument('--base', default='origin/main')
ap.add_argument('--scale', type=float, default=2)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

SITE = tempfile.mkdtemp(prefix='gr-body-')
open(os.path.join(SITE, 'rig.js'), 'w').write(open(os.path.join(ROOT, 'rig.js')).read())
old = subprocess.run(['git', '-C', ROOT, 'show', A.base + ':rig.js'], capture_output=True, text=True, check=True).stdout
open(os.path.join(SITE, 'rig_old.js'), 'w').write(old)
src = open(os.path.join(ROOT, 'index.html')).read()
fonts = '\n'.join(re.findall(r'@font-face\{[^}]*\}', src)).replace("url(fonts/", "url(/fonts/").replace('url("fonts/', 'url("/fonts/')
os.symlink(os.path.join(ROOT, 'fonts'), os.path.join(SITE, 'fonts'))

PAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>FONTS
body{margin:0;background:#0d1117;color:#e8ecf2;font:600 14px BC,system-ui}
.sheet{padding:14px 16px;display:inline-block}h2{font:800 22px BC;margin:0 0 8px;letter-spacing:.5px}
.row{display:flex;gap:6px;align-items:flex-end}.lab{width:86px;font:700 13px BC;color:#9aa4b2}
.cell{background:linear-gradient(#5d7a62,#3f5f46);border-radius:8px}.cap{font:700 12px BC;color:#9aa4b2;text-align:center;margin-top:2px}
.gap{width:14px}
</style><script src="/rig_old.js"></script><script>window.rigOld=window.rig;</script><script src="/rig.js"></script></head><body></body>
<script>
const KIT={jer:'#0c2340',trim:'#4b92db',pant:'#c8d1dc',hel:'#0c2340',sock:'#0c2340',stripe:'#4b92db',logo:'T'};
const PL=[
 ['WR',"6'1\" 195",{ht:73,wt:195,num:11,lk:{skin:'#8d5a3b',hc:'#16110d',hair:'twists',vis:'gold',slv:'short',glv:'team'}}],
 ['RB',"5'10\" 215",{ht:70,wt:215,num:22,lk:{skin:'#6c432c',hc:'#16110d',hair:'locks',vis:'smoke',slv:'bands',glv:'black',bandW:1}}],
 ['QB',"6'4\" 225",{ht:76,wt:225,num:8,lk:{skin:'#e3b08a',hc:'#4a3020',hair:'short',beard:'stubble',vis:'clear',slv:'short',glv:'white'}}],
 ['TE',"6'5\" 255",{ht:77,wt:255,num:87,lk:{skin:'#c98e66',hc:'#4a3020',hair:'short',beard:'full',vis:'none',slv:'short',glv:'black'}}],
 ['OL',"6'5\" 315",{ht:77,wt:315,num:77,cage:true,lk:{skin:'#c98e66',hc:'#4a3020',hair:'short',beard:'full',vis:'none',slv:'short',glv:'black'}}]];
const DPR=window.devicePixelRatio||1;
function canvas(w,h,parent,cap){const d=document.createElement('div');d.className='cell';const c=document.createElement('canvas');c.width=w*DPR;c.height=h*DPR;c.style.width=w+'px';c.style.height=h+'px';d.appendChild(c);
 const wrap=document.createElement('div');wrap.appendChild(d);if(cap){const t=document.createElement('div');t.className='cap';t.textContent=cap;wrap.appendChild(t)}parent.appendChild(wrap);const x=c.getContext('2d');x.scale(DPR,DPR);return x}
function sheet(id,title){const s=document.createElement('div');s.className='sheet';s.id=id;s.innerHTML='<h2>'+title+'</h2>';document.body.appendChild(s);return s}
function row(s,label){const r=document.createElement('div');r.className='row';r.style.marginBottom='8px';r.innerHTML='<div class="lab">'+label+'</div>';s.appendChild(r);return r}
const gap=r=>{const g=document.createElement('div');g.className='gap';r.appendChild(g)};
const VIEWS=[[0,'front'],[.75,'3/4'],[Math.PI/2,'side'],[Math.PI,'back']];
{const s=sheet('A','A · Builds from 4 sides, standing (left 4 = before, right 4 = after)');
 PL.forEach(([pos,lab,p],i)=>{const r=row(s,pos+'<br>'+lab);
  for(const [fn,tag] of [[rigOld,'before'],[rig,'after']]){for(const [y,cap] of VIEWS){const x=canvas(118,196,r,i?'':tag+' '+cap);fn(x,59,186,3.3,Object.assign({},KIT,p,{pose:'set',yaw:y,cam:.12}))}gap(r)}})}
{const s=sheet('B','B · Broadcast camera: run, throw/catch, block (before | after)');
 const acts=[['run',.9,Math.PI-.4],['run',2.6,Math.PI/2],['throw',0,Math.PI+.35],['block',0,Math.PI]];
 PL.forEach(([pos,lab,p],i)=>{const r=row(s,pos);
  for(const [fn,tag] of [[rigOld,'before'],[rig,'after']]){for(const [pose,ph,y] of acts){const x=canvas(110,150,r,i?'':tag+' '+pose);fn(x,55,140,2.6,Object.assign({},KIT,p,{pose,ph,yaw:y,cam:.32}))}gap(r)}})}
{const s=sheet('C','C · Torso close-up: 3/4 and side (before | after)');
 for(const k of [0,2,4]){const [pos,lab,p]=PL[k];const r=row(s,pos+'<br>'+lab);
  for(const [fn,tag] of [[rigOld,'before'],[rig,'after']]){for(const [y,cap] of [[.75,'3/4'],[Math.PI/2,'side'],[Math.PI-.75,'back 3/4']]){const x=canvas(170,170,r,k?'':tag+' '+cap);fn(x,85,262,6.2,Object.assign({},KIT,p,{pose:'set',yaw:y,cam:.12}))}gap(r)}}}
window.READY=true;
</script></html>"""
open(os.path.join(SITE, 'index.html'), 'w').write(PAGE.replace('FONTS', fonts))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(device_scale_factor=A.scale, viewport={'width': 1400, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html')
        pg.wait_for_function('window.READY===true', timeout=20000)
        pg.evaluate('document.fonts.ready')
        for sid, name in [('A', 'A-views'), ('B', 'B-game'), ('C', 'C-close')]:
            pg.locator('#' + sid).screenshot(path=os.path.join(A.out, name + '.png'))
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errs)); [print(' ', e) for e in errs]
print('wrote', A.out)
