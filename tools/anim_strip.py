"""Frame strips of chosen play outcomes, for checking animations without a phone.

python3 tools/anim_strip.py [--out DIR] [--how overthrow,drop,...]
Starts a run, plays the first live game, forces the next passes to each outcome in --how,
freezes the clock and shoots 6 frames around the throw and the catch point, one strip PNG per outcome.
Player sim (12/13 Chat 2): s_<result> waits for a real pass of that result and plays its sim tracks, nothing edited:
s_complete, s_incomplete, s_int, s_sack, s_scramble, s_throwaway, s_drop, s_breakup, s_overthrow, s_td, s_deep, s_move, s_any,
r_any, r_in, r_out, r_toss, r_stuff, r_long, r_move (12/24): real run-sim plays of that kind, nothing edited.
s_fumble / s_tip / s_loose (Chat 3 live ball: a real fumble, a tipped ball someone caught, any loose ball).
s_ret / s_hit / s_grounding (Chat 4: a turnover run back, a throw the QB was hit on, intentional grounding).
Outcomes: overthrow, underthrow, drop, breakup, batted, throwaway, complete, sack, run, redzone (a deep TD from the 9);
realism pass: strip (strip-sack), bull (bull rush sack), escape (scramble), covscr (everyone covered, takes off), improv (throws on the run),
recheck (back to a man he passed over), cutback, bounce; clock (Update 1): kneel, spike, oob, jog / hustle / sprint (walk-up from 14 yd away at a jog, hurry-up hustle, spike sprint); blitz (6-man blitz picked up: one blitzer fights the back, the other comes free at the release).
"""
import argparse, functools, http.server, os, socket, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-strips')
ap.add_argument('--big', action='store_true', help='also keep each frame at full size')
ap.add_argument('--snap', action='store_true', help='no frames: sample every player every 0.02 s, flag steps over 0.35 yd and snap jumps over 1 yd (tools/snap_check.py)')
ap.add_argument('--clockui', action='store_true', help='also shoot the in-game HURRY / TIMEOUT buttons and timeout pips (inside 2:00 of the 4th)')
ap.add_argument('--how', default='overthrow,underthrow,drop,breakup,batted,throwaway,complete,int,runmove,stiff')
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
SNAP = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:500])
    return r


def ex(pg, expr): return ev(pg, "return (" + expr + ")")


def wait(pg, expr, t=20):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, expr): return True
        time.sleep(.1)
    raise TimeoutError(expr)


# forces the next play of yours into one outcome; the engine's own numbers stay, only the result changes
FORCE = r"""
if(!window.__ba0){window.__ba0=buildAnim;buildAnim=function(e){const f=window.__force,was=window.__done;if(f&&e.mine&&!window.__done){
  if(f.slice(0,2)==='r_'){const w=f.slice(2),y=e.yards||0;if(e.type==='run'&&e.trk&&e.trk.hand!=null&&!e.trick&&(w==='any'||(w==='in'&&e.call==='run_in'&&y>=3&&y<=9)||(w==='out'&&e.call==='run_out'&&y>=4)||(w==='stuff'&&y<=0)||(w==='long'&&y>=14)||(w==='move'&&(e.trk.mv||[]).some(m=>m[4]))||(w==='toss'&&/toss|sweep|pitch/.test(e.play))))window.__done=1}
  else if(f.slice(0,2)==='s_'){const w=f.slice(2);if(e.type==='pass'&&e.trk&&!e.trick&&(w==='any'||e.result===w||e.how===w||(w==='td'&&e.td)||(w==='deep'&&e.result==='complete'&&(e.depth||0)>=18)||(w==='move'&&e.trk.mv&&e.trk.mv.length)||(w==='fumble'&&e.loose==='fumble')||(w==='tip'&&e.loose==='tip'&&(e.result==='int'||e.tipBy))||(w==='loose'&&e.loose)||(w==='ret'&&e.retBy)||(w==='hit'&&e.hitThrow)||(w==='grounding'&&e.result==='grounding')))window.__done=1}
  else if(f.slice(0,2)==='o_'){const[id,w]=f.slice(2).split(':'),RR=gridRng(4242);for(let i=0;i<3000;i++){const q=E.resolvePlay(RR,V.my,V.opp.def,{down:1+i%2,togo:8,yl:e.yl>60?45:e.yl,q:2,lead:0,clock:500},/rpo|pa_|boot|naked|^keeper/.test(id)?'pa':'run_in',{trk:true,side:{recent:[],book:[id]}}),k=q.result==='scramble'?'scramble':q.type==='run'?(q.kept?'keep':'give'):q.result; /* option plays and bootlegs (12/24): o_zone_read:keep */
      if(k!==w||(q.yards||0)>25||(w!=='incomplete'&&(q.yards||0)<4))continue;const g=e.g;for(const x in e)delete e[x];Object.assign(e,q,{kind:'play',mine:true,team:'You',g,td:false,oob:!!q.oobS});window.__done=1;break}}
  else if(f==='run'){if(e.type==='run')window.__done=1}
  else if(f==='runmove'||['stiff','juke','spin','truck','hurdle'].includes(f)){if(e.type==='run'){window.__done=1;e.broken=f==='runmove'?2:1;e.moves=f==='runmove'?['spin','hurdle']:[f];e.yards=Math.max(e.yards||0,24);e.big=true;e.td=false;e.fumble=false;delete e.mvFail}}
  else if(f==='mvfail'){if(e.type==='run'){window.__done=1;e.broken=0;delete e.moves;e.mvFail='juke';e.yards=Math.max(e.yards||0,9);e.big=false;e.td=false;e.fumble=false}}
  else if(f==='yacmove'&&e.type==='pass'&&e.slot&&!e.trick){window.__done=1;e.result='complete';e.yards=Math.max(e.yards||0,22);e.yac=14;e.broken=1;e.moves=['spin'];e.big=false;e.td=false;e.fumble=false;delete e.mvFail}
  else if(f.slice(0,2)==='c_'&&e.type==='pass'&&e.slot&&!e.trick){window.__done=1;const ct=f.slice(2);e.result='complete';e.catchT=ct;e.td=false;e.fumble=false;e.broken=0;e.big=false;delete e.mvFail;delete e.how;
    if(ct==='toetap'&&e.slot!=='WR1'&&e.slot!=='WR2')e.slot='WR1';if(ct==='overshoulder'||ct==='highpoint'||ct==='diving'){e.call='deep';e.depth=Math.max(e.depth||0,20)}else e.depth=Math.max(6,Math.min(e.depth||0,14));
    e.place={hands:'stride',basket:'stride',overshoulder:'stride',highpoint:'high',contested:'high',diving:'long',onehand:'behind',toetap:'stride',low:'low',behind:'behind',high:'high'}[ct];
    e.throwT=ct==='overshoulder'||ct==='highpoint'||ct==='diving'?'lob':ct==='hands'||ct==='low'?'bullet':'touch';e.contested=ct==='contested'||ct==='highpoint';if(e.contested)e.sep=0.8;
    e.yac=ct==='diving'||ct==='toetap'?0:5;e.yards=e.depth+e.yac}
  else if(['strip','bull','escape','covscr','improv','recheck'].includes(f)&&e.type==='pass'&&e.slot&&!e.trick){window.__done=1;e.td=false;e.fumble=false;e.broken=0;e.big=false;delete e.mvFail;delete e.how;
    const pz0=e.pz&&!e.pz.free?e.pz:{by:'A Rusher',vs:'A Tackle',move:'speed'};e.pz=Object.assign({},pz0,f==='bull'?{spot:'LG',side:0,move:'bull',free:0}:{spot:'LT',side:-1,move:f==='strip'?'speed':pz0.move==='bull'?'rip':pz0.move,free:0});
    if(f==='strip'||f==='bull'){e.result='sack';e.yards=-7;e.pocket=2.3;e.strip=f==='strip'}
    else if(f==='escape'){e.result='scramble';e.escape=true;e.covScr=false;e.yards=9;e.pocket=2.4}
    else if(f==='covscr'){e.result='scramble';e.covScr=true;e.escape=false;e.yards=8;e.pocket=Math.max(e.pocket||0,3.4);if(!e.looks||e.looks.length<2)e.looks=[['WR1',1.0,.6],['WR2',1.6,.8],['TE',2.2,.9]]}
    else if(f==='improv'){e.result='complete';e.improv=true;e.escape=true;e.pressured=true;e.pocket=2.3;e.tThrow=3.45;e.need=3.45;e.depth=10;e.yac=4;e.yards=14}
    else{const o=['WR1','WR2','TE','FLEX'].filter(x=>x!==e.slot);e.result='complete';e.looks=[[e.slot,1.05,.7],[o[0],1.55,.8],[o[1],2.05,.9],[e.slot,2.45,2.6,1]];e.recheck=e.slot;e.tThrow=2.57;e.need=2.57;e.pocket=Math.max(e.pocket||0,3.2);e.depth=9;e.yac=3;e.yards=12;e.sep=2.6;e.pressured=false}}
  else if((f==='cutback'||f==='bounce')&&e.type==='run'&&e.hole){window.__done=1;e.td=false;e.fumble=false;e.broken=0;e.big=false;delete e.moves;delete e.mvFail;
    e.hole=f==='cutback'?Object.assign({},e.hole,{d:'B',cut:'cutback',to:'B',side2:-e.hole.side}):Object.assign({},e.hole,{d:'B',cut:'bounce',to:'D',side2:e.hole.side});e.yards=Math.max(e.yards||0,f==='bounce'?11:7)}
  else if(f==='blitz'&&e.type==='pass'&&e.slot&&!e.trick){window.__done=1;e.blitz=true;e.rush=6;e.result='complete';e.pocket=2.6;e.need=1.9;e.tThrow=1.9;e.pressured=false;e.escape=false;e.covScr=false;e.improv=false;delete e.pz;delete e.how;e.depth=7;e.yac=3;e.yards=10;e.td=false;e.fumble=false;e.broken=0;e.big=false}
  else if(f==='redzone'){if(e.type==='pass'&&e.slot&&!e.trick){window.__done=1;e.yl=91;V.los=91;V.camT=V.cam=86;e.result='complete';e.yards=9;e.td=true;e.depth=14;e.fumble=false;e.broken=0;e.big=false;e.call='deep'}}
  else if(['kneel','spike','oob','jog','hustle','sprint'].includes(f)&&(e.type==='pass'||e.type==='run')&&!e.trick&&!e.td){window.__done=1;e.td=false;e.fumble=false;e.broken=0;e.big=false;delete e.moves;delete e.mvFail;
    if(f==='kneel')Object.assign(e,{call:'kneel',kneel:true,type:'run',result:'run',carrier:V.my.QB.name,yards:-1});
    else if(f==='spike'||f==='sprint'){Object.assign(e,{call:'spike',spike:true,type:'pass',result:'incomplete',how:'spike',target:null,yards:0});delete e.slot}
    else if(f==='oob'){e.oob=true;if(e.type==='pass'&&e.slot){e.result='complete';e.yards=Math.max(8,e.yards||0);e.yac=3;delete e.how}else e.yards=Math.max(5,e.yards||0)}
    if(f==='hustle')e.hurry=true;
    if(['jog','hustle','sprint'].includes(f)){const P=Object.assign({},V.pose||{});for(const id in P){const q=P[id];if(q)P[id]=[Math.max(2,Math.min(51,q[0]+((id.charCodeAt(id.length-1)%7)-3)*2.2)),q[1]+14]}V.pose=P}}
  else if(e.type==='pass'&&e.slot&&!e.trick){window.__done=1;e.yards=f==='complete'?Math.max(9,e.yards||0):0;e.td=false;e.fumble=false;
    if(f==='int'){e.result='int'}else if(f==='sack'){e.result='sack';e.yards=-6}else if(f==='complete'){e.result='complete';e.yac=4;e.broken=0;e.big=false}
    else{e.result='incomplete';e.how=f;if(f==='throwaway'){e.pressured=true}}}}
  if(f&&!was&&window.__done&&!/^[sro]_/.test(f))delete e.trk; // a forced (edited) result no longer matches the sim's tracks: old paths
  const a=window.__ba0(e);if(f&&!was&&window.__done&&a&&a.meta)a.meta.fid=window.__fid;return a}}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=1, is_mobile=True, has_touch=True).new_page()
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
    pg.goto(f'http://127.0.0.1:{port}/index.html', wait_until='domcontentloaded')
    pg.wait_for_selector('#home.on', timeout=60000); time.sleep(.3)
    ev(pg, "SAVE.speed=3;save();newRun('pro','full',{})")
    for _ in range(40):
        if ex(pg, "!openSlots().length"): break
        ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning")
        last = ex(pg, "openSlots().length===1&&shown.length>0")
        ok = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
        if ok and last: pg.click('#cmX'); break
        if ok: ev(pg, "closeModal()")
    try: pg.wait_for_selector('#modal.on #cpGo', timeout=3000); pg.click('#cpGo')
    except Exception: pass
    pg.wait_for_selector('#hub.on')
    if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
    pg.click('#play'); pg.wait_for_timeout(400); pg.click('#cmX')
    ev(pg, FORCE)
    if A.clockui:
        wait(pg, "!!(V&&V.live)", 60); time.sleep(1.5)
        ev(pg, "V.q=4;V.clock=95;V.to=[2,1];V.run=true;V.mine=true;V.hzAuto=true;V.live.hurry=null;V.live.to=false;clkBtns()"); pg.screenshot(path=os.path.join(A.out, 'clockui.png'))
        ev(pg, "V.live.to=true;V.live.hurry=false;clkBtns()"); pg.screenshot(path=os.path.join(A.out, 'clockui2.png'))
        ev(pg, "V.live.to=false;V.live.hurry=null;V.q=1;V.clock=900;clkBtns()"); print('clockui shots')
    for how in A.how.split(','):
        ev(pg, f"window.__force='{how}';window.__done=0;window.__fid=(window.__fid||0)+1")
        t0 = time.time(); got = False
        while time.time() - t0 < (900 if how in ('s_fumble', 's_tip', 's_ret', 's_hit', 's_grounding') else 360 if how[:2] in ('s_', 'r_') else 120): # a real sack / scramble can take a few drives to come up
            if ex(pg, "$('#fin').classList.contains('on')"): break
            if ex(pg, "$('#prompt').classList.contains('on')"): ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
            if ex(pg, "!!(window.__done&&V&&V.anim&&V.anim.meta&&V.anim.meta.fid===window.__fid&&V.anim.meta.type!=='kick')"): got = True; break
            time.sleep(.05)
        if not got: print(how, 'not reached'); continue
        if A.snap:
            r = ev(pg, "const a=V.anim,M=a.meta,bad=[],S=M.pre||0;let mx=0;for(const id of [...OFF,...DEF]){let p0=a.pos(id,0);if(!p0)continue;for(let t=.02;t<=a.dur+1e-6;t+=.02){const p=a.pos(id,t);if(!p)continue;const d=Math.hypot(p[0]-p0[0],p[1]-p0[1]);const fell=M.falls&&M.falls[id]!=null&&t>=M.falls[id];if(!fell){mx=Math.max(mx,d);if(d>.35)bad.push(id+(t<S?' pre-snap':' live')+' step '+d.toFixed(2)+'yd @'+t.toFixed(2)+'s')}p0=p}if(S>0){const b=a.pos(id,S-.005),c=a.pos(id,S+.005);if(b&&c){const d=Math.hypot(c[0]-b[0],c[1]-b[1]);if(d>1)bad.push(id+' snap jump '+d.toFixed(2)+'yd')}}}const live=bad.filter(x=>!x.includes(' pre-snap '));return{bad:live.slice(0,6).concat(bad.filter(x=>x.includes(' pre-snap ')).slice(0,2)),n:bad.length,live:live.length,mx:+mx.toFixed(3)}")
            SNAP.append((how, r['n'])); print('snap', how, 'max step', r['mx'], 'yd,', r['n'], 'flags (', r['live'], 'live/snap)'); [print('   ', x) for x in r['bad']]
            ev(pg, "V.anim.tw=V.anim.dur"); continue
        ev(pg, "SAVE.speed=0.0001")
        M = ex(pg, "({thr:V.anim.meta.thr,arr:V.anim.meta.arr,dur:V.anim.dur,pre:V.anim.meta.pre})")
        if how in ('jog', 'hustle', 'sprint'):
            ts = [M['pre'] * k for k in (0, .2, .4, .6, .8, .99)]
        elif M['thr'] is not None:
            ts = [.6, M['thr'] - .35, M['thr'] + .1, (M['thr'] + M['arr']) / 2, M['arr'] - .05, M['arr'] + .3, min(M['dur'] - .05, M['arr'] + .9)]
        else:
            d, s0 = M['dur'], M['pre']; ts = [s0 + (d - s0) * k for k in (.05, .25, .45, .65, .85, .98)]
        frames = []
        for t in ts:
            ev(pg, f"V.anim.tw={t}"); pg.wait_for_timeout(450)
            f = os.path.join(A.out, f'_{how}-{len(frames)}.png' if A.big else f'_{how}.png'); pg.screenshot(path=f); frames.append(Image.open(f).convert('RGB').resize((206, 458)))
        strip = Image.new('RGB', (206 * len(frames), 458))
        for i, im in enumerate(frames): strip.paste(im, (206 * i, 0))
        strip.save(os.path.join(A.out, f'strip-{how}.png')); print('strip', how)
        ev(pg, "SAVE.speed=3;V.anim.tw=V.anim.dur")
    b.close()
srv.shutdown()
print('errors:', len(errors)); [print(' ', e[:300]) for e in errors[:5]]
if A.snap:
    flagged = sum(n for _, n in SNAP)
    print('snap flags:', flagged, 'over', len(SNAP), 'plays')
    sys.exit(1 if flagged or errors else 0)
