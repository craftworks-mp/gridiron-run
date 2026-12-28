#!/bin/sh
# The one list of what gets published. Used by the Pages deploy and by phone_check.py,
# so the check always tests the same files the live game has.  Usage: sh tools/stage_site.sh OUTDIR
set -e
cd "$(dirname "$0")/.."
mkdir -p "$1"
cp -r index.html sim.js engine.js meta.js hooks.js econ.js rig.js data.json coaches.json lines.json film.json highlights.json sw.js manifest.webmanifest icons fonts clean "$1"/
node tools/check_site.js "$1"
