"""12/28 (h47): five more numbers per row, what the coaches call for him: [.., called runs per 1000 dropbacks (a direction is marked, no fumbled
snaps or kneels), sneaks per 1000 chances (3rd / 4th and 1, or the ball on the 1), rollouts per 1000 dropbacks, % of his called runs up the
middle (Draw), % off guard and tackle (Power)]; the rest go around the end (Sweep). Sneaks are charted by FTN from 2022; before that a QB run up the
middle or at guard with 1 to go stands in (against the charted ones: 96% are sneaks, 89% of them found). Rollouts are FTN play action + out of
the pocket (2022 on), each year scaled to the five-year average because the charting grew from 4.8 to 8.3%; older QBs get the average moved a
little by how often they scramble (r 0.33). Needs ftn_charting_<y>.parquet as /tmp/nv/ftn<y>.parquet too.
QB instinct (12/24, Nick): every QB's real urge to run, per season, into data.json "qbrun" ([row, scrambles per 1000 dropbacks,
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
NO_SCR = {1999, 2003, 2004, 2005}; rows = []; qpos = set(pl.gsis_id[pl.position == 'QB'])
for y in range(1999, 2027):
    p = pd.read_parquet(f'{NV}/pbp{y}.parquet', columns=['season_type', 'posteam', 'qb_dropback', 'qb_scramble', 'rush_attempt', 'qb_kneel', 'passer_player_id', 'rusher_player_id', 'ydstogo', 'yardline_100', 'two_point_attempt', 'passer_id', 'rusher_id', 'yards_gained', 'down', 'game_id', 'play_id', 'run_location', 'run_gap', 'desc'])
    p = p[(p.season_type == 'REG') & (p.two_point_attempt != 1)]
    db = p[p.qb_dropback == 1]; who = db.passer_player_id.fillna(db.rusher_player_id)
    g = pd.DataFrame({'n': who.groupby(who).size(), 's': db.qb_scramble.groupby(who).sum()})
    r = p[(p.rush_attempt == 1) & (p.qb_scramble != 1) & (p.qb_dropback != 1) & (p.qb_kneel != 1) & (p.ydstogo > 2) & (p.yardline_100 > 2)]
    # a designed run counts when he is a QB with real dropbacks that year; fumbled snaps marked as his run are few
    g['k'] = r.groupby('rusher_player_id').size().reindex(g.index).fillna(0); g['y'] = y; g['id'] = g.index
    tm = who.groupby(who).apply(lambda s: db.loc[s.index].posteam.mode().iloc[0]); g['tm'] = tm.reindex(g.index)
    # ---- h47: what gets called for him ----
    q = p[(p.rush_attempt == 1) & (p.qb_scramble != 1) & (p.qb_dropback != 1) & (p.qb_kneel != 1) & p.rusher_player_id.isin(qpos) & ~p.desc.fillna('').str.contains('Aborted|took a knee')]
    c = q[(q.ydstogo > 2) & (q.yardline_100 > 2) & (q.run_location.eq('middle') | q.run_gap.notna())]
    g['c'] = c.groupby('rusher_player_id').size(); g['mid'] = c[c.run_location == 'middle'].groupby('rusher_player_id').size(); g['gtk'] = c[c.run_gap.isin(['guard', 'tackle'])].groupby('rusher_player_id').size()
    spot = lambda x: ((x.ydstogo <= 1) & x.down.isin([3, 4])) | (x.yardline_100 <= 1)
    ch = p[spot(p) & ((p.rush_attempt == 1) | (p.qb_dropback == 1)) & (p.qb_kneel != 1)]
    lead = pd.DataFrame({'gm': db.game_id, 'tm': db.posteam, 'w': who}).groupby(['gm', 'tm', 'w']).size().reset_index(name='n').sort_values('n').drop_duplicates(['gm', 'tm'], keep='last').set_index(['gm', 'tm']).w
    g['sp'] = pd.Series(lead.reindex(pd.MultiIndex.from_frame(ch[['game_id', 'posteam']])).values).value_counts()
    sn = q[spot(q) & (q.run_location.eq('middle') | q.run_gap.eq('guard'))]; g['bo'] = 0.0; g['bn'] = 0.0
    if y >= 2022:
        f = pd.read_parquet(f'{NV}/ftn{y}.parquet')[['nflverse_game_id', 'nflverse_play_id', 'is_qb_sneak', 'is_play_action', 'is_qb_out_of_pocket']]; f.columns = ['game_id', 'play_id', 'snk', 'pa', 'oop']; f['play_id'] = f.play_id.astype(float)
        j = lambda x: x.assign(play_id=x.play_id.astype(float)).merge(f, on=['game_id', 'play_id'], how='inner')
        qs = j(q); sn = qs[spot(qs) & qs.snk.astype(bool)]; b = j(db.assign(w=who)); b['r'] = (b.pa.astype(bool) & b.oop.astype(bool)).astype(float)
        g['bn'] = b.groupby('w').size(); g['bo'] = b.groupby('w').r.sum() / b.r.mean()
    g['sn'] = sn.groupby('rusher_player_id').size(); g = g.fillna({k: 0 for k in ('c', 'mid', 'gtk', 'sp', 'sn', 'bo', 'bn')}); g['lsn'] = g.sn.sum() / g.sp.sum()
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
# averages the small samples lean on
big = D[D.n >= 200]; _c = np.polyfit(*map(np.array, zip(*[(p[mobI], find[i].c / find[i].n) for i, p in Q if i in find and find[i].n >= 200])), 2); CP = lambda x: float(max(0.0005, np.polyval(_c, min(max(x, lo), hi))))
LSN = D.groupby('y').lsn.first().to_dict(); BOAVG = 0.069; MID = D.mid.sum() / D.c.sum(); GT = D['gtk'].sum() / D.c.sum()
_z = D[D.bn >= 250]; _b = np.polyfit(_z.s / _z.n * 1000, _z.bo / _z.bn, 1); BP = lambda sc: float(np.clip(np.polyval(_b, sc), 0.7, 1.4)); print('rollout line', _b.round(4), 'league split', round(MID, 2), round(GT, 2))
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
    # what gets called for him: his season first, then his nearest ones, then the average
    H = [(r, 1.0 if r.y == p[2] else 0.3 / abs(r.y - p[2])) for r in car[find[i].id].itertuples()] if i in find else []
    def mix(num, den, prior, w0): return (sum(getattr(r, num) * u for r, u in H) + prior * w0) / (sum(getattr(r, den) * u for r, u in H) + w0)
    cc = mix('c', 'n', CP(p[mobI]), 60.0); run = sum(r.c * u for r, u in H)
    v += [round(1000 * cc), round(1000 * mix('sn', 'sp', LSN[p[2]], 10.0)), round(1000 * BOAVG * mix('bo', 'bn', BP(v[0]), 150.0)), round(100 * mix('mid', 'c', MID, 15.0)), round(100 * mix('gtk', 'c', GT, 15.0))]
    out.append([i] + v)
d['qbrun'] = out
if '--dry' not in sys.argv: open(dp, 'w').write(json.dumps(d, separators=(',', ':')))
print('QB rows', len(Q), 'matched', len(find), 'fallback only', len(miss), miss[:12])
print('corr mob vs scramble / designed', np.corrcoef(m, s)[0, 1].round(2), np.corrcoef(m, k)[0, 1].round(2))
O = {o[0]: o for o in out}; A = np.array([o[1:] for o in out]); print('columns: scr, designed (instinct), called, sneak, rollout, %middle, %guard-tackle'); print('p10/50/90/max', np.percentile(A, [10, 50, 90, 100], axis=0).round().T.tolist())
for n, y in [('Lamar Jackson', 2019), ('Lamar Jackson', 2023), ('Josh Allen', 2022), ('Jalen Hurts', 2022), ('Justin Fields', 2022), ('Patrick Mahomes', 2022), ('Mike Vick', 2004), ('Mike Vick', 2006), ('Cam Newton', 2015), ('Jared Goff', 2023), ('Tom Brady', 2012), ('Peyton Manning', 2004)]:
    for i, p in Q:
        if p[0] == n and p[2] == y: f = find.get(i); print(n, y, 'mob', p[mobI], O[i][1:], 'raw', f and (int(f.s), int(f.k), int(f.n)))
