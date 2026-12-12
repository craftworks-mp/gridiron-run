#!/usr/bin/env python3
"""Playbook stills (12/11): home tile, the playbook screen (full height), a pass play with a route swap + 1st read,
a locked award play, a pack with plays, then one simmed game checking every called play came from the gameday set.
  python3 tools/playbook_stills.py --out /tmp/gr-pb"""
import argparse, functools, http.server, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/gr-pb'); A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = tempfile.mkdtemp(prefix='gr-pb-')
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
        pg.screenshot(path=os.path.join(A.out, '01-home.png'))
        pg.click('#toPb'); pg.wait_for_selector('#modal.on .pbG', state='attached'); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(A.out, '02-playbook-top.png')); tall(pg, '03-playbook')
        pg.click('#mbox .pbC[data-pb="mesh"]'); pg.wait_for_selector('#mbox .pbSvg.big', state='attached')
        pg.click('#mbox [data-s="WR1"]:not(.on) >> nth=0'); pg.wait_for_timeout(100)
        pg.click('#mbox [data-pr="TE"]'); pg.wait_for_timeout(100); pg.click('#pbTog'); pg.wait_for_timeout(150)
        tall(pg, '04-play-edited')
        print('edits:', ev(pg, "return JSON.stringify(SAVE.plays.ed)"), 'book:', ev(pg, "return SAVE.plays.book.join(',')"))
        ev(pg, "PB_TAB='deep';playbookModal()"); pg.wait_for_timeout(150); pg.screenshot(path=os.path.join(A.out, '05-deep-tab.png'))
        pg.click('#mbox .pbC[data-pb="sluggo"]'); pg.wait_for_timeout(150); pg.screenshot(path=os.path.join(A.out, '06-locked-award.png'))
        ev(pg, "closeModal();HK().packs.gold=1;HK().packs.std=1;save();openPackNow('gold')"); pg.wait_for_timeout(1200)
        tall(pg, '07-gold-pack')
        ev(pg, "HK().ach.po1=Date.now();syncAchPlays(1)")
        print('owned after pack + award:', ev(pg, "return PB().owned.length"), 'y_cross:', ev(pg, "return PB().owned.includes('y_cross')"))
        ev(pg, "closeModal();SAVE.legacy.perks.install=1;SAVE.legacy.perks.quick=1;save();newRun('pro','quick',{})")
        for _ in range(40):
            if ev(pg, "return !openSlots().length"): break
            ev(pg, "if(!SAVE.run.spin)doSpin()")
            t0 = time.time()
            while ev(pg, "return spinning") and time.time() - t0 < 15: time.sleep(.15)
            ev(pg, "if(!shown.length){SAVE.run.spin=null;return}pickP(shown[0]);closeModal()")
        ev(pg, "closeModal()")
        res = ev(pg, """const r=SAVE.run,my=myRoster(),opp=oppOf(r.sched[0]),FA=frApply(r,my,opp),out=E.playAuto(gridRng(r.seed+7919),my,opp,Object.assign({diff:r.diff},FA.opts));
          const bk=FA.opts.book;let n=0,bad=0,ed=0;out.events.forEach(e=>{if(e.kind==='play'&&e.mine&&e.play&&!e.trick){n++;if(!bk.includes(e.play))bad++;if(e.rt)ed++}});
          return {size:bk.length,check:E.bookCheck(bk,bk.length).ok,snaps:n,outside:bad,editedSnaps:ed,hasMesh:bk.includes("mesh")}""")
        print('sim:', res)
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors)); [print('  ' + e[:300]) for e in errors]
print('stills:', sorted(os.listdir(A.out)))
