#!/usr/bin/env python3
"""Stick-figure strips of the tackles on the 3D page, side on and end on, about 10 s for all of them:
   python3 tools/tackle_strip_3d.py hitch,tight,deep [--a -.3 --b 2.7 --step .12] [--out /tmp/tk.png]. Red: the runner, blue: the tackler (left limbs lighter)."""
import argparse, json, os, re, subprocess, cv2, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); ap = argparse.ArgumentParser(); ap.add_argument('plays'); ap.add_argument('--a', type=float, default=-.3); ap.add_argument('--b', type=float, default=3.0); ap.add_argument('--step', type=float, default=.12); ap.add_argument('--out', default='/tmp/tk.png'); ap.add_argument('--sc', type=float, default=78); ap.add_argument('--per', type=int, default=14); A = ap.parse_args()
js = f"(window.__only={json.dumps(A.plays.split(','))},{open(H + '/tackle_strip_3d.js').read().strip()})"
r = subprocess.run(['python3', H + '/shot_3d.py', '--at', '0.1', '--q', 'low', '--js', js], capture_output=True, text=True).stdout
l = [x for x in r.split('\n') if x.startswith('{')]
if not l: raise SystemExit(r[-1500:])
d = json.loads(l[0]); E = [(0,1),(1,2),(2,3),(3,4),(0,5),(5,6),(6,7),(7,8),(0,9),(9,10),(10,11),(11,12),(12,13),(11,14),(14,15),(15,16),(11,17),(17,18),(18,19)]
rows = []; w, h = 150, 178
for k, v in d.items():
    D = np.array(v['D']); D = D / np.hypot(*D); T = np.arange(A.a, A.b, A.step); R = v['rec']; ts = np.array([e[0] for e in R])
    for s in range(0, len(T), A.per):
        im = np.full((h * 2, w * A.per, 3), 255, np.uint8)
        for n, t in enumerate(T[s:s + A.per]):
            e = R[int(np.argmin(abs(ts - t)))]; P = [np.array(q).reshape(-1, 3) for q in e[1:]]; c = (P[0][0] + P[1][0]) / 2
            for vw, d2 in enumerate((D, np.array([D[1], -D[0]]))):
                o = lambda p: (int((n * w + w / 2 + ((p[0] - c[0]) * d2[0] + (p[2] - c[2]) * d2[1]) * A.sc) * 8), int((h * (vw + 1) - 12 - p[1] * A.sc) * 8)); g = h * (vw + 1) - 12
                cv2.line(im, (n * w, g), (n * w + w, g), (150, 200, 150), 1)
                for q, (hi, lo) in ((P[1], ((230, 150, 60), (150, 60, 0))), (P[0], ((90, 110, 250), (20, 20, 170)))):
                    for a, b in E: cv2.line(im, o(q[a]), o(q[b]), hi if b in (1, 2, 3, 4, 14, 15, 16) else lo, 3, cv2.LINE_AA, 3)
                    cv2.circle(im, o(q[13]), int(.13 * A.sc * 8), lo, 2, cv2.LINE_AA, 3)
            cv2.putText(im, f'{t:+.2f}', (n * w + 4, 12), 0, .42, (0, 0, 0), 1, cv2.LINE_AA)
        cv2.putText(im, k, (60, 12), 0, .45, (0, 0, 200), 1, cv2.LINE_AA); rows.append(im)
cv2.imwrite(A.out, np.vstack([cv2.copyMakeBorder(i, 0, 8, 0, 0, cv2.BORDER_CONSTANT, value=(225, 225, 225)) for i in rows])); print(A.out, 'contact', {k: round(v['C'], 2) for k, v in d.items()}, 'yd from the sim spot', {k: v['dn'] and round((v['spot'][1] - v['dn'][2]) / 1.4, 1) for k, v in d.items()})
print([x for x in r.split('\n') if 'errors' in x][-1:])
