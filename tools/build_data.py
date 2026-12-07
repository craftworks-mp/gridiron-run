import pandas as pd, numpy as np, json, glob, sys
R='/home/claude/raw/'
P=pd.concat([pd.read_csv(f,low_memory=False) for f in sorted(glob.glob(R+'player_*.csv'))])
T=pd.concat([pd.read_csv(f,low_memory=False) for f in sorted(glob.glob(R+'team_*.csv'))])
G=pd.read_csv(R+'games.csv'); G=G[(G.season>=1999)&G.home_score.notna()].replace({'STL':'LA','SD':'LAC','OAK':'LV','LAR':'LA'})
P=P[P.season_type=='REG']; T=T[T.season_type=='REG']; Gr=G[G.game_type=='REG']
def city(code,s):
    m={'LA':'St. Louis' if s<=2015 else 'Los Angeles','LAC':'San Diego' if s<=2016 else 'Los Angeles',
       'LV':'Oakland' if s<=2019 else 'Las Vegas','ARI':'Arizona','ATL':'Atlanta','BAL':'Baltimore','BUF':'Buffalo',
       'CAR':'Carolina','CHI':'Chicago','CIN':'Cincinnati','CLE':'Cleveland','DAL':'Dallas','DEN':'Denver','DET':'Detroit',
       'GB':'Green Bay','HOU':'Houston','IND':'Indianapolis','JAX':'Jacksonville','KC':'Kansas City','MIA':'Miami',
       'MIN':'Minnesota','NE':'New England','NO':'New Orleans','NYG':'New York G','NYJ':'New York J','PHI':'Philadelphia',
       'PIT':'Pittsburgh','SEA':'Seattle','SF':'San Francisco','TB':'Tampa Bay','TEN':'Tennessee','WAS':'Washington'}
    return m[code]
# franchise key: relocated cities are separate spin teams (like 82-0's Seattle)
def fkey(code,s):
    c=city(code,s); return {'St. Louis':'STL','San Diego':'SD','Oakland':'OAK'}.get(c, 'LAR' if code=='LA' else code)
def z(x,w=None):
    x=pd.Series(x,dtype=float); m=np.average(x,weights=w) if w is not None else x.mean()
    sd=np.sqrt(np.average((x-m)**2,weights=w)) if w is not None else x.std()
    return (x-m)/(sd if sd>0 else 1)
def rate(zs,base=68,k=12): return np.clip(np.round(base+k*zs),40,99).astype(int)
# ---------- players (per season+team, so traded players split by team) ----------
num=[c for c in P.columns if P[c].dtype.kind in 'fi' and c not in('season','week')]
A=P.groupby(['season','team','player_id']).agg({**{c:'sum' for c in num},'player_display_name':'first','position':'first','week':'count'}).reset_index().rename(columns={'week':'g'})
TT=T.groupby(['season','team']).sum(numeric_only=True).reset_index()
A=A.merge(TT[['season','team','attempts','targets']].rename(columns={'attempts':'t_att','targets':'t_tgt'}),on=['season','team'])
out=[]
def shrink(zs,n,k): return zs*n/(n+k)
for s,d in A.groupby('season'):
    # QB
    q=d[(d.position=='QB')&(d.attempts>=60)].copy()
    if len(q):
        db=q.attempts+q.sacks_suffered
        q['acc']=rate(shrink(z(q.completions/q.attempts,db)*.6+z(q.passing_yards/q.attempts,db)*.4,db,150))
        q['arm']=rate(shrink((z(q.passing_air_yards/q.attempts,db) if d.passing_air_yards.sum()>.5*d.passing_yards.sum() else z(q.passing_yards/q.completions.clip(1),db))*.5+z(q.passing_20/q.attempts,db)*.5,db,150))
        q['iq']=rate(shrink(-z(q.passing_interceptions/q.attempts,db)*.6-z(q.sacks_suffered/db,db)*.4,db,150))
        q['mob']=rate(z(q.rushing_yards/q.g,db)*.8)
        eff=shrink(z((q.passing_epa+q.rushing_epa)/(db+q.carries),db),db,200); vol=z(db/q.g*np.minimum(q.g,17)/17,db)
        q['ovr']=z(eff*.65+vol*.35,db); q['pos']='QB'; q['n']=q.attempts
        out.append(q)
    # RB
    r=d[(d.position.isin(['RB','FB']))&((d.carries>=40)|(d.receptions>=20))].copy()
    if len(r):
        tg=r.targets if d.targets.sum()>1.25*d.receptions.sum() else r.receptions/.77
        n=r.carries+tg
        r['burst']=rate(shrink(z(r.rushing_yards/r.carries.clip(1),n)*.5+z(r.rushing_10/r.carries.clip(1),n)*.5,r.carries,80))
        r['power']=rate(shrink(z(r.rushing_first_downs/r.carries.clip(1),n)*.6+z(r.rushing_tds/r.carries.clip(1),n)*.4,r.carries,80))
        r['hands']=rate(shrink(z(r.receptions/r.g,n)*.5+z(r.receiving_yards/tg.clip(1),n)*.5,tg,30))
        eff=shrink(z((r.rushing_epa+r.receiving_epa)/n,n),n,120); vol=z((r.rushing_yards+r.receiving_yards)/17,n)
        r['ovr']=z(eff*.4+vol*.6,n); r['pos']='RB'; r['n']=n; out.append(r)
    # WR / TE
    hasT=d.targets.sum()>1.25*d.receptions.sum(); hasA=d.receiving_air_yards.sum()>.5*d.receiving_yards.sum(); hasY=d.receiving_yards_after_catch.sum()>.2*d.receiving_yards.sum()
    for pos in ['WR','TE']:
        w=d[(d.position==pos)&((d.targets>=25) if hasT else (d.receptions>=15))].copy()
        if not len(w): continue
        rec=w.receptions.clip(1)
        if hasT:
            n=w.targets; share=w.targets/w.t_tgt; catch=z(w.receptions/n,n)
        else:
            n=w.receptions/(.62 if pos=='WR' else .68); share=w.receptions/d.receptions.sum()*32; catch=z(w.receiving_first_downs/rec,n)*.5
        w['route']=rate(shrink(catch*.5+z(share,n)*.5,n,60))
        w['hands']=rate(shrink(catch*.7+z(w.receiving_first_downs/rec,n)*.3,n,60))
        deep=z(w.receiving_air_yards/n,n) if hasA else z(w.receiving_yards/rec,n)
        w['speed']=rate(shrink(deep*.5+z(w.receiving_20/rec,n)*.5,n,60))
        w['yac']=rate(shrink(z(w.receiving_yards_after_catch/rec,n) if hasY else z(w.receiving_yards/rec,n)*.6,w.receptions,40))
        eff=shrink(z(w.receiving_epa/n,n),n,80); vol=z(w.receiving_yards/17,n)
        w['ovr']=z(eff*.4+vol*.6,n); w['pos']=pos; w['n']=n; out.append(w)
pl=pd.concat(out)
pl['ovr']=np.round(45+54*pl.groupby('pos').ovr.rank(pct=True)**2).astype(int)
# ---------- teams: O-line unit, offense, defense ----------
TT['db']=TT.attempts+TT.sacks_suffered
opp=TT.rename(columns=lambda c:'o_'+c if c not in('season','team','opponent_team') else c)
D=T.groupby(['season','opponent_team']).sum(numeric_only=True).reset_index().rename(columns={'opponent_team':'team'})
pts=pd.concat([Gr[['season','home_team','home_score','away_score']].set_axis(['season','team','pf','pa'],axis=1),
               Gr[['season','away_team','away_score','home_score']].set_axis(['season','team','pf','pa'],axis=1)])
pts['w']=(pts.pf>pts.pa)*1.0+(pts.pf==pts.pa)*.5
pts=pts.groupby(['season','team']).agg(pf=('pf','sum'),pa=('pa','sum'),gp=('pf','count'),w=('w','sum')).reset_index()
tm=[]
for s,d in TT.groupby('season'):
    d=d.merge(D[D.season==s],on=['season','team'],suffixes=('','_a')).merge(pts,on=['season','team'])
    e=pd.DataFrame({'season':s,'team':d.team})
    e['pb']=rate(-z(d.sacks_suffered/d.db)); e['rb']=rate(z(z(d.rushing_yards/d.carries).values*.5+z(d.rushing_epa/d.carries).values*.5))
    e['ol']=rate(z(e['pb'].values*.55+e['rb'].values*.45))
    dbA=d.attempts_a+d.sacks_suffered_a
    e['rush']=rate(z(d.sacks_suffered_a/dbA)); e['cov']=rate(z(-z(d.passing_yards_a/d.attempts_a).values*.6+z(d.passing_interceptions_a/d.attempts_a).values*.4))
    e['rund']=rate(-z(d.rushing_yards_a/d.carries_a))
    e['dfn']=rate(z(-z(d.pa/d.gp).values*.6+z(e['rush'].values+e['cov'].values+e['rund'].values).values*.4))
    e['off']=rate(z(z(d.pf/d.gp).values*.7+z((d.passing_epa+d.rushing_epa)/(d.db+d.carries)).values*.3))
    e['ppg']=(d.pf/d.gp).round(1); e['papg']=(d.pa/d.gp).round(1); e['w']=d.w; e['l']=d.gp-d.w
    e['passrate']=(d.db/(d.db+d.carries)).round(3); e['deep']=(d.passing_20/d.attempts).round(3)
    tm.append(e)
tm=pd.concat(tm)
lg=pts.groupby('season').apply(lambda x:(x.pf.sum()/x.gp.sum())).round(2)
# ---------- pack ----------
teams={}
for _,r in tm.iterrows():
    s=int(r.season); k=fkey(r.team,s); teams.setdefault(k,{'city':city(r.team,s),'seasons':{}})
    teams[k]['seasons'][s]=[int(r[c]) for c in['ol','pb','rb','off','dfn','rush','cov','rund']]+[float(r.ppg),float(r.papg),float(r.w),float(r.l),float(r.passrate),float(r.deep)]
keys={'QB':['acc','arm','iq','mob'],'RB':['burst','power','hands'],'WR':['route','hands','speed','yac'],'TE':['route','hands','speed','yac']}
players=[]
for _,r in pl.iterrows():
    s=int(r.season); players.append([r.player_display_name,r.pos,s,fkey(r.team,s),int(r.ovr)]+[int(r[c]) for c in keys[r.pos]])
data={'note':'nflverse REG season stats 1999-2026 (2026 partial)','teamCols':['ol','passBlock','runBlock','offense','defense','passRush','coverage','runDefense','ppg','papg','w','l','passRate','deepRate'],
      'attrs':keys,'leaguePPG':{int(k):float(v) for k,v in lg.items()},'teams':teams,'players':players}
json.dump(data,open('/home/claude/game/data.json','w'),separators=(',',':'))
print(len(players),'players',len(teams),'franchises')
