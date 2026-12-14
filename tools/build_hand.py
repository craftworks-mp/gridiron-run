# QB throwing hand (12/13 Chat 4, Nick: every QB throws with his real hand). Reads tools/qb_hand.json (Wikipedia's list of
# left-handed QBs) and writes data.json "hand": the indexes of left-handed QB rows in data.json players (everyone else: right).
# Re-run after any data.json rebuild: python3 tools/build_hand.py
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = json.load(open(os.path.join(root, 'tools', 'qb_hand.json')))
dp = os.path.join(root, 'data.json'); d = json.load(open(dp))
left = set(src['left'])
idx = [i for i, p in enumerate(d['players']) if p[1] == 'QB' and p[0] in left]
d['hand'] = idx
json.dump(d, open(dp, 'w'), separators=(',', ':'))
print('left-handed QB rows', len(idx), sorted({d['players'][i][0] for i in idx}))
