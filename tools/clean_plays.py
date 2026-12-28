#!/usr/bin/env python3
"""Clean look in the real game: plays real games headless, hands chosen snaps to the clean view and tiles stills, or just times and checks them.
  python3 tools/clean_plays.py --kind run --n 2 --at -1,-.2,0,.3,.7 --from end --out /tmp/c.jpg      kinds: run complete incomplete int sack scramble throwaway keep fumble td toss rpo big
  python3 tools/clean_plays.py --check 80        works out 80 snaps of every kind and reports crashes, sliding feet, men in the grass and where the ball ends
--from: start snap thr arr end tc mv (the first skill move) help (the second man in)
--temp 25 shows breath in the cold, --flash 1 the cameras in the stands. --wx and --temp also decide how the snaps are played; --kind slip = somebody who mattered lost his feet
--move juke|stiff|spin|truck|hurdle shows that move on a snap where the runner beat a man (the rarer ones hardly come up in a few games)
--qb 'Jalen Hurts 2022' puts him under center; kinds draw power sweep sneak boot are his own plays (h47)"""
import argparse, base64, functools, http.server, json, os, subprocess, tempfile, threading, cv2, numpy as np
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); a = argparse.ArgumentParser()
for k, d in dict(kind='run', at='0', out='/tmp/c.jpg', js='', post='', move='', qb='').items(): a.add_argument('--' + k, default=d)
a.add_argument('--from', dest='fr', default='end'); a.add_argument('--n', type=int, default=1); a.add_argument('--skip', type=int, default=0); a.add_argument('--check', type=int, default=0); a.add_argument('--games', type=int, default=3)
a.add_argument('--w', type=int, default=300); a.add_argument('--h', type=int, default=640); a.add_argument('--scale', type=float, default=1); a.add_argument('--cols', type=int, default=6); a.add_argument('--close', type=float, default=0); a.add_argument('--yaw', type=float, default=.5); a.add_argument('--seed', type=int, default=900); a.add_argument('--hud', type=int, default=0, help='1: draw through the game itself, scoreboard, dial and strip included'); a.add_argument('--time', default='night'); a.add_argument('--wx', default='clear'); a.add_argument('--field', default='classic'); a.add_argument('--home', type=int, default=1); a.add_argument('--who', default=''); a.add_argument('--tricks', type=int, default=8); a.add_argument('--cel', default='', help='the dance to show on a touchdown'); a.add_argument('--flat', type=float, default=2.6); a.add_argument('--only', type=int, default=0, help='hide everyone but the men in the move or the tackle')
a.add_argument('--temp', type=int, default=60); a.add_argument('--flash', type=float, default=0); A = a.parse_args(); SITE = tempfile.mkdtemp(prefix='gr-clean-'); subprocess.run(['sh', R + '/tools/clean_stage.sh', SITE], check=True, stdout=subprocess.DEVNULL)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=s.serve_forever, daemon=True).start()
SETUP = """
SAVE.speed=1;LGP().cos.field='FIELD';const o=E.schedule(gridRng(31),'pro')[2],f=(p,i)=>E.P.filter(q=>q.pos===p&&q.ovr>=80&&q.ovr<=90)[i],ts=E.allTS.filter(t=>t.ol>=74&&t.ol<=80)[3];
const my={QB:'QBN'?E.P.find(p=>p.name+' '+p.season==='QBN'):f('QB',3),RB:f('RB',5),WR1:f('WR',4),WR2:f('WR',9),TE:f('TE',2),FLEX:f('WR',14),FLEX2:f('RB',8),OL:{name:ts.city+' O-Line',pos:'OL',ovr:ts.ol,pb:ts.pb,rb:ts.rb,fk:ts.fk,season:ts.season}};
if(!SAVE.run)SAVE.run={diff:'pro',roster:my,mode:'full',sched:[],res:[]};show('game');setupView(my,o,'WEEK 3',o.fk,{time:'TIME',home:HOME,wx:'WX',temp:TEMP});cgGame();stopLoop();window.__L=[];
for(let i=0;i<GAMES;i++){const r=E.playAuto(gridRng(SEED+i),my,o,{diff:'pro',trk:true,wx:{wx:'WX',temp:TEMP,mph:'WX'==='wind'?20:7,dir:1+i,int:.6}});window.__L.push(...r.events.filter(e=>e.kind==='play'))}
window.__K={run:e=>e.type==='run'&&!e.kept&&!e.td&&!e.oob&&!e.loose&&e.trk&&e.trk.by,complete:e=>e.result==='complete'&&!e.td&&!e.oob&&!e.loose&&e.type==='pass',incomplete:e=>e.result==='incomplete'&&e.how!=='throwaway',throwaway:e=>e.how==='throwaway',int:e=>e.result==='int',sack:e=>e.result==='sack',scramble:e=>e.result==='scramble',keep:e=>!!e.kept,draw:e=>e.qbr==='draw',power:e=>e.qbr==='power',sweep:e=>e.qbr==='sweep',sneak:e=>e.qbr==='sneak',boot:e=>e.play==='pa_flood',slip:e=>!!e.slip,fumble:e=>e.loose==='fumble',td:e=>e.td&&e.type==='pass',tdrun:e=>e.td&&e.type==='run',toss:e=>/toss|sweep/.test(e.play||'')&&e.type==='run',big:e=>e.yards>18,moves:e=>e.trk&&e.trk.mv&&e.trk.mv.length>1,oob:e=>e.oob&&!e.td&&!e.trk.by,oobhit:e=>e.oob&&!e.td&&e.trk.by,toetap:e=>e.oob&&!e.td&&!e.trk.by&&e.type==='pass'&&e.trk.arr&&e.trk.end-e.trk.arr<.5,beat:e=>(e.trk.mv||[]).some(m=>m[4]),wrapped:e=>(e.trk.mv||[]).some(m=>!m[4]),gang:e=>e.gangN>2&&!e.td,batted:e=>e.how==='batted',run2:e=>e.type==='pass'&&(e.improv||e.boot)&&e.result==='complete',qbhit:e=>(e.trk.fl||[]).some(f=>f[0]==='QB'&&e.trk.thr&&Math.abs(f[1]-e.trk.thr)<.3),any:e=>1,ret:e=>e.trk&&e.retBy&&e.retTk,fumret:e=>e.loose==='fumble'&&e.retBy,tip:e=>e.loose==='tip'&&e.trk&&e.trk.rec,dtd:e=>e.dtd,ownrec:e=>e.loose==='fumble'&&!e.retBy&&e.recBy};
const R9=gridRng(77);for(const k of ['kneel','spike','flea','hook','philly','fakepunt','fakefg','fgood','fmiss','punt','tback'])__K[k]=e=>e.T===k;__K.lateral=e=>e.T==='hook'&&e.ladder;__K.fgcatch=e=>e.T==='fakefg'&&e.result==='complete';__K.tdany=e=>e.td&&!e.T;for(const k in __K){const f=__K[k],T=/^(kneel|spike|flea|hook|philly|fakepunt|fakefg|fgood|fmiss|punt|tback|lateral|fgcatch)$/.test(k);__K[k]=e=>{if(!T&&e.T)return false;try{return!!f(e)}catch(x){return false}}}
for(let i=0;i<TRN;i++){for(const k of ['flea','hook','philly','fakepunt','fakefg']){const st={down:k==='flea'?1:4,togo:k==='flea'||k==='hook'?10:2,yl:k==='philly'?88:k==='fakefg'?80:30+(i*7)%40,q:2,clock:400,lead:0},ts=o.def||{rush:78,cov:78,rund:78};const e=E.trickPlay(R9,my,{rush:78,cov:78,rund:78},st,k,1,0);Object.assign(e,{kind:'play',mine:true,T:k,down:st.down,togo:st.togo,yl:st.yl});e.td=e.yards>=100-st.yl&&!e.fumble&&e.result!=='int'&&e.result!=='incomplete';__L.push(e)}
__L.push({kind:'play',mine:true,T:'kneel',kneel:true,type:'run',result:'run',carrier:my.QB.name,yards:-1,down:1,togo:10,yl:40+i,abil:[],why:[]},{kind:'play',mine:true,T:'spike',spike:true,type:'pass',result:'incomplete',how:'spike',target:null,yards:0,down:1,togo:10,yl:55+i,abil:[],why:[]});
__L.push({kind:'kick',T:'fgood',mine:true,dist:28+i*7%30,ok:true},{kind:'kick',T:'fmiss',mine:true,dist:35+i*5%25,ok:false},{kind:'punt',T:'punt',mine:true,yl:22+i*3,net:38+i%12},{kind:'punt',T:'tback',mine:true,yl:52+i,net:49})}
return window.__L.length""".replace('QBN', A.qb).replace('GAMES', str(A.games)).replace('SEED', str(A.seed)).replace('TRN', str(A.tricks)).replace('TIME', A.time).replace('TEMP', str(A.temp)).replace('WX', A.wx).replace('FIELD', A.field).replace('HOME', 'true' if A.home else 'false')
CHECK = open(R + '/tools/clean_game_check.js').read() if os.path.exists(R + '/tools/clean_game_check.js') else ''
er = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_context(viewport={'width': A.w, 'height': A.h}, device_scale_factor=A.scale, service_workers='block').new_page()
    g.on('pageerror', lambda e: er.append(str(e) + str(getattr(e, 'stack', ''))[:300])); g.on('console', lambda m: m.type == 'error' and er.append(m.text[:300]))
    def ev(c):
        r = g.evaluate("async c=>{try{return await window.__gr(c)}catch(e){return{__err:String(e&&e.stack||e)}}}", "(async()=>{" + c + "})()")
        if isinstance(r, dict) and '__err' in r: raise RuntimeError(r['__err'][:1200])
        return r
    g.goto(f'http://127.0.0.1:{s.server_port}/index.html', wait_until='domcontentloaded'); g.wait_for_selector('#home.on', timeout=60000)
    ev("if(!await cgBoot())throw Error('no 3D view: '+JSON.stringify((SAVE.crash||[]).slice?.(-1)))"); print('snaps', ev(SETUP))
    if A.js: print(ev(A.js))
    if A.check:
        r = ev(CHECK.replace('__N__', str(A.check)))
        if r:
            for k, v in r['out'].items(): print(k.ljust(11), json.dumps(v).replace('"', ''))
            print('errors in the background work', r['err'], 'ms', r['ms'], 'snaps', sum(v['n'] for v in r['out'].values()), 'crashes', sum(v['fail'] for v in r['out'].values()))
    else:
        F = []
        for k in range(A.n):
            i = ev(f"""const L=__L.filter(e=>(cgCan(e)||cgKCan(e))&&__K['{A.kind}'](e)),e=L[{A.skip + k}];if(!e)return null;const mk='{A.move}';if(mk){{const m=e.trk.mv.find(m=>m[4])||e.trk.mv[0];m[1]=mk;e.trk.mv=[m]}}V.mine=true;V.los=e.yl;V.down=e.down;V.togo=e.togo;if('{A.cel}'){{window.celPick0=window.celPick0||celPick;celPick=()=>'{A.cel}'}}const h=cgKCan(e)?cgKick(e,e.yl):cgBuild(e);if(!h)throw Error('no play: '+(lsGet('gr_err')&&lsGet('gr_err').msg));await h.ready;for(const m of h.play.men)0;CG.show(h);V.cgc=h;window.__h=h;const c=h.clip;if({A.only}){{const m=c.MVS[0]||[],k=[h.play.car,h.play.by,h.play.bat,m[0],m[3],...c.HELP];for(const g of h.list)if(!k.includes(g.id))g.show(false)}}return{{play:e.play,yds:e.yards,res:e.result||e.type,by:h.play.by,car:h.play.car,kind:c.KIND,mode:h.play.mode,sn:c.SN,cel:c.CELT||0,rec:h.play.rec?h.play.rec.t:0,rk:h.play.rec?h.play.rec.id+' '+h.play.rec.k:'',lt:c.LT>1e8?0:c.LT,tip:h.play.tip?h.play.tip.t:0,thr:c.THR,arr:c.ARR,end:c.END,tc:c.TC,tend:c.TEND,dur:h.a.dur,mv:c.MVS.length?c.MVS[0][2]:c.TC,mvs:c.MVS.map(m=>m.join(' ')).join(),falls:c.FALLS.join(' | '),help:c.HELP.join(),rt:c.RT}}""")
            if not i: print('no more'); break
            print({x: round(y, 2) if isinstance(y, float) else y for x, y in i.items()}); base = {'start': 0, 'snap': i['sn'], 'thr': i['thr'], 'arr': i['arr'], 'end': i['end'], 'tc': min(i['tc'], i['tend']), 'mv': i['mv'], 'cel': i['cel'], 'rec': i['rec'], 'lt': i['lt'], 'tip': i['tip'], 'help': min(i['tc'], i['tend']) + .12}[A.fr]
            for t in A.at.split(','):
                T = base + float(t)
                if A.close: ev(f"""const h=__h,o={{still:1}};CG.draw({T},.01,o);const c=CG.pel['{A.who}'||h.play.bat||h.play.car],y={A.yaw},d={A.close};CG.cam.position.set(c[0]+Math.sin(y)*d,{A.flat},c[2]+Math.cos(y)*d);CG.cam.lookAt(c[0],1.3,c[2]);CG.cam.fov=38;CG.cam.updateProjectionMatrix();CG.cam.updateMatrixWorld();CG.again()""")
                elif A.hud:
                    ev(f"$('#game').classList.add('cg');V.mom=62;V.to=[3,2];V.score=[17,14];V.q=2;V.clock=412;V.skip=V.auto=false;V.replay=false;V.intro=null;V.dl=null;CG.reset();const a=__h.a;a.cg=__h;a.done=()=>0;V.metric=null;V.hud=null;for(let u=Math.max(0,{T}-1.2);u<={T}+.001;u+=.05){{const n=performance.now();V.sd=0;V.lt=n-50;V.ct=n-50;a.tw=Math.min(u,a.dur-.001);a.ln=n;V.anim=a;drawFrame(n)}}V.anim=null;V.cgc=__h")
                    d = ev("CG.again();const q=document.createElement('canvas');q.width=cv.width;q.height=cv.height;const z=q.getContext('2d');z.drawImage(CG.cvs,0,0,q.width,q.height);z.drawImage(cv,0,0);return q.toDataURL('image/jpeg',.92)"); im = cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]), np.uint8), 1); F.append(im); continue
                else: ev(f"CG.reset();const ce=__h.clip.CELT,ex=u=>({{still:1,flash:{A.flash},cel:ce!=null&&u>ce-.3?__h.play.car:null}});for(let u={T}-2;u<{T};u+=.1)if(u>=0)CG.draw(u,.1,ex(u));CG.draw({T},.01,ex({T}))")
                d = ev("CG.again();return CG.cvs.toDataURL('image/jpeg',.9)"); im = cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]), np.uint8), 1); cv2.putText(im, t, (6, 18), 0, .5, (255, 255, 255), 1, cv2.LINE_AA); F.append(im)
        while len(F) % A.cols and len(F) > A.cols: F.append(F[0] * 0)
        n = max(1, min(A.cols, len(F))); F and cv2.imwrite(A.out, np.vstack([np.hstack(F[i:i + n]) for i in range(0, len(F), n)])); print(A.out)
    if A.post: print(ev(A.post))
    print('prep ms', ev("return CG.ms.map(Math.round).join(' ')+' worker '+CG.worker"), 'errors', [e for e in er if 'GPU stall' not in e][:4]); b.close()
