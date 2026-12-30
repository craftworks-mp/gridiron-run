#!/usr/bin/env python3
"""3D pictures for the off-field v3 stills: python3 design/off-field-v3/render.py OUTDIR [name,name]."""
import base64, functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(os.path.dirname(H)); OUT = sys.argv[1]; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None; os.makedirs(OUT, exist_ok=True)
S = tempfile.mkdtemp(prefix='gr-v3-'); subprocess.run(['sh', R + '/tools/stage_site.sh', S], check=True, stdout=subprocess.DEVNULL); shutil.copy(H + '/lab.js', S)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=S)); threading.Thread(target=s.serve_forever, daemon=True).start(); er = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_context(viewport={'width': 412, 'height': 915}, service_workers='block').new_page()
    g.on('pageerror', lambda e: er.append(str(e))); g.on('console', lambda m: m.type == 'error' and er.append(m.text[:300]))
    g.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded'); g.wait_for_selector('#home.on', timeout=60000)
    K = json.loads(g.evaluate("c=>window.__gr(c)", """(()=>{const L={brees:['Drew Brees',2011],lynch:['Marshawn Lynch',2012],fitz:['Larry Fitzgerald',2008],andre:['Andre Johnson',2009],witten:['Jason Witten',2010],calvin:['Calvin Johnson',2011],rice:['Ray Rice',2009],garcia:['Jeff Garcia',2008],caddy:['Cadillac Williams',2008],bryant:['Antonio Bryant',2008],graham:['Earnest Graham',2008],hilliard:['Ike Hilliard',2008],clayton:['Michael Clayton',2008],brady:['Tom Brady',2007],moss:['Randy Moss',2007],manning:['Peyton Manning',2004],lt:['LaDainian Tomlinson',2006],peterson:['Adrian Peterson',2012],gonzalez:['Tony Gonzalez',2008],dunn:['Warrick Dunn',2008]},o={};
      const team=(fk,x)=>Object.assign(kitBase('home',TEAMC[fk]),x),TK={garcia:'TB',caddy:'TB',bryant:'TB',graham:'TB',hilliard:'TB',clayton:'TB',dunn:'TB',brady:'NE',moss:'NE',brees:'NO',lynch:'SEA',fitz:'ARI',andre:'HOU',witten:'DAL',calvin:'DET',rice:'BAL',manning:'IND',lt:'SD',peterson:'MIN',gonzalez:'KC'};
      const X={TB:{hel:'#b8b2a6',decal:'wing',hfin:'flake',stripes:'double',decC:'#d50a0a',mask:'#1b1d25'},NE:{hel:'#c9ced6',decal:'star',stripes:'double',mask:'#c60c30',decC:'#c60c30'}};
      for(const k in L){const p=E.P.find(q=>q.name===L[k][0]&&q.season===L[k][1]);o[k]=cgKit(TK[k]?team(TK[k],X[TK[k]]||{}):teamKit('home'),lookOf(p,null,p.pos),'#fff')}
      const w=lookOf(null,'YOU|WR1','WR');for(const id in UPAL)o['u_'+id]=Object.assign(cgKit(kitBase('home',UPAL[id]),w,'#fff'),{num:'1',name:''});o.ol=cgKit(teamKit('home'),Object.assign(lookOf(null,'YOU|OL','OL'),{num:74,bw:1.24}),'#fff');o.ol2=Object.assign({},o.ol,{num:'68'});return JSON.stringify(o)})()"""))
    json.dump(K, open(OUT + '/kits.json', 'w'))
    g.evaluate("Promise.all(['italic 800','800','700','italic 700','600'].map(w=>document.fonts.load(w+' 100px BC','ABC 0123')))"); g.add_script_tag(type='module', content="import './lab.js'"); g.wait_for_function('window.labReady', timeout=60000)
    exec(open(H + '/shots.py').read()); pos = json.load(open(OUT + '/pos.json')) if os.path.exists(OUT + '/pos.json') else {}
    for name, (fn, o) in shots(K).items():
        if ONLY and name not in ONLY: continue
        t = time.time(); r = g.evaluate('([f,o])=>lab[f](o)', [fn, o]); u = r['u'] if isinstance(r, dict) else r
        if isinstance(r, dict): pos[name] = r['at']
        open(f"{OUT}/{name}.{'jpg' if 'jpeg' in u[:20] else 'png'}", 'wb').write(base64.b64decode(u.split(',')[1])); print(name, round(time.time() - t, 1), 's')
    json.dump(pos, open(OUT + '/pos.json', 'w')); print('errors', [e for e in er if 'GPU stall' not in e][:6]); b.close()
