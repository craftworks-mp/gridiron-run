"""Stills of the pull-back kick screen: at rest and pulled back, with a real drag. python3 tools/kick_still.py [out dir]"""
import functools,http.server,os,socket,subprocess,sys,tempfile,threading
from playwright.sync_api import sync_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));out=sys.argv[1] if len(sys.argv)>1 else '/tmp/kick';os.makedirs(out,exist_ok=True)
T=tempfile.mkdtemp();subprocess.run(['sh',R+'/tools/stage_site.sh',T],check=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=T));threading.Thread(target=s.serve_forever,daemon=True).start();errs=[]
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_context(viewport={'width':412,'height':915},is_mobile=True,has_touch=True,service_workers='block').new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{s.server_port}/index.html');pg.wait_for_selector('#home.on',timeout=60000)
    for d,w in ((28,-4),(47,11),(55,-13)):
        pg.evaluate("([d,w])=>window.__gr(`V={skip:false,auto:false,score:[0,0],env:null,hl:[]};window.__a=null;$('#home').classList.remove('on');$('#game').classList.add('on');(()=>{const M=E.fgMeter(${d},52,${1.02-(d-20)*.012},${w},false);askFG(Object.assign({dist:${d},g:null},M)).then(a=>window.__a=[a,E.fgFlight(M,${d},a,Math.random)])})();1`)",[d,w]);pg.wait_for_timeout(300)
        r=pg.evaluate("()=>{const r=document.querySelector('#fgC').getBoundingClientRect();return[r.left+r.width/2,r.top+196]}");pg.locator('#prompt').screenshot(path=f'{out}/rest{d}.png')
        pg.mouse.move(*r);pg.mouse.down();pg.mouse.move(r[0]+w*.8,r[1]+d*1.85,steps=8);pg.wait_for_timeout(100);pg.locator('#prompt').screenshot(path=f'{out}/pull{d}.png');pg.mouse.up();pg.wait_for_timeout(400);print(d,w,pg.evaluate("()=>window.__a"))
    b.close()
print('errors',errs);s.shutdown()
