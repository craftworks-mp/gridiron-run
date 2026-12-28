#!/usr/bin/env python3
"""One-command phone check for Gridiron Run.

Serves the repo, opens it in a phone-sized Chromium and plays a seeded run end to end:
shop perks + cosmetics, the draft (one spin screenshot), Training Camp, staff hire, one live
game (answering every coach call, halftime and momentum prompt), the rest of the season and playoffs as sims,
the run-end screen, then the Legacy tab, shop, collection, a player page, NFL Stats and prestige.
Prints page errors and a few counts; saves screenshots.

  python3 tools/phone_check.py [--out DIR] [--quick] [--no-live]     the live game runs with the 3D clips made but not drawn (this workspace has no graphics
  chip); tools/clean_live.py and tools/h46_check.py cover the drawing
"""
import argparse, functools, http.server, os, socket, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-check')
ap.add_argument('--quick', action='store_true', help='Quick Season run')
ap.add_argument('--no-live', action='store_true', help='skip the live game (sims only)')
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
class _Tee:
    def __init__(self, *fs): self.fs = fs
    def write(self, x):
        for f in self.fs: f.write(x); f.flush()
    def flush(self):
        for f in self.fs: f.flush()
_LOG = open(os.path.join(A.out, 'phone_check.log'), 'w')
sys.stdout = _Tee(sys.__stdout__, _LOG); sys.stderr = _Tee(sys.__stderr__, _LOG)
# test exactly what gets published, not the whole repo (the live game once lacked 9 files)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def serve():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


errors, shots, n = [], [], [0]


def shot(pg, name):
    n[0] += 1; f = os.path.join(A.out, f'{n[0]:02d}-{name}.png'); pg.screenshot(path=f); shots.append(f)


def ev(pg, code):
    """Run code inside the game's script block through its test hook (window.__gr), so it reaches SAVE, E, V and friends."""
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:500])
    return r


def ex(pg, expr): return ev(pg, "return (" + expr + ")")


def wait(pg, expr, t=15):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, expr): return True
        time.sleep(.15)
    raise TimeoutError(expr)


srv, port = serve()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True, reduced_motion='reduce')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e) + ' @ ' + ' | '.join((getattr(e, 'stack', '') or '').splitlines()[1:3]).strip()))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000); ev(pg, "cgBoot().then(()=>{window.__d3=CG3.draw;CG3.draw=()=>!!(V&&V.cgc&&V.cgc.clip)});0")
        for _ in range(200):
            if ev(pg, "return !!window.__d3"): break
            time.sleep(.1)
        mode = 'quick' if A.quick else 'full'
        ev(pg, "const L=SAVE.legacy;L.points=3000;Object.assign(L.perks,{camp:2,quick:1,fscout:1,respin:1});L.cos.own.push('field:retro','uni:rush');L.cos.field='retro';L.cos.uni='rush';applyCos();SAVE.speed=3;save();newRun('pro','" + mode + "',{heat:['tough','shorthand']});const r=SAVE.run;SAVE.hk.riv[r.sched[2].fk]={m:5,w:0,l:3,ever:1};SAVE.hk.xcard=1;save()")
        # draft: spin, pick the first fit until every slot is full
        first = True
        for _ in range(40):
            if ex(pg, "!openSlots().length"): break
            ev(pg, "if(!SAVE.run.spin)doSpin()")
            wait(pg, "!spinning")
            if first: shot(pg, 'draft-pool'); first = False
            last = ex(pg, "openSlots().length===1&&shown.length>0")
            ok = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
            if ok and last:
                shot(pg, 'draft-reveal-last'); pg.click('#cmX'); break
            if ok: ev(pg, "closeModal()")
        pg.wait_for_selector('#modal.on #cpGo', timeout=5000)
        pg.click('#mbox [data-s="QB"]'); shot(pg, 'training-camp'); pg.click('#cpGo')
        pg.wait_for_selector('#hub.on'); shot(pg, 'hub-start')
        if pg.query_selector('#frHire'):
            pg.click('#frHire'); pg.click('#hireGo')
        shot(pg, 'hub-staff')
        # H3: facility pips, the phone back button closes popups, staff can change before game 1
        pg.click('#frFac'); pg.wait_for_selector('#modal.on .lad'); shot(pg, 'facilities')
        # E1: 8 facilities x 5 levels; max two (a third goes in with cash), equip their X-Factors
        print('facilities:', ex(pg, "$$('#mbox .opt.fac').length"), '| rows each:', ex(pg, "$$('#mbox .opt.fac')[0].querySelectorAll('.lr').length"))
        ev(pg, "frOf(SAVE.run).budget+=200;facModal(SAVE.run)")
        for k in ['train', 'def', 'kick']:
            for _ in range(5):
                pg.click(f"#mbox .chip[data-k='{k}']"); pg.wait_for_timeout(60)
        shot(pg, 'facilities-xfactors')
        print('x-factors unlocked:', ex(pg, "$$('#mbox .xfb').length"), '| equipped:', ex(pg, "frOf(SAVE.run).xf.join(',')"))
        pg.click('#mbox .xfb.on'); pg.wait_for_timeout(80)
        print('unequip works:', ex(pg, "frOf(SAVE.run).xf.length"))
        ev(pg, "frOf(SAVE.run).budget=Math.max(0,frOf(SAVE.run).budget-200)")
        # E2b: Front Office (trees, real position coaches, analytics, marketing, boosts)
        ev(pg, "closeModal();hub()"); pg.wait_for_timeout(150); pg.click('#frFO'); pg.wait_for_selector('#modal.on .fot'); shot(pg, 'front-office-staff')
        ev(pg, "frOf(SAVE.run).budget+=300;foModal(SAVE.run,'staff')")
        for _ in range(3):
            for t in ['oc.run', 'oc.pass', 'oc.sit', 'dc.rush', 'dc.cov', 'dc.rund', 'st.kick', 'st.ret', 'st.kcov']:
                pg.click(f"#mbox .chip[data-t='{t}']"); pg.wait_for_timeout(40)
        print('trees maxed:', ex(pg, "Object.values(foOf(SAVE.run).tree).every(b=>Object.values(b).every(v=>v===3))"))
        print('capstones (expect 3 caller,hawk,hidden):', ex(pg, "$$('#mbox [data-cap] .lr.xf.on').length+' '+GE.fofx(foOf(SAVE.run)).caps.join(',')")); shot(pg, 'front-office-capstones')
        print('old trees refund (expect 14):', ex(pg, "(()=>{const f={budget:0,fo:{tree:{oc:{calls:2,tricks:0},dc:{calls:0,cost:1},st:{range:1,acc:0}},pos:{},an:0,mkt:{},boost:null}};GE.foOf(f);return f.budget+' '+Object.keys(f.fo.tree.oc).join('/')})()"))
        pg.click('#mbox [data-tab="coach"]'); pg.wait_for_timeout(120); shot(pg, 'front-office-coaches')
        print('coach candidates:', ex(pg, "$$('#mbox [data-h]').length"), '| names:', ex(pg, "[...$$('#mbox [data-h] b')].slice(0,3).map(x=>x.textContent.trim()).join(' / ')"))
        for k in ['qb', 'rb', 'wr', 'ol']:
            pg.click(f"#mbox [data-h='{k}']"); pg.wait_for_timeout(60)
            for _ in range(2):
                pg.click(f"#mbox .chip[data-p='{k}']"); pg.wait_for_timeout(40)
        print('coaches maxed:', ex(pg, "GE.POS_IDS.every(k=>foOf(SAVE.run).pos[k]&&foOf(SAVE.run).pos[k].lv===3)"))
        pg.click('#mbox [data-tab="an"]'); pg.wait_for_timeout(100)
        for _ in range(3):
            pg.click('#anB'); pg.wait_for_timeout(40)
        shot(pg, 'front-office-analytics'); print('analytics:', ex(pg, "foOf(SAVE.run).an"))
        pg.click('#mbox [data-tab="mkt"]'); pg.wait_for_timeout(100); h0 = ex(pg, "frOf(SAVE.run).hype"); pg.click('#mkB'); pg.wait_for_timeout(80)
        shot(pg, 'front-office-marketing'); print('marketing hype:', h0, '->', ex(pg, "frOf(SAVE.run).hype"), '| locked after push:', ex(pg, "$('#mkB').disabled"))
        pg.click('#mbox [data-tab="boost"]'); pg.wait_for_timeout(100); pg.click("#mbox .chip[data-b='speech']"); pg.wait_for_timeout(80)
        shot(pg, 'front-office-boosts'); print('boost set:', ex(pg, "foOf(SAVE.run).boost"))
        print('game opts:', ex(pg, "(()=>{const o=frApply(SAVE.run,myRoster(),oppOf(SAVE.run.sched[0])).opts;return [o.ocCall,o.trickPlus,JSON.stringify(o.staff),(o.dcUp||[]).join('/'),o.stRange,o.momStart].join(',')})()"))
        ev(pg, "frOf(SAVE.run).budget=Math.max(0,frOf(SAVE.run).budget-300);facModal(SAVE.run)")  # a popup stays open for the back-button check
        pg.go_back(); pg.wait_for_timeout(300)
        print('back closes popup:', not ex(pg, "$('#modal').classList.contains('on')"), '| still on hub:', ex(pg, "$('#hub').classList.contains('on')"))
        pg.click('#frStaff'); pg.wait_for_selector('#modal.on')
        print('staff change before game 1:', bool(pg.query_selector('#stCh')))
        if pg.query_selector('#stCh'):
            pg.click('#stCh'); shot(pg, 'staff-change'); pg.click('#hireGo')
        games = 0
        if not A.no_live:
            pg.click('#play'); pg.wait_for_timeout(400); shot(pg, 'pregame'); pg.click('#mbox [data-t="def"]'); pg.wait_for_selector('#mbox .pgBars'); pg.click('#mbox [data-sc="double"] >> nth=0'); pg.wait_for_timeout(200); shot(pg, 'pregame-defense'); pg.click('#mbox [data-t="sheet"]'); pg.click('[data-cs="trick:0"][data-v="flea"]'); pg.click('[data-cs="fourth"][data-v="aggr"]'); pg.wait_for_timeout(250); pg.eval_on_selector('.csw', 'e=>e.scrollIntoView({block:"center"})'); pg.wait_for_timeout(150); shot(pg, 'pregame-callsheet'); pg.click('#cmX'); t0 = time.time(); mid = False; tricks = []; seen = set()
            while time.time() - t0 < 300:
                if ex(pg, "$('#fin').classList.contains('on')"): break
                if ex(pg, "$('#prompt').classList.contains('on')"):
                    trick = ex(pg, "$('#prompt').textContent.includes('TRICK PLAY')")
                    if trick and not tricks: shot(pg, 'trick-prompt')
                    for key, nm in (('COIN TOSS', 'coin-toss'), ('DEFENSIVE CALL', 'dcall-prompt'), ('FIELD GOAL ·', 'fg-meter')):
                        if nm not in seen and ex(pg, "$('#prompt').textContent.includes(%r)" % key): seen.add(nm); pg.wait_for_timeout(500); shot(pg, nm)
                    ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
                    if trick and not tricks:
                        tricks.append(1)
                        for k in range(4): pg.wait_for_timeout(700); shot(pg, 'trick-play-%d' % k)
                if not mid and time.time() - t0 > 8: shot(pg, 'game'); mid = True
                time.sleep(.4)
            else:
                errors.append('live game did not finish in 300 s')
            shot(pg, 'game-final'); games += 1; print('trick plays seen:', len(tricks), '| prompts seen:', sorted(seen))
            # every prompt kind, opened straight from real engine events (not only the ones this seeded game reached)
            kinds = ex(pg, """(()=>{const r=SAVE.run,my=myRoster(),op=oppOf(r.sched[0]),o=Object.assign({},frApply(r,my,op).opts,{sheet:null});const got={};
              for(let s=1;s<60&&Object.keys(got).length<14;s++){const it=E.game(gridRng(s*7919+3),my,op,Object.assign({diff:r.diff},o,{dcStars:5,trickPlus:3}));let x=it.next(),n=0;
                while(!x.done&&n++<4000){const e=x.value,k=e.kind==='coach'?'coach-'+e.type:e.kind;
                  if(['callPlay','fgMeter','coach','dcard'].includes(e.kind)&&!got[k])got[k]=e;
                  x=it.next(e.kind==='coach'?e.def:e.kind==='callPlay'?(e.def||(e.options&&e.options[0]&&e.options[0].id)):e.kind==='dcard'?null:undefined)}}
              window.__pk=got;return Object.keys(got).sort()})()""") or []
            print('prompt kinds opened directly:', kinds)
            for k in kinds:
                fn = {'callPlay': 'askCall', 'fgMeter': 'askFG', 'dcard': 'askCard'}.get(k, 'askCoach')
                r = ev(pg, "V.skip=false;V.auto=false;window.__pp=%s(window.__pk[%r]);return 1" % (fn, k))
                if isinstance(r, dict) and r.get('__err'): errors.append('prompt %s: %s' % (k, r['__err'][:200])); continue
                pg.wait_for_timeout(350)
                if not ex(pg, "$('#prompt').classList.contains('on')"): errors.append('prompt %s did not open' % k)
                shot(pg, 'prompt-' + k)
                if fn == 'askFG':  # kick it the way a player does: press the ball, pull back, slide, let go
                    ev(pg, "$('#fin').classList.remove('on')")  # the final screen from the game above sits over the prompt here
                    bx = pg.evaluate("()=>{const r=document.querySelector('#fgC').getBoundingClientRect();return [r.left+r.width/2,r.top+196]}")
                    pg.mouse.move(bx[0], bx[1]); pg.mouse.down(); pg.mouse.move(bx[0] - 10, bx[1] + 60, steps=6); pg.mouse.move(bx[0] - 14, bx[1] + 88, steps=6); pg.wait_for_timeout(150)
                    shot(pg, 'prompt-fgMeter-pull'); pg.mouse.up()
                    pg.wait_for_timeout(500)
                else: ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
                if ex(pg, "$('#prompt').classList.contains('on')"): errors.append('prompt %s did not close' % k)
            ev(pg, "V=null;hub()")
        # Drill v2: the deadline 2-Minute Drill, read the look on every snap, then take an offer
        READ = {'blitz': 'short', 'two': 'short', 'box': 'pa', 'soft': 'deep'}
        # war chest: open it from the deadline card (+1 choice at every rung)
        ev(pg, "const r=SAVE.run;let g=0;while(r.res.length<6&&g++<10){simHeadless()}r.secSeen=9;frOf(r).budget=Math.max(frOf(r).budget||0,10);save();hub()")
        if pg.query_selector('#chest'): pg.click('#chest'); pg.wait_for_timeout(200); shot(pg, 'deadline-chest')
        print('war chest open:', ex(pg, "!!(SAVE.run.chest&&SAVE.run.chest[6])"), '| budget after:', ex(pg, "frOf(SAVE.run).budget"))
        ev(pg, "runDrill(6)"); t0 = time.time(); looks = []; first = True
        while time.time() - t0 < 120:
            if ex(pg, "$('#fin').classList.contains('on')"): break
            if ex(pg, "$('#prompt').classList.contains('on')&&!!$('#prompt .look')"):
                lk = ex(pg, "$('#prompt .look b').textContent")
                if first: pg.wait_for_timeout(400); shot(pg, 'drill-look'); first = False
                looks.append(lk); key = next((v for k, v in (('BLITZ', 'blitz'), ('TWO-HIGH', 'two'), ('STACKED', 'box'), ('SOFT', 'soft')) if k in lk), 'short')
                ev(pg, "const b=$('#prompt .pc[data-c=\"%s\"]');b&&b.click()" % READ.get(key, 'short'))
            time.sleep(.3)
        else:
            errors.append('drill did not finish in 120 s')
        pg.wait_for_timeout(300); shot(pg, 'drill-offer')
        print('drill looks:', looks, '| result:', ex(pg, "SAVE.run.moves[6]"), '| offers:', ex(pg, "$$('#fin .opt[data-i]').length"))
        if ex(pg, "$$('#fin .opt[data-i]').length"): pg.click('#fin .opt[data-i]')
        pg.wait_for_timeout(200); shot(pg, 'drill-cost')
        if pg.query_selector('#payHit'): pg.click('#payHit')
        print('drill offer taken, back on hub:', ex(pg, "$('#hub').classList.contains('on')"))
        # the elite ladder (forced TD): three offers, each a different slot
        ev(pg, "window.__drill=E.drill;E.drill=function*(){return 'elite'};runDrill(12)"); pg.wait_for_selector('#fin.on .opt[data-i]', timeout=5000)
        print('elite offers:', ex(pg, "$$('#fin .opt[data-i]').length"), '| slots:', ex(pg, "[...$$('#fin .opt[data-i] .or')].map(x=>x.textContent.split('· ')[1]).join(',')")); shot(pg, 'drill-elite')
        pg.click('#decl'); ev(pg, "E.drill=window.__drill;SAVE.run.moves[12]=null;save()")
        # the rest as sims (trade deadline: pass)
        games += ev(pg, """const r=SAVE.run;let g=0,guard=0;while(r.phase!=='done'&&guard++<40){
            if(r.phase==='season'){const bm=r.mode==='quick'?[3,6]:[6,12],need=bm.find(b=>b===r.res.length&&!r.moves[b]);if(need){r.moves[need]='pass';continue}}
            if(r.phase==='po'&&!r.po.opp){const R=gridRng(r.seed+70000+r.po.round*977),o=E.playoffOpp(R,r.diff,r.po.round);r.po.opp={fk:o.ts.fk,s:o.ts.season}}
            simHeadless();g++;if(r.res.length===8&&r.phase==='season'){r.secSeen=9;hub()}}save();return g""")
        ev(pg, "SAVE.run.secSeen=9;hub()"); shot(pg, 'hub-season-over')
        ev(pg, "runEnd()"); shot(pg, 'run-end')
        ev(pg, "$('#mbox').scrollTop=9999"); shot(pg, 'run-end-bottom')
        ev(pg, "closeModal();const r=SAVE.run;SAVE.run=null;save();window.__last=r;legacy()"); shot(pg, 'legacy')
        ev(pg, "shop()"); shot(pg, 'shop')
        ev(pg, "collection()"); shot(pg, 'collection')
        # player page, with the top player bumped to Legendary to see the deluxe frame
        ev(pg, "const id=Object.keys(SAVE.pl)[0];SAVE.pl[id].mt=6;SAVE.pl[id].mp=320;playerModal(id)"); shot(pg, 'player-page-legendary')
        ev(pg, "const ids=Object.keys(SAVE.pl);if(ids[1]){SAVE.pl[ids[1]].mt=4;SAVE.pl[ids[1]].mp=130;playerModal(ids[1])}"); shot(pg, 'player-page-platinum')
        ev(pg, "closeModal();statsScr()"); shot(pg, 'stats-run')
        ev(pg, "stMode='car';statsScr()"); shot(pg, 'stats-career')
        ev(pg, "SAVE.legacy.tsp=1;prestigeModal()"); shot(pg, 'prestige')
        # Build F part 2: home tiles, packs, card style, achievements, rivals, league, daily, event
        ev(pg, "closeModal();home()"); shot(pg, 'home-hooks')
        ev(pg, "SAVE.hk.packs.std+=2;SAVE.hk.packs.gold+=1;packsModal()"); shot(pg, 'packs')
        ev(pg, "openPackNow('gold')"); time.sleep(.3); shot(pg, 'pack-open-gold')
        ev(pg, "openPackNow('std')")
        hk = ev(pg, "const id=Object.keys(SAVE.pl)[0];SAVE.hk.fx.flame=20;SAVE.hk.fx.sparks=3;if(!SAVE.hk.frames.includes('neon'))SAVE.hk.frames.push('neon');cardStyleModal(id);return id")
        ev(pg, "$('#mbox [data-up=\"flame\"]').click()"); ev(pg, "$('#mbox [data-up=\"flame\"]').click()"); ev(pg, "$('#mbox [data-fr=\"neon\"]').click()")
        shot(pg, 'card-style')
        ev(pg, "const m=$('#mbox');m.scrollTop=m.scrollHeight;const f=$('#mbox .frG');if(f)f.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300); shot(pg, 'card-style-frames')
        print('style sheet: effect rows', ex(pg, "$$('#mbox .fxR').length"), '| frame tiles', ex(pg, "$$('#mbox .frT').length"), '| celebration tiles', ex(pg, "$$('#mbox .celB').length"))
        ev(pg, "achModal()"); shot(pg, 'achievements')
        ev(pg, "rivalsModal()"); shot(pg, 'rivals')
        ev(pg, "SAVE.hk.lg.news={wk:'2026-11-30',tier:0,rank:2,move:1,lp:55,packs:{gold:1},pts:88};SAVE.hk.lg.tier=1;leagueModal()"); shot(pg, 'league')
        ev(pg, "closeModal();dailyModal()"); shot(pg, 'daily')
        d1 = ev(pg, "closeModal();const day=GH.dayKey(new Date());newRun('pro','quick',{daily:day});const a=JSON.stringify(SAVE.run.sched);SAVE.run=null;newRun('pro','quick',{daily:day});return a===JSON.stringify(SAVE.run.sched)&&SAVE.run.mode==='quick'&&SAVE.run.heat.length===0")
        if not d1: errors.append('daily: same day did not give the same schedule')
        ev(pg, "SAVE.run=null;save();eventModal()"); shot(pg, 'event')
        ev(pg, "closeModal();const ev=GH.eventOf(new Date());newRunModal({era:ev.era,evWk:ev.wk,evName:ev.name})"); shot(pg, 'new-run-heat')
        # 120 spins seeded the way the game seeds them (seedMix): none may leave the decade and every year in it must come up.
        # (Chat 7: the old 6-spin check skipped seedMix and needed 3+ different years, so it failed ~6% of runs by chance.)
        eras = ev(pg, "$('#go').click();const eras=[];for(let i=0;i<120;i++){const R=gridRng(seedMix(SAVE.run.seed+1000+i*131));eras.push(E.spinEra(R,SAVE.run.era).era)}spinning=false;return {era:SAVE.run.era,eras}")
        lo = int(eras['era'][:4]); hi = min(lo + 9, 2025); got = set(int(e) for e in eras['eras'])
        bad = sorted(y for y in got if not (lo <= y <= hi)); miss = [y for y in range(lo, hi + 1) if y not in got]
        if bad or miss: errors.append('event: spin left the era %s or never landed on %s (%s)' % (bad, miss, eras['era']))
        hkinfo = ev(pg, "const r=window.__last;return{hk:r.hk,lv:GH.levelOf(SAVE.hk.xp).lv,ach:Object.keys(SAVE.hk.ach).length,packsOpened:SAVE.hk.cnt.packs,heat:r.heat,grudge:r.grudge||0,marq:Object.values(r.marq||{})}")
        if not hkinfo['hk'] or hkinfo['hk']['lg'] <= 0: errors.append('run end: no league points ' + str(hkinfo['hk']))
        info = ev(pg, """const r=window.__last,M=r.meta||{};return{record:recStr(r),result:r.result,banked:r.banked,goals:(M.goals||[]).map(g=>g.lab+' '+(g.done?'OK':'no')),awards:(M.awards||[]).length,
            mastery:(M.mast||[]).map(x=>x.s+(x.d>=0?' +':' ')+x.d).join(', '),col:Object.keys(SAVE.col).length,pl:Object.keys(SAVE.pl).length,camp:JSON.stringify(r.camp||{})}""")
        b.close()
finally:
    srv.shutdown()
print('games', games, '| record', info['record'], '|', info['result'], '| LP', info['banked'], '| camp', info['camp'])
print('goals:', '; '.join(info['goals']) or '-', '| awards', info['awards'], '| collection', info['col'], '| players', info['pl'])
print('mastery:', info['mastery'])
print('hooks:', 'heat', hkinfo['heat'], '| run', hkinfo['hk'], '| LV', hkinfo['lv'], '| achievements', hkinfo['ach'], '| packs opened', hkinfo['packsOpened'], '| grudge wins', hkinfo['grudge'], '| marquee', ', '.join(hkinfo['marq']))
print('screenshots:', len(shots), 'in', A.out)
print('errors:', len(errors)); [print('  ' + e[:300]) for e in errors[:20]]
sys.exit(1 if errors else 0)
