# How long a live game really takes, on a virtual clock with the 3D drawing skipped. Needs a staged site in /home/claude/gs/site (sh tools/stage_site.sh DIR) with two edits in index.html:
# 1) in cgReady(h): if(!h.clip){window.__w=(window.__w||0)+1;const z=()=>{window.__w--};h.ready.then(z,z)}   (the clock waits while a clip is prepared)
# 2) after "PCL=CLN;" in drawFrame: count frames where CG is on and CLN is false into window.__fr={n,old,runs:[{w,c}]}   (finds the old look)
# python3 game_length.py SPEED FULL(0/1) SKIP(0/1) GAMES
import functools,http.server,threading,sys,json,time
from playwright.sync_api import sync_playwright
SPEED=float(sys.argv[1]);FULL=sys.argv[2]=='1';SKIP=sys.argv[3]=='1';G=int(sys.argv[4])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='/home/claude/gs/site'));threading.Thread(target=s.serve_forever,daemon=True).start()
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
    ev("""window.__sn={n:0,key:0,drv:0,kd:0,fast:0};const s0=showEv;showEv=async e=>{const S=window.__sn;if(e.kind==='drive'){S.drv++;if(e.key)S.kd++}const a=performance.now();const r=await s0(e);const d=performance.now()-a;if(e.kind==='play'){S.n++;if(V&&!V.cond)S.key++}if(V){const k=V.cond?'tFast':'tKey';S[k]=(S[k]||0)+d}return r}""")
    for g in range(G):
        ev("window.__fr=null;Object.assign(window.__sn,{n:0,key:0,drv:0,kd:0,tFast:0,tKey:0});window.__p=0")
        ev("playGame(false)")
        r=pg.evaluate("""async sk=>{const q=c=>document.querySelector(c);let last=0,stuck=0,t0=null;const st=()=>{const P=q('#prompt');if(P&&P.classList.contains('on')){const b=[...document.querySelectorAll('#prompt button')].find(x=>!x.disabled);window.__p++;if(b)b.click();if(q('#fgC')){stuck++;if(stuck>200)return true}else stuck=0}
          if(sk&&performance.now()-last>25000){last=performance.now();const s=q('#skip');s&&s.click()}return q('#fin').classList.contains('on')};const a=await window.__virt(1,()=>true);const e=await window.__virt(4e6,st);return{sec:(e-a)/1000,stuck,p:window.__p}}""",SKIP)
        f=ev("return window.__fr");c={}
        for x in (f or {}).get('runs',[]):c.setdefault(x['w'],[]).append(x['c'])
        print(json.dumps({'speed':SPEED,'full':FULL,'skip':SKIP,**r,'snaps':ev('return window.__sn'),'score':ev('return V&&V.score'),'frames':f and [f['old'],f['n']]}))
        for k,v in sorted(c.items(),key=lambda z:-sum(z[1]))[:14]:print('   OLD',k,'times',len(v),'frames',sum(v))
        sys.stdout.flush()
        if r['stuck']>200:break
        ev("$('#fin').classList.remove('on');$('#prompt').classList.remove('on');V=null;SAVE.run.res=[];hub();return 1")
    print('errs',er[:4],ev("return window.__e&&window.__e.slice(0,3)"));b.close()
