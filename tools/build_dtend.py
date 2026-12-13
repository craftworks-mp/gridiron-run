#!/usr/bin/env python3
"""Defensive tendencies per team-season (player sim Chat 1b, 12/13) -> lines.json "dt" + "dtSit".

Real data where nflverse has it: pbp_participation number_of_pass_rushers (2016+) for the blitz rate (5+ rushers on a
dropback), defense_man_zone_type + defense_coverage_type (2018+) for the man share and the two-high share (Cover 2,
2-Man, Cover 4, Cover 6). Seasons before that get an estimate from a regression on what every season has (sack rate,
INT rate, 20+ yd completions allowed, completion rate allowed, air yards allowed), fitted on the seasons that have the
real numbers; those rows are flagged src 0. dtSit holds the league-wide situational shifts (real, 2018+).
Usage: python3 -I tools/build_dtend.py <dir with pbp_YYYY.parquet + part_YYYY.parquet> [lines.json]
"""
import sys, json, numpy as np, pyarrow.parquet as pq, pandas as pd
src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'lines.json'
cols = ['game_id', 'play_id', 'season', 'defteam', 'down', 'ydstogo', 'yardline_100', 'qb_dropback', 'sack', 'interception', 'pass_attempt', 'complete_pass', 'yards_gained', 'air_yards']
TWO = {'COVER_2', '2_MAN', 'COVER_4', 'COVER_6'}
feat, real, sit = [], [], []
for y in range(1999, 2026):
    p = pq.read_table(f'{src}/pbp_{y}.parquet', columns=cols).to_pandas()
    p = p[(p.qb_dropback == 1) & p.defteam.notna()]
    att = p[p.pass_attempt == 1]
    g = p.groupby('defteam'); ga = att.groupby('defteam')
    f = pd.DataFrame({'sack': g.sack.mean(), 'int': ga.interception.mean(), 'exp': ga.apply(lambda a: ((a.complete_pass == 1) & (a.yards_gained >= 20)).mean()),
                      'cmp': ga.complete_pass.mean(), 'air': ga.air_yards.mean()}); f['season'] = y; feat.append(f)
    if y >= 2016:
        q = pq.read_table(f'{src}/part_{y}.parquet', columns=['nflverse_game_id', 'play_id', 'number_of_pass_rushers', 'defense_man_zone_type', 'defense_coverage_type']).to_pandas()
        m = p.merge(q, left_on=['game_id', 'play_id'], right_on=['nflverse_game_id', 'play_id'])
        m['bucket'] = np.select([m.yardline_100 <= 20, (m.down == 3) & (m.ydstogo <= 3), (m.down == 3) & (m.ydstogo >= 7), m.down == 3], ['rz', '3s', '3l', '3m'], 'early')
        r = m[m.number_of_pass_rushers.notna() & (m.number_of_pass_rushers > 0)].copy(); r['blz'] = (r.number_of_pass_rushers >= 5).astype(float)
        c = m[m.defense_man_zone_type.isin(['MAN_COVERAGE', 'ZONE_COVERAGE'])].copy(); c['man'] = (c.defense_man_zone_type == 'MAN_COVERAGE').astype(float)
        c2 = m[m.defense_coverage_type.notna() & (m.defense_coverage_type != 'COMBO')].copy(); c2['two'] = c2.defense_coverage_type.isin(TWO).astype(float)
        rr = pd.DataFrame({'blz': r.groupby('defteam').blz.mean(), 'nB': r.groupby('defteam').size()})
        if len(c): rr['man'] = c.groupby('defteam').man.mean(); rr['two'] = c2.groupby('defteam').two.mean(); rr['nC'] = c.groupby('defteam').size()
        rr['season'] = y; real.append(rr)
        if len(c): sit.append(pd.DataFrame({'blz': r.groupby('bucket').blz.mean(), 'man': c.groupby('bucket').man.mean(), 'two': c2.groupby('bucket').two.mean(), 'n': c.groupby('bucket').size()}).assign(season=y))
    print(y, len(p), flush=True)
F = pd.concat(feat).reset_index(); Rl = pd.concat(real).reset_index()
X = F.merge(Rl, on=['defteam', 'season'], how='left')
Z = ['sack', 'int', 'exp', 'cmp', 'air']
for z in Z: X[z] = X[z].fillna(X[z].mean())  # air yards start in 2006: earlier seasons get the league mean there
def fit(k, minN):
    d = X[X[k].notna() & (X['nB' if k == 'blz' else 'nC'] >= minN)]
    A = np.c_[np.ones(len(d)), d[Z].values]; w, *_ = np.linalg.lstsq(A, d[k].values, rcond=None)
    pred = np.c_[np.ones(len(X)), X[Z].values] @ w; r2 = 1 - ((d[k].values - A @ w) ** 2).sum() / ((d[k].values - d[k].mean()) ** 2).sum()
    print(f'{k}: fit on {len(d)} team-seasons, R2 {r2:.2f}'); return pred
for k, n in (('blz', 150), ('man', 150), ('two', 150)): X[k + 'P'] = fit(k, n)
S = pd.concat(sit); Sg = S.groupby(level=0).apply(lambda d: pd.Series({k: np.average(d[k], weights=d.n) for k in ('blz', 'man', 'two')}))
base = Rl.blz.mean(), X.man.mean(), X.two.mean()
dtSit = {b: [round(float(Sg.loc[b, 'blz'] / Sg.loc['early', 'blz']), 3), round(float(Sg.loc[b, 'man'] - Sg.loc['early', 'man']), 3), round(float(Sg.loc[b, 'two'] - Sg.loc['early', 'two']), 3)] for b in Sg.index}
print('situations (blitz x, man +, two-high +) vs 1st/2nd down:', dtSit, 'early', Sg.loc['early'].round(3).to_dict())
L = json.load(open(out)); n = [0, 0]; miss = []
for _, r in X.iterrows():
    fk, s = r.defteam, str(int(r.season)); y = int(r.season)
    fk2 = {'LA': 'STL' if y < 2016 else 'LAR', 'LV': 'OAK' if y < 2020 else 'LV', 'LAC': 'SD' if y < 2017 else 'LAC'}.get(fk, fk)  # nflverse uses today's codes for every season
    if fk2 not in L['t'] or s not in L['t'][fk2]: miss.append(fk + s); continue
    has = lambda k: not pd.isna(r[k]) and r['nB' if k == 'blz' else 'nC'] >= 150
    v = [r[k] if has(k) else r[k + 'P'] for k in ('blz', 'man', 'two')]
    L['t'][fk2][s]['dt'] = [round(float(np.clip(v[0], 0.08, 0.6)), 3), round(float(np.clip(v[1], 0.1, 0.7)), 3), round(float(np.clip(v[2], 0.15, 0.8)), 3), int(has('blz')) + 2 * int(has('man'))]
    n[int(has('blz') or has('man'))] += 1
L['dtCols'] = ['blitz (5+ rushers share of dropbacks)', 'man share', 'two-high share', 'src bits: 1 real blitz (2016+), 2 real coverage (2018+), 0 = estimated']
L['dtSit'] = dtSit
json.dump(L, open(out, 'w'), separators=(',', ':'))
print('written', n, 'estimated / real; unmatched', miss[:12], len(miss))
