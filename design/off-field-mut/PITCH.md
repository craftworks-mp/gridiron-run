# Full MUT-style club: a second concept, beside the hybrid

Concept only. No game files changed. This sits next to the hybrid in `design/off-field-v3/` (PR #66), which stays as it is.

Nick's complaint: the draft feels redundant every season. This concept answers that by making one club persist. The hybrid answers it by keeping the draft and making the binder the reason to return. Both are mocked so he can compare.

Sample values on the stills: club record, coins, set progress, dupe counts, challenge rewards, Gauntlet step. Real values: player names, seasons, OVRs, franchise set sizes (NE 109, MIN 103, TB 109, SEA 91), 2007 New England 16-0.

## The core

One club of player cards. It improves over time. Packs, sets, Draft Champions, the Gauntlet boss, and some challenges award players. The season is played with that club.

Chemistry keeps the 1999-2026 flavor: stacking one franchise, or one decade, adds a small bonus. The sample club has six 2010s starters, so +1, and no franchise stack worth a bonus.

## How the modes change

- **Season.** 17 games and the playoffs with the club. AI opponents scale to club OVR, so a stronger club does not walk a fixed schedule.
- **Draft Champions.** Opt-in. Same Team + Year spin and blind board. The run does not replace the club. A deep run pays cards into it.
- **Daily challenges.** Set goals, such as win with the 2007 Pats QB, or rush for 150. Pay coins or a pack. If the named card is owned, **Start him** drops him into the right slot and shows who he bumps. If not, the screen lists how to get him (set, Gauntlet boss, pack, challenge reward) with a link to each. Some challenges lend a loaner so the day is always playable. Daily Kick stays and pays coins.
- **Gauntlet.** Climb with your own club, 3 lives. The weekly twist is a lineup rule (no 90+ cards, pre-2010 only). Beating the boss earns his card.
- **2-Minute Drill.** A quick solo challenge. Pays a card upgrade or a pack.
- **Sets and trade-ins.** The Legacy shop's job moves here. Dupes trade in. A finished franchise set upgrades one card from that club. Mastery boosts the card instead of staying cosmetic.

## Balance plan, with no live market

There is no auction house and no buying coins. Every card comes from play.

**Power bands.** A card's base OVR stays the game's current scale: average starter about 72-76, Pro Bowl about 84, elite 88-92. Mastery adds at most +3. A finished set adds +2 to one card, once. The hard cap is 95. A 99 still does not come from collecting alone.

**AI scaling.** Season opponents are built from the club's current OVR plus the difficulty bump, the way Pro already sits above the player's side. A club that gains 4 OVR faces opponents about 4 stronger. The target stays a season near .500 for an unmanaged club, the same shape the draft sims already measure. Scaling is the brake. Without it, a finished club turns the season into a parade.

**Coins and packs against the two wallets that exist.** Season money in `econ.js` stays inside the season: facilities, staff, coaches. It does not buy players. Legacy Points stay for cosmetics that are already priced (Flame visor 160, Chrome 350, and the rest). Coins are the new club wallet: challenges, Daily Kick, and dupes. A standard pack costs coins earned in about two days of challenges, a gold pack about a week. Packs award players here, which the current game deliberately does not. Drop rates have to be simmed before any build: a gold pack that always upgrades the club will outrun the AI scaler.

**Why chemistry matters.** If raw OVR is the only goal, every club converges on the same nine best cards. Franchise and era bonuses make a Saints stack or a 2007 stack a real choice, a few points behind the pure best-card club, not a trap.

## What carries over, what gets thrown away

Carries over: the 3D stadium and broadcast look, real player-seasons, the season sim, facilities and season money, the spin and blind board (as Draft Champions), Gauntlet lives and a weekly twist, Daily Kick, the 2-Minute Drill, franchise sets, pack opening, mastery points.

Thrown away or demoted: a fresh draft as the only way to start a season, packs that never award players, cosmetic-only mastery, the Legacy shop as the main meta sink, season goals as the only mid-run chase.

## Risks

- The season can feel solved once the club is strong, which is the same boredom in a new coat.
- Power creep if pack luck beats playing. No market means no way to trade out of a bad pull except dupes and sets.
- "No 90+" weeks bench most of a good club. The still shows that. The rule needs a floor so a climb stays playable.
- Draft Champions becomes a side mode. If the rewards are weak, nobody spins. If they are strong, the club fills from the draft anyway and the season draft returns by the back door.
- Current saves are collections of drafted cards, not a starting club. Migration has to grant a starter club or the first session is empty.
- Every balance sim in the repo assumes a drafted roster. Club OVR, chemistry, and AI scaling all need new sims before a build.

## The cheaper middle

Keep 3 or 4 core players from last season and draft only the open slots. The spin stays the season. The redundant part shrinks: you are not rebuilding the whole offense, and you are not managing a 200-card club. Chemistry can still reward keeping a franchise pair. Packs can stay cosmetics. This is the smallest change that answers "the draft feels the same every year," and it throws away the least.

## Head to head with the hybrid

The hybrid keeps every season a new draft, and puts the return loop on home, the binder, sets, and mastery. It fixes the empty home screen. It does not fix a draft that feels repeated, because the draft is still the season.

Full MUT fixes the repeated draft by making the club the save. It adds packs with players, coins, loaners, and lineup rules. It also adds power creep, a new wallet, and a migration. It is the larger game, and the easier one to make worse.

The middle option keeps the spin and lets 3-4 cards carry over. If Nick's problem is specifically the repeated draft, try the middle before building the full club.

## Build split

Each chunk can be its own PR. Nothing here is built.

1. Club save, lineup, chemistry display. No new rewards yet.
2. AI opponents scale to club OVR. Sim the season curve before any pack pays a player.
3. Home return loop and daily challenges, including Start him, how to get him, and the loaner.
4. Packs award players. Dupes and trade-in.
5. Sets upgrade one card. Mastery adds the capped boost.
6. Draft Champions as its own mode, paying cards to the club.
7. Gauntlet climbs with the club, lineup-rule twist, boss card.
8. Daily Kick and the 2-Minute Drill pay coins or upgrades.

## Stills

- `home.jpg` — club home and the return loop
- `club.jpg` — lineup and chemistry
- `challenges.jpg` — the day's three challenge states, plus Daily Kick
- `start.jpg` — owned card, Start him, who he bumps
- `get.jpg` — not owned, how to get him
- `loan.jpg` — loaner for the day
- `pack.jpg` — gold pack with player cards
- `sets.jpg` — franchise sets and trade-in
- `draft.jpg` — Draft Champions entry
- `gauntlet.jpg` — climb with the club, no 90+ rule, boss card
