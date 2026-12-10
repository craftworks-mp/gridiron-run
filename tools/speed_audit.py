"""Speed + openness audit of the in-game animation (motion realism part 1).

python3 tools/speed_audit.py [--games 6] [--json OUT]
Starts a run, opens the first game, then sims --games full games with the engine (both offenses) and builds every
scrimmage play's animation without drawing it. For each player on each play it samples the drawn path every 0.05 s of
play time and takes his top speed over a 0.4 s window (tracking-style smoothing), in yards per second of PLAY time.
(At 1x the screen runs play time at 0.8x, so the eye sees 80% of these numbers; 2x/3x are fast-forwards.)

Reference: NFL Next Gen Stats tracking, per player-game max velocity by position (Applied Sciences 2023, 13(16) 9278,
Table 2), converted from km/h to yd/s. Ceiling: fastest ball carrier of the NGS era, 23.24 mph = 10.39 yd/s.

Openness: at the throw, the drawn gap from each receiver to his nearest defender vs the engine's separation, plus
every throw into a man with 2+ defenders within 2.5 yd while another receiver had no defender within 8 yd.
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
const DT=.05,WIN=8,out=[],opn=[],tk=[];const grp=(id,ro)=>{if(/^OL/.test(id))return'OL';if(/^DL/.test(id))return'DL';if(/^LB/.test(id))return'LB';if(/^CB/.test(id))return'CB';if(/^S\d/.test(id))return'S';
  if(id==='WR1'||id==='WR2')return'WR';if(id==='FLEX'){const p=ro&&ro.FLEX&&ro.FLEX.pos;return p==='TE'?'TE':p==='RB'?'RB':'WR'}return id};
const RCV=['WR1','WR2','TE','FLEX','RB'],DEFS=['LB0','LB1','LB2','CB0','CB1','S0','S1','DL0','DL1','DL2','DL3'];
for(let g=0;g<GAMES;g++){const res=E.playAuto(gridRng(777+g*31),V.my,V.opp,{diff:SAVE.run.diff});
  for(const e of res.events){if(!e||(e.type!=='run'&&e.type!=='pass'))continue;V.pose=form(e.yl);let a;try{a=buildAnim(e)}catch(err){out.push({err:String(err)});continue}
    const S0=a.meta.pre,ids=[...OFF,...DEF],ro=e.mine?V.my:(V.opp.roster||{}),car=a.meta.carrier;
    const T=[];for(let t=S0;t<=a.dur+1e-6;t+=DT)T.push(t);
    for(const id of ids){const P=T.map(t=>a.pos(id,t));let best=0,bt=0;for(let k=WIN;k<P.length;k++){const v=Math.hypot(P[k][0]-P[k-WIN][0],P[k][1]-P[k-WIN][1])/(WIN*DT);if(v>best){best=v;bt=T[k]-S0}}
      const pl=ro[id==='FLEX'?'FLEX':id]||null;out.push({id,g:grp(id,ro),v:+best.toFixed(2),t:+bt.toFixed(2),ty:e.type,res:e.result||'',how:e.how||'',call:e.call||'',yd:e.yards||0,big:!!e.big,car:id===car||(id===a.meta.tg&&e.result==='complete'),spd:pl&&(pl.speed||pl.burst||pl.mob)||null,mine:!!e.mine})}
    if(a.meta.tackle&&!e.td){const te=a.dur-.3,b=a.ball(te);tk.push(+Math.min(...DEFS.map(d=>{const q=a.pos(d,te);return Math.hypot(q[0]-b.fx,q[1]-b.ay)})).toFixed(2))}
    if(e.type==='pass'&&a.meta.tg&&a.meta.thr!=null){const t=a.meta.thr,row={tg:a.meta.tg,seps:e.seps||{},sep:e.sep,res:e.result,reads:e.readOrder||[],spotted:!!e.spotted,chk:!!e.checkdown,call:e.call,iq:(ro.QB||{}).iq,press:!!e.pressured,r:{}};
      for(const r of RCV){const p=a.pos(r,t);if(!p)continue;const ds=DEFS.map(d=>{const q=a.pos(d,t);return q?Math.hypot(p[0]-q[0],p[1]-q[1]):99}).sort((x,y)=>x-y);const nd=DEFS.map(d=>{const q=a.pos(d,t);return[d,q?Math.hypot(p[0]-q[0],p[1]-q[1]):99]}).sort((x,y)=>x[1]-y[1])[0];row.r[r]={near:+ds[0].toFixed(1),n25:ds.filter(x=>x<2.5).length,dy:+(p[1]-e.yl).toFixed(1),nd:nd[0],sh:shellOf(e),bl:!!e.blitz}}
      opn.push(row)}}}
return{out,opn,tk}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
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

rows = [r for r in R['out'] if 'err' not in r]
errs = [r for r in R['out'] if 'err' in r]


def pct(a, q):
    a = sorted(a); return a[min(len(a) - 1, int(q * (len(a) - 1) + .5))] if a else 0


print(f"plays: {len(set((r['ty'], r['yd'], r['res']) for r in rows))}+ | player-plays: {len(rows)} | build errors: {len(errs)}")
print('Top speed per player-play, yd/s of play time (screen at 1x = x0.8). NGS = per-game max, mean / p75.')
print(f"{'pos':4} {'n':>5} {'p50':>6} {'p95':>6} {'max':>6} | {'NGS mean':>8} {'NGS p75':>7} | over p75 | over 10.39")
summ = {}
for gname in ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S']:
    v = [r['v'] for r in rows if r['g'] == gname]
    if not v: continue
    m, q = NGS[gname][0] * KMH, NGS[gname][1] * KMH
    over = sum(x > q for x in v) / len(v); sup = sum(x > CEIL for x in v) / len(v)
    summ[gname] = dict(n=len(v), p50=pct(v, .5), p95=pct(v, .95), max=max(v), ngs=round(m, 2), ngs75=round(q, 2), over75=round(over, 3), super=round(sup, 3))
    print(f"{gname:4} {len(v):5} {pct(v, .5):6.2f} {pct(v, .95):6.2f} {max(v):6.2f} | {m:8.2f} {q:7.2f} | {over * 100:6.1f}% | {sup * 100:6.1f}%")
car = [r for r in rows if r['car']]
print('\nBall carriers only (RB runs, catches + YAC, scrambles):')
for gname in ['QB', 'RB', 'WR', 'TE']:
    v = [r['v'] for r in car if r['g'] == gname]
    if v: print(f"  {gname:3} n={len(v):4} p50 {pct(v, .5):5.2f} p95 {pct(v, .95):5.2f} max {max(v):5.2f} | over 10.39: {sum(x > CEIL for x in v)}")
worst = sorted(rows, key=lambda r: -r['v'])[:8]
print('\nFastest 8 player-plays:')
for r in worst: print(f"  {r['g']:3} {r['id']:5} {r['v']:5.2f} yd/s at t={r['t']:.2f}s  {r['ty']} {r['res']} {r['how']} {r['call']} yds={r['yd']} carrier={r['car']} rating={r['spd']}")
# which play shapes break the ceiling
from collections import Counter
c = Counter((r['g'], r['ty'], r['res'] or '-', 'carrier' if r['car'] else 'off-ball') for r in rows if r['v'] > CEIL)
print('\nOver 10.39 yd/s by kind:', ', '.join(f"{k[0]}/{k[1]}/{k[2]}/{k[3]} {n}" for k, n in c.most_common(10)))

O = R['opn']
bad = []
for o in O:
    t = o['r'].get(o['tg'])
    if not t: continue
    free = [(r, x) for r, x in o['r'].items() if r != o['tg'] and x['near'] >= 8]
    if t['n25'] >= 2 and free: bad.append((o, t, free))
print(f"\nThrows: {len(O)} | into 2+ defenders (within 2.5 yd) while another man had 8+ yd: {len(bad)} ({len(bad) / max(1, len(O)) * 100:.1f}%)")
for o, t, free in bad[:6]:
    print(f"  target {o['tg']} eng sep {o['sep']} drawn near {t['near']} ({t['n25']} D close) res {o['res']} call {o['call']} reads {o['reads']} | open: " +
          ', '.join(f"{r} drawn {x['near']} yd, eng sep {o['seps'].get(r, 'n/a')}" for r, x in free))
dr = [(o['seps'][r], x['near']) for o in O for r, x in o['r'].items() if r in o['seps']]
if dr:
    for lo, hi in [(0, 1), (1, 2), (2, 3), (3, 6.1)]:
        v = [n for s, n in dr if lo <= s < hi]
        if v: print(f"  engine sep {lo}-{hi} yd: drawn nearest-D p50 {pct(v, .5):.1f}, p90 {pct(v, .9):.1f} (n={len(v)})")
    odd = Counter((r, x['nd'], x['sh']) for o in O for r, x in o['r'].items() if r in o['seps'] and o['seps'][r] < 1 and x['near'] > 6)
    print('  covered by the engine but drawn 6+ yd open (receiver, nearest D, shell):', odd.most_common(8))
    nos = [x['near'] for o in O for r, x in o['r'].items() if r not in o['seps']]
    if nos: print(f"  receivers with no engine sep (RB on non-short calls): drawn nearest-D p50 {pct(nos, .5):.1f}, p90 {pct(nos, .9):.1f} (n={len(nos)})")
tk = R['tk']
print(f"\nTackles: {len(tk)} | nearest defender to the carrier 0.3 s before the whistle: p50 {pct(tk, .5):.2f} yd, p90 {pct(tk, .9):.2f}, over 2 yd: {sum(x > 2 for x in tk)}")
if A.json: json.dump({'summary': summ, 'bad': len(bad), 'throws': len(O)}, open(A.json, 'w'))
print('errors:', len(errors) + len(errs)); [print(' ', e[:300]) for e in (errors + [x['err'] for x in errs])[:5]]
