#!/bin/sh
# Try other values of the screen and boot knobs (SC in sim.js) without touching the file: copies the game to /tmp, swaps them in and prints the plays that match.
#   sh tools/sc_sweep.sh "stalk:0.45 wait:2.3" "^(tunnel|slip)" 150
R=$(cd "$(dirname "$0")/.." && pwd); D=$(mktemp -d /tmp/sc-XXXXXX); mkdir -p "$D/tools"; cp "$R"/*.js "$R"/*.json "$D/"; cp "$R"/tools/*.js "$D/tools/"
for kv in $1; do sed -i "/^  const SC = {/s/\b${kv%%:*}: [0-9.-]*/${kv%%:*}: ${kv#*:}/" "$D/sim.js"; done
echo "== $1"; node "$D/tools/away_by_play.js" "${3:-150}" | grep -E "$2" | cut -c1-150; rm -rf "$D"
