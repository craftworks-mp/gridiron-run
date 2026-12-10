#!/usr/bin/env python3
"""Rig stills for Gridiron Run (graphics pass part 1): the new 2D human rig (rig.js) next to today's fig().

  python3 tools/rig_stills.py [--out DIR] [--scale 2]

Writes A-builds.png (4 real builds x 6 poses), B-turns.png (body turns for the broadcast camera),
C-field.png (field-size crop, now vs rig) and D-cards.png (card + Look editor size, visor close-ups).
fig() and its helpers are lifted from index.html at run time, so the 'now' column is always the live code.
"""
import argparse, functools, http.server, os, re, socket, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='/tmp/gr-rig')
ap.add_argument('--scale', type=float, default=2)
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

src = open(os.path.join(ROOT, 'index.html')).read()
def grab(start, end):
    i = src.index(start); j = src.index(end, i); return src[i:j]
legacy = '\n'.join([
    grab('function shade(', '\n'), grab('const lum=', '\n'), grab('const TEAMC=', '\n'),
    grab('function fig(', 'const kitC='), grab('const kitC=', '\n'), grab('const lkGear=', '\n')])
fonts = '\n'.join(re.findall(r'@font-face\{[^}]*\}', src))

PAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>FONTS
body{margin:0;background:#0d1117;color:#e8ecf2;font:600 14px BC,system-ui}
.sheet{padding:14px 16px;display:inline-block}h2{font:800 22px BC;margin:0 0 8px;letter-spacing:.5px}
.row{display:flex;gap:6px;align-items:flex-end}.lab{width:74px;font:700 13px BC;color:#9aa4b2}
.cell{background:linear-gradient(#1b2a1d,#13301b);border-radius:8px;position:relative}
.cap{font:700 12px BC;color:#9aa4b2;text-align:center;margin-top:2px}
</style><script src="/rig.js"></script><script>LEGACY</script></head><body></body>
<script>
const KIT=c=>kitC(c);const TEN=Object.assign(KIT(TEAMC.TEN),{logo:'T'}),JAX=Object.assign(KIT(TEAMC.JAX),{logo:'J'});
const PL={
 QB:{ht:76,wt:225,num:8,lk:{skin:'#e3b08a',hc:'#4a3020',hair:'short',beard:'stubble',vis:'clear',slv:'short',glv:'white',cleat:'#f2f2f2'}},
 RB:{ht:70,wt:215,num:22,lk:{skin:'#6c432c',hc:'#16110d',hair:'locks',beard:'none',vis:'smoke',slv:'bands',glv:'black',cleat:'#111',bandW:1}},
 WR:{ht:73,wt:195,num:11,lk:{skin:'#8d5a3b',hc:'#16110d',hair:'twists',beard:'stubble',vis:'gold',slv:'long',glv:'team',cleat:'team'}},
 OL:{ht:77,wt:315,num:77,cage:true,lk:{skin:'#c98e66',hc:'#4a3020',hair:'short',beard:'full',vis:'none',slv:'short',glv:'black',cleat:'#111'}}};
const legacyLk=(p)=>Object.assign({},p.lk,{bw:Math.max(.86,Math.min(1.34,1+(p.wt-215)/215*.62)),bh:Math.max(.93,Math.min(1.07,1+(p.ht-74)*.011))});
function canvas(w,h,parent,cap){const d=document.createElement('div');d.className='cell';const c=document.createElement('canvas');c.width=w*DPR;c.height=h*DPR;c.style.width=w+'px';c.style.height=h+'px';d.appendChild(c);
 const wrap=document.createElement('div');wrap.appendChild(d);if(cap){const t=document.createElement('div');t.className='cap';t.textContent=cap;wrap.appendChild(t)}parent.appendChild(wrap);const x=c.getContext('2d');x.scale(DPR,DPR);return x}
function sheet(id,title){const s=document.createElement('div');s.className='sheet';s.id=id;s.innerHTML='<h2>'+title+'</h2>';document.body.appendChild(s);return s}
function row(s,label){const r=document.createElement('div');r.className='row';r.style.marginBottom='8px';r.innerHTML='<div class="lab">'+label+'</div>';s.appendChild(r);return r}
const DPR=window.devicePixelRatio||1;
const R=(x,px,py,s,pos,o)=>rig(x,px,py,s,Object.assign({},TEN,PL[pos],o||{}));

// A: builds x poses (front 3/4, card-height camera)
{const s=sheet('A','A · Real builds x poses (rig, front 3/4 view)');
 const cols=[['ready',{QB:'set',RB:'set',WR:'set',OL:'stance3'}],['stride 1',{all:'run',ph:.9}],['stride 2',{all:'run',ph:2.6}],['action',{QB:'throw',RB:'carry',WR:'catch',OL:'block'}],['cut',{all:'cut'}],['tackled',{all:'tackled'}]];
 for(const pos of ['QB','RB','WR','OL']){const r=row(s,pos+'<br>'+Math.floor(PL[pos].ht/12)+"'"+PL[pos].ht%12+'" '+PL[pos].wt);
  for(const [cap,m] of cols){const x=canvas(150,190,r,pos==='QB'?cap:'');R(x,75,180,3.4,pos,{pose:m.all||m[pos],ph:m.ph||1.3,yaw:.55,cam:.14})}}}

// B: turns for the broadcast camera
{const s=sheet('B','B · Turning: back (offense view) → side → front (defense view)');
 const yaws=[[Math.PI,'back'],[Math.PI-.7,'back 3/4'],[Math.PI/2,'side'],[.7,'front 3/4'],[0,'front']];
 for(const [pos,pose,ph] of [['WR','run',.9],['QB','throw',0],['OL','block',0]]){const r=row(s,pos+' '+pose);
  for(const [y,cap] of yaws){const x=canvas(150,190,r,pos==='WR'?cap:'');R(x,75,176,3.5,pos,{pose,ph,yaw:y,cam:.3})}}}

// C: field crop at game size (camera behind the offense)
function field(x,W,H){const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#1f5a2a');g.addColorStop(1,'#2f7a37');x.fillStyle=g;x.fillRect(0,0,W,H);
 x.strokeStyle='#ffffff55';x.lineWidth=1.5;for(let i=0;i<7;i++){const y=40+i*i*7+i*30;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
 x.strokeStyle='#4aa3ff';x.lineWidth=2.5;x.beginPath();x.moveTo(0,248);x.lineTo(W,248);x.stroke()}
const FORM=[ // [pos,side,x,y,scale]  y grows toward the camera
 ['DB','d',40,150,.82],['DB','d',400,150,.82],['DB','d',170,118,.75],['DB','d',270,118,.75],['LB','d',150,192,.9],['LB','d',220,186,.88],['LB','d',290,192,.9],
 ['DL','d',138,236,1.0],['DL','d',190,234,1.0],['DL','d',250,234,1.0],['DL','d',302,236,1.0],
 ['WR','o',38,262,1.08],['WR','o',402,262,1.08],['OL','o',160,262,1.1],['OL','o',190,262,1.1],['OL','o',220,262,1.1],['OL','o',250,262,1.1],['OL','o',280,262,1.1],['TE','o',318,264,1.1],
 ['QB','o',214,312,1.28],['RB','o',220,352,1.38]];
const DEFB={DB:{ht:72,wt:195},LB:{ht:74,wt:240},DL:{ht:76,wt:295}};
const offOf=p=>p==='TE'?{ht:77,wt:255,num:87,lk:PL.OL.lk}:PL[p];
function drawField(x,mode){field(x,440,400);
 const list=FORM.map((f,i)=>({f,i})).sort((a,b)=>a.f[3]-b.f[3]);
 for(const {f:[pos,side,px,py,sc],i} of list){const off=side==='o';
  const base=off?Object.assign({},TEN,offOf(pos)):Object.assign({},JAX,DEFB[pos],{num:20+i,lk:{skin:['#8d5a3b','#e3b08a','#6c432c','#c98e66'][i%4],hair:'short',vis:i%3?'none':'smoke',glv:'black'}});
  if(mode==='now'){fig(x,px,py,sc*.92,Object.assign({},base,{tag:'',face:off?-1:1,arm:pos==='OL'||pos==='DL'?'stance':'set',lk:Object.assign(legacyLk(Object.assign({ht:74,wt:215},base)),base.lk),num:off?base.num:null}))}
  else if(mode==='rig'){rig(x,px,py,sc*.92,Object.assign({},base,{yaw:off?Math.PI:0,pose:pos==='OL'||pos==='DL'?'stance3':'set',cam:.32,cage:pos==='OL'||pos==='DL'}))}
  else{const p={QB:['throw',0,Math.PI+.35],RB:['run',1.2,Math.PI-.5],WR:['run',i*.9,Math.PI-.25],TE:['run',.4,Math.PI+.4],OL:['block',0,Math.PI],DL:['run',i,.2-(i%2)*.4],LB:['run',i*1.3,.35],DB:['run',i*.7,Math.PI/2*(px<220?-1:1)]}[pos];
   rig(x,px,py,sc*.92,Object.assign({},base,{pose:p[0],ph:p[1],yaw:p[2],cam:.32,cage:pos==='OL'||pos==='DL'}))}}}
{const s=sheet('C','C · Game size, broadcast camera');let r=row(s,'');r.querySelector('.lab').remove();
 drawField(canvas(440,400,r,'now (fig)'),'now');drawField(canvas(440,400,r,'rig · pre-snap'),'rig');r=row(s,'');r.querySelector('.lab').remove();drawField(canvas(440,400,r,'rig · mid-play'),'play');{const x=canvas(440,400,r,'rig · mid-play, camera 1.4x closer');x.translate(220,290);x.scale(1.4,1.4);x.translate(-220,-290);drawField(x,'play')}}

// D: card + Look editor sizes, visor close-ups
{const s=sheet('D','D · Card size (now vs rig) + helmet close-ups');
 const CP={QB:['throw','throw'],RB:['carry','carry'],WR:['catch','catch'],OL:['stance','stance3']};
 for(const who of ['now','rig']){const r=row(s,who==='now'?'now':'rig');
  for(const pos of ['QB','RB','WR','OL']){const x=canvas(180,210,r,who==='now'?pos:'');const p=PL[pos];
   if(who==='now')fig(x,95,196,3,Object.assign({},TEN,{tag:'',face:1,arm:CP[pos][0],sp:pos==='RB'?.9:0,ph:1.2,dir:-1,lk:legacyLk(p),num:p.num,ball:pos==='QB'}));
   else R(x,95,200,4.6,pos,{pose:CP[pos][1],ph:1.2,yaw:-.45,cam:.12})}}
 const r=row(s,'helmets');
 for(const [vis,y] of [['clear',0],['smoke',.6],['gold',-.6],['mirror',0],['none',1.2],['smoke',Math.PI-.5]]){const x=canvas(120,120,r,vis+(y>2?' · back':''));
  R(x,60,270,6.2,'WR',{pose:'set',yaw:y,cam:.1,lk:Object.assign({},PL.WR.lk,{vis,hair:vis==='none'?'locks':'twists'})})}}
// E: phone-zoom close-ups (what a zoomed screenshot shows)
{const s=sheet('E','E · Close-ups');const r=row(s,'');r.querySelector('.lab').remove();
 for(const [pos,pose,y,ph] of [['RB','carry',.55,1.3],['WR','catch',.55,0],['QB','throw',.55,0],['OL','stance3',Math.PI/2+.3,0],['WR','run',Math.PI-.5,.9]]){const x=canvas(230,330,r,pos+' '+pose);R(x,115,316,6,pos,{pose,ph,yaw:y,cam:.14})}}
window.__done=1;
</script></html>"""
PAGE = PAGE.replace('FONTS', fonts).replace('LEGACY', legacy)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={'width': 1400, 'height': 900}, device_scale_factor=A.scale)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.route('**/__rig.html', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        pg.goto(f'http://127.0.0.1:{port}/__rig.html')
        pg.wait_for_function('window.__done===1', timeout=15000)
        pg.evaluate('document.fonts.ready')
        for sid, name in [('A', 'A-builds'), ('B', 'B-turns'), ('C', 'C-field'), ('D', 'D-cards'), ('E', 'E-closeups')]:
            pg.locator('#' + sid).screenshot(path=os.path.join(A.out, name + '.png'))
        b.close()
finally:
    srv.shutdown()
print('errors:', len(errors))
for e in errors: print('  ' + e[:300])
print('out:', A.out)
