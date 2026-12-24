"""QB instinct (12/24, Nick): every QB's real urge to run, per season, into data.json "qbrun" ([row, scrambles per 1000 dropbacks,
designed runs per 1000 dropbacks, short-yardage and kneels left out]). The sim (sim.js, QBI) uses it as an instinct:
how early he thinks about running and how big a lane he needs. It is never a scramble chance.
Small seasons lean on his other seasons (nearest first), then on what QBs with his mobility rating do. 1999 and 2003-05 have no scramble marks in
nflverse, so those seasons use his nearest ones. Re-run after any data.json rebuild.
First: curl pbp_<y>.parquet (1999-2026) and players.csv into /tmp/nv from github.com/nflverse/nflverse-data/releases (pbp, players)."""
import json, os, re, sys
import numpy as np, pandas as pd
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); NV = '/tmp/nv'
pl = pd.read_csv(f'{NV}/players.csv', low_memory=False)
norm = lambda s: re.sub(r'(jr|sr|iii|ii|iv)$', '', re.sub(r'[^a-z]', '', str(s).lower()))
full = {g: str(n) for g, n in zip(pl.gsis_id, pl.display_name)}
NO_SCR = {1999, 2003, 2004, 2005}; rows = []
for y in range(1999, 2027):
    p = pd.read_parquet(f'{NV}/pbp{y}.parquet', columns=['season_type', 'posteam', 'qb_dropback', 'qb_scramble', 'rush_attempt', 'qb_kneel', 'passer_player_id', 'rusher_player_id', 'ydstogo', 'yardline_100', 'two_point_attempt', 'passer_id', 'rusher_id', 'yards_gained'])
    p = p[(p.season_type == 'REG') & (p.two_point_attempt != 1)]
    db = p[p.qb_dropback == 1]; who = db.passer_player_id.fillna(db.rusher_player_id)
    g = pd.DataFrame({'n': who.groupby(who).size(), 's': db.qb_scramble.groupby(who).sum()})
    r = p[(p.rush_attempt == 1) & (p.qb_scramble != 1) & (p.qb_dropback != 1) & (p.qb_kneel != 1) & (p.ydstogo > 2) & (p.yardline_100 > 2)]
    # a designed run counts when he is a QB with real dropbacks that year; fumbled snaps marked as his run are few
    g['k'] = r.groupby('rusher_player_id').size().reindex(g.index).fillna(0); g['y'] = y; g['id'] = g.index
    tm = who.groupby(who).apply(lambda s: db.loc[s.index].posteam.mode().iloc[0]); g['tm'] = tm.reindex(g.index)
    rows.append(g[g.n >= 1])
D = pd.concat(rows).reset_index(drop=True); D['nm'] = [norm(full.get(i, '')) for i in D.id]; D['last'] = [norm(str(full.get(i, '')).split(' ', 1)[-1]) for i in D.id]
dp = os.path.join(root, 'data.json'); d = json.load(open(dp)); mobI = 5 + d['attrs']['QB'].index('mob')
Q = [(i, p) for i, p in enumerate(d['players']) if p[1] == 'QB']
by = {}
for r in D.itertuples(): by.setdefault((r.nm, r.y), []).append(r)
find = {}; miss = []
for i, p in Q:
    c = by.get((norm(p[0]), p[2])) or [r for r in D[(D.y == p[2]) & (D['last'] == norm(p[0].split(' ', 1)[-1]))].itertuples()]
    if len(c) > 1: c = sorted(c, key=lambda r: -r.n)
    if c: find[i] = c[0]
    else: miss.append(p[:4])
car = {i: g for i, g in D.groupby('id')}
# what QBs with that mobility do: a straight line through the seasons that have a real sample (the fallback)
F = [(p[mobI], find[i].s / find[i].n, find[i].k / find[i].n) for i, p in Q if i in find and find[i].n >= 200 and p[2] not in NO_SCR]
m, s, k = map(np.array, zip(*F)); b = [np.polyfit(m, v, 2) for v in (s, k)]; lo, hi = np.percentile(m, 1), np.percentile(m, 99)
pr = lambda x, c: float(max(0.002, np.polyval(c, min(max(x, lo), hi))))
out = []
for i, p in Q:
    P = [pr(p[mobI], c) for c in b]; v = []
    for j, col in enumerate(('s', 'k')):
        w = 60.0; t = P[j] * 60
        if i in find:
            for r in car[find[i].id].itertuples():
                if r.y in NO_SCR: continue
                g = abs(r.y - p[2]); u = 1.0 if g == 0 else 0.3 / g
                w += r.n * u; t += getattr(r, col) * u
        v.append(round(1000 * t / w))
    out.append([i] + v)
d['qbrun'] = out
if '--dry' not in sys.argv: json.dump(d, open(dp, 'w'), separators=(',', ':'))
print('QB rows', len(Q), 'matched', len(find), 'fallback only', len(miss), miss[:12])
print('corr mob vs scramble / designed', np.corrcoef(m, s)[0, 1].round(2), np.corrcoef(m, k)[0, 1].round(2))
O = {o[0]: o for o in out}; A = np.array([o[1:] for o in out]); print('p10/50/90/max', np.percentile(A, [10, 50, 90, 100], axis=0).round().T.tolist())
for n, y in [('Lamar Jackson', 2019), ('Lamar Jackson', 2023), ('Josh Allen', 2022), ('Jalen Hurts', 2022), ('Justin Fields', 2022), ('Patrick Mahomes', 2022), ('Mike Vick', 2004), ('Mike Vick', 2006), ('Cam Newton', 2015), ('Jared Goff', 2023), ('Tom Brady', 2012), ('Peyton Manning', 2004)]:
    for i, p in Q:
        if p[0] == n and p[2] == y: f = find.get(i); print(n, y, 'mob', p[mobI], O[i][1:], 'raw', f and (int(f.s), int(f.k), int(f.n)))
