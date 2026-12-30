def shots(K):
    K['lynch_'] = {**K['lynch'], 'fat': 1.02}
    k = lambda n, **x: {**K[n], **x}
    W, H = 1030, 2288
    S = {}
    # home: same midfield huddle as the blend, camera a touch higher so the return-loop cards can sit on the grass
    S['v-home'] = ('stadium', dict(a=50, f=48, p=[0, 1.85, 14.4], l=[0, 1.35, 0], w=W, h=H, build='matchup', bw=6.9, bh=3.64, by=6.85, rim='#a9c4ff', ri=1.2, rp=[6, 8, -14], men=[
        dict(k=k('brees'), pose='tuck', ball='R', x=0, z=2.6), dict(k=k('lynch', fat=1.02), pose='hips', x=-1.12, z=1.0, yaw=.14), dict(k=k('fitz'), pose='hips', x=1.12, z=1.0, yaw=-.14),
        dict(k=k('witten'), pose='stand', x=-1.98, z=-.9, yaw=.2), dict(k=k('calvin'), pose='stand', x=1.98, z=-.9, yaw=-.2), dict(k=k('ol'), pose='hips', x=-.66, z=-1.5), dict(k=k('ol2'), pose='hips', x=.72, z=-1.5)]))
    m = [
        dict(k=k('garcia'), pose='throwR', ball='R', bo=[0, -.11, .04], bt=[1.5, 0, 0], x=0, y=1.0, z=1.2, s=1.12, yaw=.35),
        dict(k=k('caddy'), pose='hips', x=-1.95, y=.66, z=-.9, yaw=.25),
        dict(k=k('bryant'), pose='hips', x=1.95, y=.66, z=-.9, yaw=-.25)]
    S['v-draft'] = ('stadium', dict(a=50, f=50, p=[0, 1.62, 15.2], l=[0, 1.62, 0], w=W, h=H, build='stage', rim='#ffb7a0', ri=1.3, rp=[5, 8, -12], away='#d50a0a', field=dict(home='#7a0a0a', home2='#34302b'), board=[8.0, 3.85, 7.75], men=m))
    hk = lambda **x: {**K['brees'], 'visor': None, 'vart': None, **x}
    hm = lambda **x: dict(part='helmet', k=hk(**x), dy=-.17, r=[.05, .62, 0])
    jr = lambda u: dict(part='jersey', k=K['u_' + u], dy=-.02, r=[0, -.25, 0])
    S['v-shop'] = ('room', dict(f=27, p=[0, 2.85, 22.2], l=[0, 2.25, 0], w=W, h=H, hero=dict(y=3.5, h=3.3, part='helmet', k=hk(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc'), s=6.0, r=[.04, .62, 0], dy=1.42), rows=[
        dict(glow='#5f8dff', items=[hm(visor='rainbow', hfin='chrome'), {**hm(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc'), 'sel': 1}, hm(visor='smoke', vart='snake')]),
        dict(glow='#5f8dff', items=[{**jr(u), 's': 1.2, 'dy': -.12} for u in ('throw', 'rush', 'chrome')])]))
    S['v-field'] = ('stadium', dict(a=50, f=46, p=[0, 3.4, 16.5], l=[0, 2.2, -2], w=W, h=H, rim='#9fc0ff', ri=1.1, rp=[5, 6, -12]))
    S['v-line'] = ('stadium', dict(a=50, f=44, p=[0, 2.4, 13.8], l=[0, 1.4, 0], w=W, h=H, rim='#a9c4ff', ri=1.15, rp=[6, 7, -12], men=[
        dict(k=k('brees'), pose='tuck', ball='R', x=0, z=2.4), dict(k=k('lynch', fat=1.02), pose='carry', ball='R', x=-1.2, z=.7, yaw=.2), dict(k=k('fitz'), pose='hips', x=1.2, z=.7, yaw=-.2),
        dict(k=k('andre'), pose='stand', x=-2.15, z=-.7, yaw=.22), dict(k=k('calvin'), pose='stand', x=2.15, z=-.7, yaw=-.22), dict(k=k('witten'), pose='hips', x=-.7, z=-1.55), dict(k=k('rice'), pose='hips', x=.75, z=-1.55)]))
    L2 = dict(amb=1.05, ki=2.3, kp=[-4, 5, 4], rim='#7fb0ff', ri=2.4, rp=[5, 3, -4])
    C = lambda n, pose, w=600, h=600, f=17, p=(0, 2.1, 5.2), lk=(0, 2.05, 0), **x: ('cut', dict(men=[dict(k=k(n), pose=pose, **x)], light=L2, w=w, h=h, f=f, p=list(p), l=list(lk)))
    for n, ps in [(q, 'hips') for q in ('garcia', 'caddy', 'bryant', 'graham', 'hilliard', 'clayton', 'brees', 'lynch', 'fitz', 'andre', 'witten', 'calvin', 'rice', 'brady', 'moss', 'manning', 'lt', 'peterson', 'gonzalez', 'dunn')]:
        S['t-' + n] = C(n, ps, yaw=.35)
    S['c-garcia'] = C('garcia', 'throwR', ball='R', bo=[0, -.11, .04], bt=[1.5, 0, 0], yaw=.35, w=1200, h=1500, f=24, p=(0, 1.75, 7.2), lk=(0, 1.72, 0))
    L3 = dict(amb=1.5, ki=2.1, kp=[-3, 6, 5])
    P = lambda prop, r=(.10, -.45, 0), **x: ('prop', dict(prop=prop, light=L3, r=list(r), **x))
    for n, r, x in [('ball', None, {}), ('trophy', (.08, -.3, 0), dict(l=[0, .27, 0], p=[0, .55, 4.4])), ('binder', (.05, .42, .06), {}), ('watch', (.05, -.35, .08), dict(l=[0, .12, 0], p=[0, .3, 4.4])), ('whistle', (.12, -.5, .12), dict(l=[.12, .08, 0])), ('binoc', (.42, .55, .05), {}), ('respin', (0, -.35, 0), {}), ('coin', (.05, -.38, .08), dict(p=[0, .15, 2.75])), ('cone', (.12, 0, 0), dict(l=[0, .28, 0], p=[0, .6, 4.2])), ('pack', (.08, -.4, 0), dict(p=[0, .1, 3.6])), ('goldpack', (.08, -.4, 0), dict(p=[0, .1, 3.6]))]:
        S['i-' + n] = ('prop', dict(prop=n, light=L3, **({'r': list(r)} if r else {'r': [.35, .5, .75]}), **x))
    HP = lambda r=(.06, .60, 0), l=L3, w=600, **x: ('prop', dict(part='helmet', k=hk(**x), r=list(r), light=l, w=w, h=w, l=[0, -.02, 0], f=17 if w < 900 else 16))
    S['i-helmet'] = HP()
    S['h-flame'] = HP(l=L2, w=1500, visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc')
    for n, x in dict(rainbow=dict(visor='rainbow'), snake=dict(visor='smoke', vart='snake'), flame=dict(visor='smoke', vart='flame', hel='#14161d', hs='#ff6a1a', decC='#ff6a1a', mask='#b9c0cc')).items():
        S['i-h-' + n] = HP(**x)
    for u in ('throw', 'rush', 'chrome'):
        S['i-j-' + u] = ('prop', dict(part='jersey', k=K['u_' + u], r=[.05, -.3, 0], light=L3, l=[0, .06, 0], f=17))
    return S
