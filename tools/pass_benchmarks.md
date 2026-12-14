# NFL pass-play benchmarks (regular season 2022-25)

Unless noted: computed by `scripts/bench.py` from nflverse pbp (80,753 dropbacks, 71,354 attempts, spikes and 2-pt plays excluded), joined to nflverse `pbp_participation` (NGS per-play time to throw, pressure, man/zone) and `ftn_charting` (FTN). Raw output is in `bench_out.txt`. Seasons barely moved year to year (comp 64.4-65.6, YPA 7.05-7.16, sack 6.4-6.8).

## 1. Dropback outcomes
| Metric | Value | Source |
|---|---|---|
| Comp % (all att) / excl. throwaways | 64.8 / 67.5 | pbp + FTN |
| Yards/att; yards/completion | 7.08; 10.92 | pbp |
| Net yards/dropback; EPA/dropback | 6.20; +0.025 | pbp |
| Sack rate (per dropback) | 6.6% | pbp |
| INT rate; TD rate (per att) | 2.3%; 4.6% | pbp |
| Throwaway rate (per att) | 4.0% (PFR 3.9%) | FTN / PFR |
| Scramble rate (per dropback) | 5.1% (4.5% '22 to 5.5% '25) | pbp |
| Pressure rate, NGS per-play / PFR | 29.8% / 21.3% | participation / PFR advstats |
| Blitz rate: FTN (n_blitzers>0) / PFR | 27.3% / 24.5%; avg rushers 4.24 | FTN / PFR |
| Sack % when pressured (NGS) | 17.1% (every sack is flagged pressured) | participation |
| Pressured vs clean: comp / YPA / INT / throwaway | 48.5 / 5.86 / 3.2 / 12.0 vs 70.4 / 7.49 / 2.0 / 1.3 | participation |
| Scramble % pressured vs clean | 5.9 vs 3.3 | participation |
| Drop % / bad-throw % (per att) | 4.6 / 15.4 | PFR |
| Interception-worthy rate; INT per INT-worthy | 4.0%; 0.57 | FTN |

## 2. Timing
| Metric | Value | Source |
|---|---|---|
| Time to throw (TTT), per-play mean / median | 2.68 / 2.50 s | participation |
| TTT, NGS season table (attempt-weighted) | 2.81 s | ngs_passing |
| TTT, PFF (2022 / 2025) | 2.76 / 2.86 s | PFF article (web, not recomputed) |
| <2.5 s: share / comp / YPA / aDOT / pressure | 47.9% / 72.9 / 6.31 / 4.6 / 13.7% | participation |
| 2.5-3.5 s | 35.4% / 62.3 / 8.06 / 9.9 / 28.0% | participation |
| >3.5 s | 16.7% / 47.5 / 7.25 / 12.2 / 52.2% | participation |
| Time to pressure (average) | 2.9 s | NGS pressure-probability article, season not given (unverified) |
| Time to sack | not in public data (TTT is blank on sacks) | none |
| PFR pocket time | 2.39 s | PFR |

## 3-4. Air yards and YAC
| Depth (air yards) | Share | Comp% | YPA | YAC/comp | INT% |
|---|---|---|---|---|---|
| Behind LOS (<0) | 17.9 | 78.2 | 4.44 | 9.05 | 0.8 |
| 0-9 | 49.7 | 71.1 | 5.85 | 4.10 | 1.4 |
| 10-19 | 20.9 | 54.6 | 9.60 | 3.70 | 3.5 |
| 20+ | 11.5 | 35.7 | 11.90 | 5.58 | 6.1 |

aDOT is 7.75 (pbp). YAC per completion is 5.19 (pbp), which is 47.6% of passing yards. The NGS receiving table gives YAC 4.67 against expected YAC 4.08. Screens are 10.0% of attempts (FTN).

## 5. Separation (NGS receiving, target-weighted)
| Pos | Separation (yd) | Cushion (yd) | aDOT | Catch% | YAC / xYAC |
|---|---|---|---|---|---|
| WR | 2.90 | 6.19 | 10.7 | 64.0 | 4.52 / 3.92 |
| TE | 3.41 | 5.93 | 6.8 | 71.5 | 5.13 / 4.57 |
| RB | not tracked by NGS | - | - | - | - |

There is no per-play catch % by separation in public data. As a proxy, here is catch % for WR player-seasons grouped by average separation: <2.5 yd 59.1%, 2.5-3 yd 62.4%, 3-3.5 yd 67.7%, 3.5+ yd 69.3%. NGS defines a "tight window" as <1 yd of separation: 23.8% of targets in 2017 (NFL.com, old, unverified for 2022-25).

## 6. Targets by position (pbp + nflverse players)
| Pos | Target share | Catch% | aDOT | Yds/tgt | YAC/rec |
|---|---|---|---|---|---|
| WR | 59.2 | 63.1 | 10.7 | 7.95 | 4.29 |
| TE | 22.2 | 71.3 | 6.4 | 7.29 | 4.90 |
| RB (incl. FB) | 18.4 | 77.8 | 0.1 | 5.71 | 7.85 |

95.9% of attempts have a target listed; the rest are throwaways and spikes.

## 7. Man vs zone (NGS labels in nflverse participation)
| | Comp% | YPA | INT% | aDOT | TTT | Sack% ('23-25) |
|---|---|---|---|---|---|---|
| Man | 57.8 | 6.74 | 2.1 | 8.6 | 2.61 | ~6.8 |
| Zone | 69.0 | 7.28 | 2.4 | 7.2 | 2.73 | ~6.4 |

Man is about 11 points lower in comp % every season. The man share is unreliable (28.8 / 41.2 / 48.3 / 30.8% by year), so use about 30% man. 2022 has no labels on sacks.

| Coverage | Share | Comp% | YPA |
|---|---|---|---|
| Cover 1 | 28.6 | 58.0 | 7.05 |
| Cover 3 | 23.7 | 69.1 | 7.71 |
| Cover 2 | 18.4 | 71.3 | 6.99 |
| Cover 4 | 10.9 | 67.4 | 6.79 |
| Cover 0 | 3.8 | 53.9 | 4.82 |

## 8. Play-action (FTN)
21.8% of dropbacks use play-action.

| | Comp% | YPA | aDOT | Sack% | INT% | TTT | EPA/db |
|---|---|---|---|---|---|---|---|
| Play-action | 66.4 | 8.12 | 7.8 | 5.9 | 2.0 | 3.04 | +0.097 |
| No play-action | 64.4 | 6.78 | 7.7 | 6.8 | 2.3 | 2.58 | +0.005 |

## 9. Scrambles and throws on the run
- Scrambles (pbp): 7.49 yd each (median 6), 42.9% gain a first down, 3.4% score a TD.
- Out of pocket (FTN): 13.4% of attempts. Comp 50.3 / YPA 6.24 / throwaway 17.9% / INT 2.4, against 67.1 / 7.21 / 1.8% / 2.2 in the pocket.

## 10. Contested and catchable targets (FTN, non-throwaway targets)
- Contested: 14.2% of targets, caught 46.6% of the time, aDOT 12.7. PFF's WR figure is 50.0% (2024) and 47.7% (2025) (web, unverified).
- Catchable: 76.1% of targets. Catch rate on catchable balls is 89.1%; drops are 5.0% of catchable balls.

## 11. Spread by QB quality (QB-seasons with 250+ dropbacks, ranked by EPA/db within each season, 40 per group)
| | EPA/db | Comp% | YPA | Sack% | INT% | TD% | TTT | Press% | Sack|press | CPOE | aDOT | Scr% |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Top 10 | .156 | 67.6 | 7.84 | 5.4 | 1.9 | 5.7 | 2.67 | 28.0 | 15.4 | +2.9 | 7.8 | 5.3 |
| Middle | .043 | 65.3 | 7.09 | 6.0 | 2.0 | 4.6 | 2.69 | 29.0 | 16.2 | +0.8 | 7.8 | 4.8 |
| Bottom 10 | -.084 | 62.6 | 6.53 | 8.2 | 2.6 | 3.8 | 2.72 | 32.7 | 19.3 | -1.6 | 7.7 | 4.9 |

QB rating moves comp % about ±2.5, YPA ±0.65, sack ±1.4, INT ±0.35 and pressure ±2.5. It does not move TTT, aDOT or scramble rate.

## Use in the sim (calibration targets ± tolerance)
1. Per dropback: sack 6.6% ±0.5, scramble 5.1% ±0.7, throwaway 3.5% ±0.7, the rest are throws.
2. Comp % 64.8 ±1.0 (67.5 ±1.0 excluding throwaways). YPA 7.1 ±0.2. INT 2.3% ±0.3 per attempt.
3. Pressure about 30% ±2 (NGS definition). When pressured: sack 17% ±2, comp 48.5 ±2, YPA 5.9 ±0.3. When clean: comp 70.4 ±1.5.
4. TTT mean 2.7 ±0.1 s; 48% ±3 of throws under 2.5 s. Comp % falls about 73, 62, 48 across the <2.5 / 2.5-3.5 / >3.5 s buckets. Average pressure arrives at about 2.9 s.
5. Depth mix: behind LOS 18 / 0-9 50 / 10-19 21 / 20+ 11.5 (each ±2). aDOT 7.75 ±0.3.
6. Comp % by depth: 78 / 71 / 55 / 36 (±2.5). INT % by depth: 0.8 / 1.4 / 3.5 / 6.1.
7. YAC/comp 5.2 ±0.3. By depth: 9.0 / 4.1 / 3.7 / 5.6. RB 7.9, TE 4.9, WR 4.3.
8. Targets WR 59 / TE 22 / RB 18 (±3). Catch % 63 / 71 / 78 (±2).
9. Average separation: WR 2.9, TE 3.4 (±0.2). Each extra yard of separation adds about 8-10 points of catch % (player-level proxy).
10. Man coverage: comp about 11 points below zone (58 vs 69) and YPA about 0.5 lower. Default to about 30% man.
11. Play-action: +1.35 YPA, +2 comp, −0.9 sack %, TTT +0.45 s. Use on about 22% of dropbacks.
12. Scramble: 7.5 ±0.5 yd, 43% ±3 first downs. Contested catch rate 47% ±3 on about 14% of targets.
13. Top-10 vs bottom-10 QB gap: comp 67.6/62.6, YPA 7.84/6.53, sack 5.4/8.2, INT 1.9/2.6. Keep TTT flat across QB tiers.
