# Full MUT-style roster: picked direction, waiting on a build OK

Concept only. No game files changed. Nick picked this direction from PR #67. Nothing in the real game gets built until he approves the plan below.

The hybrid in `design/off-field-v3/` (PR #66) stays as the comparison. This file uses Roster for the persistent set of player cards.

Sample values on the stills: roster record, coins, set progress, dupe counts, challenge rewards, Gauntlet step. Real values: player names, seasons, OVRs, franchise set sizes (NE 109, MIN 103, TB 109, SEA 91), 2007 New England 16-0.

## The core

One roster of player cards. It improves over time. Packs, sets, Draft Champions, the Gauntlet boss, and some challenges award players. The season is played with that roster.

Chemistry keeps the 1999-2026 flavor: stacking one franchise, or one decade, adds a small bonus. The sample roster has six 2010s starters, so +1, and no franchise stack worth a bonus.

## How the modes change

- **Season.** 17 games and the playoffs with the roster. AI opponents scale to Roster OVR, so a stronger roster does not walk a fixed schedule.
- **Draft Champions.** Opt-in. Same Team + Year spin and blind board. The run does not replace the roster. A deep run pays cards into it.
- **Daily challenges.** Set goals, such as win with the 2007 Pats QB, or rush for 150. Pay coins or a pack. If the named card is owned, **Start him** drops him into the right slot and shows who he bumps. If not, the screen lists how to get him (set, Gauntlet boss, pack, challenge reward) with a link to each. Some challenges lend a loaner so the day is always playable. Daily Kick stays and pays coins.
- **Gauntlet.** Climb with your own roster, 3 lives. The weekly twist is a lineup rule (no 90+ cards, pre-2010 only). Beating the boss earns his card.
- **2-Minute Drill.** A quick solo challenge. Pays a card upgrade or a pack.
- **Sets and trade-ins.** The Legacy shop's job moves here. Dupes trade in. A finished franchise set upgrades one card from that franchise. Mastery boosts the card instead of staying cosmetic.

## Balance plan, with no live market

There is no auction house and no buying coins. Every card comes from play.

**Power bands.** A card's base OVR stays the game's current scale: average starter about 72-76, Pro Bowl about 84, elite 88-92. Mastery adds at most +3. A finished set adds +2 to one card, once. The hard cap is 95. A 99 still does not come from collecting alone.

**AI scaling.** Season opponents are built from the roster's current OVR plus the difficulty bump, the way Pro already sits above the player's side. A roster that gains 4 OVR faces opponents about 4 stronger. The target stays a season near .500 for an unmanaged roster, the same shape the draft sims already measure. Scaling is the brake. Without it, a finished roster turns the season into a parade.

**Coins and packs against the two wallets that exist.** Season money in `econ.js` stays inside the season: facilities, staff, coaches. It does not buy players. Legacy Points stay for cosmetics that are already priced (Flame visor 160, Chrome 350, and the rest). Coins are the new roster wallet: challenges, Daily Kick, and dupes. A standard pack costs coins earned in about two days of challenges, a gold pack about a week. Packs award players here, which the current game deliberately does not. Drop rates have to be simmed before any build: a gold pack that always upgrades the roster will outrun the AI scaler.

**Why chemistry matters.** If raw OVR is the only goal, every roster converges on the same nine best cards. Franchise and era bonuses make a Saints stack or a 2007 stack a real choice, a few points behind the pure best-card roster, not a trap.

## What carries over, what gets thrown away

Carries over: the 3D stadium and broadcast look, real player-seasons, the season sim, facilities and season money, the spin and blind board (as Draft Champions), Gauntlet lives and a weekly twist, Daily Kick, the 2-Minute Drill, franchise sets, pack opening, mastery points.

Thrown away or demoted: a fresh draft as the only way to start a season, packs that never award players, cosmetic-only mastery, the Legacy shop as the main meta sink, season goals as the only mid-run chase.

## Risks

- The season can feel solved once the roster is strong, which is the same boredom in a new coat.
- Power creep if pack luck beats playing. No market means no way to trade out of a bad pull except dupes and sets.
- "No 90+" weeks bench most of a good roster. The still shows that. The rule needs a floor so a climb stays playable.
- Draft Champions becomes a side mode. If the rewards are weak, nobody spins. If they are strong, the roster fills from the draft anyway and the season draft returns by the back door.
- Current saves are collections of drafted cards, not a starting roster. Migration has to grant a starter roster or the first session is empty.
- Every balance sim in the repo assumes a drafted roster. Roster OVR, chemistry, and AI scaling all need new sims before a build.

## The cheaper middle

Keep 3 or 4 core players from last season and draft only the open slots. The spin stays the season. The redundant part shrinks: you are not rebuilding the whole offense, and you are not managing a 200-card roster. Chemistry can still reward keeping a franchise pair. Packs can stay cosmetics. Nick picked full MUT instead. This stays here as the fallback if the roster build fails the season sims.

## Head to head with the hybrid

The hybrid keeps every season a new draft, and puts the return loop on home, the binder, sets, and mastery. It fixes the empty home screen. It does not fix a draft that feels repeated, because the draft is still the season.

Full MUT fixes the repeated draft by making the roster the save. It adds packs with players, coins, loaners, and lineup rules. It also adds power creep, a new wallet, and a migration. It is the larger game, and the easier one to make worse.

## What happens to the README build order

Current order after the off-field stills: Gauntlet, Daily Kick, slimmer playbook with the pregame redo, upgrade trees, Legacy shop overhaul, then every screen left.

- **Gauntlet.** Folded in, reshaped. Same 8-step climb, 3 lives, key drives, weekly twist. The twist becomes a lineup rule, the climb uses your roster, and the boss pays his card. The old "draft 3 and steal a starter" loop is dropped.
- **Daily Kick.** Folded in, kept small. One kick a day, pays coins.
- **Slimmer playbook and pregame redo.** Kept, not folded into the roster economy. The roster still needs a call sheet. Build it after the roster can play a season, in the same screen style.
- **Upgrade trees that change by season.** Reshaped. Facilities and season money stay inside one season. They do not raise card OVR. Card power comes from mastery, sets, and the cap of 95.
- **Legacy shop overhaul.** Reshaped into sets and trade-ins. Cosmetics and their LP prices stay. Set rewards and dupe trade-ins move here. The five-week program becomes the daily and weekly challenge track.
- **Every screen left.** Folded into the chunks below, in the Roster look.

## Save migration

Existing saves keep collection, mastery, trophies, LP, cosmetics, and Legacy shop perks.

- Each owned player-season becomes a roster card at its current OVR. The best copy is the card. Extra copies become dupes.
- Mastery tiers already earned stay, and they start granting the new boost (Gold +1 up to Legendary +3), still capped at 95.
- The last season's starters become the starting lineup when those cards exist. Empty slots stay empty until the player fills them. No free 90s.
- A save with no collection gets a starter roster of real cards in the 72-78 band, one per slot, so the first season is playable.
- LP and cosmetics are untouched. Coins start at 0. Season money stays inside a season in progress.
- Old saves are copied before the migration writes, and a save code from before the change still loads.

## Build plan

Approval-ready. Each chunk is one PR into the game, in this order. Nothing starts until Nick approves this plan. A chunk is not done until its checks pass.

1. **Roster save and migration.** Delivers the persistent roster, the lineup, and the migration above. Test: load a pre-change save code, confirm cards, dupes, mastery, LP and cosmetics, and confirm a new save gets the starter roster. `phone_check.py` still finishes a current-style run until the season switches over.
2. **Season on the roster, AI scaled to Roster OVR.** Delivers playing the 17 games and playoffs with the roster, opponents scaled to Roster OVR, chemistry for franchise and era. Test: a new season sim, paired seeds, unmanaged roster near .500 on Pro at a mid OVR and still near .500 after the roster gains 4 OVR. `phone_check.py` plays one live game. Screenshots of the roster and chemistry screen.
3. **Home return loop and daily challenges.** Delivers home, the day's challenges, Start him, how to get him, and the loaner. Test: screenshots of all three challenge states. A phone pass starts an owned card, follows a get-him link, and plays a loaner challenge. `phone_check.py` opens home and the challenge screens with 0 errors.
4. **Packs award players, dupes trade in.** Delivers pack opening with player cards and the trade-in. Test: a pack sim for drop rates against the power bands, dupes becoming trade-in value, and screenshots of a gold pack. `phone_check.py` opens a pack.
5. **Sets and mastery boosts.** Delivers franchise set completion upgrading one card by +2, and mastery adding up to +3, hard cap 95. Test: a sim that a maxed card cannot pass 95, and screenshots of the sets screen. Existing mastery saves keep their tier.
6. **Draft Champions.** Delivers the opt-in spin and blind board, paying cards into the roster. Test: the existing draft sims still hold for that mode, a deep run adds the promised cards, and a screenshot of the entry screen. `phone_check.py` finishes one Draft Champions run.
7. **Gauntlet on the roster.** Delivers the climb with your roster, 3 lives, a lineup-rule twist, and the boss card. Test: the Gauntlet sims rerun with roster lineups and the no-90+ rule, including the playable floor, and a screenshot of the Gauntlet screen. `phone_check.py` starts a climb.
8. **Daily Kick and the 2-Minute Drill payouts.** Delivers Daily Kick paying coins and the drill paying an upgrade or a pack. Test: `tools/drill_sim.js` still prices the drill, a kick pays the posted coins once a day, and screenshots of both entries. `phone_check.py` opens both.
9. **Playbook, pregame, and the screens left.** Delivers the slimmer playbook and pregame redo, then the remaining screens, in the Roster look. Facilities stay season upgrades and do not raise card OVR. Test: `phone_check.py` end to end, plus screenshots of home, roster, challenges, pack, sets, draft and Gauntlet.

## Stills

- `home.jpg` — roster home and the return loop
- `roster.jpg` — lineup and chemistry
- `challenges.jpg` — the day's three challenge states, plus Daily Kick
- `start.jpg` — owned card, Start him, who he bumps
- `get.jpg` — not owned, how to get him
- `loan.jpg` — loaner for the day
- `pack.jpg` — gold pack with player cards
- `sets.jpg` — franchise sets and trade-in
- `draft.jpg` — Draft Champions entry
- `gauntlet.jpg` — climb with the roster, no 90+ rule, boss card
