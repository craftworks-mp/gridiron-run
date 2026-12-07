# Gridiron Run

Nick's NFL run-based draft sim (inspired by 82-0). Spin a Team + Era, draft a 7-slot offense, play a 17-game season and the playoffs in a full-screen broadcast view (look C2).

**Play / install:** https://craftworks-mp.github.io/gridiron-run/ → Chrome ⋮ → Install app.

## Files
- `index.html`: the game (draft, hub, broadcast game view, trade deadline, saves)
- `engine.js`: the sim engine (pure logic, also runs in Node)
- `meta.js`: Build F meta logic (per-player stat tracking, mastery, season awards, season goals), shared by the game and `tools/meta_sim.js`
- `data.json`: nflverse regular-season ratings, 1999-2026 (35 franchises, 8,228 player-seasons)
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app + offline cache (bump `VERSION` in sw.js when the file list changes)
- `tools/build_data.py`: rebuilds data.json from nflverse; `tools/calib.js`: engine calibration (`node tools/calib.js 7`)
- `tools/phone_check.py`: one-command phone check (`python3 tools/phone_check.py [--out DIR] [--quick] [--no-live]`): plays a seeded run end to end in a phone-sized browser (shop perks, draft, Training Camp, staff, one live game answering every prompt, the rest as sims, run end, Legacy, shop, collection, player pages, NFL Stats, prestige), saves ~18 screenshots and prints errors + counts. Uses the page's `window.__gr` test hook.
- `tools/meta_sim.js`: award, mastery, goal and Training Camp calibration (`node tools/meta_sim.js 100 pro`)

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
- Build F part 1 (12/07): hooks + meta.
  - Collection (Legacy → Collection): every drafted card is saved, variations stacked by tier; filter by position, tier or franchise; each franchise is a set (every player who suited up for it, 1999-2026, plus its O-line).
  - Player pages: every card owned, accolades (titles, Player of the Game, season awards), lifetime stats with you and a line for each run.
  - Mastery: each player earns mastery points from usage and production every run, minus turnovers, drops, sacks allowed, poor efficiency and an expected baseline, so a poor run loses points (about 6-10% of starters on fan drafts). Tiers (10/30/65/115/190/300 MP): Bronze, Silver (foil), Gold (shine sweep), Platinum (holo), Diamond (prism border), Legendary (full-art glow + signature stripe). A tier you reach is never lost; form arrows show the last 3 runs. Cosmetic only.
  - Season awards at run end: MVP, Offensive Player of the Year, All-Pro, Pro Bowl (thresholds tuned to this sim's stat levels, `node tools/meta_sim.js 100 pro`: QB Pro Bowl 17%, All-Pro 13%, MVP 6%).
  - Legacy shop: extra re-spin (3 levels), scout bank +1 (2), advance scout (a free scout every draft), Training Camp (+1 one player / +2 one / +2 two; worth +0.09 to +0.23 wins a season), Quick Season, Hall of Fame difficulty (D 56, opponents +9 vs Pro, LP ×3), and field + uniform themes (Retro turf, Snow bowl, Prime-time lights, Neon night; Era throwbacks, Color rush, Chrome).
  - Prestige (Legacy → Prestige): needs a title since your last prestige and 400 LP; resets the draft and camp perks, keeps modes, cosmetics, collection, mastery, stats and trophies; opponents +1 per level (cap +8), your offense +1.5. Each level gives a prestige point: +15% LP (×3), +1 starting scout (×2), a 4th season goal, Gold Legacy field, Black + gold uniforms.
  - Season goals: 3 a run (4 with the perk), picked at the end of the draft, live progress on the Run tab, +10 LP each × difficulty.
  - Perfect-season chase: a banner from 8-0 (4-0 in Quick Season); an unbeaten regular season pays 25 LP × difficulty, doubled with the title, and goes in the Trophy Room.
  - NFL Stats (Legacy → NFL Stats): this run / career / awards; passing (C/ATT, PCT, YDS, Y/A, TD, INT, rating, long, sacks), rushing (CAR, YDS, AVG, TD, long, fumbles), receiving (REC, targets, YDS, AVG, TD, long, catch %), blocking (team carries, rush yds, YPC, sacks allowed), ability plays and Player of the Game.
  - Saves from Build E keep working (new fields start empty).
- Next: Nick tests Build F part 1; then F part 2 (heat modifiers, daily draft, packs, rivals, weekly era event, AI-rival leagues, achievements + XP), G (split spin reveal + visual pass).

Saves live in the browser on each device; move them with Home → Save code.
