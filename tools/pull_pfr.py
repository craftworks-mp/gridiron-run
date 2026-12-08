#!/usr/bin/env python3
"""One-time pull of 1960-1998 season pages from Pro Football Reference into data/pfr/.

Runs in a GitHub Action (the workspace can't reach PFR). Slow on purpose: one page every ~4.2 s
(about 14 a minute, under PFR's posted 20-a-minute limit). Resumes: pages already saved are skipped.
Every table on a page (commented-out ones included) is saved as <season>_<page>_<table id>.csv,
columns named by PFR's data-stat keys, plus pfr_id / team_href columns where the row links a player or team.

  python3 tools/pull_pfr.py [first_year] [last_year]
"""
import csv, os, re, sys, time, urllib.request, urllib.error
from lxml import html

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'pfr')
PAGES = ['passing', 'rushing', 'receiving', 'index', 'opp', 'games']
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
GAP = 4.2

def seasons(a, b):
    for y in range(a, b + 1):
        yield str(y)
        if 1960 <= y <= 1969:
            yield f'{y}_AFL'

def fetch(url):
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code == 429:
                print(f'  429 on {url}, waiting {90 * (i + 1)} s', flush=True)
                time.sleep(90 * (i + 1)); continue
            print(f'  HTTP {e.code} on {url}', flush=True); time.sleep(20)
        except Exception as e:  # timeouts, resets
            print(f'  {type(e).__name__} on {url}', flush=True); time.sleep(20)
    raise SystemExit(f'giving up on {url}')

def tables(page):
    doc = html.fromstring(page.replace('<!--', '').replace('-->', ''))
    out = {}
    for t in doc.xpath('//table[@id]'):
        tid = t.get('id'); head = t.xpath('./thead/tr[last()]/th')
        cols = [h.get('data-stat') or (h.text_content().strip() or f'c{i}') for i, h in enumerate(head)]
        rows = []
        for tr in t.xpath('./tbody/tr'):
            if 'thead' in (tr.get('class') or ''):
                continue
            cells = tr.xpath('./th|./td')
            if not cells:
                continue
            rec = {}; pid = ''; th = ''
            for c in cells:
                k = c.get('data-stat') or ''
                rec[k] = c.text_content().strip()
                if c.get('data-append-csv'):
                    pid = pid or c.get('data-append-csv')
                for a in c.xpath('.//a/@href'):
                    m = re.match(r'/teams/(\w+)/', a)
                    if m and not th:
                        th = m.group(1)
            rec['pfr_id'] = pid; rec['team_href'] = th
            rows.append(rec)
        if rows:
            keys = [c for c in cols if c] + [k for k in rows[0] if k not in cols]
            out[tid] = (keys, rows)
    return out

def main():
    a = int(sys.argv[1]) if len(sys.argv) > 1 else 1960
    b = int(sys.argv[2]) if len(sys.argv) > 2 else 1998
    os.makedirs(OUT, exist_ok=True)
    done = set(f.split('__')[0] for f in os.listdir(OUT))
    n = 0
    for s in seasons(a, b):
        for p in PAGES:
            key = f'{s}_{p}'
            if key in done:
                continue
            url = f'https://www.pro-football-reference.com/years/{s}/{"" if p == "index" else p + ".htm"}'
            page = fetch(url); time.sleep(GAP); n += 1
            if page is None:
                print(f'{key}: 404', flush=True)
                open(os.path.join(OUT, f'{key}__none.csv'), 'w').close(); continue
            T = tables(page)
            for tid, (keys, rows) in T.items():
                with open(os.path.join(OUT, f'{key}__{tid}.csv'), 'w', newline='') as fh:
                    w = csv.DictWriter(fh, fieldnames=keys, extrasaction='ignore', lineterminator='\n')
                    w.writeheader(); w.writerows(rows)
            print(f'{key}: {len(T)} tables, {sum(len(r) for _, r in T.values())} rows', flush=True)
    print(f'done: {n} pages fetched', flush=True)

if __name__ == '__main__':
    main()
