Player sim phase 1 (pass game): every pass snap is played by all 22 players. There are no preset outcomes; results come from positions, speeds, ratings and real physical inputs. The field now plays the sim's own paths, so you watch exactly what the sim decided.

**What's in it** (Chats 1, 1b and 2; README Status has the details)
- `sim.js` plays every pass snap at 20 Hz in live games, watched sims and the headless balance tools. Catches, breakups, INTs, sacks, escapes, fumbles, tackles and batted balls all come from mechanics. QB decisions come from what he can see.
- Real DC tendencies per team-season, QB-receiver chemistry over a run, per-game confidence, and DCs shading your hot receiver.
- Chat 2:
  - The center picks up the first blitzer, like a real 5-man slide.
  - The throwing motion takes 0.3 s, so a rusher can arrive during it and get the sack or hit the throw.
  - Route breaks come from route geometry plus the QB's 3/5/7-step drop timing.
  - Coverage physics: DBs keep their cushion against verticals and steer to what they saw.
  - QBs throw at real arm speed.
  - Clean-pocket QBs work the whole progression before they run.
- The field plays the sim's tracks: 22 players plus the ball, a real ball flight with a gravity arc, and falls and moves at the times they happened in the sim. Runs and trick plays keep the old paths until sim phase 2.
- New tools: `s_<result>` modes in the strip, clip and snap tools, plus an Upgrade audit GitHub Action.

**Checks:** full phone check 0 errors. snap_check on real sim plays: 0 flags. Clip of 4 real sim plays sent in chat. Smoke alarm and tier win% are in README.

**Known still off (next chat):**
- Too few 10-19 yd throws.
- INTs and scrambles are low.
- YAC is high after deep catches.
- Both teams score a bit more than before.

## Your test checklist (one full season)
1. Close and reopen until the stamp says **h32**.
2. **Passes:** every pass play moves continuously, with nobody jumping at the snap. Receivers run their routes and the ball lands where the receiver (or the defender) is. Lobs hang high and bullets go flat.
3. **Coverage:** against go routes, DBs backpedal, then turn and run. Deep balls are contested more often. Short routes beat a DB at the break.
4. **Pressure:**
   - A 5-man blitz gets picked up by the center.
   - Sacks come from rushers who beat their man or arrive as the QB throws.
   - Sometimes the QB gets hit as he throws, and the throw sails.
5. **Throwaways** sail out of bounds. Incompletions skip off the turf.
6. **Season box score:** roughly 58-65% completions and 2-3 sacks a game. Note anything that feels too easy or too hard.
7. **Opponent drives:** they play the same way, with their passes shown on their tracks.
8. **Watched sims and the trade-deadline drill** show the same track playback.
9. **Runs and trick plays** look like before. That's expected: the run game is sim phase 2.
10. **Upgrades:** see the audit table below. Anything that feels like it does nothing, tell me.
