"""Real NFL bursts and braking from the one public tracking game (KC at NE, 9/7/2017), the anchor for BODY in sim.js (12/23).
git clone --depth 1 https://github.com/nfl-football-ops/Big-Data-Bowl /tmp/bdb && python3 tools/ngs_bursts.py   (needs pandas)
Prints per position: seconds from 1.5 to 6 yd/s (fastest first), yards in the 2 s after, peak acceleration and braking over 0.5 s.
"""
import pandas as pd,numpy as np
D='/tmp/bdb/Data/'
t=pd.read_csv(D+'tracking_gameId_2017090700.csv',low_memory=False);pl=pd.read_csv(D+'players.csv').set_index('nflId').PositionAbbr
t['pos']=t.nflId.map(pl);G={'WR':'WR','TE':'TE','CB':'CB','FS':'S','SS':'S','DB':'S','S':'S','RB':'RB','MLB':'LB','OLB':'LB','ILB':'LB','LB':'LB','DE':'DL','DT':'DL','NT':'DL','T':'OL','G':'OL','C':'OL'}
t['g']=t.pos.map(G);B={};A={};S2={};DE={}
for(pid,n),d in t[t.g.notna()].groupby(['playId','nflId']):
    d=d.sort_values('frame.id').dropna(subset=['s']);s=d.s.values;x=d.x.values;y=d.y.values;g=d.g.iloc[0]
    if len(s)<15:continue
    a=(s[5:]-s[:-5])/.5;A.setdefault(g,[]).append(a.max());DE.setdefault(g,[]).append(-a.min())
    i=0
    while i<len(s)-1:
        if s[i]<=1.5 and s[i+1]>1.5:
            k=i
            while k<len(s)-1 and s[k]<6 and (k==i or s[k]>s[k-1]-.3):k+=1
            if s[k]>=6:
                B.setdefault(g,[]).append((k-i)*.1)
                if i+20<len(s):S2.setdefault(g,[]).append(np.hypot(x[i+20]-x[i],y[i+20]-y[i]))
            i=k+1
        else:i+=1
for g in A:
    b=B.get(g,[9]);z=S2.get(g,[0]);print(g.ljust(3),'bursts',len(b),'1.5->6: fastest %.1f p2 %.2f p5 %.2f p10 %.2f p25 %.2f'%(min(b),*np.quantile(b,[.02,.05,.1,.25])),'| yds in 2 s after 1.5: p90 %.1f max %.1f'%(np.quantile(z,.9),max(z)),'| peak accel over .5 s p90 %.1f p99 %.1f, braking p90 %.1f p99 %.1f'%(*np.quantile(A[g],[.9,.99]),*np.quantile(DE[g],[.9,.99])))
