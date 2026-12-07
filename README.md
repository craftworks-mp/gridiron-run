# Gridiron Run

Nick's NFL run-based draft sim (inspired by 82-0). Spin a Team + Era, draft a 7-slot offense, play a 17-game season and the playoffs in a full-screen broadcast view (look C2).

**Play / install:** https://craftworks-mp.github.io/gridiron-run/ → Chrome ⋮ → Install app.

## Files
- `index.html`: the game (draft, hub, broadcast game view, trade deadline, saves)
- `engine.js`: the sim engine (pure logic, also runs in Node)
- `data.json`: nflverse regular-season ratings, 1999-2026 (35 franchises, 8,228 player-seasons)
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app + offline cache (bump `VERSION` in sw.js when the file list changes)
- `tools/build_data.py`: rebuilds data.json from nflverse; `tools/calib.js`: engine calibration (`node tools/calib.js 7`)

## Status
- v1 (12/06): playable. Legacy Points bank per run; prestige math and Quick Season are wired but off until the v2 Legacy shop.
- v2 next: Defense Cards, scouting reports, Legacy shop + prestige.

Saves live in the browser on each device; move them with Home → Save code.
