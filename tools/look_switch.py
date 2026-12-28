#!/usr/bin/env python3
"""The 3D STADIUM switch, on the exact files that get published: a save made in the live version is loaded into this one, then games are kicked off
with the switch on, off and on again, plus the drill first thing, a phone where the 3D can't load, and one where it loads too late.
  python3 tools/look_switch.py [--old SITEDIR] [--out /tmp/ls]        SITEDIR = a staged copy of the live version (git worktree of origin/main + its stage_site.sh)"""
import argparse, functools, http.server, json, os, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser(); a.add_argument('--old'); a.add_argument('--out', default='/tmp/ls'); A = a.parse_args(); os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-look-'); subprocess.run(['sh', R + '/tools/stage_site.sh', SITE], check=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(d):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_port}/index.html'
bad = []; er = []
def ok(name, good, info=''):
    print('ok  ' if good else 'FAIL', name, info)
    if not good: bad.append(name)
def ev(pg, c):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + c + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:600])
    return r
def wait(pg, x, t=30):
    t0 = time.time()
    while time.time() - t0 < t:
        if ev(pg, 'return !!(' + x + ')'): return True
        time.sleep(.1)
    return False
def openp(ctx, url, save=None):
    if save: ctx.add_init_script("if(!localStorage.getItem('__in')){localStorage.setItem('__in','1');const s=" + json.dumps(save) + ";for(const k in s)localStorage.setItem(k,s[k])}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: er.append(str(e)[:300])); pg.goto(url, wait_until='domcontentloaded'); pg.wait_for_selector('#home.on', timeout=60000); return pg
def kick(pg):
    ev(pg, "closeModal();hub()"); pg.click('#play'); pg.wait_for_timeout(300); pg.click('#cmX')
def quit_(pg):
    # a quit during the intro or the coin toss gets lost (also in h44, card 20261228-side-gridiron-quit-early), so wait for the toss and press again if a second question comes up
    wait(pg, "V&&!V.intro&&LASTEV", 40); t0 = time.time()
    while time.time() - t0 < 40 and ev(pg, "return !!V"): ev(pg, "$('#quit').click()"); time.sleep(1)
    ok('back on the season screen after quitting', wait(pg, "!V&&$('#hub').classList.contains('on')", 5))
LOOK = "return{cg:!!CG,nh:$('#game').classList.contains('nh'),field:!!(V&&V.cgc),home:V&&V.env?V.env.home:null,sched:isHome(SAVE.run,SAVE.run.res.length)}"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); new = serve(SITE)
    C = lambda **k: b.new_context(viewport={'width': 412, 'height': 800}, **k)
    # a season under way, made in the live version (or this one without --old)
    pg = openp(C(), serve(A.old) if A.old else new)
    ev(pg, "SAVE.speed=3;save();newRun('pro','full',{})")
    for _ in range(40):
        if ev(pg, "return !openSlots().length"): break
        ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning"); last = ev(pg, "return openSlots().length===1&&shown.length>0"); good = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
        if good and last: pg.click('#cmX'); break
        if good: ev(pg, "closeModal()")
    try: pg.wait_for_selector('#modal.on #cpGo', timeout=2000); pg.click('#cpGo')
    except Exception: pass
    pg.wait_for_selector('#hub.on')
    if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
    ev(pg, "for(let i=0;i<3;i++)simHeadless();save()"); was = ev(pg, "return[SAVE.run.res.length,JSON.stringify(SAVE.run.res.map(x=>[x.won,x.me,x.them])),Object.values(SAVE.run.roster).map(q=>q&&q.name).join()]")
    save = pg.evaluate("()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k)}return o}"); pg.close()
    # 1) that save here, with the switch never touched
    pg = openp(C(), new, save); now = ev(pg, "return[SAVE.run.res.length,JSON.stringify(SAVE.run.res.map(x=>[x.won,x.me,x.them])),Object.values(SAVE.run.roster).map(q=>q&&q.name).join()]")
    ok('the old save opens with the same season', was == now, f'{now[0]} games played'); ev(pg, "hub()"); kick(pg); ok('game 1 kicks off in 3D', wait(pg, "V&&V.cgc")); s = ev(pg, LOOK); ok('new scoreboard, schedule home/away', s['nh'] and s['home'] == s['sched'], str(s)); time.sleep(4); pg.screenshot(path=A.out + '/1-on.png'); quit_(pg)
    ev(pg, "hub()"); pill = ev(pg, "return $('#hub').innerText.match(/\\b(HOME|AWAY)\\b/g).slice(0,4)"); ok('HOME / AWAY says the same everywhere on the matchup', len(set(pill)) == 1 and len(pill) > 1, str(pill))
    ev(pg, "settings()"); ok('switch shows on', ev(pg, "return $('#s3d').classList.contains('on')")); pg.screenshot(path=A.out + '/2-settings.png'); pg.click('#s3d'); ok('switch shows off and is saved', ev(pg, "return !$('#s3d').classList.contains('on')&&JSON.parse(localStorage.getItem(KEY)).set.clean===false"))
    kick(pg); time.sleep(6); s = ev(pg, LOOK); ok('switched off: all old look', not (s['cg'] or s['nh'] or s['field']), str(s)); pg.screenshot(path=A.out + '/3-off.png'); quit_(pg)
    ev(pg, "lookModal('YOU|WR1',null,()=>{})"); time.sleep(.4); ok('Look screen uses the old figure', ev(pg, "return $('#lkC').width===320")); ev(pg, "closeModal();settings()"); pg.click('#s3d'); kick(pg); ok('switched on again: 3D', wait(pg, "V&&V.cgc")); s = ev(pg, LOOK); ok('new scoreboard again', s['nh'], str(s)); quit_(pg)
    ev(pg, "lookModal('YOU|WR1',null,()=>{})"); time.sleep(1.5); pg.screenshot(path=A.out + '/4-look.png'); pg.close()
    # 2) the 2-minute drill as the first thing after opening
    pg = openp(C(), new, save); ev(pg, "runDrill(6);0"); ok('drill opens in 3D with a stadium', wait(pg, "V&&V.cgc")); time.sleep(3); pg.screenshot(path=A.out + '/5-drill.png'); pg.close()
    # 3) the 3D files can't load at all
    c = C(service_workers='block'); c.route('**/clean/**', lambda r: r.abort()); pg = openp(c, new, save); kick(pg); time.sleep(5); s = ev(pg, LOOK); ok("3D can't load: the game runs in the old look", ev(pg, "return !!V") and not (s['cg'] or s['nh']), str(s)); pg.screenshot(path=A.out + '/6-noload.png'); quit_(pg)
    ev(pg, "lookModal('YOU|WR1',null,()=>{})"); time.sleep(1); n = ev(pg, "const c=$('#lkC'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>0;return n"); ok('Look screen still shows a man', n > 2000, f'{n} px'); pg.close()
    # 4) the 3D arrives after the 12 s wait: that game stays in the old look to the end, the next one is 3D
    c = C(service_workers='block'); gate = {'go': False, 'q': []}
    def hold(r):
        if gate['go']: r.continue_()
        else: gate['q'].append(r)
    c.route('**/clean/view.js*', hold); pg = openp(c, new, save); kick(pg); pg.wait_for_timeout(13500); gate['go'] = True; [r.continue_() for r in gate['q']]; ok('late 3D has loaded', wait(pg, "CG3")); pg.wait_for_timeout(3000); s = ev(pg, LOOK); ok('a late load never changes a game under way', not (s['cg'] or s['nh'] or s['field']), str(s)); quit_(pg); kick(pg); ok('the next game is 3D', wait(pg, "V&&V.cgc")); pg.close(); b.close()
print('page errors', er[:6]); print('ALL OK' if not bad and not er else 'PROBLEMS: ' + ', '.join(bad)); raise SystemExit(1 if bad or er else 0)
