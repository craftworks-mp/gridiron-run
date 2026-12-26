#!/usr/bin/env python3
"""Turns recorded human motion (CMU Graphics Lab library, free for any use) into the move library the 3D players run on.

  python3 tools/build_moves.py [--cache /tmp/cmu] [--out design/3d-test/moves.json]

Downloads the clips listed below from github.com/sfd158/cmu-mocap (a copy of the CMU library in BVH form), resamples them to 30 frames a
second, moves them onto one 20-joint, 6'2" player skeleton (yards), mirrors each one, and stores for every frame: joint rotations, hip
height, foot contacts and the features used to pick the next move (feet, hip speed, where he goes over the next 0.7 s).
Reversed jogs stand in for backpedals (the library has none at speed).
"""
import argparse, base64, json, os, re, subprocess
import numpy as np
from scipy.spatial.transform import Rotation as Rr
from scipy.ndimage import gaussian_filter1d as gf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--cache', default='/tmp/cmu'); ap.add_argument('--out', default=ROOT + '/design/3d-test/moves.json')
A = ap.parse_args(); os.makedirs(A.cache, exist_ok=True)
URL = 'https://raw.githubusercontent.com/sfd158/cmu-mocap/master/data/%03d/%s.bvh'
# tag: clips. drib = basketball moves (the arms dribble, so they cost more unless he has the ball)
CLIPS = {
 'run': '09_01 09_02 09_03 09_04 09_05 09_06 16_35 16_36 16_55 35_17 35_18 35_19 35_20 35_21 35_22 127_03 127_06 127_07 127_08 141_01 141_02 141_03 143_01 143_02 143_03 143_42 02_03 78_12 102_10',
 'turn': '16_37 16_38 16_39 16_40 16_41 16_42 16_43 16_44 16_48 16_49 16_50 16_51 16_52 16_53 16_54 127_09 127_10 127_11 127_12 127_13 127_14 127_15 127_16 143_04 38_03',
 'stop': '16_57 16_08 127_05 127_17 127_18 127_19 127_20 104_53 104_54 104_55 104_56 104_57',
 'def': '78_24 78_25 78_26 78_27 78_28 78_29 78_30 78_31 102_22 102_23 102_24 102_25 102_26 102_27 102_28',
 'drib': '78_13 78_14 78_15 78_16 78_17 78_20 78_21 78_32 78_33 78_34 102_13 102_14 102_18 102_19 102_30',
 'walk': '35_01 16_15 16_33',
 'back': '35_17 35_18 35_19 35_20 35_21 35_22 09_01 09_02 16_35 16_36 02_03 35_01 16_15 104_56',
 'throw': '33_01:8.6:11.6',
 # men on the ground, cut to the part that moves: get-ups from the belly, the side and the back, then real falls, dives and rolls at a run
 'down': '77_16:.9:4.4 77_17:.9:5.6 140_01:1.1:4.7 140_02:1.3:5.6 140_03:1.2:6.4 140_04:1.6:7.0 77_18:.8:5.0 140_08:1.1:5.6 140_09:.8:5.1 113_08:9.2:13.8'
         ' 90_18:.4:2.0 128_09:.2:1.4 128_10:0:3.1 128_11:0:2.7 127_23:0:2.6 127_24:0:2.6',
}
BONES = [('Hips', 'Hips', -1), ('LUp', 'LeftUpLeg', 0), ('LLeg', 'LeftLeg', 1), ('LFoot', 'LeftFoot', 2), ('LToe', 'LeftToeBase', 3),
 ('RUp', 'RightUpLeg', 0), ('RLeg', 'RightLeg', 5), ('RFoot', 'RightFoot', 6), ('RToe', 'RightToeBase', 7),
 ('Belly', 'LowerBack', 0), ('Ribs', 'Spine', 9), ('Chest', 'Spine1', 10), ('Neck', 'Neck', 11), ('Head', 'Head', 12),
 ('LArm', 'LeftArm', 11), ('LFore', 'LeftForeArm', 14), ('LHand', 'LeftHand', 15), ('RArm', 'RightArm', 11), ('RFore', 'RightForeArm', 17), ('RHand', 'RightHand', 18)]
s20, c20 = np.sin(np.radians(20)), np.cos(np.radians(20))
OFF = np.array([[0, 0, 0], [.105, -.05, 0], [.48 * s20, -.48 * c20, 0], [.47 * s20, -.47 * c20, 0], [0, -.055, .155],
 [-.105, -.05, 0], [-.48 * s20, -.48 * c20, 0], [-.47 * s20, -.47 * c20, 0], [0, -.055, .155],
 [0, .02, 0], [0, .17, 0], [0, .19, 0], [0, .24, 0], [0, .11, .01],
 [.215, .165, -.015], [.325, 0, 0], [.285, 0, 0], [-.215, .165, -.015], [-.325, 0, 0], [-.285, 0, 0]])
FPS = 30
LIE = [.145, .09, .075, .09, .035, .09, .075, .09, .035, .14, .15, .17, .10, .15, .09, .06, .045, .09, .06, .045]  # how high each joint sits when that part lies on the grass


def load(c):
    f = f'{A.cache}/{c}.bvh'
    if not os.path.exists(f): subprocess.run(['curl', '-sf', '-o', f, URL % (int(c.split('_')[0]), c)], check=True)
    h, m = open(f).read().split('MOTION'); nm, par, off, ch, st, end = [], [], [], [], [], False
    for l in h.split('\n'):
        w = l.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): nm.append(w[1]); par.append(st[-1] if st else -1); st.append(len(nm) - 1); end = False
        elif w[0] == 'End': st.append(st[-1]); end = True
        elif w[0] == 'OFFSET' and not end: off.append([float(v) for v in w[1:]])
        elif w[0] == 'CHANNELS': ch.append(w[2:])
        elif w[0] == '}': st.pop(); end = False
    L = [l for l in m.split('\n') if l.strip()]; dt = float(L[1].split()[-1])
    D = np.array([[float(v) for v in l.split()] for l in L[2:]])[1:]
    step = 1 / FPS / dt; idx = np.arange(0, len(D) - 1e-6, step); D = D[np.round(idx).astype(int).clip(0, len(D) - 1)]
    k, W, root = 0, [], None
    for j, c_ in enumerate(ch):
        rot = [(x[0], D[:, k + i]) for i, x in enumerate(c_) if 'rot' in x]
        if j == 0: root = D[:, k:k + 3]
        R = Rr.from_euler(''.join(a for a, _ in rot), np.stack([v for _, v in rot], 1), degrees=True); k += len(c_)
        W.append(R if par[j] < 0 else W[par[j]] * R)
    leg = np.linalg.norm(off[nm.index('LeftLeg')]) + np.linalg.norm(off[nm.index('LeftFoot')])
    return [W[nm.index(b[1])] for b in BONES], root * .95 / leg


def fk(W, root):
    P = [root]
    for j in range(1, len(BONES)): P.append(P[BONES[j][2]] + W[BONES[j][2]].apply(OFF[j]))
    return np.array(P)  # joints, frames, 3


mir = lambda R: Rr.from_quat(R.as_quat() * [1, -1, -1, 1])
SW = [0, 5, 6, 7, 8, 1, 2, 3, 4, 9, 10, 11, 12, 13, 17, 18, 19, 14, 15, 16]
clips, Q, HY, CT, FT, VL = [], [], [], [], [], []


def add(name, tag, W, root):
    n = len(root); P = fk(W, root)
    low = np.minimum.reduce([P[3][:, 1] - .09, P[7][:, 1] - .09, P[4][:, 1] - .035, P[8][:, 1] - .035])
    root = root.copy(); root[:, 1] -= np.percentile(low, 12 if tag != 'down' else 50) if tag != 'down' else np.percentile(low, 90); P = fk(W, root)
    if tag == 'down':  # whatever is lowest rests on the grass, all the way through
        low = np.minimum.reduce([P[j][:, 1] - r for j, r in enumerate(LIE)]); root[:, 1] -= gf(low, 1.5, mode='nearest'); P = fk(W, root)
    if tag == 'back':  # a jog leaves the ground, a backpedal hugs it
        low = np.minimum.reduce([P[3][:, 1] - .09, P[7][:, 1] - .09, P[4][:, 1] - .035, P[8][:, 1] - .035]); root[:, 1] -= gf(np.maximum(0, low - .01), 1.2) * .9 + .02; P = fk(W, root)
    # which way he faces: across the hips and shoulders, smoothed
    ax = (P[1] - P[5]) + (P[14] - P[17]); yaw = np.unwrap(np.arctan2(-ax[:, 2], ax[:, 0])); yaw = gf(yaw, 4, mode='nearest')
    pos = gf(root[:, [0, 2]], 2.5, axis=0, mode='nearest'); vel = np.gradient(pos, axis=0) * FPS
    fwd = lambda y: np.stack([np.sin(y), np.cos(y)], -1)
    loc = lambda v, y: np.stack([v[..., 0] * np.cos(y) - v[..., 1] * np.sin(y), v[..., 0] * np.sin(y) + v[..., 1] * np.cos(y)], -1)
    R0 = Rr.from_rotvec(np.c_[yaw * 0, yaw, yaw * 0]); Wl = [R0.inv() * w for w in W]
    # feet relative to the hips, and planted or not
    fs = []; ct = []
    for a, t in ((3, 4), (7, 8)):
        m_ = (P[a] + P[t]) / 2; v = np.gradient(m_, axis=0) * FPS; rel = m_ - np.c_[pos[:, 0], np.zeros(n), pos[:, 1]]
        l2 = loc(rel[:, [0, 2]], yaw); v2 = loc(v[:, [0, 2]] - vel, yaw)
        fs += [np.c_[l2[:, 0], m_[:, 1], l2[:, 1]], np.c_[v2[:, 0], v[:, 1], v2[:, 1]] * .1]
        sp = np.linalg.norm(gf(v, .7, axis=0), axis=1); ct.append((np.minimum(P[a][:, 1] - .09, P[t][:, 1] - .035) < .075) & (sp < np.maximum(1.0, .38 * np.linalg.norm(vel, axis=1))))
    vl = loc(vel, yaw); tr = []
    for d in (.2, .4, .7):
        i = np.arange(n) + d * FPS; j = np.minimum(i, n - 1); a = pos[np.floor(j).astype(int)] + (i - j)[:, None] / FPS * vel[-3 if n > 3 else -1]
        tr.append(loc(a - pos, yaw)); yj = yaw[np.floor(j).astype(int)] - yaw; tr.append(fwd(yj) * .45)
    F = np.concatenate([np.concatenate(fs, 1), vl * .16] + [tr[0], tr[2] * .75, tr[4] * .45, tr[1], tr[3], tr[5]], 1)
    lq = []
    for j, b in enumerate(BONES):
        q = (Wl[j] if b[2] < 0 else W[b[2]].inv() * W[j]).as_quat(); 
        for i in range(1, n):
            if (q[i] * q[i - 1]).sum() < 0: q[i] *= -1
        lq.append(q)
    s = sum(len(h) for h in HY); clips.append([name, tag, s, n, T0]); Q.append(np.stack(lq, 1)); HY.append(root[:, 1]); CT.append(ct[0] + 2 * ct[1] + 4 * (P[13][:, 1] - P[0][:, 1] < .47) + 8 * (np.maximum(P[16][:, 1], P[19][:, 1]) > P[12][:, 1] - .02)); FT.append(F); VL.append(np.c_[vl, np.gradient(yaw) * FPS])


for tag, L in CLIPS.items():
    for c in L.split():
        c, *cut = c.split(':'); W, root = load(c)
        T0 = float(cut[0]) if cut else 0  # where the cut starts, seconds into the recording
        if cut: a, b = [int(float(v) * FPS) for v in cut]; W = [w[a:b] for w in W]; root = root[a:b]
        if tag == 'back': W = [w[::-1] for w in W]; root = root[::-1]
        if len(root) < 12: continue
        add(c, tag, W, root)
        if tag not in ('throw', 'down'):
            Wm = [mir(W[SW[j]]) for j in range(len(BONES))]; add(c + 'm', tag, Wm, root * [-1, 1, 1])
Q, HY, CT, FT, VL = np.concatenate(Q), np.concatenate(HY), np.concatenate(CT), np.concatenate(FT), np.concatenate(VL)
b64 = lambda a: base64.b64encode(a.tobytes()).decode()


# ---- one clean stride (left step + right step) for running at speed, cut from a recording at its full 120 frames a second. The two halves are
# averaged with their mirror image, so it loops without a seam or a limp. Phase 0 is the left foot landing.
NP = 48


def cycle(c, lo, hi, v0, v1, leg, armg):
    global FPS
    keep, FPS = FPS, 120; W, root = load(c); FPS = keep; n = len(root); P = fk(W, root); vel = np.gradient(gf(root[:, [0, 2]], 12, axis=0), axis=0) * 120; sp = np.linalg.norm(vel, axis=1)
    A6 = np.stack([(W[b[2]].inv() * W[j]).as_rotvec() for j, b in enumerate(BONES) if b[2] >= 0 and b[0] not in ('LHand', 'RHand', 'Neck', 'Head')], 1); A6 = A6.reshape(n, -1); best = (9e9, 0, 0)
    for per in range(int(lo * 120), int(hi * 120)):
        for i in range(6, n - per - 6, 2):
            if not v0 <= sp[i:i + per].mean() <= v1: continue
            e = np.linalg.norm(A6[i] - A6[i + per]) + .5 * np.linalg.norm(A6[i - 5:i + 6:5] - A6[i + per - 5:i + per + 6:5]) + .15 * abs(sp[i] - sp[i + per])
            if e < best[0]: best = (e, i, per)
    e, i0, per = best; d = root[i0 + per, [0, 2]] - root[i0, [0, 2]]; R0 = Rr.from_rotvec([0, np.arctan2(d[0], d[1]), 0]); t = i0 + np.arange(NP + 1) / NP * per; ti = np.floor(t).astype(int).clip(0, n - 2); u = (t - ti)[:, None]
    low = np.minimum.reduce([P[3][:, 1] - .09, P[7][:, 1] - .09, P[4][:, 1] - .035, P[8][:, 1] - .035]); g0 = np.percentile(low[i0:i0 + per], 6)
    q = []
    for j in range(len(BONES)):
        a = (R0.inv() * W[j]).as_quat(); 
        for k in range(1, n):
            if (a[k] * a[k - 1]).sum() < 0: a[k] *= -1
        x = a[ti] * (1 - u) + a[ti + 1] * u; end = x[-1] if (x[-1] * x[0]).sum() > 0 else -x[-1]; f = np.linspace(-.5, .5, NP + 1)[:, None]; x = x + (x[0] - end) * f; q.append(x[:NP] / np.linalg.norm(x[:NP], axis=1, keepdims=True))
    hy = (root[ti, 1] * (1 - u[:, 0]) + root[ti + 1, 1] * u[:, 0] - g0)[:NP]; Wc = [Rr.from_quat(x) for x in q]; half = np.roll(np.arange(NP), -NP // 2); S = []
    for j in range(len(BONES)):
        a = Wc[j].as_quat(); b = mir(Wc[SW[j]]).as_quat()[half]; b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b); m = a + b; S.append(Rr.from_quat(m / np.linalg.norm(m, axis=1, keepdims=True)))
    hy = (hy + hy[half]) / 2
    # averaging softens the reach of the swinging leg and the arms: give it back (the planted leg is left alone)
    F = fk(S, np.c_[hy * 0, hy, hy * 0]); L = [S[j] if b[2] < 0 else S[b[2]].inv() * S[j] for j, b in enumerate(BONES)]
    def grow(j, g):
        q = L[j].as_quat(); q = np.where((q * q[:1]).sum(1, keepdims=True) < 0, -q, q); m = q.mean(0); M = Rr.from_quat(m / np.linalg.norm(m)); L[j] = M * Rr.from_rotvec((M.inv() * L[j]).as_rotvec() * np.reshape(g, (-1, 1)))
    for u_, a, tb in ((1, 3, 4), (5, 7, 8)):
        h = np.minimum(F[a][:, 1] - .09, F[tb][:, 1] - .035); sw = gf(np.clip((h - h.min() - .05) / .14, 0, 1), 1.6, mode='wrap'); grow(u_, 1 + leg * sw); grow(u_ + 1, 1 + leg * .55 * sw)
    for u_ in (14, 17): grow(u_, np.full(NP, armg)); grow(u_ + 1, np.full(NP, 1.15))
    S = []
    for j, b in enumerate(BONES): S.append(L[j] if b[2] < 0 else S[b[2]] * L[j])
    F = fk(S, np.c_[hy * 0, hy, hy * 0]); tm = per / 120; v = np.linalg.norm(d) / tm
    # planted: the foot is low and travels back under him about as fast as he moves forward
    ct = []
    for a, b in ((3, 4), (7, 8)):
        f = (F[a] + F[b]) / 2; vz = (np.roll(f[:, 2], -1) - np.roll(f[:, 2], 1)) / (2 * tm / NP); h = np.minimum(F[a][:, 1] - .09, F[b][:, 1] - .035); ct.append((h < h.min() + .06) & (vz < -.45 * v))
    s0 = [k for k in range(NP) if ct[0][k] and not ct[0][k - 1]]; s0 = s0[0] if s0 else 0; r = lambda x: np.roll(x, -s0, axis=0)
    print('cycle', c, 'fit %.2f' % e, 'speed %.1f' % v, 'steps/s %.1f' % (2 / tm), 'step %.2f yd' % (v * tm / 2), 'planted %.0f%%' % (100 * ct[0].mean()))
    lq = np.stack([(S[j] if b[2] < 0 else S[b[2]].inv() * S[j]).as_quat() for j, b in enumerate(BONES)], 1)
    for k in range(1, NP): lq[k] = np.where((lq[k] * lq[k - 1]).sum(1, keepdims=True) < 0, -lq[k], lq[k])
    return e, {'q': b64(np.round(r(lq) * 32767).astype('<i2')), 'hy': r(hy).round(4).tolist(), 'ct': [int(x) for x in r(ct[0] + 2 * ct[1])], 'v': round(float(v), 3), 'T': round(tm, 4), 'n': NP, 'src': c}


pick = lambda L, *a: min((cycle(c, *a) for c in L.split()), key=lambda x: x[0])[1]
SPRINT = pick('143_42 143_01 141_03 141_01 141_02 143_02', .34, .52, 4.6, 9, .55, 1.75); JOG = pick('127_03 127_06 35_17 35_20 35_22 09_04 16_35 16_55', .58, .80, 3, 5, .25, 1.3)
json.dump([{'fps': FPS, 'bones': [[b[0], b[2]] + [round(float(v), 4) for v in OFF[j]] for j, b in enumerate(BONES)], 'clips': clips, 'n': len(HY), 'nf': FT.shape[1],
 'q': b64(np.round(Q * 32767).astype('<i2')), 'hy': b64((HY * 8192).round().astype('<i2')), 'ct': b64(CT.astype('u1')),
 'f': b64((FT * 4096).round().clip(-32767, 32767).astype('<i2')), 'cyc': [JOG, SPRINT], 'v': b64((VL * 1024).round().clip(-32767, 32767).astype('<i2'))}], open(A.out, 'w'), separators=(',', ':'))
print(len(clips), 'clips', len(HY), 'frames', FT.shape[1], 'features', os.path.getsize(A.out) // 1024, 'KB')
v = np.hypot(VL[:, 0], VL[:, 1]); print('speed hist yd/s', np.histogram(v, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])[0], 'back', np.histogram(-VL[:, 1], [1, 2, 3, 4, 5])[0], 'side', np.histogram(abs(VL[:, 0]), [1, 2, 3, 4])[0], 'contact', (CT % 4 > 0).mean())
