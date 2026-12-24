"""Top-down frames of real sim run plays. python3 tools/run_frames.py [seed] [count] [play] [give|keep|pass|scramble] [QB] [season] -> /tmp/run_frames.png"""
import json,subprocess,sys,os
from PIL import Image,ImageDraw
a=sys.argv[1:] or ['5','5'];d=os.path.dirname(os.path.abspath(__file__))
P=json.loads(subprocess.check_output(['node',d+'/run_frames.js']+a))
S=8;X0,X1,Y0,Y1=4,49,-9,15;W=int((X1-X0)*S);H=int((Y1-Y0)*S);TS=[.5,1.0,1.4,1.8,2.2,2.6,3.0];im=Image.new('RGB',(W*len(TS),(H+14)*len(P)),(30,90,45));D=ImageDraw.Draw(im)
for r,e in enumerate(P):
    K=e['trk'];ids=K['ids'];F=K['f'];oy=r*(H+14)
    D.text((3,oy+H),f"{e['play']} {(e.get('hole') or {}).get('side')} hole {(e.get('hole') or {}).get('d')} {e['result']} yards {e['yards']} lane {e.get('lane')} hand {K.get('hand')} keep {K.get('keep')} thr {K.get('thr')} end {K['end']} by {K.get('by')} moves {e.get('moves')}",fill='white')
    for c,t in enumerate(TS):
        i=min(len(F)-1,round(t/K['dt']));ox=c*W;px=lambda x,y:(ox+(x-X0)*S,oy+(Y1-y)*S)
        D.line([px(X0,0),px(X1,0)],fill='white');D.line([px(X1,Y0),px(X1,Y1)],fill='black');D.text((ox+3,oy+2),f"{min(t,K['end']):.1f}",fill='yellow')
        for j,k in enumerate(ids):
            x,y=F[i][j][0]/100,F[i][j][1]/100
            if not(X0<x<X1 and Y0<y<Y1):continue
            col='#ffd23f' if k==K.get('car') else '#7fb2ff' if k[0] in 'OQRWTF' else '#ff7a6a';p=px(x,y);D.ellipse([p[0]-5,p[1]-5,p[0]+5,p[1]+5],fill=col,outline='black')
            if k[0] in 'DLSC':D.text((p[0]-3,p[1]-5),k[-1] if k[0] in 'DL' else k[0],fill='black')
im.save('/tmp/run_frames.png');print(im.size)
