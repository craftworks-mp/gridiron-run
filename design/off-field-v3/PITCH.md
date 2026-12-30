# Off-field v3: keep the spin, make coming back the point

Concept only. No game files changed. Stills are 1030×2288 (412×915 at 2.5×). Record, level, LP, collection counts, mastery, streaks, league place and goal progress are sample values. Player names, OVRs, franchise set sizes, shop prices, pack sizes and the 2007 Patriots 16-0 are from the game's data and rules.

## Recommendation

Keep the Team + Year spin draft. Do not switch Gridiron Run to a Madden Ultimate Team card game.

A hybrid is the right fit: the season roster is still built by spinning and drafting, and the binder, mastery, franchise sets and pack cosmetics stay the long collection. Packs keep giving frames, shards, gear, plays and LP. They do not give players.

MUT works as a live collection treadmill: packs are the roster, the lineup is permanent, and power comes from what you pulled. This game's fun is the opposite. You get one spin, a blind board, and a season with those nine slots. The draft sims, scout tokens, heat, Daily Draft seed, year spin and Gauntlet steals all assume that. A god squad from packs would flatten the season, and an offline phone game has no live economy to keep a card market honest.

What already exists is closer to a collection than it looks. Every drafted card is saved. Franchise sets already count every player who suited up for a club, 1999–2026, plus the O-line. Mastery is earned by playing the man, and a tier never drops. The planned Legacy shop overhaul already includes set rewards and spare-card trade-ins. That is the collection loop. It does not need player packs.

## The return loop

Home should answer three questions before anything else: what is ready today, what is live this week, and where the season stands.

- **Daily.** Daily Draft is already in the game: one seeded Quick Season, one try, always a pack. Daily Kick is the next small daily, after the Gauntlet, built on the pull-back kick.
- **Weekly.** The Gauntlet replaces the era event: draft 3, beat 8 real teams, 3 lives, one twist a week. The offline league still pays packs for a top-6 finish.
- **Season.** Continue the 17-game run. Three season goals (four with the prestige perk) pay 10 LP each, times difficulty, plus $6M the week a goal is hit.
- **Always.** A waiting pack, the binder, the shop, trophies.

The four doors stay. Binder replaces the old Team door as the collection home, because the playbook already lives on the season. Modes holds Daily Draft, Daily Kick, Gauntlet, league, full season, quick season and heat.

## What happens to the spin

The spin stays the way a roster is born.

- Team and Year still roll separately, with their own re-spins.
- The board stays blind. Ratings and tier flip after the pick. Scout tokens still reveal OVR.
- Nine slots stay: QB, RB, WR1, WR2, TE, two flexes, O-line, defense.
- A drafted card still enters the binder. Variations still stack by tier.
- Gauntlet steals stay on that climb. Beating the boss brings one home. They do not become a second pack economy.

What changes is presentation and priority, not the rules: the draft stage gets the blend look, the binder is a first-class screen, and home leads with the return loop instead of four equal doors.

## Economy fit

Two wallets stay separate.

**Season money** (`econ.js`) pays facilities, staff trees, coaches, analytics and marketing. It resets with the run. A win is $4M plus hype and gates. This pitch does not reprice it.

**Legacy Points** pay the shop. Real prices used on the stills: Flame visor art 160, Snake-eye visor art 160, Rainbow visor 240, Era throwbacks 120, Color rush 200, Chrome 350, Quick Season 50, Extra re-spin 40 / 90 / 160, Training Camp 80 / 180 / 320, Playbook 70 / 160 / 300. 640 LP on the shop still is a sample balance.

Packs stay as they are in `hooks.js`: a standard pack every 3 wins, each playoff win, each level, Daily Draft and a top-6 league finish; a gold pack for a title. Standard holds 3 items, gold holds 4. Items are LP, scout tokens, shards, frames, celebrations, gear and plays. Duplicates become LP. Gold pack LP is 15–30; the 18 on the pack still is a sample pull.

Season goals, heat (+10% LP a point, max 21), prestige and mastery stay. Mastery stays cosmetic. Upgrading a card with coins would make the draft matter less.

## Risks if the spin were dropped

- The draft, Daily Draft and Gauntlet would need a new roster source, and years of balance work would stop applying.
- Packs that award players turn a football season into a pull. The best team would be the luckiest binder, not the best draft.
- A persistent MUT lineup fights the run structure: each season is a new team on purpose.
- Collection completion across 8,228 player-seasons is already a long chase. Player packs would either skip that chase or make it a grind with no games in it.
- The build order already has the Gauntlet, Daily Kick, the playbook and the shop overhaul waiting on a chosen off-field style. A card-system rewrite would stall all four.

## Build split

Each chunk can be its own PR. None of this is built yet. Style still needs Nick's OK.

1. **Home and doors.** Return-loop home, Modes, Binder door, Continue Season. No rule changes.
2. **Draft stage.** Blend draft screen, blind board, scout, slot strip. Spin rules unchanged.
3. **Shop room.** Equipment-room shop at today's prices. Kit and Look stay reachable.
4. **Binder.** Collection, franchise sets, mastery, player page, in the new look. Set rewards wait for the shop overhaul.
5. **Pack opening.** The approved pack reveal, still cosmetics only.
6. **Gauntlet screens.** In this style, after the stills are picked. Blueprint already approved.
7. **Daily Kick screen.** After the Gauntlet.
8. **Lineup / roster.** This run's nine slots, reachable from the season. Not a permanent MUT lineup.

Chunks 1–5 are the off-field look. Chunks 6–8 follow the current build order.

## Stills

- `home.jpg` — mid-season home built around daily, weekly, season goals and a waiting pack
- `draft.jpg` — 2008 Tampa Bay, pick 4, Jeff Garcia on the clock, ratings hidden
- `shop.jpg` — Flame visor art at the real 160 LP price
- `binder.jpg` — collection and franchise sets
- `lineup.jpg` — this run's drafted nine, real OVRs
- `pack.jpg` — gold pack, 4 items, no players
- `modes.jpg` — daily, weekly and season doors
