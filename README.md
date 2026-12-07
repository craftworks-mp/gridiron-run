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
- Special cards (replaced by Build C): one roll per spin, at most one special card in the pool. Odds per spin: Legend 1/24 (~1 per 3 drafts), All-Pro 1/12, Pro Bowl 1/8, archetype 1/8. Pro Bowl +2 to every rating, All-Pro +4, archetypes reshape a real season (e.g. WR Deep Threat speed +7, route +3, hands -3), Legend lifts two signature ratings (QB 84, OL 80, WR 89, TE 91, RB 93) and the rest +2. `node tools/card_tiers_sim.js 80 legend` (12/06): a Legend adds +2.5 to +2.9 wins per 17 on an average Pro roster (QB +2.94, WR +2.54, RB +2.80, OL +2.70; TE not simmed).
- Build B (12/06): player stats per game and per run (season leaders on the Run tab, Player of the Game on every final), a Record Book (single-game, single-run), career totals, a Trophy Room and a Hall of Fame (all 7 starters of a title team, tap for the card) on the Legacy tab; highlight replays after each game (best play in slow-mo + a 3-play reel, rebuilt from the real events); a ~4 s pregame intro (skippable); cosmetic game day: day / late / night kickoffs (prime-time and playoff games are at night), rain, snow (week 12+ and playoffs) and wind, home-color crowd, painted end zones and a midfield logo. Weather never changes the sim. Saves from Build A keep working (new fields start empty).
- Build C (12/07): draft + balance overhaul after Nick's first phone test (every team ended up 95-99s).
  - Ratings use a Madden-style scale: anything above 70 is squeezed (x0.75), so an average starter is ~72-76, a Pro Bowl season ~84, true elite 88-92. A 99 never comes from the draft alone.
  - Each spin shows every real contributor of that franchise-decade once (2 QB, 4 RB, 5 WR, 3 TE, 1 O-Line), picked by tenure, not rating. Each card has hidden rolls for which of his seasons there and its tier.
  - Blind draft: cards show only name, position and team. Season, tier and ratings flip into view after you draft.
  - Tiers are abilities now, not rating boosts. Pro Bowl (70+ season) = 1 ability, All-Pro (78+) = 2, Legend (82+, 3%) = 2 at 1.5x strength. Abilities fire in their situations (Clutch, Deep Ball, Escape Artist, Workhorse, Red Zone Threat, Pass-Pro Wall...) with a callout on the play.
  - Scout tokens: +1 per playoff win, banked across runs (max 5). One token shows a card's OVR range before you draft.
  - Balance (`node tools/draft_sim.js 200 pro`, 200 runs): a drafter with no knowledge averages 6.59 wins (12.5% playoffs, 1.0% titles); a fan who knows each player's average there gets 8.40 (33.5%, 2.0%); seeing every hidden card (what v1 allowed) gets 9.97 (57.5%, 7.5%). Pro opponents +3 (all difficulties shifted the same); playoff opponents eased so a title is winnable.
- Build D (12/07): games play like a broadcast now.
  - Season in 4 sections (Opening Stretch, Midseason, Deadline, Stretch Run), each ending in a recap (W/L grid, record, longest streak, point diff, biggest win). Up to 6 marquee games a season (prime time, rivalries, the finale) are played live; any other week can be watched, or simmed to the next stop (marquee game, trade deadline or end of the section).
  - ~2-min broadcast: key drives (Q4 within 8 with 7 minutes or less, two-minute drills, overtime) play every snap; other drives are look-ins that show only touchdowns, turnovers, big plays, Defense Card snaps and 4th-down tries. About 2.5 min at 1x, ~1.3 at 2x. Settings → Full games shows every snap.
  - Read & React and per-play calls are gone. Inputs pause the game: coach calls with real odds (4th down, PAT or 2-pt from Q3 on, onside kick when trailing late, hurry-up) worked out by replaying the snap 80 times on a side stream; Defense Cards (All-Out Blitz, Cover 2 Shell, Stack the Box, Robber, QB Spy), a hand of 4 a game, playable on their key downs with their likely call shown. Sims use the same AI coach and DC.
  - Real plays: formations (shotgun, singleback, I-form, jumbo, trips, empty), a 4-man rush or a 5-6 man blitz (~25%), O-line engaged with the D-line, a pocket that collapses when pressure wins, a full route tree (slant, out, curl, drag, dig, post, corner, go, seam, flat, wheel) with the target's route drawn, contested catches, cutbacks, broken tackles and gang tackles; a short pre-snap shift into the formation. Players who fire an ability glow (a speed trail for Deep Threat, Home Run, YAC and Seam; a blue ring for line abilities).
  - TDs are 6 + PAT or 2-pt now. Balance (`node tools/draft_sim.js 200 pro`): random 6.46 wins (13.5% playoffs, 1.0% titles), fan 8.19 (33.0%, 2.0%), all-seeing 9.69 (51.0%, 5.5%), within noise of Build C.
- Build E (12/07): franchise layer between games.
  - Staff: after the draft, hire an OC, DC and special teams coach from 3 candidates each (1★ free, 2★ $4M, 3★ $8M out of a $14M starting budget). OC traits: Air Raid, Ground Game, QB Whisperer, Schemer. The DC adds +1 team D per ★, plus Blitz Happy, Ball Hawk, Run Stopper or Card Shark (5th Defense Card). ST: Big Leg, Onside Wizard, Field Flipper.
  - Game plan + practice: a scouting report on each opponent (pass rush, coverage, run D vs the league's 70; their pass rate, deep lean, and their top playmaker with Film Room 2). Plans: let the OC call it (best fit), Balanced, Air it out, Ground & pound, Quick game; a plan that fits their weak spot adds +1 to +4 to the matching ratings, a bad fit −1. Practice: pass protection, route running, ball security, defense prep or a light week (+2 chemistry). Both carry over, sims included.
  - Chemistry (±2 to the whole offense; wins +4, losses −3, a Big Move chemistry trade −6) and hype (raises the budget check each game).
  - Facilities: Training Complex, Film Room, Defensive Facility, Fan Experience, 3 levels each at $8M/$18M/$30M ($224M for all). Games pay $1-3M plus $1M per 25 hype (+$4M a playoff win), so a great season buys about a third of the tree.
  - Effect check (40 rosters × 17 Pro games, auto): base 7.95 wins; typical managed boosts (+1 offense, +2 D) 9.88; strong (+3, +5) 11.65.
  - Watched sims (⏩ SIM on a marquee game) now let the DC play Defense Cards, the same as headless sims.
- Next: Nick tests Build E; then F (hooks + meta), G (split spin reveal + visual pass).
- v2 after that: Defense Cards, scouting reports, Legacy shop + prestige.

Saves live in the browser on each device; move them with Home → Save code.
