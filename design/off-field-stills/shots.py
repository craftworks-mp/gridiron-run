def shots(K):
    K['lynch_'] = {**K['lynch'], 'fat': 1.02}
    k = lambda n, **x: {**K[n], **x}
    W, H = 1030, 2288
    rim = dict(rim='#9fc0ff', ri=1.5, rp=[4, 3, -5])
    S = {}
    S['a-home'] = ('stadium', dict(a=50, f=37, p=[0, 1.5, 13.6], l=[0, 1.5, 0], w=W, h=H, build='scoreboard', bw=6.9, bh=3.64, by=6.85, rim='#a9c4ff', ri=1.2, rp=[6, 8, -14], men=[
        dict(k=k('brees'), pose='tuck', ball='R', x=0, z=2.6), dict(k=k('lynch', fat=1.02), pose='hips', x=-1.12, z=1.0, yaw=.14), dict(k=k('fitz'), pose='hips', x=1.12, z=1.0, yaw=-.14),
        dict(k=k('witten'), pose='stand', x=-1.98, z=-.9, yaw=.2), dict(k=k('calvin'), pose='stand', x=1.98, z=-.9, yaw=-.2), dict(k=k('ol'), pose='hips', x=-.66, z=-1.5), dict(k=k('ol2'), pose='hips', x=.72, z=-1.5)]))
    S['a-draft'] = ('stadium', dict(a=50, f=42, p=[0, 2.25, 15.2], l=[0, 2.25, 0], w=W, h=H, build='stage', rim='#ffb7a0', ri=1.3, rp=[5, 8, -12], away='#d50a0a', field=dict(home='#7a0a0a', home2='#34302b'), pts={'c': [0, 1.0, 1.2], 'l': [-3, .66, -.6], 'r': [3, .66, -.6]}, men=[
        dict(k=k('garcia'), pose='throwR', ball='R', bo=[0, -.11, .04], bt=[1.5, 0, 0], x=0, y=1.0, z=1.2, s=1.12, yaw=.35), dict(k=k('caddy'), pose='hips', x=-1.95, y=.66, z=-.9, yaw=.25), dict(k=k('bryant'), pose='hips', x=1.95, y=.66, z=-.9, yaw=-.25)]))
    hk = lambda **x: {**K['brees'], 'visor': None, 'vart': None, **x}
    hm = lambda **x: dict(part='helmet', k=hk(**x), dy=-.17, r=[.05, .62, 0])
    jr = lambda u: dict(part='jersey', k=K['u_' + u], dy=-.02, r=[0, -.25, 0])
    S['a-shop'] = ('room', dict(f=27, p=[0, -.2, 22.2], l=[0, -1.12, 0], w=W, h=H, rows=[
        dict(glow='#5f8dff', items=[hm(visor='rainbow', hfin='chrome'), {**hm(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc'), 'sel': 1}, hm(hfin='flake', hel='#1f4fa0', hs='#ffffff', decC='#ffffff', mask='#ffffff')]),
        dict(glow='#5f8dff', items=[jr('throw'), jr('rush'), jr('chrome')]),
        dict(glow='#5f8dff', items=[dict(prop='binder', s=1.12, dy=-.12, r=[0, .42, 0]), dict(prop='whistle', s=1.12, dy=-.33, r=[0, -.45, .0]), dict(prop='watch', s=.84, dy=-.24, r=[0, -.4, 0])])]))
    # cut-outs
    L2 = dict(amb=1.05, ki=2.3, kp=[-4, 5, 4], rim='#7fb0ff', ri=2.4, rp=[5, 3, -4]); L3 = dict(amb=1.5, ki=2.1, kp=[-3, 6, 5])
    C = lambda n, pose, l=L2, w=1200, h=1500, f=24, p=(0, 1.75, 5.4), lk=(0, 1.72, 0), **x: ('cut', dict(men=[dict(k=k(n), pose=pose, **x)], light=l, w=w, h=h, f=f, p=list(p), l=list(lk)))
    S['c-brees'] = C('brees', 'hips', yaw=.50)
    S['c-brady'] = C('brady', 'hips', yaw=-.50)
    full = dict(w=1500, h=2000, f=24, p=(0, 1.5, 9.2), lk=(0, 1.62, 0))
    S['c-garcia'] = C('garcia', 'throwR', ball='R', bo=[0, -.11, .04], bt=[1.5, 0, 0], yaw=.35, **{**full, 'p': (0, 1.75, 7.2), 'lk': (0, 1.72, 0)})
    for n, ps, x in [(q, 'hips', {}) for q in ('garcia', 'caddy', 'bryant', 'graham', 'hilliard', 'clayton')]: S['t-' + n] = C(n, ps, w=600, h=600, f=17, p=(0, 2.1, 5.2), lk=(0, 2.05, 0), yaw=.35, **x)
    S['p-lynch'] = C('lynch_', 'stiff', L3, ball='R', bo=[.05, -.02, .09], bt=[1.4, 0, 0], yaw=.30, **full)
    S['p-garcia'] = C('garcia', 'throwR', L3, ball='R', bo=[0, -.11, .04], bt=[1.5, 0, 0], yaw=.35, **full)
    P = lambda prop, r=(.10, -.45, 0), **x: ('prop', dict(prop=prop, r=list(r), light=L3, **x))
    for n, r, x in [('ball', None, {}), ('trophy', (.08, -.3, 0), dict(l=[0, .27, 0], p=[0, .55, 4.4])), ('binder', (.05, .42, .06), {}), ('watch', (.05, -.35, .08), dict(l=[0, .12, 0], p=[0, .3, 4.4])), ('whistle', (.12, -.5, .12), dict(l=[.12, .08, 0])), ('binoc', (.42, .55, .05), {}), ('respin', (0, -.35, 0), {}), ('coin', (.05, -.38, .08), dict(p=[0, .15, 2.75])), ('cone', (.12, 0, 0), dict(l=[0, .28, 0], p=[0, .6, 4.2]))]: S['i-' + n] = ('prop', dict(prop=n, light=L3, **({'r': list(r)} if r else {'r': [.35, .5, .75]}), **x))
    HP = lambda r=(.06, .60, 0), l=L3, w=600, **x: ('prop', dict(part='helmet', k=hk(**x), r=list(r), light=l, w=w, h=w, l=[0, -.02, 0], f=17 if w < 900 else 16))
    S['i-helmet'] = HP()
    S['h-flame'] = HP(l=L2, w=1500, visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc')
    S['h-rainbow'] = HP(w=1500, visor='rainbow', hfin='chrome')
    for n, x in dict(rainbow=dict(visor='rainbow'), iri=dict(visor='iri'), red=dict(visor='redm'), snake=dict(visor='smoke', vart='snake'), flake=dict(hfin='flake', hel='#1f4fa0', hs='#ffffff', decC='#ffffff', mask='#ffffff'), chrome=dict(hfin='chrome'), flame=dict(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc')).items(): S['i-h-' + n] = HP(**x)
    for u in ('throw', 'rush', 'chrome'): S['i-j-' + u] = ('prop', dict(part='jersey', k=K['u_' + u], r=[.05, -.3, 0], light=L3, l=[0, .06, 0], f=17))
    S['m-home'] = ('stadium', {**S['a-home'][1], 'build': 'matchup'})
    m = [{**x} for x in S['a-draft'][1]['men']]
    S['m-draft'] = ('stadium', {**S['a-draft'][1], 'men': m, 'f': 50, 'p': [0, 1.62, 15.2], 'l': [0, 1.62, 0], 'board': [8.0, 3.85, 7.75]})
    S['m-shop'] = ('room', dict(f=27, p=[0, 2.85, 22.2], l=[0, 2.25, 0], w=W, h=H, hero=dict(y=3.5, h=3.3, part='helmet', k=hk(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc'), s=6.0, r=[.04, .62, 0], dy=1.42), rows=[
        dict(glow='#5f8dff', items=[hm(visor='rainbow', hfin='chrome'), {**hm(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc'), 'sel': 1}, hm(visor='smoke', vart='snake')]),
        dict(glow='#5f8dff', items=[{**jr(u), 's': 1.2, 'dy': -.12} for u in ('throw', 'rush', 'chrome')])]))
    S['b-bg'] = ('stadium', dict(a=50, f=50, p=[0, 4, 14], l=[0, 7.5, -20], w=W, h=H))
    S['b-bgr'] = ('stadium', dict(a=50, f=50, p=[0, 4, 14], l=[0, 7.5, -20], w=W, h=H, away='#d50a0a', field=dict(home='#7a0a0a', home2='#34302b')))
    return S
