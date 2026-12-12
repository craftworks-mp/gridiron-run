"""Real offensive and defensive lines per franchise-season -> lines.json (realism pass, 12/11).

python3 tools/build_lines.py RAW_DIR
RAW_DIR holds nflverse files: roster_YYYY.csv (1999+), depth_YYYY.csv (depth charts 2001+),
pbp_YYYY.parquet (play-by-play 1999+). Downloads:
  B=https://github.com/nflverse/nflverse-data/releases/download
  $B/rosters/roster_$y.csv  $B/depth_charts/depth_charts_$y.csv  $B/pbp/play_by_play_$y.parquet

OL: the five starters (LT LG C RG RT) = most weeks listed first on the depth chart at that spot
(1999-2000 have no depth charts: next year's starters still on the roster, then the most experienced).
nflverse has no per-lineman grades, so each man's rating is the team-season pass/run block grade
(data.json) moved by his share of starts, experience, draft slot and size; the five average back to the team grade.
DL: the four front starters (DE/DT/NT; a 3-man front adds its top-rushing OLB) with pass-rush and run ratings
from their real sacks, QB hits and tackles for loss (play-by-play), centred on the team's pass-rush / run-D grades.
tn: team-season offensive tendencies from play-by-play (scheme weights for the play library).
"""
import sys, json, os, re
import numpy as np, pandas as pd

RAW = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/nfl'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(ROOT, 'data.json')))
TC = D['teamCols']; I = {c: TC.index(c) for c in TC}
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


OLS = ['LT', 'LG', 'C', 'RG', 'RT']
OLMAP = {'LT': 'LT', 'LG': 'LG', 'C': 'C', 'RG': 'RG', 'RT': 'RT', 'LOT': 'LT', 'ROT': 'RT', 'LOG': 'LG', 'ROG': 'RG'}
DLMAP = {'LDE': 'DE', 'RDE': 'DE', 'DE': 'DE', 'LE': 'DE', 'RE': 'DE', 'DT': 'DT', 'LDT': 'DT', 'RDT': 'DT', 'NT': 'NT', 'DL': 'DT'}
EDGE = {'OLB', 'LOLB', 'ROLB', 'SLB', 'WLB', 'WILL', 'SAM', 'RUSH', 'EDGE', 'JACK'}

# ---------- rosters ----------
ros = {}
for y in YEARS:
    f = os.path.join(RAW, f'roster_{y}.csv')
    if not os.path.exists(f): continue
    r = pd.read_csv(f, low_memory=False)
    r['fk'] = [fkey(t, y) for t in r.team]
    for x in r.itertuples():
        if pd.isna(x.gsis_id): continue
        ros[(y, x.gsis_id)] = dict(name=x.full_name, pos=str(x.position), dcp=str(getattr(x, 'depth_chart_position', '')),
                                  fk=x.fk, num=int(num(x.jersey_number)), ht=h2i(x.height), wt=int(num(x.weight)),
                                  exp=int(num(x.years_exp)), dn=num(getattr(x, 'draft_number', None), 0))

# ---------- depth charts: weeks first-string per spot ----------
ocnt, dcnt = {}, {}   # (fk, y) -> {gsis: {spot: weeks}}
for y in YEARS:
    f = os.path.join(RAW, f'depth_{y}.csv')
    if not os.path.exists(f): continue
    d = pd.read_csv(f, low_memory=False)
    if 'club_code' in d.columns:
        d = d[(d.game_type == 'REG') & (d.depth_team.astype(str).str.strip() == '1')]
        rows = zip(d.club_code, d.gsis_id, d.depth_position.astype(str).str.strip(), d.formation)
    else:   # 2025+ format: dated snapshots, pos_rank 1 = starter
        d = d[d.pos_rank == 1]
        rows = zip(d.team, d.gsis_id, d.pos_abb.astype(str).str.strip(), np.where(d.pos_grp.str.contains(' D'), 'Defense', 'Offense'))
    for club, gid, spot, form in rows:
        if pd.isna(gid): continue
        k = (fkey(club, y), y)
        if form == 'Offense' and spot in OLMAP:
            ocnt.setdefault(k, {}).setdefault(gid, {}).setdefault(OLMAP[spot], 0); ocnt[k][gid][OLMAP[spot]] += 1
        elif form == 'Defense' and (spot in DLMAP or spot in EDGE):
            sp = DLMAP.get(spot, 'OLB')
            dcnt.setdefault(k, {}).setdefault(gid, {}).setdefault(sp, 0); dcnt[k][gid][sp] += 1

# ---------- play-by-play: pass rush production + offensive tendencies ----------
prod = {}  # (fk, y, gsis) -> [sacks, hits, tfl]
tn = {}
PB = ['season', 'season_type', 'posteam', 'defteam', 'play_type', 'shotgun', 'no_huddle', 'qb_dropback', 'qb_scramble', 'air_yards',
      'pass_location', 'run_location', 'run_gap', 'sack_player_id', 'half_sack_1_player_id', 'half_sack_2_player_id',
      'qb_hit_1_player_id', 'qb_hit_2_player_id', 'tackle_for_loss_1_player_id', 'tackle_for_loss_2_player_id', 'down']
for y in YEARS:
    f = os.path.join(RAW, f'pbp_{y}.parquet')
    if not os.path.exists(f): continue
    p = pd.read_parquet(f, columns=PB)
    p = p[p.season_type == 'REG']
    for col, w, k in (('sack_player_id', 1, 0), ('half_sack_1_player_id', .5, 0), ('half_sack_2_player_id', .5, 0),
                      ('qb_hit_1_player_id', 1, 1), ('qb_hit_2_player_id', 1, 1), ('tackle_for_loss_1_player_id', 1, 2), ('tackle_for_loss_2_player_id', 1, 2)):
        g = p[p[col].notna()].groupby(['defteam', col]).size()
        for (dt, gid), n in g.items():
            a = prod.setdefault((fkey(dt, y), y, gid), [0, 0, 0]); a[k] += n * w
    s = p[p.play_type.isin(['pass', 'run']) & p.down.notna()]
    for team, t in s.groupby('posteam'):
        runs = t[(t.play_type == 'run') & (t.qb_scramble != 1)]
        drop = t[t.qb_dropback == 1]; att = t[(t.play_type == 'pass') & t.air_yards.notna()]
        inside = ((runs.run_location == 'middle') | (runs.run_gap == 'guard')).mean() if len(runs) else .5
        edge = (runs.run_gap == 'end').mean() if len(runs) else .2
        ay = att.air_yards
        tn[(fkey(team, y), y)] = [round(float(t.shotgun.mean()), 3), round(float(t.no_huddle.mean()), 3), round(float(inside), 3), round(float(edge), 3),
                                  round(float((ay < 5).mean()) if len(ay) else .45, 3), round(float((ay >= 20).mean()) if len(ay) else .1, 3),
                                  round(float((att.pass_location == 'middle').mean()) if len(att) else .25, 3),
                                  round(float(drop.qb_scramble.mean()) if len(drop) else .04, 3)]

# ---------- build ----------
out, miss = {}, {'ol': 0, 'dl': 0}
z = lambda v, m, s: (v - m) / s if s else 0


def ol_for(fk, y):
    cnt = ocnt.get((fk, y))
    picked, used = [], set()
    if cnt:
        for sp in OLS:
            c = sorted(((w.get(sp, 0), gid) for gid, w in cnt.items() if gid not in used and w.get(sp, 0)), reverse=True)
            if c: picked.append((sp, c[0][1], sum(cnt[c[0][1]].values()))); used.add(c[0][1])
    if len(picked) < 5:   # no depth chart (1999-2000) or holes: next year's starters on this roster, then experience
        nxt = ocnt.get((fk, y + 1), {})
        pool = [(gid, v) for (yy, gid), v in ros.items() if yy == y and v['fk'] == fk and v['pos'] in ('OL', 'T', 'G', 'C', 'OT', 'OG') and gid not in used]
        pool.sort(key=lambda gv: (-sum(nxt.get(gv[0], {}).values()), -gv[1]['exp'], -gv[1]['wt']))
        have = {sp for sp, _, _ in picked}
        for gid, v in pool:
            if len(picked) >= 5: break
            nx = nxt.get(gid, {}); dc = v['dcp']
            want = max(nx, key=nx.get) if nx else ('C' if dc == 'C' else 'LT' if dc in ('T', 'OT') else 'LG' if dc in ('G', 'OG') else None)
            sp = want if want and want not in have else next(s for s in OLS if s not in have)
            picked.append((sp, gid, 0)); have.add(sp); used.add(gid)
    picked.sort(key=lambda t: OLS.index(t[0]))
    return picked


def dl_for(fk, y):
    cnt = dcnt.get((fk, y), {})
    dl = sorted(((sum(v for s, v in w.items() if s != 'OLB'), gid, max((s for s in w if s != 'OLB'), key=lambda s: w[s], default='DT')) for gid, w in cnt.items()), reverse=True)
    dl = [(n, g, s) for n, g, s in dl if n > 0]
    pr = lambda gid: (lambda a: a[0] + .5 * a[1])(prod.get((fk, y, gid), [0, 0, 0]))
    front = dl[:4]
    tops = [n for n, _, _ in dl[:4]]
    if len(dl) >= 4 and tops[3] < .45 * tops[0] or len(dl) < 4:   # 3-man front: top rushing OLB is the 4th rusher
        front = dl[:3]
        ol = sorted(((pr(g), g) for g, w in cnt.items() if w.get('OLB') and g not in {x[1] for x in front}), reverse=True)
        if ol: front.append((0, ol[0][1], 'OLB'))
    if len(front) < 4:   # no depth chart: roster DL by production
        pool = sorted(((pr(gid), gid) for (yy, gid), v in ros.items() if yy == y and v['fk'] == fk and v['pos'] in ('DL', 'DE', 'DT', 'NT') and gid not in {x[1] for x in front}), reverse=True)
        for i, (_, gid) in enumerate(pool[:4 - len(front)]):   # roster says only 'DL': the two best rushers play end
            p = ros[(y, gid)]['pos']; front.append((0, gid, 'DE' if p == 'DE' or (p == 'DL' and i < 2) else 'NT' if p == 'NT' else 'DT'))
    return front


# league pass-rush scale per season (per-game sacks + half the hits, TFL per game) for front starters
allrows = []
for fk, t in D['teams'].items():
    for s in t['seasons']:
        y = int(s)
        allrows.append((fk, y, ol_for(fk, y), dl_for(fk, y)))
stat = {}
for fk, y, _, dl in allrows:
    for _, gid, sp in dl:
        a = prod.get((fk, y, gid), [0, 0, 0]); stat.setdefault(y, []).append((a[0] + .5 * a[1], a[2]))
sc = {y: (np.mean([v[0] for v in L]), np.std([v[0] for v in L]) or 1, np.mean([v[1] for v in L]), np.std([v[1] for v in L]) or 1) for y, L in stat.items()}

for fk, y, ol, dl in allrows:
    row = D['teams'][fk]['seasons'][str(y)]
    pb, rb, rush, rund = row[I['passBlock']], row[I['runBlock']], row[I['passRush']], row[I['runDefense']]
    # OL: dev from starts share, experience, draft slot, size
    tot = max(1, max((st for _, _, st in ol), default=1))
    gms = round(row[I['w']] + row[I['l']]) or 17
    if tot > 25: ol = [(sp, gid, round(st / tot * gms)) for sp, gid, st in ol]; tot = gms   # 2025+ charts are dated snapshots, not weeks
    devs = []
    for sp, gid, st in ol:
        v = ros.get((y, gid), {})
        e = v.get('exp', 3); dn = v.get('dn', 0); wt = v.get('wt', 310)
        dev = 2.5 * (st / tot - .7) + (1.6 if 4 <= e <= 10 else .6 if e in (2, 3, 11, 12) else -1.4 if e <= 1 else 0) \
            + (2.2 if 0 < dn <= 32 else 1.0 if 32 < dn <= 64 else -.8 if dn == 0 else 0) + (wt - 312) * .04
        devs.append(dev)
    m = np.mean(devs) if devs else 0
    o = []
    for (sp, gid, st), dv in zip(ol, devs):
        v = ros.get((y, gid), {}); d = (dv - m) * 1.6; wt = v.get('wt', 310)
        tilt = (wt - 312) * .06
        o.append([v.get('name', '?'), sp, v.get('num', 0), v.get('ht', 77), wt,
                  int(np.clip(round(pb + d - tilt), 40, 99)), int(np.clip(round(rb + d + tilt), 40, 99)), int(st)])
    if len(o) < 5: miss['ol'] += 1
    # DL: real production vs the league, centred on the team grades
    mu, sd, mt, stt = sc[y]
    ind = []
    for _, gid, sp in dl:
        a = prod.get((fk, y, gid), [0, 0, 0]); ind.append((z(a[0] + .5 * a[1], mu, sd), z(a[2], mt, stt), a))
    mr = np.mean([i[0] for i in ind]) if ind else 0; mv = np.mean([i[1] for i in ind]) if ind else 0
    dd = []
    for (_, gid, sp), (zr, zv, a) in zip(dl, ind):
        v = ros.get((y, gid), {})
        dd.append([v.get('name', '?'), sp, v.get('num', 0), v.get('ht', 76), v.get('wt', 290),
                   int(np.clip(round(rush + 4.5 * (zr - mr)), 40, 99)), int(np.clip(round(rund + 3.5 * (zv - mv)), 40, 99)), float(a[0])])
    if len(dd) < 4: miss['dl'] += 1
    out.setdefault(fk, {})[str(y)] = {'ol': o, 'dl': dd, 'tn': tn.get((fk, y), [])}

doc = {'note': 'Real starting OL (5) and front DL (4) per franchise-season + offensive tendencies; tools/build_lines.py from nflverse rosters, depth charts and play-by-play',
       'olCols': ['name', 'spot', 'num', 'ht', 'wt', 'pb', 'rb', 'starts'], 'dlCols': ['name', 'pos', 'num', 'ht', 'wt', 'rush', 'run', 'sacks'],
       'tnCols': ['shotgun', 'noHuddle', 'insideRun', 'edgeRun', 'shortPass', 'deepPass', 'midPass', 'scramble'], 't': out}
json.dump(doc, open(os.path.join(ROOT, 'lines.json'), 'w'), separators=(',', ':'))
n = sum(len(v) for v in out.values())
print('team-seasons', n, 'short OL', miss['ol'], 'short DL', miss['dl'], 'bytes', os.path.getsize(os.path.join(ROOT, 'lines.json')))
