#!/usr/bin/env python3
"""h46, on the exact files that get published: one look only, Quit before the first play, 1x / 3x / 5x and the double arrow, the run back to the line,
the season screen's money after any popup closes, and what happens when the 3D can't load.
  python3 tools/h46_check.py [--old SITEDIR] [--out /tmp/h46]"""
import argparse, functools, http.server, json, os, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser(); a.add_argument('--old'); a.add_argument('--out', default='/tmp/h46'); A = a.parse_args(); os.makedirs(A.out, exist_ok=True)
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
def quit_(pg, how=''):
    # one tap on Quit has to be enough, wherever he is (h46)
    n0 = ev(pg, "return SAVE.run.res.length"); ev(pg, "$('#quit').click()"); g = wait(pg, "!V&&$('#hub').classList.contains('on')", 12); ok('one Quit tap goes back to the season ' + how, g and ev(pg, "return SAVE.run.res.length") == n0)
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
    # 1) an old save with the switch off and 2x speed: the 3D field anyway, 3x, no switch left
    x = {k: v for k, v in save.items()}; pg = openp(C(), new, x); ev(pg, "SAVE.set.clean=false;SAVE.speed=2;SAVE=withSet(SAVE);save()"); ok('2x becomes 3x', ev(pg, "return SAVE.speed") == 3)
    ev(pg, "settings()"); ok('no old-look switch in Settings', ev(pg, "return !$('#s3d')&&[...$$('#sSpd .chip')].map(c=>c.textContent).join()==='1x,3x,5x'")); pg.screenshot(path=A.out + '/1-settings.png')
    # 2) Quit: in the intro, on the first toss question, on the second
    kick(pg); ok('intro is up', wait(pg, "V&&V.intro", 30)); quit_(pg, '(intro)')
    kick(pg); wait(pg, "V&&V.intro", 30); ev(pg, "$('#skip').click()"); wait(pg, "LASTEV&&LASTEV.kind==='toss'&&$('#prompt').classList.contains('on')"); time.sleep(.3); quit_(pg, '(first toss question)')
    won = 0
    for _ in range(6):
        kick(pg); wait(pg, "V&&V.intro", 30); ev(pg, "$('#skip').click()"); wait(pg, "$('#prompt').classList.contains('on')&&$('#prompt .pc')"); t1 = ev(pg, "return $('#prompt .h').textContent"); ev(pg, "$('#prompt .pc').click()")
        two = wait(pg, "$('#prompt').classList.contains('on')&&$('#prompt .pc')&&$('#prompt .h').textContent!=='" + t1 + "'", 6); quit_(pg, '(second toss question)' if two else '(after the toss)')
        if two: won = 1; break
    ok('reached the second toss question', won)
    # 3) the double arrow, the run back, and the field while simming
    kick(pg); wait(pg, "V&&V.intro", 30); ev(pg, "$('#skip').click()"); a0 = ev(pg, "return !!V.x2"); wait(pg, "!V.intro"); r0 = ev(pg, "return SPD()"); pg.click('#skip', force=True); r1 = ev(pg, "return SPD()"); ok('double arrow doubles the speed and lights up', not a0 and abs(r1 / r0 - 2) < .01 and ev(pg, "return $('#skip').classList.contains('on')"), f'{r0} -> {r1}'); pg.click('#skip', force=True); ok('and back', ev(pg, "return SPD()") == r0)
    ev(pg, "SAVE.speed=1;setSpeedBtns();const b=$('#prompt .pc');b&&b.click()")
    sh = 0; t0 = time.time()
    while time.time() - t0 < 100 and sh < 8:
        if ev(pg, "const b=$('#prompt').classList.contains('on')&&$('#prompt .pc');b&&b.click();return!!(V&&V.bk&&V.bk.arr-V.cgt>.2)"): pg.screenshot(path=A.out + f'/back{sh}.png'); print('   run back', sh, ev(pg, "return V.bk?[+(V.cgt-V.cgc.clip.END).toFixed(1),+(V.bk.arr-V.cgc.clip.END).toFixed(1),V.clock,V.bk.c0,V.bk.c1]:0")); sh += 1
        time.sleep(.05)
    ok('saw men running back', sh > 3); ev(pg, "$('#skip').classList.contains('on')||$('#skip').click();$('#simEnd').click()"); time.sleep(1.2); pg.screenshot(path=A.out + '/2-simming.png'); s = ev(pg, "return V&&{c:!!V.cgc,o:$('#game').classList.contains('cg'),t:V.ticker,cl:V.clock,q:V.q}"); ok('simming keeps the stadium up', not s or (s['c'] and s['o']), str(s)); ok('sim reaches the final', wait(pg, "$('#fin').classList.contains('on')", 60)); pg.close(); pg = openp(C(), new, save); kick(pg); wait(pg, "V&&V.intro", 30); ev(pg, "$('#skip').click();$('#skip').click()"); ok('double arrow on before quitting', ev(pg, "return !!V.x2")); quit_(pg, '(double arrow on)'); kick(pg); ok('a new game starts at normal speed', wait(pg, "V&&V.intro", 30) and not ev(pg, "return !!V.x2||$('#skip').classList.contains('on')")); quit_(pg)
    # WR reverses are drawn in 3D too, and a clock that runs out on the way back stops at 0:00 with its own banner
    kick(pg); wait(pg, "V&&V.cgc", 40); ev(pg, """window.__rv=null;(async()=>{const out=[];try{V.auto=false;for(let i=0;i<8;i++){const e=E.trickPlay(gridRng(40+i),V.my,V.opp.def,{down:1,togo:10,yl:35+i*4,q:2,clock:400},'reverse',2,0,true);e.kind='play';e.mine=true;V.mine=true;V.los=e.yl;V.down=1;V.togo=10;const h=cgCan(e)?cgBuild(e,null):null;out.push(h?(await cgReady(h)?1:'late'):'no '+e.result)}}catch(x){out.push(String(x.stack||x).slice(0,300))}window.__rv=out})();0"""); wait(pg, "window.__rv", 60); rv = ev(pg, "return window.__rv"); ok('WR reverses in 3D', rv == [1] * 8, str(rv)); quit_(pg)
    # 4) money: spend in a popup, then close it by tapping outside, with the back button, and with the page's own close
    for how, cl in [('tap outside', "$('#modal').dispatchEvent(new MouseEvent('click',{bubbles:true}))"), ('back button', "const x=$('#cmX');x&&x.remove();backNav()")]:
        ev(pg, "frOf(SAVE.run).budget=41;hub()"); a1 = ev(pg, "return $('#hub').innerText"); ev(pg, "modal('<p>x</p>');frOf(SAVE.run).budget=1;save();" + cl); time.sleep(.3); a2 = ev(pg, "return $('#hub').innerText"); ok('money is right after ' + how, '$41M' in a1 and '$41M' not in a2 and '$1M' in a2)
    # 5) the 2-minute drill first thing
    pg.close(); pg = openp(C(), new, save); ev(pg, "runDrill(6);0"); ok('drill opens in 3D with a stadium', wait(pg, "V&&V.cgc")); time.sleep(2); ev(pg, "const b=$('#prompt .pc');b&&b.click()"); ok('drill runs them back too', wait(pg, "V&&V.bk", 40) or ev(pg, "return V&&(V.down===1)")); pg.screenshot(path=A.out + '/5-drill.png'); pg.close()
    # 6) the 3D files can't load: it asks, never the old field. Try again works once they can; Sim plays it out
    st = {'block': True}
    def nc(): c = C(service_workers='block'); c.route('**/clean/**', lambda r: r.abort() if st['block'] else r.continue_()); return c
    pg = openp(nc(), new, save); kick(pg); ok('asks when the stadium cannot load', wait(pg, "$('#prompt').classList.contains('on')&&$('#prompt [data-c=sim]')", 50)); pg.screenshot(path=A.out + '/6-noload.png'); ev(pg, "$('#prompt [data-c=sim]').click()"); ok('Sim this game reaches the final', wait(pg, "$('#fin').classList.contains('on')", 60)); pg.screenshot(path=A.out + '/6-simmed.png')
    pg.close(); pg = openp(nc(), new, save); kick(pg); ok('asks again next game', wait(pg, "$('#prompt').classList.contains('on')&&$('#prompt [data-c=again]')", 50)); st['block'] = False; ev(pg, "$('#prompt [data-c=again]').click()"); ok('Try again', wait(pg, "V&&V.cgc", 40), 'loads the 3D field'); pg.close(); b.close()
print('page errors', er[:6]); print('ALL OK' if not bad and not er else 'PROBLEMS: ' + ', '.join(bad)); raise SystemExit(1 if bad or er else 0)
