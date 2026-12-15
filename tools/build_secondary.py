"""Real starting cover men per franchise-season for size matchups (Update 1): 2 CB, 2 S, 2 LB with height and weight.

python3 tools/build_secondary.py [RAW_DIR]
RAW_DIR holds nflverse roster_YYYY.csv (1999+) and depth_YYYY.csv (2001+), same files as tools/build_lines.py,
plus def.csv (player_stats/player_stats_def.csv) and st2025.csv (stats_player/stats_player_reg_2025.csv) for ball skills.
Starters = most regular-season weeks listed first at that spot (2025+ charts: dated snapshots, pos_rank 1).
1999-2000 have no depth charts: next year's starters still on the roster, then the most experienced at the position.
Linebackers skip anyone already in that team-season's front four (3-4 rush OLBs). Writes `db` rows into lines.json.
"""
import sys, json, os
import numpy as np, pandas as pd

RAW = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/nfl'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LP = os.path.join(ROOT, 'lines.json')
L = json.load(open(LP)); D = json.load(open(os.path.join(ROOT, 'data.json')))
YEARS = sorted({int(s) for t in D['teams'].values() for s in t['seasons']})


def fkey(code, s):
    code = {'LAR': 'LA', 'SL': 'STL'}.get(code, code)
    if code in ('STL', 'LA'): return 'STL' if s <= 2015 else 'LAR'
    if code in ('SD', 'LAC'): return 'SD' if s <= 2016 else 'LAC'
    if code in ('OAK', 'LV'): return 'OAK' if s <= 2019 else 'LV'
    return code


def h2i(h):
    if pd.isna(h): return 0
    h = str(h)
    if '-' in h:
        a, b = h.split('-'); return int(a) * 12 + int(b)
    try: return int(float(h))
    except ValueError: return 0


def num(x, d=0):
    try:
        v = float(x); return d if np.isnan(v) else v
    except (TypeError, ValueError): return d


SPOT = {'LCB': 'CB', 'RCB': 'CB', 'CB': 'CB', 'RCB2': 'CB', 'LCB2': 'CB', 'DB': 'CB', 'NB': 'NB', 'NCB': 'NB',
        'FS': 'S', 'SS': 'S', 'S': 'S', 'SAF': 'S',
        'MLB': 'LB', 'ILB': 'LB', 'LILB': 'LB', 'RILB': 'LB', 'WLB': 'LB', 'SLB': 'LB', 'OLB': 'LB', 'LOLB': 'LB', 'ROLB': 'LB',
        'MIKE': 'LB', 'WILL': 'LB', 'SAM': 'LB', 'LB': 'LB', 'LLB': 'LB', 'RLB': 'LB'}
RPOS = {'CB': ('CB', 'DB'), 'S': ('S', 'SS', 'FS', 'SAF', 'DB'), 'LB': ('LB', 'ILB', 'OLB', 'MLB')}
DEFAULT = {'CB': (71, 195), 'S': (72, 208), 'LB': (74, 240)}

ros = {}
for y in YEARS:
    f = os.path.join(RAW, f'roster_{y}.csv')
    if not os.path.exists(f): continue
    r = pd.read_csv(f, low_memory=False)
    for x in r.itertuples():
        if pd.isna(x.gsis_id): continue
        ros[(y, x.gsis_id)] = dict(name=x.full_name, pos=str(x.position), dcp=str(getattr(x, 'depth_chart_position', '')),
                                  fk=fkey(x.team, y), num=int(num(x.jersey_number)), ht=h2i(x.height), wt=int(num(x.weight)), exp=int(num(x.years_exp)))

cnt = {}  # (fk, y) -> {gsis: {grp: weeks}}
for y in YEARS:
    f = os.path.join(RAW, f'depth_{y}.csv')
    if not os.path.exists(f): continue
    d = pd.read_csv(f, low_memory=False)
    if 'club_code' in d.columns:
        d = d[(d.game_type == 'REG') & (d.depth_team.astype(str).str.strip() == '1') & (d.formation == 'Defense')]
        rows = zip(d.club_code, d.gsis_id, d.depth_position.astype(str).str.strip())
    else:
        d = d[(d.pos_rank == 1) & d.pos_grp.str.contains(' D')]
        rows = zip(d.team, d.gsis_id, d.pos_abb.astype(str).str.strip())
    for club, gid, spot in rows:
        g = SPOT.get(spot)
        if not g or pd.isna(gid): continue
        if g == 'NB': g = 'CB'
        k = (fkey(club, y), y)
        cnt.setdefault(k, {}).setdefault(gid, {}).setdefault(g, 0); cnt[k][gid][g] += 1


def pick(fk, y, grp, n, skip):
    w = cnt.get((fk, y), {})
    c = sorted(((v.get(grp, 0), gid) for gid, v in w.items() if v.get(grp) and gid not in skip and (y, gid) in ros), reverse=True)
    out = [gid for _, gid in c[:n]]
    if len(out) < n:   # no chart: next year's starters still on this roster, then experience
        nxt = cnt.get((fk, y + 1), {})
        pool = [gid for (yy, gid), v in ros.items() if yy == y and v['fk'] == fk and (v['pos'] in RPOS[grp] or v['dcp'] in RPOS[grp]) and gid not in out and gid not in skip]
        exact = lambda g: ros[(y, g)]['pos'] in RPOS[grp][:-1] or ros[(y, g)]['dcp'] in RPOS[grp][:-1] if grp != 'LB' else True
        pool.sort(key=lambda g: (-(nxt.get(g, {}).get(grp, 0)), not exact(g), -ros[(y, g)]['exp']))
        out += pool[:n - len(out)]
    return out


# ball skills (Chat 8, Nick 12/14): real INTs + passes defended per season (REG), career to date for small samples.
# player_stats_def.csv covers 1999-2024 by week; stats_player_reg_2025.csv has 2025 by season. Seasons with no stats file
# (2026) carry only the career line.
ST = {}
_f = os.path.join(RAW, 'def.csv')
if os.path.exists(_f):
    w = pd.read_csv(_f, usecols=['season', 'season_type', 'player_id', 'def_interceptions', 'def_pass_defended'], low_memory=False)
    w = w[w.season_type == 'REG'].fillna(0)
    for (gid, y), x in w.groupby(['player_id', 'season']):
        ST[(int(y), gid)] = [int(x.def_interceptions.sum()), int(x.def_pass_defended.sum()), len(x)]
_f = os.path.join(RAW, 'st2025.csv')
if os.path.exists(_f):
    w = pd.read_csv(_f, low_memory=False).fillna(0)
    for x in w.itertuples():
        if x.games > 0: ST[(2025, x.player_id)] = [int(x.def_interceptions), int(x.def_pass_defended), int(x.games)]
def career(gid, y):
    c = [0, 0, 0]
    for yy in range(1999, y + 1):
        v = ST.get((yy, gid))
        if v: c = [c[0] + v[0], c[1] + v[1], c[2] + v[2]]
    return c

miss, n, nst = 0, 0, 0
for fk, t in D['teams'].items():
    for s in t['seasons']:
        y = int(s); row = L['t'].get(fk, {}).get(str(y))
        if row is None: continue
        front = {x[0] for x in row.get('dl', [])}
        skip = {gid for (yy, gid), v in ros.items() if yy == y and v['fk'] == fk and v['name'] in front}
        db = []
        for grp in ('CB', 'S', 'LB'):
            got = pick(fk, y, grp, 2, skip | {g for g in []})
            skip |= set(got)
            for gid in got:
                v = ros[(y, gid)]; h0, w0 = DEFAULT[grp]
                st = ST.get((y, gid)); nst += 1 if st else 0
                db.append([v['name'], grp, v['num'], v['ht'] or h0, v['wt'] or w0] + (st or [0, 0, 0]) + career(gid, y))
            if len(got) < 2: miss += 1
        row['db'] = db; n += 1
L['dbCols'] = ['name', 'pos', 'num', 'ht', 'wt', 'int', 'pd', 'g', 'cInt', 'cPd', 'cG']
L['note'] = L['note'].split(' + cover men')[0] + ' + cover men (2 CB, 2 S, 2 LB) from tools/build_secondary.py'
json.dump(L, open(LP, 'w'), separators=(',', ':'))
hs = {g: [r[3] for t in L['t'].values() for x in t.values() for r in x.get('db', []) if r[1] == g] for g in ('CB', 'S', 'LB')}
print('team-seasons', n, 'with season stats', nst, 'short groups', miss, 'avg ht', {g: round(float(np.mean(v)), 1) for g, v in hs.items()}, 'bytes', os.path.getsize(LP))
