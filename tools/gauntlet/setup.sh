#!/bin/sh
# Scratch copy for the Gauntlet planning sims: sh tools/gauntlet/setup.sh  (then cd /home/claude/gs). Never touches the game's own files.
set -e; R="$(cd "$(dirname "$0")/../.." && pwd)"; D=/home/claude/gs; mkdir -p $D; cp "$R"/*.js "$R"/*.json $D/; cp "$R"/tools/gauntlet/* $D/; cd $D; python3 patch.py
# game_length.py also wants a staged, instrumented site in $D/site: see the README entry of 12/28
