# How long a live game really takes, on a virtual clock with the 3D drawing skipped, and how many frames had no 3D picture (h46: must be only the loading screen).
# It stages the real site itself. python3 tools/gauntlet/game_length.py SPEED FULL(0/1) DOUBLE(0/1, the double arrow) GAMES
import os,subprocess,tempfile
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));SITE=tempfile.mkdtemp(prefix='gr-len-');subprocess.run(['sh',ROOT+'/tools/stage_site.sh',SITE],check=True,stdout=subprocess.DEVNULL)
_s=open(SITE+'/index.html').read()
for _a,_b in [("function cgReady(h){","function cgReady(h){if(!h.clip){window.__w=(window.__w||0)+1;const z=()=>{window.__w--};h.ready.then(z,z)}"),("PCL=CLN;","PCL=CLN;{const F=window.__fr||(window.__fr={n:0,old:0,runs:[]});F.n++;if(!CLN){F.old++;const w=(LASTEV&&LASTEV.kind||'')+(V.intro?' intro':'')+(V.load?' load':''),l=F.runs[F.runs.length-1];if(l&&l.w===w)l.c++;else F.runs.push({w,c:1})}}")]:
    assert _s.count(_a)==1,_a; _s=_s.replace(_a,_b)
open(SITE+'/index.html','w').write(_s)
import functools,http.server,threading,sys,json,time
from playwright.sync_api import sync_playwright
SPEED=float(sys.argv[1]);FULL=sys.argv[2]=='1';SKIP=sys.argv[3]=='1';G=int(sys.argv[4])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=SITE));threading.Thread(target=s.serve_forever,daemon=True).start()
INIT="""(()=>{const rst=setTimeout.bind(window),rct=clearTimeout.bind(window),rp=performance.now.bind(performance),rr=requestAnimationFrame.bind(window);let on=false,vt=0,id=1e9;const T=new Map();let R=[];
window.setTimeout=(f,d,...a)=>{if(!on)return rst(f,d,...a);const k=id++;T.set(k,{f,at:vt+(+d||0),a});return k};window.clearTimeout=k=>{if(T.has(k))T.delete(k);else rct(k)};
performance.now=()=>on?vt:rp();window.requestAnimationFrame=f=>{if(!on)return rr(t=>f(on?vt:t));R.push(f);return 1};
const y=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>r();c.port2.postMessage(0)});
window.__virt=async(maxMs,stop)=>{if(!on){vt=rp();on=true}const e=vt+maxMs;while(vt<e){if(window.__w>0){await new Promise(r=>rst(r,4));continue}vt+=33;for(const[k,q]of[...T])if(q.at<=vt){T.delete(k);try{q.f(...q.a)}catch(x){(window.__e=window.__e||[]).push(String(x))}}await y();const L=R;R=[];for(const f of L)f(vt);await y();if(stop())break}return vt}})()"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);pg=b.new_context(viewport={'width':412,'height':915},is_mobile=True,has_touch=True,service_workers='block').new_page();pg.add_init_script(INIT);er=[]
    pg.on('pageerror',lambda e:er.append(str(e)[:200]))
    def ev(c):
        r=pg.evaluate("c=>{try{return window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}","(()=>{"+c+"})()")
        if isinstance(r,dict) and '__err' in r: raise RuntimeError(r['__err'][:600])
        return r
    pg.goto(f'http://127.0.0.1:{s.server_port}/index.html',wait_until='domcontentloaded');pg.wait_for_selector('#home.on',timeout=60000)
    ev(f"SAVE.speed={SPEED};SAVE.set.full={'true' if FULL else 'false'};save();newRun('pro','full',{{}})")
    for _ in range(60):
        if ev("return !openSlots().length"):break
        ev("if(!SAVE.run.spin)doSpin()")
        while not ev("return !spinning"):time.sleep(.05)
        last=ev("return openSlots().length===1&&shown.length>0");ok=ev("if(!shown.length){SAVE.run.spin=null;return false}pickP(shown[0]);return true")
        if ok and last:pg.click('#cmX');break
        if ok:ev("closeModal()")
    try:pg.wait_for_selector('#modal.on #cpGo',timeout=3000);pg.click('#cpGo')
    except Exception:pass
    pg.wait_for_selector('#hub.on')
    if pg.query_selector('#frHire'):pg.click('#frHire');pg.click('#hireGo')
    t0=time.time()
    while not ev("return !!CG3") and time.time()-t0<60:time.sleep(.2)
    ev("CG3.draw=()=>!!(V&&V.cgc&&V.cgc.clip);return 1")
    ev("""window.__sn={n:0,key:0,drv:0,kd:0,fast:0};const s0=showEv;showEv=async e=>{const S=window.__sn;if(e.kind==='drive'){S.drv++;if(e.key)S.kd++}const a=performance.now();const r=await s0(e);const d=performance.now()-a;if(e.kind==='back'){S.back=(S.back||0)+d;S.nb=(S.nb||0)+1}if(e.kind==='late')S.late=(S.late||0)+1;S.nd=V&&V.nd||0;if(e.kind==='play'){S.n++;if(V&&!V.cond)S.key++}if(V){const k=V.cond?'tFast':'tKey';S[k]=(S[k]||0)+d}return r}""")
    if os.environ.get('TRACE'):ev("""window.__an=[];const a0=animate;animate=async a=>{const t=performance.now(),r=SPD();const x=await a0(a);window.__an.push([a.meta.type,a.dur,a.meta.pre||0,(performance.now()-t)/1000,r]);return x};const w0=cgReady;return 1""")
    for g in range(G):
        ev("window.__fr=null;Object.assign(window.__sn,{n:0,key:0,drv:0,kd:0,tFast:0,tKey:0,back:0,nb:0,late:0});window.__p=0")
        ev("playGame(false)")
        r=pg.evaluate("""async sk=>{const q=c=>document.querySelector(c);let last=0,stuck=0,t0=null;const st=()=>{const P=q('#prompt');if(P&&P.classList.contains('on')){const b=[...document.querySelectorAll('#prompt button')].find(x=>!x.disabled);window.__p++;if(b)b.click();if(q('#fgC')){stuck++;if(stuck>200)return true}else stuck=0}
          if(sk&&window.__gr('V&&!V.intro&&!V.x2&&V.cgc&&LASTEV&&LASTEV.kind==="play"'))q('#skip').click();return q('#fin').classList.contains('on')};const a=await window.__virt(1,()=>true);const e=await window.__virt(4e6,st);return{sec:(e-a)/1000,stuck,p:window.__p}}""",SKIP)
        if os.environ.get('TRACE'):
            A=ev('return window.__an');n=len(A);print('anims',n,'dur',round(sum(x[1] for x in A)/n,2),'pre',round(sum(x[2] for x in A)/n,2),'took',round(sum(x[3] for x in A)/n,3),'rate',round(sum(x[4] for x in A)/n,1),A[5:9])
        f=ev("return window.__fr");c={}
        for x in (f or {}).get('runs',[]):c.setdefault(x['w'],[]).append(x['c'])
        print(json.dumps({'speed':SPEED,'full':FULL,'skip':SKIP,**r,'snaps':ev('return window.__sn'),'score':ev('return V&&V.score'),'frames':f and [f['old'],f['n']]}))
        for k,v in sorted(c.items(),key=lambda z:-sum(z[1]))[:14]:print('   OLD',k,'times',len(v),'frames',sum(v))
        sys.stdout.flush()
        if r['stuck']>200:break
        ev("$('#fin').classList.remove('on');$('#prompt').classList.remove('on');V=null;SAVE.run.res=[];hub();return 1")
    print('errs',er[:4],ev("return window.__e&&window.__e.slice(0,3)"));b.close()
