#!/usr/bin/env python3
"""Sculpts the 3D player for the phone test: three builds (skill, mid, big) x three detail levels, in design/3d-test/player.json.

  python3 tools/build_player.py [--out design/3d-test/player.json]

The body is one smooth shape grown around the 20-joint skeleton in build_moves.py (pads, jersey, pants, muscles, cleats), measured in
inches on a 6'2" man, then cut down to a phone-size mesh. Every point keeps its place on the body (the shader paints jersey, number,
stripe, socks and skin from it), up to 4 joints that move it, and how shaded it is by the body around it.
"""
import argparse, base64, json, os, sys
import numpy as np, fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default=ROOT + '/design/3d-test/player.json'); A = ap.parse_args()
s, c = np.sin(np.radians(20)), np.cos(np.radians(20))
PAR = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 12, 11, 14, 15, 11, 17, 18]
OFF = np.array([[0, 1.09, 0], [.105, -.05, 0], [.48 * s, -.48 * c, 0], [.47 * s, -.47 * c, 0], [0, -.055, .155], [-.105, -.05, 0], [-.48 * s, -.48 * c, 0], [-.47 * s, -.47 * c, 0], [0, -.055, .155],
 [0, .02, 0], [0, .17, 0], [0, .19, 0], [0, .24, 0], [0, .11, .01], [.215, .165, -.015], [.325, 0, 0], [.285, 0, 0], [-.215, .165, -.015], [-.325, 0, 0], [-.285, 0, 0]]) * 36
J = np.zeros((20, 3))
for j in range(20): J[j] = OFF[j] + (J[PAR[j]] if PAR[j] >= 0 else 0)
AXL = np.array([s, -c, 0])
sm = lambda a, b, k: -k * np.logaddexp(-a / k, -b / k)
def ell(p, ctr, r):
    q = p - ctr; r = np.array(r, float); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / r ** 2, axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cone(p, a, b, r1, r2):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (r1 + (r2 - r1) * t)
B = {'skill': dict(t=.95, a=.95, l=.96, belly=0, pad=.96, neck=2.55), 'mid': dict(t=1.05, a=1.09, l=1.07, belly=.25, pad=1.03, neck=2.9), 'big': dict(t=1.2, a=1.24, l=1.2, belly=1, pad=1.12, neck=3.3)}


def body(p, b):
    q = np.stack([abs(p[..., 0]), p[..., 1], p[..., 2]], -1); t, a, l, pad = b['t'], b['a'], b['l'], b['pad']; E = lambda *x: ell(q, *x)
    d = E((0, 39.2, -.2), (6.7 * t, 5.2, 4.9 * t)); d = sm(d, E((3.3 * t, 37.4, -2.6 * t), (3.9 * t, 4.3, 3.7 * t)), .7)
    d = sm(d, E((0, 45, 0), (6.0 * t, 6.5, 4.3 * t)), 1.0); d = sm(d, E((0, 52, -.1), (7.1 * t, 8, 5.0 * t)), 1.0)
    if b['belly']: d = sm(d, E((0, 44.5, 1.6 * b['belly']), (6.2 * t + 1.6 * b['belly'], 6.5, 4.6 * t + 1.6 * b['belly'])), 1.2)
    # pads: chest and back plates, a cap over each shoulder that ends in a clear edge above the arm
    d = sm(d, E((0, 57.0, 1.3), (8.2 * pad, 4.6, 5.0 * pad)), .8); d = sm(d, E((0, 57.3, -1.9), (8.2 * pad, 5.2, 4.7 * pad)), .8)
    d = sm(d, E((8.6 * pad, 60.4, -.4), (4.7 * pad, 2.9, 4.7 * pad)), .55); d = sm(d, E((10.6 * pad, 59.0, -.4), (3.3 * pad, 3.0, 3.9 * pad)), .5)
    d = sm(d, cone(q, (0, 60.8, -.9), (5.5, 60.6, -.7), 3.2, 2.5), .7); neck = cone(q, (0, 60, -.3), (0, 67, .5), b['neck'], b['neck'] * .95); d = sm(d, neck, .45)
    arm = cone(q, (8, 58.9, -.5), (19.4, 58.9, -.5), 2.75 * a, 1.9 * a); arm = sm(arm, E((14, 59.5, -.3), (4.4, 2.35 * a, 2.2 * a)), .5); arm = sm(arm, E((14.6, 58.0, -.7), (4.4, 2.2 * a, 2.0 * a)), .5)
    arm = sm(arm, cone(q, (19.4, 58.9, -.5), (29.7, 58.9, -.5), 1.95 * a, 1.2 * a), .4); arm = sm(arm, E((22.6, 59.0, -.3), (4.0, 2.05 * a, 2.15 * a)), .5)
    hand = E((31.9, 58.8, -.4), (2.3, .95, 1.75))
    for i, z in enumerate((-1.75, -.75, .25, 1.2)): L = (2.5, 3.1, 3.3, 3.0)[i]; hand = sm(hand, cone(q, (33.4, 58.8, z), (33.4 + L * .6, 58.3, z), .5, .47), .18); hand = sm(hand, cone(q, (33.4 + L * .6, 58.3, z), (33.4 + L, 57.0, z), .47, .4), .12)
    hand = sm(hand, cone(q, (31, 58.6, .9), (33.2, 57.9, 2.5), .6, .48), .25); arm = sm(arm, hand, .35); d = sm(d, arm, .4)
    h, k, f = J[1], J[2], J[3]; at = lambda j, u, o: j + AXL * u + np.array(o, float)
    leg = cone(q, h, k, 4.1 * l, 2.6 * l); leg = sm(leg, E(at(h, 7.5, (.2, 0, 1.0)), (3.1 * l, 7.2, 3.1 * l)), .6); leg = sm(leg, E(at(h, 8, (0, 0, -1.3)), (2.9 * l, 6.8, 2.6 * l)), .6)
    leg = sm(leg, E(at(k, -.2, (0, 0, .75)), (2.35 * l, 2.9, 2.15 * l)), .4); leg = sm(leg, cone(q, k, f, 2.35 * l, 1.5 * l), .5); leg = sm(leg, E(at(k, 5.4, (0, 0, -1.15)), (2.2 * l, 5.0, 2.2 * l)), .5)
    d = sm(d, leg, .55); x = f[0]
    shoe = cone(q, (x, 5.4, -.2), (x, 3.7, -.6), 1.75, 1.8); shoe = sm(shoe, E((x, 3.5, 2.6), (1.75, 1.75, 4.2)), .4); shoe = sm(shoe, E((x + .1, 3.0, 5.6), (1.85, 1.25, 2.9)), .4)
    return sm(d, np.maximum(shoe, 2.05 - q[..., 1]), .25)


HC = np.array([0, 70.7, .5])
def helmet(p):
    q = np.stack([abs(p[..., 0]), p[..., 1], p[..., 2]], -1); out = ell(q, HC, (4.75, 5.15, 5.75)); out = sm(out, ell(q, (2.9, 67.6, 1.2), (1.95, 3.0, 3.6)), .5); out = sm(out, ell(q, (0, 68.4, -2.0), (4.0, 3.4, 3.2)), .6)
    y, z = q[..., 1], q[..., 2]
    # the opening: from the brow down, back to the ears lower on; and the open bottom
    front = np.minimum(z - np.interp(y, [64, 66, 68, 70, 72.4, 73.2], [2.6, 2.7, 3.4, 3.7, 3.8, 3.9]), 73.0 - y)
    d = np.maximum(out, front); d = np.maximum(d, 65.1 - y - .12 * np.maximum(0, -z)); d = np.maximum(d, -(out + .75))
    return d
def face(p):
    q = np.stack([abs(p[..., 0]), p[..., 1], p[..., 2]], -1); d = ell(q, (0, 70.0, .6), (3.25, 4.6, 4.0)); d = sm(d, ell(q, (0, 67.0, 2.6), (2.0, 1.7, 2.0)), .5); d = sm(d, cone(q, (0, 70.4, 4.2), (0, 69.2, 5.05), .45, .62), .3); return sm(d, -sm(-ell(q, (1.45, 70.5, 4.6), (.8, .5, .7)), np.full(d.shape, -99.), .1) + 99, .1)


def mesh(f, lo, hi, h, n, *a):
    g = [np.arange(l, u, h) for l, u in zip(lo, hi)]; P = np.stack(np.meshgrid(*g, indexing='ij'), -1); D = np.concatenate([f(P[i:i + 24], *a) for i in range(0, len(P), 24)])
    v, t, _, _ = marching_cubes(D, 0, spacing=(h,) * 3); v = v + lo
    if len(t) > n: v, t = fs.simplify(v.astype('f4'), t.astype('u4'), target_count=n, agg=6)
    e = .12; G = np.stack([f(v + np.eye(3)[i] * e, *a) - f(v - np.eye(3)[i] * e, *a) for i in range(3)], -1); G /= np.linalg.norm(G, axis=1, keepdims=True) + 1e-9
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); 
    if (fn * G[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return v, t, G


def tube(pts, r, n):
    pts = np.array(pts, float); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 1, 0]) if abs(T[:, 1]).mean() < .7 else np.array([1, 0, 0])
    U = np.cross(T, up); U /= np.linalg.norm(U, axis=1, keepdims=True); W = np.cross(U, T); th = np.arange(n) / n * 2 * np.pi
    N = (U[:, None] * np.cos(th)[None, :, None] + W[:, None] * np.sin(th)[None, :, None]); v = pts[:, None] + N * r; t = []
    for i in range(len(pts) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; t += [[a, b, a + n], [b, b + n, a + n]]
    return v.reshape(-1, 3), np.array(t), N.reshape(-1, 3)
def cage(n, m):
    out = []; arc = lambda y, x0, z0, zf, k: [(x0 * np.sin(u), y - k * np.cos(u) * .5, z0 + (zf - z0) * np.cos(u) ** .8 if np.cos(u) > 0 else z0) for u in np.linspace(-np.pi / 2, np.pi / 2, m)]
    out.append(tube(arc(69.2, 4.75, 2.7, 7.6, .1), .21, n)); out.append(tube(arc(67.3, 4.6, 2.4, 7.7, .3), .21, n)); out.append(tube(arc(65.6, 4.0, 2.4, 7.0, .4), .21, n))
    for x in (-1.35, 1.35): out.append(tube([(x * 1.25, 73.1, 5.6), (x * 1.1, 71.2, 6.9), (x, 69.2, 7.45), (x, 67.2, 7.5), (x * .9, 65.4, 6.8)], .19, n))
    for x in (-3.9, 3.9): out.append(tube([(x, 69.2, 5.0), (x * .98, 67.3, 5.0), (x * .85, 65.5, 4.7)], .19, n))
    return out
def visor(n, m):
    v, N, t = [], [], []
    for i in range(m + 1):
        for k in range(n + 1): u = (k / n - .5) * 2.05; y = 73.1 - 3.5 * i / m; r = np.array([4.75, 5.15, 6.0]); f = np.sqrt(max(.05, 1 - ((y - HC[1]) / 5.6) ** 2)); d = np.array([np.sin(u) * 4.5 * f, 0, np.cos(u) * 6.0 * f]); v.append([d[0], y, HC[2] + d[2]]); w = d / np.array([20, 1, 36.]) + [0, (y - HC[1]) / 31, 0]; N.append(w / np.linalg.norm(w))
    for i in range(m):
        for k in range(n): a = i * (n + 1) + k; t += [[a, a + n + 1, a + 1], [a + 1, a + n + 1, a + n + 2]]
    return np.array(v), np.array(t), np.array(N)


SEG = [(0, (0, 37, 0), (0, 41, 0)), (0, (4, 38, 0), (3, 38, -2)), (9, (0, 41.5, 0), (0, 46, 0)), (10, (0, 47, 0), (0, 52, 0)), (11, (0, 53.5, 0), (0, 60, 0)), (11, (3, 58, 0), (9.5, 60.8, -.4)), (12, J[12], J[13]), (13, J[13], (0, 75, 1))]
def weights(v, b):
    n = len(v); W = np.zeros((n, 20)); x = v[:, 0]; ax = abs(x); q = np.c_[ax, v[:, 1:]]
    def sd(p, a, b_): a, b_ = np.array(a, float), np.array(b_, float); d = b_ - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1)
    segs = [(j, sd(q, a, e)) for j, a, e in SEG]
    for L, sg in ((0, 1), (4, -1)):
        o = [J[1], J[2], J[3], J[4]]; far = np.where(x * sg > 0, 0, 30)
        segs += [(1 + L, sd(q, o[0] + AXL * 3, o[1]) + far), (2 + L, sd(q, o[1], o[2]) + far), (3 + L, sd(q, o[2], (o[3] + o[2]) / 2) + far), (4 + L, sd(q, o[3], o[3] + [0, -.3, 3.5]) + far)]
    for L, sg in ((14, 1), (17, -1)):
        far = np.where(x * sg > 0, 0, 30); segs += [(L, sd(q, (11.5, 58.6, -.5), (19.2, 58.9, -.5)) + far), (L + 1, sd(q, (19.6, 58.9, -.5), (29.4, 58.9, -.5)) + far), (L + 2, sd(q, (30, 58.9, -.4), (36, 58.5, -.4)) + far)]
    for j, d in segs: W[:, j] = np.maximum(W[:, j], 1 / (d + .35) ** 5)
    return W


def ao(v, N, f):
    o = np.zeros(len(v))
    for i, h in enumerate((.5, 1.1, 2.2, 4.0)): o += np.clip(h - f(v + N * h), 0, h) / h * (.36, .3, .22, .2)[i]
    return np.clip(1 - o, .12, 1)


out = {'J': (J / 36).round(5).tolist(), 'par': PAR, 'm': {}}
for name, b in B.items():
    full = lambda p: np.minimum(np.minimum(body(p, b), helmet(p)), face(p) + .4)
    for lod, (nb, nh, nf, h, tn, tm) in {'a': (7600, 1900, 500, .5, 6, 11), 'b': (3000, 700, 120, .6, 4, 7), 'c': (1150, 260, 40, .8, 3, 5)}.items():
        V, T, NN, PT = [], [], [], []; base = 0
        parts = [(0, mesh(body, (-38, 1, -12), (38, 67, 14), h, nb, b)), (1, mesh(helmet, (-7, 62, -8), (7, 78, 9), .3 if lod == 'a' else .4, nh)), (4, mesh(face, (-5, 64, -5), (5, 76, 8), .3, nf))] + [(2, x) for x in cage(tn, tm)] + [(3, visor(8 if lod == 'a' else 4, 3 if lod == 'a' else 1))]
        if name == 'skill': print('  parts', [(q[0], len(q[1][1])) for q in parts])
        for pid, (v, t, n) in parts: V.append(v); T.append(t + base); NN.append(n); PT.append(np.full(len(v), pid)); base += len(v)
        V, T, NN, PT = np.concatenate(V), np.concatenate(T), np.concatenate(NN), np.concatenate(PT); W = weights(V, b)
        head = PT > 0; W[head] = 0; W[head, 13] = 1; W[:, 13] = np.where(~head & (V[:, 1] < 64), 0, W[:, 13]); o = ao(V, NN, full); o[PT == 2] = .85; o[PT == 3] = 1
        k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w[w < .03 * w[:, :1]] = 0; w /= w.sum(1, keepdims=True); w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
        b64 = lambda a: base64.b64encode(a.tobytes()).decode()
        out['m'][name + lod] = {'nv': len(V), 'nt': len(T), 'p': b64((V * 400).round().astype('<i2')), 'n': b64((np.c_[NN, np.zeros(len(NN))] * 127).round().astype('i1')), 'k': b64(k.astype('u1')), 'w': b64(w8.astype('u1')), 'x': b64(np.c_[PT * 50, o * 255].round().astype('u1')), 'i': b64(T.astype('<u2'))}
        print(name, lod, len(V), 'points', len(T), 'triangles')
json.dump([out], open(A.out, 'w'), separators=(',', ':')); print(os.path.getsize(A.out) // 1024, 'KB')
