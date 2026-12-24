"""Real NFL turns and run pursuit, from the one public tracking game (KC at NE, 9/7/2017, 22 players at 10 Hz).
git clone --depth 1 https://github.com/nfl-football-ops/Big-Data-Bowl /tmp/bdb && python3 tools/ngs_turns.py   (needs pandas)
A reference for body mechanics, not a tuning target (Nick 12/12).
"""
import pandas as pd, numpy as np
D='/tmp/bdb/Data/'
t=pd.read_csv(D+'tracking_gameId_2017090700.csv',low_memory=False);P=pd.read_csv(D+'plays.csv',low_memory=False);P=P[P.gameId==2017090700].set_index('playId');pl=pd.read_csv(D+'players.csv').set_index('nflId').PositionAbbr
t['pos']=t.nflId.map(pl)
G={'WR':'WR/TE','TE':'WR/TE','CB':'DB','FS':'DB','SS':'DB','DB':'DB','S':'DB','RB':'RB','FB':'RB','MLB':'LB','OLB':'LB','ILB':'LB','LB':'LB','DE':'DL','DT':'DL','NT':'DL','T':'OL','G':'OL','C':'OL'}
t['grp']=t.pos.map(G);rows=[]
for (pid,n),d in t[t.grp.notna()].groupby(['playId','nflId']):
    d=d.sort_values('frame.id');x=d.x.values;y=d.y.values
    if len(x)<30: continue
    k=np.ones(3)/3;vx=np.convolve(np.gradient(x,.1),k,'same');vy=np.convolve(np.gradient(y,.1),k,'same');s=np.hypot(vx,vy);i=2
    while i<len(x)-22:
        if 4<=s[i]<=8:
            hx,hy=vx[i]/s[i],vy[i]/s[i];hit=None
            for j in range(i+3,min(i+21,len(x)-2)):
                if s[j]>=3 and (vx[j]*hx+vy[j]*hy)/s[j]<=-.7: hit=j;break
            if hit:
                # last frame still at >=95% of speed in old heading
                a=i
                for m in range(i,hit):
                    if vx[m]*hx+vy[m]*hy>=.95*s[i]: a=m
                q=slice(a,hit+1);lat=(-hy*(x[q]-x[a])+hx*(y[q]-y[a]));rows.append((d.grp.iloc[0],s[i],(hit-a)*.1,s[q].min(),lat.max()-lat.min()));i=hit+5;continue
        i+=1
r=pd.DataFrame(rows,columns=['g','v0','secs','minsp','width']);print('REAL ~180 turns (one 2017 game, all plays): run 4-8 yd/s -> 3+ yd/s the other way');print('p90 width',r.groupby('g').width.quantile(.9).round(2).to_dict());print(r.groupby('g').agg(n=('v0','size'),v0=('v0','mean'),secs=('secs','median'),minsp=('minsp','median'),width=('width','median')).round(2))
# run defense
runs=P[(P.isSTPlay.astype(str).str.upper()=='FALSE')&P.PassLength.isna()&P.PassResult.isna()].index;out=[]
for pid in runs:
    d=t[t.playId==pid];e=d[d.event=='handoff']['frame.id']
    if e.empty: continue
    f0=e.iloc[0];car=None;w=d[(d['frame.id']==f0)&d.pos.isin(['RB','FB','WR'])];b=d[(d.team=='ball')&(d['frame.id']==f0)]
    if w.empty or b.empty: continue
    c=w.iloc[np.hypot(w.x-b.x.iloc[0],w.y-b.y.iloc[0]).values.argmin()];df=[z for z in ('home','away') if z!=c.team][0]
    for dt in (5,10,15,20,25):
        A=d[d['frame.id']==f0+dt];B=d[d['frame.id']==f0+dt+3];C0=A[A.nflId==c.nflId];C1=B[B.nflId==c.nflId]
        if C0.empty or C1.empty: continue
        a=A[A.team==df].set_index('nflId');bb=B[B.team==df].set_index('nflId')
        dd=np.hypot(a.x-C0.x.iloc[0],a.y-C0.y.iloc[0]);d1=np.hypot(bb.x-C0.x.iloc[0],bb.y-C0.y.iloc[0]).reindex(dd.index);back=a.pos.map(G).isin(['LB','DB'])
        out.append((dt/10,(d1-dd<-.3)[back].mean(),(a.s[back]).mean(),(dd<=5).sum(),dd[back].mean()))
o=pd.DataFrame(out,columns=['t','LB+DB closing','their speed','men within 5yd','LB+DB avg dist']);print('REAL runs after the handoff, n plays',len(runs));print(o.groupby('t').mean().round(2))
