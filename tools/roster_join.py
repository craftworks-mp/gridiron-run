import json, re, glob, pandas as pd, unicodedata
d=json.load(open('data.json')); P=d['players']
print(sorted(d['teams'].keys()))
def nk(s):
    s=unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower()
    s=re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?','',s); return re.sub(r'[^a-z]','',s)
R=pd.concat([pd.read_csv(f,low_memory=False,usecols=lambda c:c in ('season','team','position','jersey_number','full_name','football_name','first_name','last_name','height','weight')) for f in sorted(glob.glob('/home/claude/raw/rost/r*.csv'))])
print(R.team.unique()[:60])
def h2i(h):
    if pd.isna(h): return None
    h=str(h)
    if '-' in h: a,b=h.split('-'); return int(a)*12+int(b)
    try: return int(float(h))
    except: return None
R['k']=R.full_name.map(nk); R['k2']=(R.get('football_name',R.first_name).fillna(R.first_name).fillna('')+R.last_name.fillna('')).map(nk)
idx={}
for r in R.itertuples():
    for k in {r.k,r.k2}:
        idx.setdefault((k,r.season),[]).append(r)
hit=0; miss=[]
out=[]
for p in P:
    name,pos,season,fk=p[0],p[1],p[2],p[3]
    if pos not in ('QB','RB','WR','TE'): out.append(None); continue
    c=idx.get((nk(name),season),[])
    if len(c)>1:
        c2=[r for r in c if r.position==pos] or c
        c=c2
    if c:
        r=c[0]; jn=None if pd.isna(r.jersey_number) else int(r.jersey_number)
        out.append([jn,h2i(r.height),None if pd.isna(r.weight) else int(r.weight)]); hit+=1
    else: out.append(None); miss.append((name,pos,season,fk))
print('players',len(P),'hit',hit,'miss',len(miss)); print(miss[:15])
json.dump(out,open('/home/claude/look_join.json','w'))
# fallback: last name + season + position
byl={}
for r in R.itertuples(): byl.setdefault((nk(r.last_name),r.season,r.position),[]).append(r)
fix=0
for i,p in enumerate(P):
    if p[1] in ('QB','RB','WR','TE') and out[i] is None:
        c=byl.get((nk(p[0].split(' ')[-1]),p[2],p[1]),[])
        if len(c)==1:
            r=c[0]; out[i]=[None if pd.isna(r.jersey_number) else int(r.jersey_number),h2i(r.height),None if pd.isna(r.weight) else int(r.weight)]; fix+=1
print('fallback fixed',fix,'still',sum(1 for i,p in enumerate(P) if p[1] in ('QB','RB','WR','TE') and out[i] is None))
import collections
print('null num',sum(1 for o in out if o and o[0] is None),'null wt',sum(1 for o in out if o and o[2] is None))
d['phys']=[o if o else 0 for o in out]
d['note']=d['note']+'; phys = [jersey, height in, weight lb] per player-season from nflverse rosters'
json.dump(d,open('data.json','w'),separators=(',',':'))
import os; print(os.path.getsize('data.json'))
