# name N cfg
node climb.js 0 $2 "$3" > o_$1.0 & node climb.js 1 $2 "$3" > o_$1.1 & wait
python3 - "$1" <<'P'
import json,sys
a,b=[json.load(open(f'o_{sys.argv[1]}.{i}')) for i in (0,1)]
r=[x+y for x,y in zip(a['reach'],b['reach'])];n=sum(r);w=[x+y for x,y in zip(a['gW'],b['gW'])];g=[x+y for x,y in zip(a['gN'],b['gN'])]
t={k:a['took'].get(k,0)+b['took'].get(k,0) for k in set(a['took'])|set(b['took'])}
print(sys.argv[1],'climbs',n,'games/climb %.1f'%((a['games']+b['games'])/n),'cleared%',[round(100*sum(r[i:])/n) for i in range(1,9)],'win% by step',[round(100*x/max(1,y)) for x,y in zip(w,g)],t)
P
