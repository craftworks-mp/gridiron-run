"""Snap-jump check for every animation ship (card 20261211-side-gridiron-clip-tool-race).

python3 tools/snap_check.py [--how complete,run,...]
Forces each outcome on a live game (same harness as tools/anim_strip.py), samples every player's
position every 0.02 s and flags any step over 0.35 yd (faster than ~17 yd/s, so a teleport, not running)
and any jump over 1 yd at the snap. Exits 1 on any flag or page error.
"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOW = 's_complete,s_incomplete,s_sack,s_scramble,s_any,complete,run,sack,int,drop,throwaway,escape,covscr,improv,recheck,cutback,bounce,strip,bull,yacmove,redzone'
args = sys.argv[1:] or ['--how', HOW]
sys.exit(subprocess.call([sys.executable, '-u', os.path.join(ROOT, 'tools', 'anim_strip.py'), '--snap', '--out', '/tmp/gr-snap'] + args))
