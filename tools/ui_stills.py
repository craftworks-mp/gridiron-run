#!/usr/bin/env python3
"""Tall phone stills of the upgrade lists and the player page (12/10).
Drafts a quick run, then sets a mid-season Front Office (two facilities maxed, one partway; OC tree done, DC partway)
and a WR + QB with a few runs of history, and shoots each screen at full height.
  python3 tools/ui_stills.py --out /tmp/gr-ui"""
import argparse, functools, http.server, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/gr-ui'); A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = tempfile.mkdtemp(prefix='gr-ui-')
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
        # mid-season Front Office: facilities 5/5/2, OC tree done, DC 3/1/0, ST 1/0/0
        ev(pg, "const r=SAVE.run,f=frOf(r),ids=GE.FAC_IDS;ids.forEach((k,i)=>f.fac[k]=i<2?5:i===2?2:0);f.budget=14;const fo=foOf(r);"
               "Object.assign(fo.tree.oc,{run:3,pass:3,sit:3});Object.assign(fo.tree.dc,{rush:3,cov:1,rund:0});Object.assign(fo.tree.st,{kick:1,ret:0,kcov:0});save();facModal(r)")
        pg.wait_for_selector('#modal.on .lad', state='attached'); tall(pg, '01-facilities')
        ev(pg, "document.querySelector('#mbox details.fold').open=true"); tall(pg, '02-facilities-maxed-open')
        ev(pg, "closeModal();foModal(SAVE.run,'staff')"); pg.wait_for_selector('#modal.on [data-cap]', state='attached'); tall(pg, '03-staff-trees')
        # player pages: a WR and the QB with three runs of history
        ev(pg, """closeModal();const R=SAVE.run.roster,pick=pos=>Object.values(R).find(x=>x&&x.pos===pos);
          const mk=(p,mt,mp,form,lines)=>{const id=GM.pid(p);SAVE.col[id+'|ui']={p,v:'base'};SAVE.pl[id]={mt,mp,form,runs:lines.length,car:lines.reduce((a,l)=>{for(const k in l)a[k]=(a[k]||0)+l[k];return a},{}),
            aw:{},seasons:lines.map((line,i)=>({date:'12/'+(9-i),season:p.season-i,fk:p.fk,tier:'base',rec:['13-4 · champs','11-6','8-9'][i]||'10-7',d:form[form.length-1-i]||0,
            parts:i?[]:[['Usage',22],['Production',45],['Mistakes',-5],['Player of the Game',16],['Offensive Player of the Year',8],['All-Pro',6],['Playoff wins',9],['Title',12],['Expected',-22]],line}))};return id};
          const w=pick('WR')||pick('TE'),q=pick('QB');
          window.__ui={w:mk(w,3,91,[34,-12,91],[{tgt:282,rec:216,reyd:2730,retd:14},{tgt:240,rec:170,reyd:2105,retd:9},{tgt:210,rec:131,reyd:1490,retd:6}]),
            q:mk(q,4,140,[55,70,15],[{att:590,cmp:402,pyd:4880,ptd:38,int:9},{att:560,cmp:361,pyd:4210,ptd:31,int:12}])};save();playerModal(window.__ui.w)""")
        pg.wait_for_selector('#modal.on .mx2'); tall(pg, '04-player-wr')
        ev(pg, "closeModal();playerModal(window.__ui.q)"); pg.wait_for_selector('#modal.on .mx2'); tall(pg, '05-player-qb')
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors)); [print('  ' + e[:300]) for e in errors]
print('stills:', sorted(os.listdir(A.out)))
