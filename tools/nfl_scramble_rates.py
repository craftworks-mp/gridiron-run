"""Real scramble and sack rates by QB, down, play action, RPO and out of the pocket (nflverse pbp + FTN charting, 2022-24).
First: pip install --break-system-packages pandas pyarrow, then curl into /tmp/nv/ from github.com/nflverse/nflverse-data/releases/download/:
pbp/play_by_play_<y>.parquet -> pbp<y>.parquet, ftn_charting/ftn_charting_<y>.parquet -> ftn<y>.parquet"""
import pandas as pd
D=[]
for y in(2022,2023,2024):
    p=pd.read_parquet(f'/tmp/nv/pbp{y}.parquet',columns=['game_id','play_id','season','season_type','qb_dropback','qb_scramble','sack','pass_attempt','rushing_yards','yards_gained','down','ydstogo','passer_player_name','rusher_player_name','name','rush_attempt','qb_kneel','two_point_attempt','out_of_bounds'])
    try:
        f=pd.read_parquet(f'/tmp/nv/ftn{y}.parquet'); f=f.rename(columns={'nflverse_game_id':'game_id','nflverse_play_id':'play_id'}); keep=[c for c in['game_id','play_id','is_play_action','is_rpo','is_qb_out_of_pocket','is_screen_pass'] if c in f]; p=p.merge(f[keep],on=['game_id','play_id'],how='left')
    except Exception as e: print(y,e)
    D.append(p)
d=pd.concat(D); q=d[(d.qb_dropback==1)&(d.two_point_attempt!=1)]
r=lambda x:f"n {len(x)} scramble {100*x.qb_scramble.mean():.1f}% yds {x[x.qb_scramble==1].yards_gained.mean():.1f} sack {100*x.sack.mean():.1f}%"
print('REAL all',r(q)); print('scrambles out of bounds',round(100*q[q.qb_scramble==1].out_of_bounds.mean(),1),'%')
for c in['is_play_action','is_rpo','is_qb_out_of_pocket']:
    if c in q:
        for v in(True,False): print(c,v,r(q[q[c]==v]))
for a in(1,2,3): print('down',a,r(q[q.down==a]))
print('3rd & 7+',r(q[(q.down==3)&(q.ydstogo>=7)]))
g=q.groupby('name').agg(n=('qb_scramble','size'),s=('qb_scramble','mean'),k=('sack','mean')); g=g[g.n>=500].sort_values('s'); print((g.assign(s=(100*g.s).round(1),k=(100*g.k).round(1))).to_string())
