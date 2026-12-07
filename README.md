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
- v1 (12/06): playable and live on Pages. Legacy Points bank per run; prestige math and Quick Season are wired but off until the v2 Legacy shop.
- Next, Build A (Desk card 20261206-side-gridiron-polish, approved): restyle every screen to the locked stills in `design/polish-r1/` (Barlow fonts in `fonts/`), illustrated 2D players with 6 animations, special draft cards (Pro Bowl / All-Pro / archetypes / Legend, tuned with `tools/card_sim.js`), update-ready banner, sound with mute, screen shake with an off toggle (no vibration), juicy moments, Settings tab.
- Then Build B: highlight replays, weather + night games, stat cards + records, pregame intro, stadium themes, Hall of Fame. Nick tests after Build B.
- v2 after that: Defense Cards, scouting reports, Legacy shop + prestige.

Saves live in the browser on each device; move them with Home → Save code.
