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
- Build A (12/06, this PR): every screen restyled to the locked stills (Barlow fonts, 4-tab bar Home / Run / Legacy / Settings), illustrated 2D players on the field and on cards (stance, run, throw, catch, tackle, dive, plus a TD celebration), slot-machine draft reel, trading cards with count-up rating bars, special draft cards, sound with mute, screen shake with an off toggle (no vibration), TD + title confetti, and an Update ready banner (a new version waits until you tap it).
- Special cards: one roll per spin, at most one special card in the pool. Odds per spin: Legend 1/24 (~1 per 3 drafts), All-Pro 1/12, Pro Bowl 1/8, archetype 1/8. Pro Bowl +2 to every rating, All-Pro +4, archetypes reshape a real season (e.g. WR Deep Threat speed +7, route +3, hands -3), Legend lifts two signature ratings (QB 84, OL 80, WR 89, TE 91, RB 93) and the rest +2. `node tools/card_tiers_sim.js 80 legend` (12/06): a Legend adds +2.5 to +2.9 wins per 17 on an average Pro roster (QB +2.94, WR +2.54, RB +2.80, OL +2.70; TE not simmed).
- Build B (12/06): player stats per game and per run (season leaders on the Run tab, Player of the Game on every final), a Record Book (single-game, single-run), career totals, a Trophy Room and a Hall of Fame (all 7 starters of a title team, tap for the card) on the Legacy tab; highlight replays after each game (best play in slow-mo + a 3-play reel, rebuilt from the real events); a ~4 s pregame intro (skippable); cosmetic game day: day / late / night kickoffs (prime-time and playoff games are at night), rain, snow (week 12+ and playoffs) and wind, home-color crowd, painted end zones and a midfield logo. Weather never changes the sim. Saves from Build A keep working (new fields start empty).
- Next: Nick tests on his phone.
- v2 after that: Defense Cards, scouting reports, Legacy shop + prestige.

Saves live in the browser on each device; move them with Home → Save code.
