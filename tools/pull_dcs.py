#!/usr/bin/env python3
"""Pull each franchise-season's real defensive coordinator(s) 1999-2026 into coaches.json.

Source: the infobox of each English Wikipedia team-season page ("2013 Seattle Seahawks season",
field def_coord), read through the MediaWiki API in batches of 50 titles. Pro Football Reference
refused automated reads (12/08), so Wikipedia is the source. Runs in GitHub Actions (dcs.yml);
the workspace shell can't reach Wikipedia.

Output: {"note": ..., "dc": {"SEA": {"2013": ["Dan Quinn"]}}, "missing": ["XXX 2001", ...]}
  python3 tools/pull_dcs.py [--out coaches.json]
"""
import argparse, json, re, sys, time, urllib.parse, urllib.request

ROOT = __file__.rsplit('/tools/', 1)[0]
API = 'https://en.wikipedia.org/w/api.php'
UA = 'GridironRunPrivateGame/1.0 (github.com/craftworks-mp/gridiron-run; personal project)'

NAMES = {'ARI': 'Arizona Cardinals', 'ATL': 'Atlanta Falcons', 'BAL': 'Baltimore Ravens', 'BUF': 'Buffalo Bills',
         'CAR': 'Carolina Panthers', 'CHI': 'Chicago Bears', 'CIN': 'Cincinnati Bengals', 'CLE': 'Cleveland Browns',
         'DAL': 'Dallas Cowboys', 'DEN': 'Denver Broncos', 'DET': 'Detroit Lions', 'GB': 'Green Bay Packers',
         'IND': 'Indianapolis Colts', 'JAX': 'Jacksonville Jaguars', 'KC': 'Kansas City Chiefs', 'STL': 'St. Louis Rams',
         'SD': 'San Diego Chargers', 'OAK': 'Oakland Raiders', 'MIA': 'Miami Dolphins', 'MIN': 'Minnesota Vikings',
         'NE': 'New England Patriots', 'NO': 'New Orleans Saints', 'NYG': 'New York Giants', 'NYJ': 'New York Jets',
         'PHI': 'Philadelphia Eagles', 'PIT': 'Pittsburgh Steelers', 'SEA': 'Seattle Seahawks', 'SF': 'San Francisco 49ers',
         'TB': 'Tampa Bay Buccaneers', 'TEN': 'Tennessee Titans', 'HOU': 'Houston Texans', 'LAR': 'Los Angeles Rams',
         'LAC': 'Los Angeles Chargers', 'LV': 'Las Vegas Raiders'}


def team_name(fk, yr):
    if fk == 'WAS':
        return 'Washington Redskins' if yr <= 2019 else 'Washington Football Team' if yr <= 2021 else 'Washington Commanders'
    return NAMES[fk]


def get(params):
    q = urllib.parse.urlencode(dict(params, format='json', formatversion=2))
    for i in range(6):
        try:
            req = urllib.request.Request(API + '?' + q, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:
            print('retry', i, e, file=sys.stderr); time.sleep(20 * (i + 1))
    raise SystemExit('Wikipedia API failed 4 times')


def clean(v):
    v = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>', '', v, flags=re.S)
    v = re.sub(r'\{\{(?:nowrap|nobr)\|([^{}]*)\}\}', r'\1', v, flags=re.I)
    v = re.sub(r'\{\{[^{}]*\}\}', '', v)
    v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r'<br\s*/?>|\n\*|\n', ';', v)
    v = re.sub(r"'''?|<[^>]+>", '', v)
    out = []
    for part in re.split(r';|,| and | / ', v):
        p = re.sub(r'\(.*?\)', '', part).strip(' *-–')
        if p and len(p) < 40 and not re.search(r'\d', p):
            out.append(p)
    return out


def field(text, key):
    m = re.search(r'\|\s*' + key + r'\s*=\s*(.*?)(?=\n\s*\||\n\}\})', text, re.S)
    return m.group(1) if m else ''


def staff_dc(text, role='defensive coordinator'):
    """Staff lists: '* Defensive coordinator – [[Ed Donatell]]' (skips assistants and other jobs on the line).
    Same for 'offensive coordinator' and 'special teams coordinator' (Build H2)."""
    out = []
    for m in re.finditer(r'^\*+\s*(?:\[\[)?([^\n–—:|\]]*?)' + role + r'(?:\]\])?\s*[–—:-]+\s*(.+)$', text, re.I | re.M):
        if re.search(r'(assistant|associate|co-)\s*$', m.group(1), re.I):
            continue
        out += [n for n in clean(m.group(2)) if n not in out]
    return out


# staff templates list them as '* Quarterbacks – [[Name]]' (sometimes '* Quarterbacks coach – ...')
POS_ROLES = {'qb': r'quarterbacks?(?: coach)?', 'rb': r'running backs?(?: coach)?', 'wr': r'wide receivers?(?: coach)?',
             'te': r'tight ends?(?: coach)?', 'ol': r'offensive line(?: coach)?'}


def fill_gaps(dc, want):
    """A season with no staff list on its page takes the DC named on both sides of it (same man the year before and after)."""
    n = 0
    for fk, s in sorted(want.values()):
        t = dc.get(fk, {})
        if s in t:
            continue
        a, b = t.get(str(int(s) - 1)), t.get(str(int(s) + 1))
        if a and b and a[-1] == b[0]:
            t[s] = [a[-1]]; n += 1
    return n


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=ROOT + '/coaches.json'); a = ap.parse_args()
    data = json.load(open(ROOT + '/data.json'))
    want = {}
    for fk, t in data['teams'].items():
        for s in t['seasons']:
            want['%s %s season' % (s, team_name(fk, int(s)))] = (fk, s)
    titles, dc, missing = list(want), {}, []
    oc, st = {}, {}
    pos = {k: {} for k in POS_ROLES}
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        r = get({'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'redirects': 1,
                 'titles': '|'.join(chunk)})
        q = r.get('query', {})
        back = {x['to']: x['from'] for x in q.get('redirects', [])}
        back.update({x['to']: x['from'] for x in q.get('normalized', [])})
        for pg in q.get('pages', []):
            title = back.get(pg['title'], pg['title'])
            title = back.get(title, title)
            if title not in want:
                continue
            fk, s = want[title]
            text = pg.get('revisions', [{}])[0].get('slots', {}).get('main', {}).get('content', '') if not pg.get('missing') else ''
            names = clean(field(text, r'def_coord(?:inator)?')) or staff_dc(text)
            if names:
                dc.setdefault(fk, {})[s] = names
            o = clean(field(text, r'off_coord(?:inator)?')) or staff_dc(text, 'offensive coordinator')
            if o:
                oc.setdefault(fk, {})[s] = o
            t = clean(field(text, r'(?:st|spec)_coord(?:inator)?')) or staff_dc(text, 'special teams coordinator')
            if t:
                st.setdefault(fk, {})[s] = t
            for k, role in POS_ROLES.items():  # Build E2b: real position coaches
                n = staff_dc(text, role)
                if n:
                    pos[k].setdefault(fk, {})[s] = n[:2]
        time.sleep(4)
    filled = fill_gaps(dc, want)
    print('gaps filled', filled, '| OC', fill_gaps(oc, want), '| ST', fill_gaps(st, want))
    for title, (fk, s) in want.items():
        if s not in dc.get(fk, {}):
            missing.append(fk + ' ' + s)
    srt = lambda d: {k: dict(sorted(v.items())) for k, v in sorted(d.items())}
    out = {'note': 'Defensive, offensive and special teams coordinators by franchise-season, from Wikipedia team-season pages, pulled by tools/pull_dcs.py',
           'dc': srt(dc), 'oc': srt(oc), 'st': srt(st), 'pos': {k: srt(v) for k, v in pos.items()}, 'missing': sorted(missing)}
    json.dump(out, open(a.out, 'w'), indent=0, sort_keys=False)
    n = sum(len(v) for v in dc.values())
    print('team-seasons', len(want), '| with DC', n, '| OC', sum(len(v) for v in oc.values()), '| ST', sum(len(v) for v in st.values()), '| missing', len(missing))
    print('missing sample', missing[:25])
    print('position coaches', {k: sum(len(v) for v in d.values()) for k, d in pos.items()})
    print('sample', {k: dc.get(k, {}).get(y) for k, y in [('SEA', '2013'), ('NE', '2004'), ('WAS', '2020'), ('LV', '2024'), ('TEN', '1999')]})


if __name__ == '__main__':
    main()
