Player sim phase 1 (pass game): every pass snap is played by all 22 players. There are no preset outcomes; results come from positions, speeds, ratings and real physical inputs. The field now plays the sim's own paths, so you watch exactly what the sim decided.

**What's in it** (Chats 1, 1b, 2 and 3; README Status has the details)
- `sim.js` plays every pass snap at 20 Hz in live games, watched sims and the headless balance tools. Catches, breakups, INTs, sacks, escapes, fumbles, tackles and batted balls all come from mechanics. QB decisions come from what he can see.
- Real DC tendencies per team-season, QB-receiver chemistry over a run, per-game confidence, and DCs shading your hot receiver.
- Chat 2:
  - The center picks up the first blitzer, like a real 5-man slide.
  - The throwing motion takes 0.3 s, so a rusher can arrive during it and get the sack or hit the throw.
  - Route breaks come from route geometry plus the QB's 3/5/7-step drop timing.
  - Coverage physics: DBs keep their cushion against verticals and steer to what they saw.
  - QBs throw at real arm speed.
  - Clean-pocket QBs work the whole progression before they run.
- Chat 3 (your calls):
  - **Drop timing by alignment.** Under center, gun and pistol each have their own timing, and play-action from under center or the pistol is a full fake with his back turned. Real snap-to-throw times (NGS 2022-25) are the reference.
  - **Live ball.** Fumbles, tipped passes, bobbles and balls batted at the line stay alive. The ball bounces off its nose or belly in a random new direction and rolls to a stop. Everyone goes for it after his own reaction time, and the first hands there (or the winner of the pile) come up with it: the fumbler, a teammate or the defense. A tipped pass anyone catches is a catch, an INT, or incomplete if it hits the turf.
  - **NFL rules on loose balls.** The offense keeping it means no turnover. A fumble out of bounds stays with the offense, never ahead of where it was fumbled. Forward out of the far end zone is a touchback. The defense recovering in your end zone is their TD, and you recovering there is a safety.
  - **Situational INTs.** Most picks now come off tipped balls, throws that sail, or a QB hit as he throws (the ball floats). Misreads are rare. DB hands come from real data: about half of interception-worthy throws get picked (FTN 2022-25).
  - **Scrambles.** The QB feels a free rusher from about 4.5 yd, not inside 2.2 yd. Rushers who have run past him are out of his lanes. A mobile QB runs once his first reads are covered, while a pocket QB needs a much bigger lane. Rates by QB: mobile 6.8%, middle 5.8%, pocket 2.2% of dropbacks (NFL 7.7 / 5.3 / 2.8). Sacks can be broken: a man he sees coming he can sidestep.
  - **Contested deep catches.** He comes down slowed and the defender who was in on it gets the first tackle try. Deep contested YAC went from 5.2 to about 1.5 yd; wide-open deep men can still go the distance.
  - **Upgrade retunes from the sim audit.** Run Through You's YAC tackle penalty drops from 8 to 6. QB coach adds arm and works at 1.6x (was 1.34x). Tells takes 6 off their coverage behind a blitz (was 8). DC Pass rush is +3/+6/+9 (was +1/+2/+3). Play-Caller and Hidden Yardage fire twice each half.
- The field plays the sim's tracks: 22 players plus the ball, a real ball flight with a gravity arc, and falls and moves at the times they happened in the sim. Runs and trick plays keep the old paths until sim phase 2.
- New tools: `s_<result>` modes in the strip, clip and snap tools, plus an Upgrade audit GitHub Action.

**Checks:** full phone check 0 errors. snap_check on real sim plays: 0 flags. Clip of 4 real sim plays sent in chat. Smoke alarm and tier win% are in README.

**Known still off:**
- **Too few 10-19 yd throws**, which also keeps INTs at about 1.3% vs 2.2% in the NFL, since picks rise with depth.
- **Scoring runs high and wide.** Game totals average about 52 (NFL 44.8), and 70+ point games are about 20% (NFL 5%). This was already high before the player sim (14-16%). It is the next thing to trace, drive by drive.
- **Runs and run fumbles are unchanged** until sim phase 2.

## Your test checklist (one full season)
1. Close and reopen until the stamp says **h33**.
2. **Passes:** every pass play moves continuously, with nobody jumping at the snap. Receivers run their routes and the ball lands where the receiver (or the defender) is. Lobs hang high and bullets go flat.
3. **Coverage:** against go routes, DBs backpedal, then turn and run. Deep balls are contested more often. Short routes beat a DB at the break.
4. **Pressure:**
   - A 5-man blitz gets picked up by the center.
   - Sacks come from rushers who beat their man or arrive as the QB throws.
   - Sometimes the QB gets hit as he throws, and the throw sails.
5. **Throwaways** sail out of bounds. Incompletions skip off the turf.
6. **Live ball** (rare, so watch for it over the season):
   - A fumble bounces unpredictably, players dive for it, and the tag says who came up with it. Your own team keeps it roughly a third to half the time.
   - A tipped pass can be caught by a teammate or picked.
   - A ball batted at the line pops up.
7. **Scrambles:** a mobile QB takes off now and then, more when the pocket breaks down. A pocket QB rarely runs. It should never happen every snap.
8. **Picks** should mostly come from tips, balls that sail, or hits as he throws, not from throws straight to a defender.
9. **Season box score:** roughly 58-65% completions and 2-3 sacks a game. Note anything that feels too easy or too hard.
10. **Opponent drives:** they play the same way, with their passes shown on their tracks.
11. **Watched sims and the trade-deadline drill** show the same track playback.
12. **Runs and trick plays** look like before. That's expected: the run game is sim phase 2.
13. **Upgrades:** see the audit table below. Anything that feels like it does nothing, tell me.
