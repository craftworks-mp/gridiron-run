"""Whole-save crash test (12/24): random rosters, upgrades, staff, sheets, heat and rivals, played, built and partly drawn.
N=9 A=1 python3 tools/save_fuzz.py          (N rounds of 50 s, A = first seed)
GR=/path/to/older/checkout python3 tools/save_fuzz.py    runs it on another version (git worktree of the merge that was live)
85% of games are vs NYJ (the 12/24 bug report); change 'NYJ' for another team."""
import argparse, functools, http.server, json, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.environ.get('GR') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--plays', type=int, default=4)
ap.add_argument('--out', default='/tmp/smooth.mp4')
ap.add_argument('--json', default='')
A = ap.parse_args()
SITE = tempfile.mkdtemp(prefix='gr-site-')
subprocess.run(['sh', os.path.join(ROOT, 'tools', 'stage_site.sh'), SITE], check=True)
KMH = 1 / 3.6 / 0.9144
NGS = {'QB': (25.9, 28.5), 'RB': (29.4, 29.8), 'WR': (30.7, 32.5), 'TE': (27.8, 31.9), 'OL': (20.4, 22.5),
       'DL': (24.1, 25.9), 'LB': (29.2, 31.1), 'CB': (31.4, 33.0), 'S': (30.8, 33.0)}
CEIL = 23.24 * 1760 / 3600


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []


def ev(pg, code):
    r = pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(()=>{" + code + "})()")
    if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:800])
    return r


def ex(pg, expr): return ev(pg, "return (" + expr + ")")


def wait(pg, expr, t=20):
    t0 = time.time()
    while time.time() - t0 < t:
        if ex(pg, expr): return True
        time.sleep(.1)
    raise TimeoutError(expr)


AUDIT = r"""
// consecutive real plays at 1x, one frame per 1/30 s on a made-up clock, with what happens between them
window.requestAnimationFrame=()=>1;let now=performance.now();const P0=performance.now.bind(performance);performance.now=()=>now;V.skip=false;V.auto=false;V.fast=false;V.intro=null;SAVE.speed=1;V.banner=null;V.cond=false;
const res=E.playAuto(gridRng(4242),V.my,V.opp,{diff:'pro',trk:true});const A0=res.events.filter(e=>e.kind==='play'&&e.type);let L=[];
for(let i=0;i+PLAYS<=A0.length;i++){const w=A0.slice(i,i+PLAYS);if(w.every(e=>e.trk&&!e.trick&&e.mine===w[0].mine&&!e.td&&!e.turnover&&!e.fumble)&&w.some(e=>e.type==='run'&&e.yards>4)&&w.some(e=>e.result==='complete')){L=w;break}}
const out=[];const grab=()=>out.push(cv.toDataURL('image/jpeg',.8)),fr=()=>{now+=1000/30;draw(now);grab()};window.__fr=out;const NEW=typeof walkTo==='function';
V.mine=L[0].mine;V.los=L[0].yl;V.togo=L[0].togo||10;V.down=L[0].down;V.pose=form(V.los);V.cam=V.camT=V.los-5;V.anim=null;
for(const e of L){V.los=e.yl;V.togo=e.togo||10;V.down=e.down;V.camT=e.yl-5;if(NEW)freezeWalk();const a=buildAnim(e);if(NEW&&a.meta.cut)cutCam(V.los-5);V.anim=Object.assign(a,{t0:now,done:()=>{}});let n=0;while(V.anim&&V.anim===a&&n++<600)fr();
 V.los=e.yl+(e.yards||0);V.camT=V.los-5;if(NEW)walkTo((typeof ready==="function"?ready:form)(V.los));for(let q=0;q<(NEW?21:34);q++)fr();if(!NEW)V.pose=form(V.los)}
return {n:out.length,plays:L.map(e=>e.type+' '+(e.result||'')+' '+e.yards)}
"""


with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.add_init_script('{Date.now=()=>1766500000000;let s=12345;Math.random=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}')  # same roster every run
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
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
    wait(pg, "!!(V&&V.my&&V.opp)")
    ev(pg, "V.skip=true")
    ev(pg,"V.skip=true;V.auto=true"); pg.set_default_timeout(560000)
    pg.evaluate("()=>{window.__cur='';}")
    CODE = """(async()=>{
const res={bad:{},n:0,fr:0};const RAF=window.requestAnimationFrame;window.requestAnimationFrame=()=>1;let now=performance.now()+1e5;const T0=performance.now(),R9=gridRng(SEED),pk=a=>a[Math.floor(R9()*a.length)],ri=n=>Math.floor(R9()*n);
const by={};for(const p of E.P)(by[p.pos]=by[p.pos]||[]).push(p);const base=JSON.stringify(SAVE);
while(performance.now()-T0<LIM){SAVE=JSON.parse(base);const r=SAVE.run,y=1999+ri(28);let cfg='';try{
 const ref={fk:R9()<.85?'NYJ':pk(Object.keys(E.DATA.teams)),s:y};if(!E.teamSeason(ref.fk,ref.s))continue;const same=R9()<.4;
 const get=pos=>{const L=same?by[pos].filter(p=>p.fk===ref.fk&&p.season===y):[];return Object.assign({},L.length&&R9()<.8?pk(L):pk(by[pos].filter(p=>p.ovr>=64)))};
 for(const s of ['QB','RB','WR1','WR2','TE'])r.roster[s]=get(s.replace(/[0-9]/,''));const TWO=E.SLOTS.includes('FLEX2')&&R9()<.85;delete r.roster.FLEX2;r.roster.FLEX=get(pk(TWO?['WR','TE']:['RB','WR','TE']));if(TWO)r.roster.FLEX2=get(pk(['RB','RB','TE']));/* 15%: a run from before the second flex */
 for(const s of ['QB','RB','WR1','WR2','TE','FLEX','FLEX2']){const p=r.roster[s],n=ri(4);if(p&&n){p.tier=['probowl','allpro','legend'][n-1];try{p.ab=E.rollAb?E.rollAb(R9,p,n):Object.keys(E.ABIL?.[p.pos]||{}).slice(0,2)}catch(e){}}}
 const oy=E.teamSeason(ref.fk,1999+ri(27));if(R9()<.5&&oy){r.roster.OL.fk=ref.fk;r.roster.OL.season=same?y:oy.season;delete r.roster.OL.five}if(r.def&&R9()<.5&&oy){r.def.fk=ref.fk;r.def.season=same?y:oy.season;delete r.def.front}
 const f=frOf(r);for(const k of GE.FAC_IDS)f.fac[k]=pk([0,1,3,5,5,5]);f.xf=GE.unlocked(f.fac).sort(()=>R9()-.5).slice(0,3);const fo=GE.foOf(f);for(const a in fo.tree)for(const b in fo.tree[a])fo.tree[a][b]=pk([0,1,2,3,3,3]);fo.an=ri(4);for(const k of GE.POS_IDS)fo.pos[k]={name:'x',stars:1+ri(3),lv:1+ri(3)};fo.boost=pk([null,'hype','film','speech']);
 f.plan=pk(Object.keys(PLANS));f.prac=pk(Object.keys(PRACS));f.ready=ri(101);f.chem=ri(101);f.hype=ri(101);f.scheme={k:pk(['none','double','box','blitz','shell']),slot:pk(['WR1','WR2','TE','RB'])};
 f.sheet={trick:[pk(['none',...Object.keys(E.TRICKS)]),pk(['none',...Object.keys(E.TRICKS)])],dcall:[pk(['none',...Object.keys(E.DCALLS)]),pk(['none',...Object.keys(E.DCALLS)])],fourth:pk(['odds','safe','aggr']),two:pk(['chart','always','never','late']),mom:pk(['both','off','hot','stand']),kick:pk(['range','safe','long']),clock:pk(['bal','cons','aggr'])};
 if(f.staff){f.staff.oc.trait=pk(['airraid','ground','whisper','schemer']);f.staff.oc.stars=1+ri(3);f.staff.dc.trait=pk(['blitz','hawk','wall','shark']);f.staff.st.trait=pk(['bigleg','onside','flip']);if(R9()<.4&&r.def)f.staff.dc.st=[{fk:r.def.fk,s:r.def.season}]}
 SAVE.hk.dc=Object.keys(E.DCALLS).filter(()=>R9()<.5);r.heat=GH.HEAT?GH.HEAT.map(h=>h.id).filter(()=>R9()<.12):[];r.prestige=ri(4);r.diff=pk(Object.keys(E.DIFF));r.xcard=R9()<.3;
 SAVE.hk.riv[ref.fk]={m:9,w:4,l:5};const pb=PB();pb.owned=Object.keys(E.PLAY);pb.book=pb.owned.slice().sort(()=>R9()-.5).slice(0,14);PK().install=2;PK().playbook=ri(3);
 r.chem={};r.ps={};for(const s of CHS){const k=chemKey(r.roster,s);if(k)r.chem[k]=R9();const p=r.roster[s];if(p)r.ps[pkey(p)]={gp:8,reyd:ri(1400),name:p.name}}
 while(r.res.length<ri(16))r.res.push({me:20,them:17,won:true,opp:'x'});r.sched[r.res.length]=ref;r.marq=null;const seed=ri(1e9);
 cfg=ref.fk+ref.s+' '+JSON.stringify({seed,plan:f.plan,xf:f.xf,sheet:f.sheet,sch:f.scheme,heat:r.heat,diff:r.diff,same});window.__cur=cfg;
 const opp=oppOf(ref),my=myRoster(),FA=frApply(r,my,opp),live=R9()<.4,it=E.game(gridRng(seed),my,opp,Object.assign({diff:r.diff,trk:true,auto:!live,toss:live,live:live?{hurry:null,to:false}:null},FA.opts));
 setupView(my,opp,'WEEK 5',ref.fk,cosEnv(envFor(r,r.res.length,R9()<.3)));V.intro=null;V.auto=true;let x=it.next(),nn=0;const evs=[];while(!x.done){if(++nn>3000)throw Error('endless');const e=x.value;evs.push(e);if(live&&['coach','toss','fgMeter','dcard'].includes(e.kind)){V.auto=false;(e.kind==='coach'?askCoach:e.kind==='toss'?askToss:e.kind==='fgMeter'?askFG:askCard)(e).catch(()=>{});$('#prompt').classList.remove('on');V.anim=null;V.auto=true;x=it.next(e.kind==='coach'?pk(e.options).id:null);continue}x=it.next()}
 V.auto=false;V.skip=false;for(const e of evs)if(e.kind==='play'&&e.type){track(e);V.mine=e.mine;V.los=e.yl;V.pose=form(e.yl);V.who=e.who||null;const a=buildAnim(e);if(e.subIn&&typeof subJog==='function')subJog(e,a,V.pose.RB.slice());if(R9()<.04||e.fumble||e.trick||e.subIn&&R9()<.3){V.cam=V.camT=e.yl-5;V.anim=Object.assign(a,{t0:now,done:()=>{}});let n=0;while(V.anim&&n++<7){now+=400;V.anim.tw=(V.anim.tw||0)+.45;draw(now);res.fr++}V.anim=null}}
 V.auto=true;recordGame(x.value,opp,false,seed,my);res.n++;
 }catch(z){const k=String(z.stack).split('\\n').slice(0,5).join(' | ');(res.bad[k]=res.bad[k]||[]).push(cfg.slice(0,330))}}
window.requestAnimationFrame=RAF;return res})()"""
    tot=0; bad={}
    for sd in range(int(os.environ.get('A','1')), int(os.environ.get('A','1'))+int(os.environ.get('N','9'))):
        R = pg.evaluate("c=>window.__gr(c)", CODE.replace('SEED',str(sd*1009)).replace('LIM','50000'))
        tot+=R['n']
        for k2,v in R['bad'].items(): bad.setdefault(k2,[]).extend(v)
    print('games', tot); [print(len(v), k2[:700], '\n   ', v[0]) for k2, v in sorted(bad.items(), key=lambda q:-len(q[1]))[:6]]
    b.close()
srv.shutdown()
print('page errors', errors[:3])
raise SystemExit(1 if errors else 0)
