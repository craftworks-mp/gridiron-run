"""Signature play per player-season for Topps-style highlight cards (12/10, card 20261210-side-gridiron-card-poses).

Reads nflverse play-by-play (1999-2025, REG + POST) and players.csv from /home/claude/raw/pbp/:
  for y in $(seq 1999 2025); do curl -sSL -o p$y.parquet \
    https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_$y.parquet; done
  curl -sSL -o players.csv https://github.com/nflverse/nflverse-data/releases/download/players/players.csv
Writes highlights.json: {"cols": [...], "h": {"Name|season|FK": [...]}} for QB/RB/WR/TE seasons in data.json.
Score = yards + 25 per TD + 200 x win probability added (clutch), + 15 playoffs, + 40 Super Bowl, + 60 late go-ahead/tying (clutch); turnovers skipped.
"""
import json, sys
import pandas as pd

R = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/raw/pbp/'
D = json.load(open('data.json'))
NORM = {'STL': 'LA', 'SD': 'LAC', 'OAK': 'LV', 'LAR': 'LA', 'JAC': 'JAX'}

def fkey(code, s):  # same franchise keys as tools/build_data.py
    code = NORM.get(code, code)
    if code == 'LA': return 'STL' if s <= 2015 else 'LAR'
    if code == 'LAC': return 'SD' if s <= 2016 else 'LAC'
    if code == 'LV': return 'OAK' if s <= 2019 else 'LV'
    return code

want = {}
for p in D['players']:
    if p[1] in ('QB', 'RB', 'WR', 'TE'): want[(p[0], p[2], p[3])] = p[1]
names = pd.read_csv(R + 'players.csv', usecols=['gsis_id', 'display_name'], low_memory=False).dropna()
NM = dict(zip(names.gsis_id, names.display_name))
short = lambda n: (n.split(' ')[-1] if isinstance(n, str) else '')
COLS = ['type', 'yds', 'opp', 'when', 'year', 'clutch', 'with', 'air', 'loc', 'qtr']
# type: P = TD pass, p = pass, C = TD catch, c = catch, R = TD run, r = run
RND = {'WC': 'Wild Card', 'DIV': 'Divisional', 'CON': 'Conf. Championship', 'SB': 'Super Bowl'}
use = ['season', 'season_type', 'week', 'posteam', 'defteam', 'play_type', 'yards_gained', 'touchdown',
       'pass_touchdown', 'rush_touchdown', 'interception', 'fumble_lost', 'wpa', 'qtr', 'game_seconds_remaining',
       'score_differential', 'air_yards', 'pass_location', 'passer_player_id', 'receiver_player_id', 'rusher_player_id',
       'complete_pass', 'two_point_attempt']
best = {}
for y in range(1999, 2026):
    d = pd.read_parquet(f'{R}p{y}.parquet', columns=use)
    d = d[d.play_type.isin(['pass', 'run']) & (d.two_point_attempt != 1) & (d.interception != 1) & (d.fumble_lost != 1)]
    d = d[(d.play_type == 'run') | (d.complete_pass == 1)]
    pw = sorted(d[d.season_type == 'POST'].week.unique())  # playoff rounds in week order
    d = d.assign(game_type=d.week.map({w: r for w, r in zip(pw, ['WC', 'DIV', 'CON', 'SB'][-len(pw):] if len(pw) <= 4 else ['WC', 'DIV', 'CON', 'PB', 'SB'])}).where(d.season_type == 'POST', 'REG'))
    post = d.season_type == 'POST'
    sc = d.yards_gained.fillna(0) + 25 * d.touchdown.fillna(0) + 200 * d.wpa.fillna(0).clip(lower=0) + 15 * post + 40 * (d.game_type == 'SB')
    d = d.assign(sc=sc)
    # clutch: go-ahead or tying score, or a 20+ yd gain, in the last 2:00 of Q4 / OT while trailing or tied
    late = ((d.qtr == 4) & (d.game_seconds_remaining <= 120)) | (d.qtr >= 5)
    d = d.assign(cl=(late & (d.score_differential <= 0) & ((d.touchdown == 1) | (d.yards_gained >= 20))).astype(int))
    d = d.assign(sc=d.sc + 60 * d.cl)
    for _, r in d.iterrows():
        fk = fkey(r.posteam, y)
        when = RND.get(r.game_type, 'Wk %d' % r.week) if r.season_type == 'POST' else 'Wk %d' % r.week
        loc = {'left': 'L', 'right': 'R', 'middle': 'M'}.get(r.pass_location, '')
        air = int(r.air_yards) if pd.notna(r.air_yards) else 0
        base = [int(r.yards_gained), fkey(r.defteam, y), when, y, int(r.cl)]
        tdp, tdr = r.pass_touchdown == 1, r.rush_touchdown == 1
        roles = []
        if r.play_type == 'pass':
            qb, wr = NM.get(r.passer_player_id), NM.get(r.receiver_player_id)
            roles = [(qb, 'P' if tdp else 'p', short(wr)), (wr, 'C' if tdp else 'c', short(qb))]
        else:
            roles = [(NM.get(r.rusher_player_id), 'R' if tdr else 'r', '')]
        for nm, t, w in roles:
            k = (nm, y, fk)
            if nm is None or k not in want: continue
            if k not in best or r.sc > best[k][0]:
                best[k] = (r.sc, [t] + base + [w, air, loc, int(r.qtr)])
    print(y, len(best), flush=True)
out = {'note': 'signature play per player-season from nflverse play-by-play (REG + POST), tools/highlights.py', 'cols': COLS,
       'h': {'%s|%d|%s' % k: v[1] for k, v in sorted(best.items(), key=lambda kv: (kv[0][1], kv[0][2], kv[0][0]))}}
json.dump(out, open('highlights.json', 'w'), separators=(',', ':'))
print('matched', len(best), 'of', len(want))
