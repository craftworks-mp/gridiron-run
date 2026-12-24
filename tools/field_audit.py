"""Field audit (12/23): how plays are really drawn, next to the player sim's own paths.
python3 tools/field_audit.py [--games 6]
Prints: ~180-degree turns drawn vs raw sim (seconds, slowest speed, path width) and the drawn-vs-sim gap on pass plays; LB + DB pursuit
0.5-2.5 s after the handoff on normal runs and 20+ yd runs; every skill move's speed before, at the plant and after, vs his own top.
Compare with one real NFL game: python3 tools/ngs_turns.py
"""
import argparse, functools, http.server, json, os, socket, subprocess, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--games', type=int, default=6)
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
const out={turn:[],turnRaw:[],run:[],big:[],dev:[],juke:[],mv:[]};const DEFS=['LB0','LB1','LB2','CB0','CB1','S0','S1'],K=.1;
const g=id=>/^(CB|S)/.test(id)?'DB':/^LB/.test(id)?'LB':/^DL/.test(id)?'DL':/^OL/.test(id)?'OL':id==='RB'||id==='QB'?id:'WR/TE';
function turns(P,grp,dst){const n=P.length;if(n<12)return;const vx=[],vy=[],s=[];for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);vx.push((P[b][0]-P[a][0])/((b-a)*K));vy.push((P[b][1]-P[a][1])/((b-a)*K))}
 for(let i=0;i<n;i++)s.push(Math.hypot(vx[i],vy[i]));for(let i=1;i<n-4;i++){if(s[i]<4||s[i]>8)continue;const hx=vx[i]/s[i],hy=vy[i]/s[i];let hit=0;for(let j=i+2;j<Math.min(i+21,n-1);j++)if(s[j]>=3&&(vx[j]*hx+vy[j]*hy)/s[j]<=-.7){hit=j;break}
  if(!hit)continue;let a=i;for(let m=i;m<hit;m++)if(vx[m]*hx+vy[m]*hy>=.95*s[i])a=m;let lo=9e9,hi=-9e9,mn=99;for(let q=a;q<=hit;q++){const l=-hy*(P[q][0]-P[a][0])+hx*(P[q][1]-P[a][1]);lo=Math.min(lo,l);hi=Math.max(hi,l);mn=Math.min(mn,s[q])}dst.push([grp,(hit-a)*K,mn,hi-lo]);i=hit+4}}
for(let q=0;q<GAMES;q++){const res=E.playAuto(gridRng(777+q*31),V.my,V.opp,{diff:SAVE.run.diff,trk:true});
 for(const e of res.events){if(!e||(e.type!=='run'&&e.type!=='pass'))continue;V.pose=form(e.yl);let a;try{a=buildAnim(e)}catch(x){continue}const ro=e.mine?V.my:(V.opp.roster||{}),D0=null;const S0=a.meta.pre,T=[];for(let t=S0;t<=a.dur;t+=K)T.push(t);
  const pos={};[...OFF,...DEF].forEach(id=>{pos[id]=T.map(t=>a.pos(id,t))});
  if(e.type==='pass'&&a.meta.sim)Object.keys(pos).forEach(id=>{if(id!=='QB')turns(pos[id],g(id),out.turn)});
  if(e.type==='pass'&&a.meta.sim&&e.trk){const KK=e.trk;{const n0=Math.floor((KK.f.length-2)*KK.dt/K);KK.ids.forEach((id,j)=>{if(id==='QB')return;const P=[],D2=[],ps=t=>a.pos(id,S0+t);let mx=0;for(let i=0;i<n0;i++){const u=i*K/KK.dt,k=Math.floor(u),w=u-k,A=KK.f[k][j],B=KK.f[Math.min(KK.f.length-1,k+1)][j];const r=[(A[0]+(B[0]-A[0])*w)/100,e.yl+(A[1]+(B[1]-A[1])*w)/100];P.push(r);const q=ps(i*K);mx=Math.max(mx,Math.hypot(q[0]-r[0],q[1]-r[1]))}turns(P,g(id),out.turnRaw);out.dev.push([g(id),mx])})}out.keys=out.keys||Object.keys(KK);out.ids=out.ids||JSON.stringify(KK.ids||KK.id||null)}
  (a.meta.mv||[]).forEach(m=>{let vb=0,vm=0,top=vOf(m.id,ro,D0);const f=t=>a.pos(m.id,t);for(let t=m.t0-.4;t<m.t0-.05;t+=.05){const p=f(t),r=f(t+.05);vb=Math.max(vb,Math.hypot(r[0]-p[0],r[1]-p[1])/.05)}for(let t=m.t0;t<m.t0+1.7&&t<a.dur;t+=.05){const p=f(t),r=f(t+.05);vm=Math.max(vm,Math.hypot(r[0]-p[0],r[1]-p[1])/.05)}let mn=99;for(let t=m.t0;t<m.t0+.4;t+=.05){const p=f(t),r=f(t+.05);mn=Math.min(mn,Math.hypot(r[0]-p[0],r[1]-p[1])/.05)}out.mv.push([e.type+' '+m.k+(m.fail?' failed':''),vb,mn,vm,top])});if(e.type==='run'){const R=pos.RB;[5,10,15,20,25].forEach(d=>{const i=4+d;if(i+3>=T.length)return;let c=0,v=0,n5=0,ds=0;DEFS.forEach(id=>{const p=pos[id],d0=Math.hypot(p[i][0]-R[i][0],p[i][1]-R[i][1]),d1=Math.hypot(p[i+3][0]-R[i][0],p[i+3][1]-R[i][1]);c+=d1-d0<-.3;ds+=d0;v+=Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1])/K});[...DEFS,'DL0','DL1','DL2','DL3'].forEach(id=>{const p=pos[id];n5+=Math.hypot(p[i][0]-R[i][0],p[i][1]-R[i][1])<=5});(e.yards>=20?out.big:out.run).push([d/10,c/7,v/7,n5,ds/7])});
   (a.meta.mv||[]).forEach(m=>{if(m.id!=='RB')return;let vb=0,vm=0;const f=t=>a.pos('RB',t);for(let t=m.t0-.4;t<m.t0-.1;t+=.05){const p=f(t),r=f(t+.05);vb=Math.max(vb,Math.hypot(r[0]-p[0],r[1]-p[1])/.05)}for(let t=m.t0;t<m.t1;t+=.05){const p=f(t),r=f(t+.05);vm=Math.max(vm,Math.hypot(r[0]-p[0],r[1]-p[1])/.05)}const c=f(m.t0+.2);const nd=Math.min(...[...DEFS,'DL0','DL1','DL2','DL3'].map(id=>{const p=a.pos(id,m.t0+.2);return Math.hypot(p[0]-c[0],p[1]-c[1])}));out.juke.push([m.k,vb,vm,nd,e.yards>=20])})}
 }}
return out
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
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
    R = ev(pg, AUDIT.replace('GAMES', str(A.games)))
    b.close()
srv.shutdown()


json.dump(R,open('/tmp/gr-field-audit.json','w'))
import statistics as st
print(R.get('keys'),R.get('ids'),'errors',errors[:2])
print('DRAWN ~180 turns on pass plays');
for k in ['DB','LB','DL','WR/TE','RB']:
    v=[x for x in R['turn'] if x[0]==k]
    if v: print(k,'n',len(v),'secs',round(st.median(x[1] for x in v),2),'slowest',round(st.median(x[2] for x in v),2),'width',round(st.median(x[3] for x in v),2),'p90',round(sorted(x[3] for x in v)[int(.9*len(v))],2))
print('SAME PLAYS, RAW SIM PATHS')
for k in ['DB','LB','DL','WR/TE','RB']:
    v=[x for x in R['turnRaw'] if x[0]==k]
    if v: print(k,'n',len(v),'secs',round(st.median(x[1] for x in v),2),'slowest',round(st.median(x[2] for x in v),2),'width',round(st.median(x[3] for x in v),2),'p90',round(sorted(x[3] for x in v)[int(.9*len(v))],2))
    q=sorted(x[1] for x in R['dev'] if x[0]==k);print('   drawn vs sim max gap: median',round(q[len(q)//2],2),'p90',round(q[int(.9*len(q))],2))
for nm in ('run','big'):
    for d in (.5,1,1.5,2,2.5):
        v=[x for x in R[nm] if x[0]==d]
        if v: print(nm,d,'n',len(v),'closing',round(st.mean(x[1] for x in v),2),'speed',round(st.mean(x[2] for x in v),2),'within5',round(st.mean(x[3] for x in v),2),'avgdist',round(st.mean(x[4] for x in v),2))
J=R['juke']
for k in sorted(set(x[0] for x in J)):
    v=[x for x in J if x[0]==k];print('move',k,'n',len(v),'speed before',round(st.mean(x[1] for x in v),1),'peak during',round(st.mean(x[2] for x in v),1),'max',round(max(x[2] for x in v),1),'nearest defender',round(st.mean(x[3] for x in v),1),'over 10.4 yd/s',round(100*st.mean(x[2]>10.4 for x in v)),'% ; nobody within 3 yd',round(100*st.mean(x[3]>3 for x in v)),'%')

print('MOVES: n | speed before | slowest | peak after | over his own top by >0.3')
for k in sorted(set(x[0] for x in R['mv'])):
    v=[x for x in R['mv'] if x[0]==k];print(f"{k:20} {len(v):4} {st.mean(x[1] for x in v):5.1f} {st.mean(x[2] for x in v):5.1f} {st.mean(x[3] for x in v):5.1f} max {max(x[3] for x in v):5.1f}  {100*st.mean(x[3]>x[4]+.3 for x in v):4.0f}%")
