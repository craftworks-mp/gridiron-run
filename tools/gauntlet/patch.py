import re
s=open('engine.js').read()
def r(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(a[:70],c); s=s.replace(a,b)
# twists: opts.tw
r("const auto = !!opts.auto; const diff","const TW = opts.tw || '', MD = TW === 'downs3' ? 3 : 4; if (TW === 'gassed') TIRE.yd = 5; else TIRE.yd = 12; const auto = !!opts.auto; const diff")
g0=s.index('function* game(R'); g1=s.index('// who lost his feet')
G=s[g0:g1]
G=G.replace("st.down === 4 && !special","st.down === MD && !special").replace("st.down > 4","st.down > MD").replace("st.down < 4","st.down < MD").replace("const k = 4 - st.down","const k = MD - st.down")
assert G.count('g.them += 6 : g.me += 6')==1 and G.count('mine ? g.me += 6 : g.them += 6')==1
G=G.replace("ev.td = true; mine ? g.me += 6 : g.them += 6;","ev.td = true; { const p6 = TW === 'long9' && (ev.yards || 0) >= 40 ? 9 : 6; if (p6 === 9) g.n9 = (g.n9 || 0) + 1; mine ? g.me += p6 : g.them += p6; }")
G=G.replace("yl = 25; g.ko = 1; const lead","yl = 25; g.ko = 1; const lead")
a="let half2Receive = g.poss === 'me' ? 'them' : 'me', yl = 25;"; assert G.count(a)==1
G=G.replace(a,"let half2Receive = g.poss === 'me' ? 'them' : 'me', yl = 25; if (TW === 'spot7') g.them = 7;")
a="if (dec === 'punt') {"; assert G.count(a)==1
G=G.replace(a,"if (TW === 'nofg' && dec === 'fg') dec = st.yl >= 60 ? 'go' : 'punt'; "+a)
a="if (dec === 'fg') { const ok"; assert G.count(a)==1
G=G.replace(a,"if (TW === 'nofg' && dec === 'fg') dec = st.yl >= 55 ? 'go' : 'punt'; "+a)
a="const special = spikeNow || kneelNow;"; assert G.count(a)==1
G=G.replace(a,a+" st.md = MD; st.tw = TW;")
a="const la = lead(mine); let pat = "; assert G.count(a)==1
G=G.replace(a,"const la = lead(mine); let pat = TW === 'two' ? 'two' : ")
a="else if (!rv && opts.koDeep)"; assert G.count(a)==1
a="const st = { down: 1, togo: Math.min(10, 100 - yl), yl, q: g.q, clock: g.clock };"; assert G.count(a)==1
G=G.replace(a,"if (TW === 'short' && g.k45) { yl = 45; } "+a)
G=G.replace("if (g.ko) { g.ko = 0;","g.k45 = !!g.ko; if (g.ko) { g.ko = 0;")
a="if (ev.result === 'int' || ev.fumble) { ev.turnover = true;"; assert G.count(a)==1
G=G.replace(a,"if (TW === 'take3' && (ev.result === 'int' || ev.fumble)) mine ? g.them += 3 : g.me += 3; "+a)
s=s[:g0]+G+s[g1:]
# autoCall: third-down logic one down early with 3 downs; no deep calls
a="passRate = passRate == null ? 0.58 : passRate;"; i=s.index('function autoCall'); assert s.count(a)==1
s=s.replace(a,"if (st.md === 3) st = Object.assign({}, st, { down: Math.min(4, st.down + 1) + 0, md: 0, d0: st.down }); if (st.d0 === 1) st.down = 1; const nodeep = st.tw === 'nodeep', nopass = 0; "+a)
r("return r < deep * 2.2 && st.yl < 80 ? 'deep' : r < deep * 2.2 + paS && st.down <= 2 ? 'pa' : 'short'; }","if (nodeep) return r < paS && st.down <= 2 ? 'pa' : 'short'; return r < deep * 2.2 && st.yl < 80 ? 'deep' : r < deep * 2.2 + paS && st.down <= 2 ? 'pa' : 'short'; }")
r("if (au) { ev.audible","if (au && !(st.tw === 'nodeep' && au.play.c === 'deep')) { ev.audible")
# blitz week
r("const dt0 = ctx.dt || DT0,","const dt0 = st.tw === 'blitz' ? Object.assign({}, ctx.dt || DT0, { blitz: 0.55 }) : ctx.dt || DT0,")
r("clamp(dt0.blitz * sx[0], 0.04, 0.6)","clamp(dt0.blitz * sx[0], 0.04, 0.7)")
r("dfn: bump(ts.dfn) },","dfn: bump(ts.dfn) }, bump: b,")
open('engine.js','w').write(s)
