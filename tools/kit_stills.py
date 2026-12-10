#!/usr/bin/env python3
"""Team kit + gear stills (12/10): kit screen (home with premium finish, away), the Look editor with premium visors,
and a live snap in the kit.
  python3 tools/kit_stills.py --out /tmp/gr-kit"""
import argparse, functools, http.server, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/gr-kit'); A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = tempfile.mkdtemp(prefix='gr-kit-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:500])
    return r


def tall(pg, name):
    """Scroll the popup a screen at a time and stitch the shots into one tall still."""
    from PIL import Image
    pg.set_viewport_size({'width': 412, 'height': 915}); pg.wait_for_timeout(150)
    sel = ev(pg, "const c=['#modal','#mbox'].map(q=>document.querySelector(q)).find(e=>e&&e.scrollHeight>e.clientHeight+4);if(!c)return null;c.setAttribute('data-scr','1');return[c.scrollHeight,c.clientHeight]")
    parts = []
    if not sel:
        f = os.path.join(A.out, name + '.png'); pg.screenshot(path=f); return
    H, h = sel; step = h - 60; y = 0
    y0 = int(ev(pg, "return document.querySelector('[data-scr]').getBoundingClientRect().top")) + 30
    while True:
        ev(pg, f"document.querySelector('[data-scr]').scrollTop={y}"); pg.wait_for_timeout(120)
        top = ev(pg, "return document.querySelector('[data-scr]').scrollTop")
        f = os.path.join(A.out, f'_{name}_{len(parts)}.png'); pg.screenshot(path=f); parts.append((f, top))
        if top + h >= H - 1: break
        y += step
    imgs = [(Image.open(f), t) for f, t in parts]; sc = imgs[0][0].height / 915
    out = Image.new('RGB', (imgs[0][0].width, int((parts[-1][1] + 915) * sc)))
    for k, (im, t) in enumerate(imgs):
        if k: im = im.crop((0, int(y0 * sc), im.width, im.height))
        out.paste(im, (0, int((t + (y0 if k else 0)) * sc)))
    out.save(os.path.join(A.out, name + '.png'))
    for f, _ in parts: os.remove(f)
    ev(pg, "document.querySelector('[data-scr]').removeAttribute('data-scr')")


try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion='reduce')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000)
        ev(pg, "SAVE.legacy.perks.quick=1;save();newRun('pro','quick',{})")
        for _ in range(40):
            if ev(pg, "return !openSlots().length"): break
            ev(pg, "if(!SAVE.run.spin)doSpin()")
            t0 = time.time()
            while ev(pg, "return spinning") and time.time() - t0 < 15: time.sleep(.15)
            ev(pg, "if(!shown.length){SAVE.run.spin=null;return}pickP(shown[0]);closeModal()")
        ev(pg, "closeModal()")
        ev(pg, "const h=HK();h.gear=GH.GEAR.map(g=>g.id);LGP().kit={home:{hel:'#d4af37',hfin:'chrome',stripes:'triple',stripe:'#111111',decal:'star',decC:'#111111',mask:'#151515',mstyle:'cage'}};save();kitModal('home')")
        pg.wait_for_selector('#kitC', state='attached'); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(A.out, '01-kit-home-top.png')); tall(pg, '02-kit-home')
        ev(pg, "LGP().kit.away={hfin:'flake',stripes:'double',decal:'wing',mstyle:'2bar'};save();kitModal('away')"); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(A.out, '03-kit-away-top.png'))
        ev(pg, "document.querySelector('#mbox [data-kt=hel]').click()"); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(A.out, '03b-kit-home-helmet.png'))
        ev(pg, "LGP().kit.home.hfin='matte';LGP().kit.home.hel='#1e7a35';LGP().kit.home.decal='num';save();kitModal('home')"); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(A.out, '04-kit-matte-num.png'))
        for i, (v, a) in enumerate((('rainbow', 'snake'), ('iri', 'none'), ('redm', 'flame'), ('gold', 'none'))):
            ev(pg, f"const p=Object.values(SAVE.run.roster).find(q=>q&&q.pos==='WR');SAVE.looks=SAVE.looks||{{}};SAVE.looks[p.name]={{vis:'{v}',vart:'{a}'}};save();closeModal();lookModal(p.name,p)")
            pg.wait_for_selector('#lkC', state='attached'); pg.wait_for_timeout(250); pg.screenshot(path=os.path.join(A.out, f'05-look-{v}-{a}.png'))
            if i == 0: ev(pg, "document.querySelector('#mbox [data-lt=gear]').click()"); pg.wait_for_timeout(250); pg.screenshot(path=os.path.join(A.out, '05b-look-gear.png'))
        ev(pg, "closeModal();playGame(false)")
        pg.wait_for_selector('#prompt.on .pc', timeout=60000); ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
        pg.wait_for_timeout(5000); pg.screenshot(path=os.path.join(A.out, '06-field.png'))
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors)); [print('  ' + e[:300]) for e in errors]
print('stills:', sorted(os.listdir(A.out)))
