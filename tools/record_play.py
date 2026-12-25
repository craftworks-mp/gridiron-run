#!/usr/bin/env python3
"""Records one real play for the 3D phone test (12/24): boots the staged game the way stadium_stills.py does, takes the first pass the
play sim completes with a run after the catch and a tackle (nothing edited), and writes every man's path at 30 a second to JSON.

  python3 tools/record_play.py [--seed 12] [--out design/3d-test/play.json]

12/25: the three throws (--kind lead | back | deep). The staged COPY of sim.js also hands out what the sim already works out at the catch and keeps to
itself: the spot the QB aimed at before and after he moved it for the coverage, where the hands met the ball (x, y, height) and the ball's launch.
Nothing in the repo's sim.js changes. Find a play first, then record it:

  node tools/throw_find.js deep 12000 1        then   python3 tools/record_play.py --kind deep --pick 11599 --pseed 1 --out design/3d-test/play-deep.json
"""
import argparse, json, functools, http.server, os, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default=os.path.join(ROOT, 'design', '3d-test', 'play.json'))
ap.add_argument('--scale', type=float, default=2)
ap.add_argument('--play', default='')
ap.add_argument('--seed', type=int, default=12)
ap.add_argument('--at', type=float, default=1.35, help='seconds after the snap')
ap.add_argument('--kind', default='', choices=['', 'lead', 'back', 'deep'])
ap.add_argument('--pseed', type=int, default=1, help='the seed throw_find.js listed it under')
ap.add_argument('--pick', type=int, default=-1)
A = ap.parse_args()
os.makedirs(os.path.dirname(A.out), exist_ok=True)
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True, stdout=subprocess.DEVNULL)
if A.kind:  # the staged copy only: write down what the sim works out at the throw and the catch
    f = os.path.join(SITE, 'sim.js'); t = subprocess.run(['node', '-e', "process.stdout.write(require(process.argv[1]).patch(require('fs').readFileSync(process.argv[2],'utf8')))", os.path.join(ROOT, 'tools', 'throw_find.js'), f], check=True, capture_output=True, text=True).stdout
    open(f, 'w').write(t)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:800])
    return r


def wait(pg, expr, t=30):
    t0 = time.time()
    while time.time() - t0 < t:
        if ev(pg, "return (" + expr + ")"): return
        time.sleep(.05)
    raise TimeoutError(expr)


SEED = "(()=>{let s=%d;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()" % A.seed
# one real pass from the play sim at the 24: a completion 10-20 yards downfield, nothing edited
PLAY = r"""
const b0=buildAnim;window.__done=0;buildAnim=function(e){if(e.mine&&!window.__done&&e.g&&!e.trick&&e.kind==='play'&&(e.type==='pass'||e.type==='run')){
  window.__why={r:{},k:0};try{const R=gridRng(SEEDN),bk=PLAYID?{recent:[],book:[PLAYID]}:undefined;for(let i=0;i<4000;i++){const q=E.resolvePlay(R,V.my,V.opp.def,{down:1,togo:10,yl:62,q:2,lead:3,clock:500},'deep',{trk:true,side:bk});
    window.__why.r[q.type+q.result]=(window.__why.r[q.type+q.result]||0)+1;if(i===0)window.__why.k=[Object.keys(q).join(' '),q.tThrow,q.depth];if(q.type!=='pass'||q.result!=='complete'||q.escape||q.pressured||q.improv||q.blitz||q.loose||q.fumble||q.td||(q.depth||0)<8||(q.depth||0)>20||(q.yards||0)<(q.depth||0)+9||(q.yards||0)>38||!q.trk||!q.trk.by||(q.trk.mv||[]).length<1||q.trk.end>8.5||q.depth==null)continue;
    window.__why=1;const g=e.g;for(const x in e)delete e[x];Object.assign(e,q,{kind:'play',mine:true,team:'You',g,yl:62,down:1,togo:10,td:false});V.los=62;V.down=1;V.togo=10;V.camT=V.cam=57;V.cv=0;window.__done=1;window.__play=q.play;window.__trk=q.trk;window.__yds=q.yards;break}}catch(x){window.__why.err=String(x.stack)}
  const a=b0(e);if(window.__done===1&&a&&a.meta){a.meta.fid=1;window.__done=2}return a}return b0(e)};
""".replace('SEEDN', str(A.seed)).replace('PLAYID', repr(A.play)).replace('ATN', str(A.at))
# the three throws: the same search as tools/throw_find.js, with the same two teams, so snap number --pick is the play it listed
FIND = open(os.path.join(ROOT, 'tools', 'throw_find.js')).read() + r"""
const TEAM=TEAMN;const b0=buildAnim;window.__done=0;buildAnim=function(e){if(e.mine&&!window.__done&&e.g&&!e.trick&&e.kind==='play'&&(e.type==='pass'||e.type==='run')){
  try{for(const k in V.my)if(!TEAM.my[k]&&k!=='DEF')delete V.my[k];Object.assign(V.my,TEAM.my);window.__list=window.throwFind(E,gridRng(PSEED),TEAM.my,TEAM.def,KINDN,PICKN+1,PICKN);
  const q=window.__q,g=e.g;for(const x in e)delete e[x];Object.assign(e,q,{kind:'play',mine:true,team:'You',g,yl:62,down:1,togo:10,td:false});V.los=62;V.down=1;V.togo=10;V.camT=V.cam=57;V.cv=0;window.__done=1;window.__play=q.play;window.__trk=q.trk;window.__yds=q.yards}catch(x){window.__list={err:String(x.stack)};window.__done=9}
  const a=b0(e);if(window.__done===1&&a&&a.meta){a.meta.fid=1;window.__done=2}return a}return b0(e)};
""".replace('KINDN', repr(A.kind)).replace('PICKN', str(A.pick)).replace('PSEED', str(A.pseed)).replace('TEAMN', open(os.path.join(ROOT, 'tools', 'record_team.json')).read())
if A.kind: PLAY = FIND
# Nick's team at home at night: Titans colors for the still, a red visitor for contrast
DRESS = r"""
V.env=Object.assign({},V.env,{time:'night',home:true,wx:'clear'});YOU=['#0C2340','#4B92DB'];V.oc=['#A71930','#03202F'];V.oppAbbr="'08 HOU";V.opp.short='Houston';if(V.opp.ts)V.opp.ts=Object.assign({},V.opp.ts,{fk:'HOU',city:'Houston'});
V.myK=Object.assign({},V.myK,{jer:'#0C2340',trim:'#ffffff',pant:'#f2f4f7',hel:'#0C2340',sock:'#4B92DB',stripe:'#4B92DB',stripes:'single',decC:'#4B92DB',hfin:'gloss'});
V.opK=Object.assign({},kitC(V.oc),{jer:'#f4f5f7',trim:'#A71930',pant:'#A71930',hel:'#A71930',sock:'#A71930',stripe:'#ffffff',decC:'#ffffff'});
V.lkc=null;V.score=[17,14];V.q=2;V.clock=491;bgK='';V.banner=null;V.crowdT=0;
"""
DUMP = r"""
const a=V.anim,m=a.meta,N=Math.ceil(a.dur*30),ids=['QB','RB','WR1','WR2','TE','FLEX','OL0','OL1','OL2','OL3','OL4','DL0','DL1','DL2','DL3','LB0','LB1','LB2','CB0','CB1','CB2','S0','S1'].filter(i=>{try{const q=a.pos(i,0);return q&&isFinite(q[0]||q.x)}catch(x){return 0}});
const r2=v=>Math.round(v*100)/100,p={},ball=[];for(const id of ids){p[id]=[];for(let i=0;i<=N;i++){const q=a.pos(id,Math.min(a.dur,i/30));p[id].push(r2(q[0]),r2(q[1]))}}
for(let i=0;i<=N;i++){const b=a.ball(Math.min(a.dur,i/30));ball.push(r2(b.fx),r2(b.ay),r2(b.h))}
const men=ids.map(id=>{const o=/^(QB|RB|WR|TE|FLEX|OL)/.test(id)?'o':'d';let k={};try{k=fieldLook({id,s:o})}catch(x){k={err:String(x)}}const f={id,s:o};for(const q in k)if(typeof k[q]!=='object'&&typeof k[q]!=='function')f[q]=k[q];return f});
return{fps:30,dur:a.dur,los:V.los,togo:V.togo,pre:m.pre,thr:m.thr,arr:m.arr,car:m.carrier,tg:m.tg,by:window.__trk.by,end:window.__trk.end,falls:m.falls,mv:m.mv,rx:m.rx,yds:window.__yds,p,ball,men}
"""
t_all = time.time()
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=A.scale, is_mobile=True, has_touch=True, service_workers='block').new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        pg.add_init_script(SEED)
        pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html', wait_until='domcontentloaded')
        pg.wait_for_selector('#home.on', timeout=60000)
        ev(pg, "SAVE.speed=3;save();newRun('pro','full',{})")
        for _ in range(40):
            if ev(pg, "return !openSlots().length"): break
            ev(pg, "if(!SAVE.run.spin)doSpin()"); wait(pg, "!spinning")
            last = ev(pg, "return openSlots().length===1&&shown.length>0")
            ok = ev(pg, "if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
            if ok and last: pg.click('#cmX'); break
            if ok: ev(pg, "closeModal()")
        try: pg.wait_for_selector('#modal.on #cpGo', timeout=3000); pg.click('#cpGo')
        except Exception: pass
        pg.wait_for_selector('#hub.on')
        if pg.query_selector('#frHire'): pg.click('#frHire'); pg.click('#hireGo')
        pg.click('#play'); pg.wait_for_timeout(300); pg.click('#cmX')
        ev(pg, PLAY)
        t0 = time.time()
        while time.time() - t0 < 500:
            if ev(pg, "return $('#prompt').classList.contains('on')"): ev(pg, "const b=[...$$('#prompt button')].find(x=>!x.disabled);b&&b.click()")
            if ev(pg, "return !!(window.__done===2&&V&&V.anim&&V.anim.meta.fid===1)"): break
            if A.kind and ev(pg, "return window.__done===9"): raise RuntimeError(ev(pg, "return window.__list.err"))
            time.sleep(.03)
        else: raise TimeoutError('play not reached: ' + str(ev(pg, "return [window.__done,window.__why||0]")))
        M = ev(pg, "SAVE.speed=1;const m=V.anim.meta;return{pre:m.pre,thr:m.thr,arr:m.arr,dur:V.anim.dur,play:window.__play,tg:m.tg}")
        print('play', M)
        ev(pg, DRESS)
        ev(pg, "stopLoop()")
        d = ev(pg, DUMP)
        d['play'] = M['play']
        if A.kind: d['kind'] = A.kind; d['catch'] = ev(pg, 'return window.__c'); d['info'] = ev(pg, 'return window.__list')
        json.dump(d, open(A.out, 'w'), separators=(',', ':'))
        print({k: v for k, v in d.items() if k not in ('p', 'ball', 'men')}, len(d['p']['QB']) // 2, 'frames'); [print(m) for m in d['men']]
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors)); [print(' ', e[:300]) for e in errors[:5]]
