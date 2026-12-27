#!/bin/sh
# The whole game with the clean look on, as a private test page. The live game never gets these files until the last chat.
#   sh tools/clean_stage.sh OUTDIR
set -e
cd "$(dirname "$0")/.."
sh tools/stage_site.sh "$1"
rm -f "$1"/sw.js "$1"/manifest.webmanifest
cp -r clean "$1"/
python3 - "$1/index.html" <<'P'
import sys,re
f=sys.argv[1];s=open(f).read()
a='<script src="sim.js';assert s.count(a)==1
s=s.replace(a,'<script>window.CLEANTEST=1</script>\n'+a)
s=re.sub(r'<link rel="manifest"[^>]*>\n?','',s)
s=re.sub(r'<title>.*?</title>','<title>Gridiron clean game</title>\n<meta name="claude:search" content="A private test build of a football team game: draft an offense, play a season and watch each play in a clean 3D stadium with stylized players. Same game as the main one, with the new field view switched on.">',s,count=1)
s,n=re.subn(r"\?v='\+BUILD","'",s);assert n>=1
s=re.sub(r'\?v=h\d+"','"',s)
# the test page shows the frame rate, how long each play takes to get ready, and how often the game had to wait for one
a="const CGwant=";assert s.count(a)==1
s=s.replace(a,"if(window.CLEANTEST)setTimeout(()=>{if(SAVE.set.fps==null){SAVE.set.fps=true;save()}cgBoot()},1200);const CGwant=")
open(f,'w').write(s)
P
