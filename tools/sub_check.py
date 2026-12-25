"""Two-flex phone check (12/24): the 9-slot draft strip, the roster page, frames of a change of backs, and a run saved before the second flex.
python3 tools/sub_check.py [--out DIR]
"""
import argparse, functools, http.server, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/sub_check'); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-'); subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:600])
    return r
def ex(pg, x): return ev(pg, "return (" + x + ")")
def wait(pg, x, t=15):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, x): return
        time.sleep(.1)
    raise TimeoutError(x)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded'); pg.wait_for_selector('#home.on', timeout=60000); time.sleep(.3)
    ev(pg, "SAVE.speed=1;save();newRun('pro','full',{})"); n = 0
    for _ in range(60):
        if ex(pg, "!openSlots().length"): break
        ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning")
        # the second flex is kept for a back, so the change of backs can be checked
        last = ex(pg, "openSlots().length===1")
        ok = ev(pg, "const L=shown.filter(p=>!(p.pos==='TE'&&SAVE.run.roster.TE&&SAVE.run.roster.FLEX));if(!L.length){SAVE.run.spin=null;return false}const rb=L.find(p=>p.pos==='RB'),q=SAVE.run.roster.RB&&rb||L[0];pickP(q,q.pos==='TE'&&SAVE.run.roster.TE?'FLEX':null);return true")
        if ok: n += 1
        if ok and last: pg.click('#cmX'); break
        if ok: ev(pg, "closeModal()")
        if n == 5 and ok: ev(pg, "doSpin()"); wait(pg, "!spinning"); pg.wait_for_timeout(500); pg.screenshot(path=A.out + '/1-draft.png')
    try: pg.wait_for_selector('#modal.on #cpGo', timeout=1500); pg.click('#cpGo')
    except Exception: pass
    pg.wait_for_selector('#hub.on'); print('picks', n, 'slots', ex(pg, "Object.entries(SAVE.run.roster).map(([k,p])=>k+':'+p.pos+' '+p.name+' '+p.ovr).join(' | ')"), 'team ovr', ex(pg, "tOvr(SAVE.run.roster)"))
    pg.evaluate("document.querySelector('#hRos').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); pg.screenshot(path=A.out + '/2-roster.png')
    if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
    pg.click('#play'); pg.wait_for_timeout(500); pg.screenshot(path=A.out + '/3-pregame.png')
    pg.click('#cmX'); wait(pg, "!!(V&&V.my&&V.opp)"); ev(pg, "V.skip=true")
    # every change of backs in 14 games: the right man, an even walk-on, and frames of one of them
    R = ev(pg, """const o=E.schedule(gridRng(31),'pro'),out={plays:0,subs:0,jog:0,cuts:0,bad:[],who:0};window.SB=[];
      for(let i=0;i<14;i++){const r=E.playAuto(gridRng(700+i),V.my,o[i+3],{diff:'pro',trk:true});let prev=null;for(const e of r.events){if(e.kind!=='play'||!e.type)continue;out.plays++;const ro=e.mine?V.my:o[i+3].roster;if(e.who)out.who++;
        if(e.type==='run'&&!e.trick&&!e.kept&&!e.kneel&&e.carrier!==ro[E.manAt(e,'RB')].name)out.bad.push('carrier '+e.carrier);
        if(e.slot&&e.target&&!e.trick&&e.type==='pass'&&ro[E.manAt(e,e.slot)].name!==e.target)out.bad.push('target '+e.target+' '+e.slot);
        if(e.subIn){out.subs++;if(e.mine&&!e.subIn.fresh&&prev&&prev.mine)SB.push([prev,e])}prev=e}}out.usable=SB.length;return out""")
    print(R)
    t = ev(pg, """V.skip=false;V.auto=false;V.replay=false;V.cond=false;let got=null,n=0,cuts=0,base=0;for(const[p,e]of SB){V.mine=true;V.who=p.who||null;V.los=p.yl;V.cam=V.camT=p.yl-5;V.wv=null;V.pose=form(p.yl);const a0=safeAnim(p);{const f0=a0.final(),r0=ready(e.yl);V.pose={};for(const k in f0)V.pose[k]=[f0[k][0]+(r0[k]?(r0[k][0]-f0[k][0])*.45:0),f0[k][1]+(r0[k]?(r0[k][1]-f0[k][1])*.45:0)]}V.who=e.who||null;if(safeAnim(e).meta.cut)base++; // walked part of the way back, as in a real game
      const sh=V.pose.RB.slice(),f=form(e.yl).RB,d=sh[0]<C?-1:1;V.pose=Object.assign({},V.pose,{RB:[f[0]+d*5,f[1]-1.5]});V.who=e.who||null;const a=safeAnim(e);subJog(e,a,sh);n++;if(a.meta.cut)cuts++;if(a.meta.sub&&(!got||e.type==='run'&&e.subIn.rest))got=[e,a]}
      const[e,a]=got;V.who=e.who||null;V.subOff=e.subIn.off;V.los=e.yl;V.down=e.down;V.togo=e.togo;V.camT=V.cam=e.yl-5;window.SA=a;return{n,cuts,base,on:e.subIn,pre:a.meta.pre,who:e.who,car:e.carrier}""")
    print(t)
    for i, k in enumerate([.12, .45, .8, 1.25]):
        ev(pg, f"SA.tw={k}*SA.meta.pre;SA.ln=null;V.anim=Object.assign(SA,{{t0:performance.now(),done:()=>{{}}}});SAVE.speed=.0001;V.banner=null;$('#fin').classList.remove('on')")
        pg.wait_for_timeout(250); pg.screenshot(path=A.out + f'/4-sub{i+1}.png')
    # a season drafted before the second flex: a back in FLEX, no FLEX2, half played
    ev(pg, "V=null;closeModal();const r=SAVE.run;r.roster.FLEX=r.roster.FLEX2;delete r.roster.FLEX2;save();hub()"); pg.wait_for_timeout(300)
    print('old run:', ex(pg, "$$('#hRos .rc[data-s]').length+' cards, '+[...$$('#hRos .rc[data-s] .c')].map(x=>x.textContent.split(' · ')[0]).join(',')+' ovr '+tOvr(SAVE.run.roster)+' opp FLEX2 '+!!oppOf(SAVE.run.sched[0]).roster.FLEX2"))
    print(ev(pg, "const r=SAVE.run,my=myRoster(),o=oppOf(r.sched[0]);const a=frApply(r,my,o);const x=E.playAuto(gridRng(5),my,o,{diff:'pro'});const who=x.events.filter(e=>e.who||e.subIn).length;V={track:{}};x.events.forEach(e=>{if(e.kind==='play'&&e.mine)GM.trackEv(V.track.pl||(V.track.pl={}),e,my)});const c=commitGame(r,my,x.final,o.name,'test');goalSt(r);const of=E.offer(gridRng(3),'solid',50,r.roster,0);V=null;return{who,best:c.best&&c.best.n,gp:Object.keys(r.ps).length,offer:of&&of.picks.map(p=>p.slot+':'+p.player.pos).join(',')}"))
    b.close()
srv.shutdown(); print('page errors', errors[:4]); raise SystemExit(1 if errors or R['bad'] else 0)
