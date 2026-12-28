// Gridiron Run — player-by-player pass sim (player sim phase 1, 12/12).
// Nothing on a pass snap is rolled as a result: all 22 players tick 20 times a second, each with an assignment from the
// call plus his own vision. The QB reads his progression against what the defenders are actually doing, receivers read
// coverage and break into space (and help a scrambling QB), defenders cover man or zone with reaction time set by their
// ratings and break on the ball, rushers fight their blockers, the ball flies, and the catch, the yards after it and
// the tackle all come out of where everyone is. Ratings move speed, reaction, read time, accuracy, hands and moves.
// Coordinates: x across the field 0-53.3 (ball in the middle), y downfield from the line of scrimmage (0 = LOS).
(function (root) {
  'use strict';
  const DT = 0.05, C = 26.65, W = 53.3, ACC = 5.5, VTOP = 10.4, HIST = 14;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sig = x => 1 / (1 + Math.exp(-x));
  const hyp = (x, y, z) => z === undefined ? Math.sqrt(x * x + y * y) : Math.sqrt(x * x + y * y + z * z); // Math.hypot is several times slower
  function gauss(R) { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }
  const vCap = v => clamp(v, 5, VTOP);
  // route shapes: [dx (outside +), dy] waypoints after the release (same shapes the field draws)
  const RS = { slant: [[0, 2.5], [-6, 6.5]], out: [[0, 6], [5, 6.5]], go: [[0.6, 26]], post: [[0, 10], [-7, 22]], corner: [[0, 10], [7, 20]], curl: [[0, 11], [-0.8, 9.5]], drag: [[0, 2], [-15, 4]], flat: [[7, 1.5]], dig: [[0, 12], [-9, 12.5]], seam: [[0, 22]], wheel: [[6, 1], [8, 18]], hitch: [[0, 5.5], [-0.3, 4.8]], stick: [[0, 6], [-1.6, 5.6]], sit: [[0, 8], [-0.7, 7.4]], whip: [[-2.6, 5], [2.2, 5.6]], angle: [[2.2, 1.2], [-4, 6]], cross: [[0, 6], [-22, 15]], comeback: [[0, 16], [2.6, 13.4]], fade: [[3.6, 25]], swing: [[5, -1], [8, 1.5]], screen: [[-1.6, -1.4], [-3.4, -1.2]], rbscreen: [[2, -1.6], [5.5, -1.2]], tescreen: [[1.2, -2], [4.2, -2.3]], bubble: [[3.2, -1.2]], glance: [[0, 5], [-4.5, 11.5]] };
  const DEEP = { go: 1, seam: 1, post: 1, corner: 1, wheel: 1, fade: 1 };
  // breaking routes keep running their last leg until the ball comes (Chat 7, Nick 12/14: a slant keeps crossing, an out keeps going
  // to the sideline); sit routes (curl, hitch, stick, sit, comeback) settle and face the QB. Before, every short man stopped at the
  // end of his leg, so 54% of targets had finished and stood ~0.7 s when the ball came out and defenders closed on a standing man.
  const KEEPS = { slant: 1, out: 1, dig: 1, drag: 1, cross: 1, flat: 1, whip: 1, angle: 1, swing: 1, glance: 1 };
  const FORM = { // offense spots [x, y] (mirrors form() in index.html)
    gun: { QB: [C, -3.7], RB: [C + 2.7, -3.9], WR1: [5, -0.1], WR2: [48.3, -0.1], TE: [C + 6.6, -0.3], FLEX: [13, -0.7] },
    single: { QB: [C, -0.6], RB: [C, -5.7], TE: [C + 6.4, -0.3] }, iform: { QB: [C, -0.6], FLEX: [C, -3.3], RB: [C, -6.1], TE: [C + 6.4, -0.3], WR1: [7, -0.1], WR2: [46.3, -0.1] },
    jumbo: { QB: [C, -0.6], RB: [C, -5.9], TE: [C + 6.3, -0.2], FLEX: [C - 6.3, -0.2], WR1: [11, -0.1], WR2: [42.3, -0.1] }, trips: { FLEX: [37.5, -0.7], TE: [42.6, -0.5], RB: [C - 1.8, -4.1] },
    empty: { RB: [17.5, -0.5], FLEX: [11, -0.7], TE: [40.5, -0.5] }, pistol: { QB: [C, -2.7], RB: [C, -5.9], TE: [C + 6.4, -0.3] }, bunch: { RB: [C - 2.7, -3.9], WR2: [43.6, -0.1], TE: [41.9, -1.6], FLEX: [45.4, -1.7] },
    ace: { QB: [C, -0.6], RB: [C, -5.7], TE: [C + 6.4, -0.3], FLEX: [C - 6.4, -0.3], WR1: [7, -0.1], WR2: [46.3, -0.1] }, split: { RB: [C + 2.7, -3.9], FLEX: [C - 2.7, -3.9], TE: [C + 6.4, -0.3] } };
  const OLX = [C - 4.2, C - 2.1, C, C + 2.1, C + 4.2];
  const SLOTS = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'];
  // coverage shells: zone landmarks [x, depth, radius]
  const ZL = { d3l: [9, 17, 11], d3m: [C, 19, 11], d3r: [44.3, 17, 11], d2l: [15, 17, 13], d2r: [38.3, 17, 13], q1: [7, 14, 9], q2: [20, 15, 9], q3: [33.3, 15, 9], q4: [46.3, 14, 9],
    fl: [9, 5, 7], fr: [44.3, 5, 7], hl: [18, 8, 7], hr: [35.3, 8, 7], hm: [C, 9, 7] };

  const KS = { rd: 0.012, rb: 0.055, rn: 0.7, late: 1.6, er: 0.11, scr: 0.004, miss: 0.06, tk: 1.3, c0: 6, int: 0.15, reach: 0.55, vreach: 0.35, lane: 6, brk: 0.45, brkD: 0, deepTh: 2.0, pc: 1.4 }; // tuning knobs (tools/sim_calib.js)
  // Chat 1b (12/13): physical inputs. Outcomes come out of these (reach, ball speed, hit force, read error), never out of
  // a preset percentage; the only randomness left is small execution noise scaled by ratings and pressure (PHYS.*N).
  // Anchors are real measurements (tools/pass_benchmarks.md): each base value sets what an average player does with an
  // average rep (e.g. a 64-hands receiver on a routine ball), the ratings and the situation do the rest.
  // Run sim (12/24): physical inputs for blocks, reads and pursuit; no yards, lanes or breakaways are rolled anywhere.
  // push: how fast a pair moves when the blocker is winning (yd/s), shed: progress a defender makes toward coming off his block
  // per second, slip: how often a man in space slips a block, read: seconds until each level is sure it's a run.
  // Called screens and boots (12/27). reach: how far from his spot a blocker goes looking for a man, stalk: a receiver's block in space lasts a bit
  // less, fakeX / fakeD / fakeV: where and how fast the QB carries out a boot fake, way: yards of open grass in front of the roll before he trusts his
  // legs over a man chasing him. b*: what throws behind the line really do (tools/screen_fit.js): caught, picked, yards after by how open he looks.
  const SC = { reach: 14, stalk: 0.3, fakeX: 0.8, fakeD: 6, fakeV: 7, way: 4, near: 1.3, gain: 3, crash: 1.2, bc: [0.67, 0.016], bcS: [0.92, 0.01], bi: [0.1, 1.0], by: [0, 1.1], byD: 0.1, wait: 2.6, out: 1.3, back: 9, shut: 2, shutG: 4.5, te: 0.7, teW: 2.3, teO: 0.9, hurry: 4 };
  const RB_ = { push0: 0.62, pushK: 0.036, pushN: 0.5, shed0: 0.2, shedK: 0.013, tack: 0.012, el: 0.015, shedN: 0.7, wrong: 0.9, dbl: 0.7, slip: 0.75, flow: 0.75, arm: 1.0, armP: 0.75, readLB: 0.58, readS: 0.9, readC: 1.0, see: 0.75, fall: 0.5, tk: 0.3, fum: 0.42, fumN: 0.12, lbY: 2.3 };
  const QR_ = { draw: 0.85, power: 0.3, sweep: 0.12, sneak: 0.1, set: 0.45, wedge: 8, pile: 1.5, hold: 0.35, get: 0.55, pileK: 0.026, reach: 0.006 }; // h47: seconds after the snap he goes; set = how long the line shows pass; wedge = three men surging together on a sneak; reach = yards of dive per inch of height
  // Receiver brain (12/24). look: seconds between his looks, err: how wrong his picture can be (yd of space), qsee: how long a QB who
  // read it differently keeps throwing to the old spot. The weights are what he cares about, never a rule for what he must do.
  const RX = { look: 0.46, err: 0.95, fid: 1.5, pre: 2.2, mv: 0.9, sit: 1.1, crowd: 0.5, side: 0.8, qsee: 0.45, qK: 0.55, hot: 0.55, turn: 0.62 };
  // QB instinct (12/24, Nick): ins = his own urge to run, from his real scramble rate that season (tools/build_qbrun.py), 0 = a typical NFL
  // starter, Goff about -0.4, Lamar about 1.1. It moves how early he thinks about running (think), how many yards he has to see before he goes
  // (need, in the pocket / onM, on the move) and how open a man must be to talk him out of it (thr). Never a chance to scramble: he still has to
  // see the room, with a read error that grows as his IQ drops (err, yards).
  const QBI = { feel: 0.72, think: 2.15, thinkI: 0.5, need: 4.7, needI: 1.5, press: 1.4, onM: -1.6, onMI: 1.6, set: 0.5, thr: 1.0, open: 0.8, err: 1.5, man: 0.75, look: 0.22, brk: 0.9, boot: 0.95, bite: 0.95, off: 1.2, offT: 0.3, wide: 0.18, comeOff: 2.7, up: 2, rpoD: 0.75, give: 1.15, key: 0.42, bub: 3, keepI: 1.2, rdN: 1.6, rpoO: 2.15 };
  // The quarterback's eyes (12/25, Nick: 'he should only know what he can see'). cone / edge: how far off his line of sight he sees a man well / at all (rad),
  // eye: his eyes sit this far under the top of his head (in), set: a lineman's height in his stance against standing up (assumed 0.92), turn: how fast head
  // and eyes move (rad/s), hear: how close a man he isn't looking at gets before he feels him (yd), unk: how much he marks a man down per second since his
  // last look, mem: how long he pictures a man he lost carrying on the way he was going (s). Height only sets what he can see over; it never touches his ratings.
  const VS = { cone: 0.5, edge: 1.05, eye: 4.5, set: 0.92, setN: 0.012, turn: 6, turnK: 0.09, hear: 1.9, hearK: 0.03, unk: 1.8, unkK: 0.05, mem: 0.45, memK: 0.015 };
  // What each choice is worth to him, in yards (12/25): his own experience of what a throw to a man this open at this depth does (measured from the sim with
  // tools/qb_brain.js), what a first down, a sack and a pick are worth on this down, and what he expects if he waits. The best one wins; nothing is a set chance.
  // a / c / i / y: throws by depth (3, 8, 16, 25, 45 yd), completion = c0 + c1 x how open he thought the man was (cap c2), picked = i0 x exp(-i1 x open), yards after = y0 + y1 x open.
  // K: what keeping the drive alive is worth (yd). sack: yards lost + the strip risk. haz: how fast a pocket goes bad per second, hazT: more so after 2.2 s.
  const QV = { a: [3, 8, 16, 25, 45], c0: [0.4, 0.26, 0.23, 0.2, 0.02], c1: [0.085, 0.115, 0.08, 0.055, 0.02], c2: [0.77, 0.74, 0.64, 0.46, 0.12], i0: [0.12, 0.15, 0.18, 0.18, 0.15], i1: [0.58, 0.42, 0.32, 0.18, 0.05], y0: [0.4, 2.5, 3, 3, 2], y1: [1.3, 1, 1, 1.8, 1],
    K: 28, td: 25, last: 0.38, int: 300, punt: 0.008, care: 0.003, sack: 7, strip: 3, haz: 0.1, hazT: 0.12, second: 0.95, loose: 8, tick: 0.1, run: 1.5, ins: 1.8, aw: 6, ground: 9, decoy: 0.2, scrL: 1.5, scrT: 0.1, scrK: 5, clk: 3.4, clkK: 5, near: 44 };
  // chance a drive picks up its first down from here (rough NFL averages: 2nd and 10 about 54%, 3rd and 5 about 45%)
  const serP = (d, togo) => togo <= 0 ? 1 : d <= 1 ? 0.67 : d === 2 ? 0.85 * Math.exp(-0.045 * togo) : d === 3 ? 0.75 * Math.exp(-0.1 * togo) : 0;
  const HOLEX = { A: 0.25, B: 3.15, C: 5.3, D: 8, E: 12.5 };
  const PHYS = { look: 0, wind: 0.3, pedal: 1, rel: 0.3, stem: 0.8, cutT: 0.3, drop0: 1.1, drop3: 1.65, drop5: 2.35, drop7: 2.8, dropAl: { gun: 0, pistol: 0, uc: 0.05 }, paT: { gun: 0.2, pistol: 0.4, uc: 0.45 }, paB: { gun: 0.2, pistol: 0.65, uc: 0.65 }, reachK: 0.52, reachB: 4, dive: 0.55, relH: 1.17, dlReach: 1.31, catch0: 1.3, catchN: 0.55, dbHands: 0.7, esc0: -0.15, escN: 0.6, seeHim: 0.35, feel: 4.5, scrL: 4.3,
    tk0: 0.68, tkN: 0.6, mv0: -0.55, mvN: 0.9, fum0: 2.45, fumN: 0.5, strip0: 2.65, pickT: 0.5, hotRel: 0.3, percB: 0.2, percK: 0.04, er0: 1.3, zone0: 0.13 }; // er0: QB ball placement, anchored to FTN 2023-24 catchable rates by depth (84/80/65/43%)
  // The fight for the ball (12/25, Nick: 'the defender lets it happen, receivers should fight for the catch'). Physical inputs only: who gets it comes
  // from where both men are, how fast, which way they face, how high they get and how good they are. bite / biteK: seconds a fooled man follows the
  // fake; bal: how much too fast (yd/s) for the cut an average man's feet still hold; foot: small differences from step to step. body: a man's half width.
  const FT = { turnT: 0, bite: -0.05, biteK: 0.3, biteN: 0.09, biteMax: 0.6, lean: 0.5, tstep: 1.5, bal: 5.5, foot: 0.12, stum: 0.8, fall: 1.25, body: 0.3, dOff: 0, rOff: 0, fkOff: 0, hips: 1, front: 0.38, stride: 0.14, settle: 0, lev: 0, align: 1, dC: 3, dL: 3, dS: 3.5 };
  const reachOf = h => (PHYS.reachK * (h || 73) + PHYS.reachB) / 36; // arm reach from the body (yd): half a wingspan plus the hands
  // ---------- ball height + jumping (12/14 Chat 7, Nick: no ball is catchable just because it's near a man) ----------
  // Every pass flies in 3D under gravity. Standing reach 1.33 x height (an assumption). Max vertical from the nflverse combine fit
  // on weight, 47.1 - 0.0577 wt inches, plus explosiveness (speed/burst, coverage/rush) and a little strength (only RBs carry a
  // power rating); a run-up jump gets ~10% more (assumed). A man can only play the ball where its height is under his ceiling.
  const GRAV = 10.7; // yd/s^2
  const standOf = p => 1.33 * (p.ht || (p.p && p.p.ht) || 73) / 36;
  function vertOf(p) { const q = p.p || {}, ex = q.speed || q.burst || p.cov || p.rush || 64, st = q.power || 64;
    return Math.max(0.45, (47.1 - 0.0577 * wtOf(p) + (ex - 64) * 0.1 + (st - 64) * 0.03) / 36); }
  const ceilOf = p => standOf(p) + vertOf(p) * (p.sp > 0.5 * p.top ? 1.1 : 1);
  // he lands with what his takeoff allowed: nothing slows him in the air, so a run-up jump keeps part of his run-up (less the
  // higher he had to go, and less for a heavier man) in the same direction, and a stop-on-a-dime high-point lands near 0. He can't
  // push off again until his feet are under him (step(): p.land).
  function landJump(p, b) { if (!b || !(b.need > 0)) return 0; const h = clamp(b.need / vertOf(p), 0, 1), w = wtOf(p);
    slow(p, clamp((1 - 0.55 * h) * clamp(1 - (w - 200) * 0.0015, 0.75, 1.05), 0, 1)); p.land = 0.12 + 0.28 * h + Math.max(0, w - 200) * 0.0008; return h; }
  // ---------- bodies (12/14 Chat 6, Nick: real body mechanics for every man on every snap) ----------
  // From the nflverse combine (2000-26, 8,968 players), fit on weight: 40 = 3.395 + 0.00565 wt, shuttle = 3.312 + 0.00443 wt.
  // Sprint: speed builds as a = (top / tau) x (1 - v / top); tau = 0.351 + 0.00067 wt, solved from the combine 40 taking top speed as
  // 1.12 x the 40's average speed (an assumption): a 192-lb CB covers 10 yd in ~1.46 s, a 311-lb lineman in ~1.71 s.
  // Cutting: sideways grip 12.8 yd/s^2 (~1.2 g, an assumption) for a 192-lb CB, scaled by (4.17 / the shuttle at his weight)^2, so a
  // turn at speed v carves a radius of v^2 / grip (bigger men turn wider); braking 1.15 x grip. Ratings move both a little:
  // burst/speed/mobility (or coverage/rush) for the sprint, route running for a receiver's plant.
  // (12/23, Nick: 'defenders get way too fast') those combine-derived numbers made everyone hit speed, stop and turn 2-3x quicker than men in
  // pads really do. One real game's tracking (KC-NE 9/7/2017, tools/ngs_bursts.py): of 890+ bursts nobody went from 1.5 to 6 yd/s in under
  // ~1.2 s (the sim took 0.5), sideways grip tops out ~6-7 yd/s^2 (was 12.8) and hard braking ~6-7 (was 14.7). Top speeds were right and stay.
  // The spread by weight and ratings is unchanged: tau is the old curve x2.7; grip and braking keep the shuttle scaling.
  const BODY = { tau0: 0.95, tauW: 0.0018, g0: 7.5, sh0: 4.17, brk: 0.95, pedal: 0.6 };
  // seconds to cover d yards from speed v0 on his own sprint curve, and yards covered in ft seconds (12/23: the QB, blitz pickup and routes use these)
  const runD = (p, ft, v0) => p.top * ft - Math.max(0, p.top - (v0 || 0)) * p.tau * (1 - Math.exp(-ft / p.tau));
  function runT(p, d, v0) { let a = 0, b = 0.5; while (runD(p, b, v0) < d && b < 12) { a = b; b *= 1.6; } for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (runD(p, m, v0) < d) a = m; else b = m; } return b; }
  // the share of his top speed he can carry through a cut of angle a: real 60-120 degree breaks keep ~70% of the speed going in; a full reversal
  // is nearly a stop. Better route runners (and quicker men) carry a little more.
  const cutV = (p, a) => p.top * (0.1 + 0.9 * Math.cos(a / 2) * Math.cos(a / 2)) * p.cutK;
  const bigTop = (wt, r) => vCap(1.12 * 40 / (3.395 + 0.00565 * wt) + ((r || 64) - 64) * 0.02); // a lineman's top speed from the combine 40 at his weight
  const wtOf = p => p.wt || (p.p && p.p.wt) || 210;
  // ---------- weather and tired legs (12/27, Nick) ----------
  // WX is what the day does to this snap, all physical (engine.js wxSnap): grip = share of dry traction, patch = how much that changes from one spot to the next,
  // slick = how hard the ball is to hold (0 dry, 1 soaked and cold), deep = snow underfoot, wx / wy = wind in mph across and down the field as the offense
  // sees it. Nothing here is a chance to slip or drop: men start, stop and cut with the grip they have, every hard cut is held against the turf under that one
  // foot (plant), and the ball flies in the wind. No weather = the same snap as before, to the last roll.
  // tau / cut: how much of the lost grip shows up in his start and in the speed he dares to cut at (he feels the field, so he shortens up, but not all the
  // way). hold: the change of speed (yd/s) a dry field holds with room to spare. fall: how far past his footing he goes down instead of sliding.
  const WXK = { top: 0.5, turn: 1, brk: 1, tau: 0.6, cut: 0.4, hold: 7.8, fall: 0.14, er: 0.15, air: 0.07, know: 0.6, knowK: 0.008, gust: 0.25, catch: 0.13, fum: 0.2, seeW: 0.07, seeA: 0.0032 };
  let WX = null, WXR = null, TIR = null;
  // the foot goes in the ground: what the cut asks (how hard he changes speed, a little more for a big man) against what this spot of grass gives him
  function plant(p, dv) { const w = wtOf(p), q = p.p || {}, ag = q.route || q.burst || q.mob || p.cov || p.rush || 64;
    const ask = dv / WXK.hold * clamp(1 + (w - 200) * 0.0012, 0.9, 1.15) * (1 + (p.tf || 0) * 0.08), sl = ask - WX.grip * (1 + gauss(WXR) * WX.patch) * clamp(1 + (ag - 64) * 0.003, 0.9, 1.1);
    if (sl <= 0) return; const k = Math.min(1, sl / WXK.fall);
    if (k >= 1 && !p.up) { p.down = 0.75 + Math.min(0.6, (sl - WXK.fall) * 2) + Math.max(0, w - 190) * 0.002; p.pl = 0; } // his feet go out from under him
    else { slow(p, 1 - 0.55 * k); p.land = Math.max(p.land || 0, 0.1 + 0.3 * k); }
    WX.log.push([p.id, +WX.now.toFixed(2), +k.toFixed(2), p.down > 0 ? 1 : 0]); }
  function body(p) { const wt = wtOf(p), q = p.p || {}, ag = p.ag != null ? p.ag : (q.burst || q.speed || q.mob || p.cov || p.rush || 64);
    p.tau = (BODY.tau0 + BODY.tauW * wt) * clamp(1 - (ag - 64) * 0.004, 0.85, 1.15);
    const gr = q.route != null ? (q.route - 64) * 1.4 : ag - 64, sh = 3.312 + 0.00443 * wt;
    p.grip = BODY.g0 * (BODY.sh0 / sh) * (BODY.sh0 / sh) * clamp(1 + gr * 0.005, 0.85, 1.2); p.brk = p.grip * BODY.brk;
    p.cutK = clamp(1 + gr * 0.005 - (wt - 200) * 0.0012, 0.75, 1.15); p.plT = clamp(0.1 + (wt - 200) * 0.0006 - gr * 0.0015, 0.05, 0.22); // his plant: speed kept through a cut, time the foot is down
    // a backpedaling DB turning to run has to open his hips first: heavier men take longer, better cover men are quicker (assumed 0.1-0.4 s)
    p.flipT = clamp(0.16 + (wt - 190) * 0.0012 - ((p.cov || 64) - 64) * 0.003, 0.1, 0.4);
    if (WX && WX.grip < 1) { const g = 1 - WX.grip; p.grip *= 1 - g * WXK.turn; p.brk *= 1 - g * WXK.brk; p.top *= 1 - g * WXK.top; p.tau *= 1 + g * WXK.tau; p.cutK *= 1 - g * WXK.cut; p.flipT *= 1 + g * 0.5; if (WX.deep) p.top *= 1 - 0.025 * WX.deep; }
    const f = TIR && TIR[p.id]; if (f > 0) { p.tf = f; p.top *= 1 - 0.035 * f; p.tau *= 1 + 0.15 * f; p.cutK *= 1 - 0.05 * f; } // heavy legs: a slower first step, a little off the top, softer cuts
    return p; }
  function Man(id, x, y, top) { this.id = id; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.tx = x; this.ty = y; this.top = top; this.sp = 0; this.acc = ACC; this.tf = 0; this.wk = 0; this.up = 0; this.hx0 = x; this.hx = new Float32Array(HIST).fill(x); this.hy = new Float32Array(HIST).fill(y); this.hi = 0; this.down = 0;
    this.g = undefined; this.unT = undefined; this.topH = undefined; this.evL = undefined; this.hidN = undefined; this.pn = undefined; this.pnT = undefined; this.bAx = undefined; this.bAy = undefined; this.pb = undefined; this.rb = undefined; this.rdM = undefined; this.apex = undefined; this.biteR = undefined; this.key = undefined; this.seeT = undefined; this.rush0 = undefined; this.rushR = undefined; this.bootT = undefined; this.sold = undefined; this.scP = undefined; this.scT = undefined; this.scC = undefined; this.out = undefined; this.bootL = undefined; this.hwT = undefined; this.name = undefined; this.p = undefined; this.tau = undefined; this.grip = undefined; this.brk = undefined; this.cutK = undefined; this.plT = undefined; this.flipT = undefined; this.hit = undefined; this.rbk = undefined; this.cap = undefined; this.pull = undefined; this.thru = undefined; this.vc = undefined; this.lock = undefined; this.lockD = undefined; this.drv = undefined; this.cool = undefined; this.combo = undefined; this.climb = undefined; this.pl = undefined; this.plC = undefined; this.plN = undefined; this.slot = undefined; this.route = undefined; this.cut = undefined; this.ht = undefined; this.deepB = undefined; this.stalk = undefined; this.look = undefined; this.hd = undefined; this.rush = undefined; this.tack = undefined; this.rs = undefined; this.wt = undefined; this.win = undefined; this.shed = undefined; this.vs = undefined; this.man = undefined; this.free = undefined; this.rdT = undefined; this.purs = undefined; this.aimE = undefined; this.cov = undefined; this.iq = undefined; this.hands = undefined; this.hawk = undefined; this.zone = undefined; this.react = undefined; this.deepS = undefined; this.last = undefined; this.lead = undefined; this.flat = undefined; this.felt = undefined; this.wps = undefined; this.wp = undefined; this.deep = undefined; this.run = undefined; this.eb = undefined; this.ld = undefined; this.o = undefined; this.bt = undefined; this.now = undefined; this.sm = undefined; this.sgB = undefined; this.y0L = undefined; this.bT = undefined; this.bel = undefined; this.belN = undefined; this.hotT = undefined; this.pn = undefined; this.pnT = undefined; this.doneT = undefined; this.blitz = undefined; this.missed = undefined; this.ped = undefined; this.eyeN = undefined; this.eyeT = undefined; this.eyeS = undefined; this.aj = undefined; this.ajx = undefined; this.ajy = undefined; this.fv = undefined; this.bk = undefined; this.flip = undefined; this.sit = undefined; this.qp = undefined; this.qpT = undefined; this.sitV = undefined; this.tried = undefined; this.hot1 = undefined; this.lev = undefined; this.ctd = undefined; this.ctT = undefined; this.eng = undefined; this.blk = undefined; this.blkd = undefined; this.seeT = undefined; this.gath = undefined; this.kept = undefined; this.ajT = undefined; this.ajJ = undefined; this.gT = undefined; this.fk = undefined; this.cv = undefined; this.lnT = undefined; this.go = undefined; }
  // the quarterback's picture of a man (12/25): where he was, and how he was moving, when he last saw him. One fixed shape for everyone keeps it quick
  function Pic(p) { this.id = p.id; this.src = p; this.top = p.top; this.tau = p.tau; this.grip = p.grip; this.brk = p.brk; this.x = 0; this.y = 0; this.lx = 0; this.ly = 0; this.vx = 0; this.vy = 0; this.sp = 0; this.down = 0; this.shed = 0; this.vs = null; this.react = 0; this.sT = 0; this.sQ = 0; this.at = 0;
    this.wps = null; this.wp = 0; this.ld = null; this.run = false; this.deep = false; this.sit = null; this.eb = p.eb || 0; this.qp = null; this.qpT = 0; this.now = 0; }
  function mkP(id, x, y, top, o) { return body(Object.assign(new Man(id, x, y, top), o || {})); }
  const slow = (p, k) => { p.vx *= k; p.vy *= k; p.sp = hyp(p.vx, p.vy); };
  function step(p) {
    if (p.down > 0) { p.down -= DT; slow(p, Math.max(0, 1 - 4 * DT)); p.x += p.vx * DT * 0.3; p.y += p.vy * DT * 0.3; return; }
    if (p.drv) { const k = 0.3; p.vx += (p.drv[0] - p.vx) * k; p.vy += (p.drv[1] - p.vy) * k; p.drv = null; p.sp = hyp(p.vx, p.vy); p.x = clamp(p.x + p.vx * DT, -1, W + 1); p.y += p.vy * DT; p.hi = (p.hi + 1) % HIST; p.hx[p.hi] = p.x; p.hy[p.hi] = p.y; return; } // locked in a block: the pair moves as one
    if (p.land > 0) { p.land -= DT; slow(p, Math.max(0, 1 - 1.5 * DT)); } // just landed from a jump: no push-off until his feet are under him
    else {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = hyp(dx, dy), lim = p.cap || p.top;
      // he eases up so he can stop on his mark at his own braking rate
      // (a man playing the ball runs through the catch point instead of pulling up at it)
      if (p.thru > 0) p.thru--; const vc = p.vc || 0; p.vc = 0; const want = p.thru > 0 && d > 0.05 ? lim : d < 0.25 && !vc ? 0 : Math.min(lim, Math.sqrt(vc * vc + 2 * 0.8 * p.brk * d)); // vc: the speed he can carry through the cut he's coming to
      // backpedal: a DB pedaling to keep his cushion faces the QB and can't run flat out; once he has to turn and run he opens his hips first
      if (p.ped) p.bk = 1; else if (p.bk && !(p.flip > 0)) { if (p.vy > 0.5 && dy > 0.5) p.flip = p.flipT; else if (p.vy < -0.5 || hyp(p.vx, p.vy) < 0.3) p.bk = 0; }
      if (p.flip > 0) { p.flip -= DT; if (p.flip <= 0) p.bk = 0; }
      const aF = p.flip > 0 ? 0.3 : 1, v = hyp(p.vx, p.vy), ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 0; let wx = ux * want, wy = uy * want;
      // covering a man (or a spot that moves with him): he matches that man's run and closes the rest, instead of pulling up at a spot that
      // keeps moving away (12/23: he braked as he got close and settled ~3 yd behind his man)
      if (p.fv) { wx = p.fv[0] + wx * 0.6; wy = p.fv[1] + wy * 0.6; const m = hyp(wx, wy); if (m > lim) { wx *= lim / m; wy *= lim / m; } p.fv = null; }
      if (p.plC > 0) p.plC -= DT;
      if (p.pl > 0) { p.pl -= DT; p.x = clamp(p.x + p.vx * DT, -1, W + 1); p.y += p.vy * DT; p.sp = v; p.hi = (p.hi + 1) % HIST; p.hx[p.hi] = p.x; p.hy[p.hi] = p.y; return; } // foot in the ground: no push yet
      { const wl = hyp(wx, wy), cs = v > 1.5 && wl > 1 ? (wx * p.vx + wy * p.vy) / (wl * v) : 1;
        // a hard cut (over ~55 degrees): he sinks and brakes along his line until he's down to the speed he can cut at, sticks the foot, and comes
        // out the new way. No more wide circles (12/23, Nick)
        if (cs < 0.57 && !(p.plC > 0)) { const vP = cutV(p, Math.acos(clamp(cs, -1, 1)));
          if (v <= vP + 0.3) { const k = Math.min(v, vP) * 0.85 / wl; const vx0 = p.vx, vy0 = p.vy; p.vx = wx * k; p.vy = wy * k; p.pl = p.plT; p.plC = FT.dOff ? 0.45 : 0.45 * clamp((v - 1) / 4, 0.2, 1); /* (12/25) moving slowly he can step the other way at once; only a hard cut at speed takes him that long to gather for the next one */ p.plN = (p.plN || 0) + 1; if (WX && WX.patch > 0) plant(p, hyp(p.vx - vx0, p.vy - vy0)); }
          else slow(p, Math.max(vP, v - p.brk * (p.bk ? FT.tstep : 1) * DT) / v); // (12/25) a DB in his pedal is low with his weight over his feet: he stops on a T-step, quicker than a man running upright (assumed 1.5x)
          p.sp = hyp(p.vx, p.vy); p.x = clamp(p.x + p.vx * DT, -1, W + 1); p.y += p.vy * DT; p.hi = (p.hi + 1) % HIST; p.hx[p.hi] = p.x; p.hy[p.hi] = p.y; return; } }
      if (v < 0.6) { // from (nearly) a standstill he can push off in any direction
        let ex = wx - p.vx, ey = wy - p.vy; const em = hyp(ex, ey), mx = p.top / p.tau * aF * DT; if (em > mx) { ex *= mx / em; ey *= mx / em; } p.vx += ex; p.vy += ey; }
      else { const hx = p.vx / v, hy = p.vy / v, par = wx * hx + wy * hy, per = -wx * hy + wy * hx;
        const up = p.top / p.tau * Math.max(0.08, 1 - v / p.top) * aF; // the sprint curve: quick off the mark, slower near top speed
        let dv = clamp(par - v, -p.brk * DT, up * DT), dp = clamp(per, -p.grip * DT, p.grip * DT); // along his line, and how hard his feet can bend it
        if (dv < 0) { const e = hyp(dv / (p.brk * DT), dp / (p.grip * DT)); if (e > 1) { dv /= e; dp /= e; } } // braking and cutting share the same footing
        const nv = Math.max(0, v + dv); p.vx = hx * nv - hy * dp; p.vy = hy * nv + hx * dp; }
      const cap = p.ped ? Math.min(lim, BODY.pedal * p.top) : lim, sp = hyp(p.vx, p.vy);
      if (sp > cap + 0.05) slow(p, Math.max(cap, sp - p.brk * DT) / sp); } // over a limit (a pedal, a block he's fighting through): he eases down at his braking rate
    p.sp = hyp(p.vx, p.vy); p.x = clamp(p.x + p.vx * DT, -1, W + 1); p.y += p.vy * DT; p.hi = (p.hi + 1) % HIST; p.hx[p.hi] = p.x; p.hy[p.hi] = p.y;
  }
  const lag = (p, n) => { const i = (p.hi - Math.min(HIST - 1, Math.max(0, n)) + HIST) % HIST; return [p.hx[i], p.hy[i]]; };
  // where a man was n ticks ago plus how he was moving then, carried forward: what a defender can see of him, projected ahead.
  // Without it, steering toward a man running at full speed slows the defender as he gets close (arrive-style), so DBs let
  // receivers run past them (12/13 Chat 2: deep throws were ~4 yd open with ~20 yd YAC)
  // where a receiver will be after ft seconds if he runs his route (the QB throws to the route's spot, not along his current
  // line): along his remaining waypoints, then settling (short and intermediate routes) or carrying on (verticals)
  function routeAhead(r0, ft) { const r = r0.qp && r0.qpT > r0.now ? Object.assign(Object.create(r0), r0.qp) : r0; /* until the QB sees the adjustment he still pictures the called route */ let x = r.x, y = r.y, left = runD(r, ft, r.sp || 0) * 0.95, i = r.wp, dx = r.vx, dy = r.vy;
    if (r.wps && i >= r.wps.length && !r.deep && !r.run) { const co = Math.min(ft, hyp(r.vx, r.vy) / (2 * r.brk)); return [x + r.vx * co, y + r.vy * co]; } /* (12/23) a man settling into his spot: throw it where he'll come to rest, not where he'd be if he kept drifting */
    if (!r.wps || i >= r.wps.length) { const v = hyp(r.vx, r.vy), k = v > 1 ? Math.max(ft, runD(r, ft, v) * 0.95 / v) : ft; return [x + r.vx * k, y + r.vy * k]; }
    for (; i < r.wps.length && left > 0; i++) { const [wx, wy] = r.wps[i], d = hyp(wx - x, wy - y); if (d < 1e-6) continue; dx = (wx - x) / d; dy = (wy - y) / d; if (d >= left) return [x + dx * left, y + dy * left]; x = wx; y = wy; left -= d; }
    if (!r.deep && !r.run) return [x, y]; // past his last cut a sit route settles into space there (see the receivers' vision below)
    if (r.run) { dx = r.ld[0]; dy = r.ld[1]; } // a breaking route carries on along its last leg (inbounds, short of the end line)
    return [clamp(x + dx * left, 1.5, W - 1.5), r.run ? Math.min(y + dy * left, r.eb - 1.5) : y + dy * left]; }
  // aim a breaking route ~6 yd on along its last leg so he runs through his last point instead of pulling up at it; at the sideline
  // he stays inbounds and turns upfield, and he never runs out the back of the end zone
  function runOn(r, x, y) { let tx = x + r.ld[0] * 6, ty = y + r.ld[1] * 6; if (tx < 1.5 || tx > W - 1.5) { tx = clamp(tx, 1.5, W - 1.5); ty = Math.max(ty, r.y + 2.5); } r.tx = tx; r.ty = Math.min(ty, r.eb - 1.5); }
  const lagAhead = (p, n, ahead) => { const [x0, y0] = lag(p, n), [x1, y1] = lag(p, n + 2); return [x0 + (x0 - x1) / (2 * DT) * ahead, y0 + (y0 - y1) / (2 * DT) * ahead]; };
  // reading the brakes (12/25, Nick: defenders were still backing up when short throws left). What a cover man sees is still his own reaction time old, but he
  // sees his man's hips sink too, not just how fast he was going: a man who's slowing down will be going slower, and not as far, by now. How much of it he
  // trusts is his coverage and his head (0 = he only sees the speed, the old way). Never what the receiver will really do: a man who slows and goes again fools him.
  const hipsOf = d => clamp(0.6 + (((d.cov || 64) - 64) * 0.6 + ((d.iq || 64) - 64) * 0.4) * 0.015, 0.15, 1) * FT.hips;
  function seen(p, n, T, k) { const [x0, y0] = lag(p, n), [x1, y1] = lag(p, n + 2), [x2, y2] = lag(p, n + 4), vx = (x0 - x1) / (2 * DT), vy = (y0 - y1) / (2 * DT), v = hyp(vx, vy), w = hyp(x1 - x2, y1 - y2) / (2 * DT);
    if (v < 0.5 || w <= v) return [x0 + vx * T, y0 + vy * T, vx, vy, 1]; const a = Math.min(8, (w - v) / (2 * DT)) * k, u = Math.max(0, v - a * T), m = (v + u) / 2 * (u > 0 ? T : Math.min(T, v / a)) / v; return [x0 + vx * m, y0 + vy * m, vx * u / v, vy * u / v, u / v]; }
  function chase(d, c, k) { const dist = hyp(c.x - d.x, c.y - d.y), lead = Math.min(1.1, dist / Math.max(d.top, 1)) * (k == null ? 0.85 : k); d.tx = c.x + c.vx * lead; d.ty = c.y + c.vy * lead; }

  // ---------- the defense's call and its look (12/25, Nick: disguised coverage) ----------
  // The coordinator calls the coverage the way that defense really does (a mixed call, the one weighted pick on defense), lines it up the way it should look, and
  // sometimes shows something else: he likes it more on passing downs, with smart defensive backs and against a smart quarterback, less when it leaves his safeties a
  // long way to run. It costs what it costs: they start from the look and have to get to their real spots on their own legs. creep: how much of that ground they
  // steal before the snap; a patient secondary gives less away, and that is what a smart quarterback catches.
  const DG = { base: -0.95, pass: 0.75, dc: 0.03, qb: 0.015, n: 0.6, creep: 0.3, creepD: 0.012, creepN: 0.2 };
  const HIGH = { c0: 0, c1: 1, c3: 1, c2: 2, c4: 2 };
  function defCall(R, X) { const u = R(), mS = X.dt.man, tS = X.dt.two, n = X.rushN;
    const cov = n >= 6 ? 'c0' : n === 5 ? 'c1' : X.shell === 'c2' ? 'c2' : u < mS ? 'c1' : u < mS + (1 - mS) * tS * 0.55 ? 'c2' : u < mS + (1 - mS) * tS ? 'c4' : 'c3';
    const c = { cov, rushN: n, hi: HIGH[cov], shi: HIGH[cov], mug: n > 4 ? 1 : 0, dis: null, creep: 0 }; if (X.card || X.box) { c.plain = 1; return c; }
    const pd = X.down >= 3 && X.togo >= 5 ? 1 : X.down === 2 && X.togo >= 8 ? 0.5 : 0, want = DG.base + pd * DG.pass + (X.dc - 66) * DG.dc + ((X.iq || 64) - 64) * DG.qb + gauss(R) * DG.n;
    if (want > 0 && X.yl < 90) { const k = n > 4 ? [['hide', 0.3]] : [['rot', 0.2 - (cov === 'c1' ? 0.1 : 0)], ['sugar', pd * 0.5]]; let b = null, bs = -9; for (const [id, v] of k) { const z = v + gauss(R) * 0.4; if (z > bs) { bs = z; b = id; } }
      c.dis = b; if (b === 'rot') c.shi = c.hi === 2 ? 1 : 2; else if (b === 'sugar') c.mug = 1; else { c.mug = 0; c.shi = 2; }
      c.creep = clamp(DG.creep - (X.dc - 64) * DG.creepD + gauss(R) * DG.creepN, 0, 0.8); }
    return c; }
  // where the safeties stand for a one-high, two-high or no-deep look; slot -1 / 1 = the side the extra receiver is on, so the right man comes down
  function safSpots(hi, cov, slot) { if (hi === 0) return [[18, 7], [35.3, 7]]; if (hi === 1) return cov === 'c1' && slot < 0 ? [[16.5, 7.5], [C + 2, 13.5]] : [[C, 13.5], [36, 8]]; return cov === 'c2' ? [[13.5, 14], [39.8, 14]] : [[19, 11.8], [34.3, 11.8]]; }
  // I: everything the engine already knows about the snap (ratings after every upgrade, card, scheme and familiarity effect)
  // F: { slot: ability multiplier } for abilities that can change this snap; used abilities come back in out.used
  function pass(R, I) {
    WX = I.wx ? Object.assign({ log: [], now: 0 }, I.wx) : null; WXR = R; TIR = I.tired || null; const wxS = WX ? WX.slick : 0;
    const off = I.off, qb = off.QB, form = Object.assign({}, FORM.gun, FORM[I.form] || {}), rt = I.routes || {}, trk = I.trk ? [] : null, TM = { fl: [], mv: [], fk: [], st: [] }, F = I.F || {}, used = [];
    const use = (slot, id) => { if (!used.some(u => u[0] === slot && u[1] === id)) used.push([slot, id]); return F[slot + ':' + id] || 0; };
    const ev = {};
    const RUN = I.run ? Object.assign({}, I.run) : null, OPT = RUN && RUN.opt || null, QBR = RUN && RUN.qb || null /* h47: a called quarterback run: draw, power, sweep or sneak */; let cSlot = RUN ? RUN.slot || 'RB' : null, CRES = RUN ? 'run' : 'complete';
    // OPT (12/24, Nick): 'zone' (Zone Read), 'power' (Power Read) or 'rpo'. One edge man is left alone and the quarterback reads him.
    // RN: the ball is (still) a run; an RPO throw turns it off and the play goes on as a pass.
    let RN = !!RUN; const kIns = I.qi ? clamp(Math.log((I.qi[1] + 5) / 17) * 0.55, -0.6, 1.4) : clamp(((qb.mob || 64) - 69) / 24, -0.6, 1.2);
    const ins = I.qi ? clamp(Math.log((I.qi[0] + 5) / 37), -1.1, 1.4) : clamp(((qb.mob || 64) - 69) / 24, -0.9, 1.3), BOOT = I.boot || null;
    const goal = 100 - I.yl, back = goal + 10, pa = I.call === 'pa' && !RUN, deepCall = I.call === 'deep' || pa;
    // ---------- offense ----------
    const O = {}, rec = [];
    OLX.forEach((x, i) => { const ol = I.ol[i] || { pb: 65 }; O['OL' + i] = mkP('OL' + i, x, -0.9, bigTop(ol.wt || 312), { pb: ol.pb + (I.wall || 0) + (I.hot ? 3 : 0), rb: (ol.rb || 65) + (I.hot ? 4 : 0), name: ol.name, p: { wt: ol.wt || 312, ht: ol.ht || 77, hands: 44, yac: 38, burst: 40, power: 72 } }); });
    O.QB = mkP('QB', form.QB[0], form.QB[1], vCap(8.2 + ((qb.mob || 64) - 70) * 0.046), { p: qb }); // (12/24) slow QBs were too slow: a 5.0 forty is ~8 yd/s on average over 40 yd
    for (const s of SLOTS) { const p = off[s]; if (!p) continue; const sp0 = form[s] || [C, -1], r = rt[s] || 'block';
      const spd = s === 'RB' || p.pos === 'RB' ? vCap(8.85 + ((p.burst || p.speed || 64) - 70) * (RUN ? 0.03 : 0.05)) : s === 'TE' || p.pos === 'TE' ? vCap(8.7 + ((p.speed || 64) - 70) * 0.038) : vCap(9.3 + ((p.speed || 64) - 70) * 0.038);
      const deepB = DEEP[r] && deepCall ? (F[s + ':deepthreat'] ? 0.35 * F[s + ':deepthreat'] : 0) + (F[s + ':seam'] ? 0.25 * F[s + ':seam'] : 0) : 0;
      const q = mkP(s, sp0[0], sp0[1], vCap(spd + deepB), { p, slot: s, route: r, cut: clamp(0.55 - ((p.route || p.hands || 64) - 60) * 0.012, 0.12, 0.6), ht: p.ht || (s === 'TE' ? 77 : 73) });
      q.deepB = deepB; O[s] = q; if (r !== 'block') { const o = sp0[0] < C ? -1 : 1, nm = r === 'screen' && s === 'TE' ? 'tescreen' : r === 'screen' && Math.abs(sp0[0] - C) < 6 ? 'rbscreen' : OPT === 'rpo' && r === 'post' ? 'glance' : r;
        q.wps = (RS[nm] || RS.curl).map(([dx, dy]) => [clamp(sp0[0] + dx * o, 1.5, W - 1.5), Math.min(back - 1, nm === 'flat' ? Math.max(1, sp0[1] + dy) : sp0[1] + dy)]); q.wp = 0; q.deep = !!DEEP[r] && nm !== 'glance'; q.run = !!KEEPS[nm]; q.eb = back; { const n = q.wps.length, a = n > 1 ? q.wps[n - 2] : sp0, b = q.wps[n - 1], l = Math.max(0.1, hyp(b[0] - a[0], b[1] - a[1])); q.ld = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } q.o = o; rec.push(q); } }
    // ---------- defense ----------
    const D = {}, dc = I.dCov, dr = I.dRun, db = I.db || [], LU = I.lu;
    // ball skills (Chat 8, Nick 12/14): from his real INTs and passes defended (nflverse, career to date). Hands = how many of
    // the balls he got a hand on he caught, measured against his position (where a safety plays is the sim's job, not his hands),
    // pulled toward the average on a small sample. Ball skills = how often he gets a hand on one (passes defended per game).
    // [real INT share of balls defended, passes defended per game, hands offset]: the offset anchors each position so the sim's
    // INT / (INT + breakups) matches the real share (safeties and linebackers face the QB more in the sim, so they need it)
    const BSK = { CB: [0.20, 0.78, -4], S: [0.31, 0.43, -5], LB: [0.19, 0.27, -12] };
    const bsk = row => { if (!row || !row.cG || !BSK[row.pos]) return {}; const [sh, pg, ho] = BSK[row.pos];
      const hs = (row.cInt + sh * 10) / (row.cPd + 10), rate = (row.cPd + pg * 16) / (row.cG + 16) / pg;
      return { hands: clamp(64 + ho + (hs - sh) * 90, 40, 84), hawk: clamp(rate, 0.6, 1.6) }; };
    const dSp = (k, x) => vCap(k + (x - 70) * 0.03);
    LU.D.forEach((d, i) => { D['DL' + i] = mkP('DL' + i, [C - 3.4, C - 1.1, C + 1.1, C + 3.4][i], 0.9, bigTop(d.wt || 290, d.rush - 6), { rush: d.rush - (I.bump || 0) - KS.c0 - (TIR && TIR['DL' + i] || 0) * 8, rushR: d.rush, tack: dr - 4, rs: d.run || dr, name: d.name, ht: d.ht || 76, wt: d.wt || 290, win: 0, shed: 0 }); });
    const shell = I.shell || 'base', box = I.box;
    const DC = I.dc && !I.dc.plain ? I.dc : null, lbY = shell === 'box' || box ? 3.4 : DC ? (DC.mug ? 2.3 : 4.9) : shell === 'blitz' ? 2.3 : 4.9; if (DC) ev.dlook = { hi: DC.shi, mug: DC.mug, dis: DC.dis };
    [[C - 6, lbY], [C, lbY + 0.3], [C + 6, lbY]].forEach(([x, y], i) => D['LB' + i] = mkP('LB' + i, x, y, dSp(8.9, dr), Object.assign({ cov: (dc + dr) / 2 - 3, tack: dr + 2, ht: (db[4 + (i === 2 ? 1 : 0)] || {}).ht || 74, wt: (db[4] || {}).wt || 240, iq: dc }, bsk(db[4 + (i === 2 ? 1 : 0)]))));
    const cbY = DC ? (DC.dis ? 6 : DC.cov === 'c2' ? 4.5 : DC.cov === 'c0' || DC.cov === 'c1' ? 5 : 7) : shell === 'c2' ? 3.5 : 6.5, w1 = O.WR1 ? O.WR1.x : 5, w2 = O.WR2 ? O.WR2.x : 48;
    D.CB0 = mkP('CB0', w1 + 0.6, cbY, dSp(9.5, dc + 1), Object.assign({ cov: dc + 1, tack: dc - 4, ht: (db[0] || {}).ht || 72, wt: (db[0] || {}).wt || 195, iq: dc }, bsk(db[0])));
    D.CB1 = mkP('CB1', w2 - 0.6, cbY, dSp(9.5, dc - 1), Object.assign({ cov: dc - 1, tack: dc - 4, ht: (db[1] || {}).ht || 72, wt: (db[1] || {}).wt || 195, iq: dc }, bsk(db[1])));
    const sY = shell === 'c2' ? 15 : 13;
    D.S0 = mkP('S0', shell === 'c2' ? 13 : 18, sY, dSp(9.35, dc), Object.assign({ cov: dc, tack: (dc + dr) / 2, ht: (db[2] || {}).ht || 73, wt: (db[2] || {}).wt || 205, iq: dc }, bsk(db[2])));
    D.S1 = mkP('S1', shell === 'c2' ? 40.3 : 35.3, shell === 'blitz' ? 8 : sY, dSp(9.35, dc), Object.assign({ cov: dc, tack: (dc + dr) / 2, ht: (db[3] || {}).ht || 73, wt: (db[3] || {}).wt || 205, iq: dc }, bsk(db[3])));
    // coverage call: blitzes play man (0 or 1 deep), Cover 2 shows its shell; otherwise the DC mixes his calls the way that
    // defense really did (I.dt: man share, two-high share from tools/build_dtend.py), shifted by the situation. A call is a
    // choice a real DC randomizes on purpose so he can't be read, so this is the one weighted pick left on the defense.
    const dt = I.dt || { man: 0.29, two: 0.405 }, mS = dt.man, tS = dt.two; // already shifted for the situation by the engine (DTSIT)
    if (DC) { const sl = O.FLEX && Math.abs(O.FLEX.x - C) > 7 ? Math.sign(O.FLEX.x - C) : 1, a = safSpots(DC.hi, DC.cov, sl), b = DC.shi === DC.hi ? a : safSpots(DC.shi, DC.shi === 1 ? 'c3' : 'c4', sl); // the look, plus whatever they've stolen toward where they really have to be
      ['S0', 'S1'].forEach((id, i) => { const d = D[id], x = b[i][0] + (a[i][0] - b[i][0]) * DC.creep, y = b[i][1] + (a[i][1] - b[i][1]) * DC.creep; d.x = d.tx = d.hx0 = x; d.y = d.ty = y; d.hx.fill(x); d.hy.fill(y); }); }
    const u = I.dc ? 0 : R(); let cov = I.dc ? (I.rushN >= 6 ? 'c0' : I.rushN === 5 ? 'c1' : I.dc.cov === 'c0' ? 'c1' : I.dc.cov) : I.rushN >= 6 ? 'c0' : I.rushN === 5 ? 'c1' : shell === 'c2' ? 'c2' : u < mS ? 'c1' : u < mS + (1 - mS) * tS * 0.55 ? 'c2' : u < mS + (1 - mS) * tS ? 'c4' : 'c3';
    const rushers = ['DL0', 'DL1', 'DL2', 'DL3']; const blitzOrd = ['LB1', 'LB0', 'S1', 'LB2'];
    for (let k = 0; k < I.rushN - 4; k++) { const b = D[blitzOrd[k]]; b.rush = dc - 4 + 10; b.blitz = 1; rushers.push(b.id); }
    const iq0 = qb.iq || 64;
    const DEF = Object.keys(D).map(k => D[k]), cover = DEF.filter(d => !rushers.includes(d.id));
    // assignments
    const MAN = { WR1: ['CB0'], WR2: ['CB1'], TE: ['LB2', 'S0', 'LB1', 'LB0', 'S1'], FLEX: ['S0', 'LB2', 'S1', 'LB0'], RB: ['LB0', 'LB1', 'LB2', 'S1'] };
    const free = new Set(cover.map(d => d.id));
    if (I.spy) { const s = D.LB1.blitz ? D.LB0 : D.LB1; s.spy = 1; free.delete(s.id); }
    const zoneOf = { c2: { CB0: 'fl', CB1: 'fr', S0: 'd2l', S1: 'd2r', LB0: 'hl', LB1: 'hm', LB2: 'hr' }, c3: { CB0: 'd3l', CB1: 'd3r', S0: 'd3m', S1: 'fr', LB0: 'fl', LB1: 'hm', LB2: 'hr' }, c4: { CB0: 'q1', CB1: 'q4', S0: 'q2', S1: 'q3', LB0: 'hl', LB1: 'hm', LB2: 'hr' } }[cov];
    if (zoneOf) { for (const d of cover) if (free.has(d.id) && zoneOf[d.id]) { const z = ZL[zoneOf[d.id]]; d.zone = [z[0], z[1], z[2], zoneOf[d.id][0] === 'd' || zoneOf[d.id][0] === 'q']; d.flat = zoneOf[d.id][0] === 'f'; free.delete(d.id); } }
    else { const order = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'].filter(s => O[s] && O[s].route !== 'block');
      const keep = DC && DC.hi === 1 && cov === 'c1' ? (D.S0.y > D.S1.y + 1 || Math.abs(D.S0.x - C) < Math.abs(D.S1.x - C) ? 'S0' : 'S1') : null; // the deep safety stays free
      for (const s of order) { const c = MAN[s].map(id => D[id]).filter(d => d && d.id !== keep && free.has(d.id)).sort((a, b) => hyp(a.x - O[s].x, a.y - O[s].y) - hyp(b.x - O[s].x, b.y - O[s].y))[0]; if (c) { c.man = O[s]; free.delete(c.id); } }
      // (12/15 Chat 9) one free safety plays the true deep middle with range across the whole field, carrying the deepest threat; every
      // other free man plays an underneath hole / robber zone. (It used to stack every free man, linebackers too, on the same deep spot.)
      const fs = [...free].filter(id => id[0] === 'S').sort((a, b) => Math.abs(D[a].x - C) - Math.abs(D[b].x - C) || D[b].y - D[a].y)[0], holes = ['hm', 'hl', 'hr'];
      for (const id of free) { const d = D[id]; if (id === fs) d.zone = [C, 17, W / 2, true]; else { const z = ZL[holes.shift() || 'hm']; d.zone = [z[0], z[1], z[2], false]; } } }
    if (cov === 'c1' && DEF.some(d => d.zone && d.zone[3])) for (const id of ['CB0', 'CB1']) if (D[id].man) D[id].lev = -1;
    if (I.dbl && O[I.dbl]) { const h = [D.S0, D.S1, D.LB1].find(d => !d.blitz && d.man !== O[I.dbl] && !d.spy); if (h) { h.man = O[I.dbl]; h.zone = null; h.bracket = 1; } }
    // the DC shades whoever has been killing him (I.shade from the game's stats): the nearest deep safety cheats over the top of
    // him in zone, and in man the free safety brackets him on passing downs
    if (I.shade && O[I.shade] && I.shade !== I.dbl && O[I.shade].route !== 'block') { const h0 = O[I.shade], h = [D.S0, D.S1].filter(d => !d.blitz && !d.spy && !d.bracket).sort((a, b) => Math.abs(a.x - h0.x) - Math.abs(b.x - h0.x))[0];
      if (h && h.zone) { h.zone = [h.zone[0] * 0.4 + h0.x * 0.6, Math.max(h.zone[1] - 2, 11), h.zone[2], true]; ev.shade = I.shade; }
      else if (h && !h.man && (I.down >= 3 || I.togo >= 7)) { h.man = h0; h.zone = null; h.bracket = 1; ev.shade = I.shade; } }
    // lined up over his man (12/25, Nick: the defender on the hitch 'just stands there'). A linebacker or safety with a slot man or tight end used to start from his spot in the
    // box, up to 8 yd away, and sprint sideways for two seconds; when the route broke he was still running past it. Real ones walk out before the snap: over a man, a step
    // inside him; an underneath zone man splits the difference between the box and his zone. Pass plays only: the run sim keeps its fronts.
    if (!RUN && FT.align) for (const d of cover) { if (d.spy || d.bracket) continue; let nx = d.x, ny = d.y;
      if (d.id[0] === 'C') { if (d.man) ny = Math.min(ny, FT.dC); }
      else
      if (d.man && d.man.slot !== 'RB') { nx = d.man.x + (d.man.x < C ? 1 : -1); ny = Math.min(d.y, d.id[0] === 'L' ? FT.dL : FT.dS); if (DC && DC.dis === 'rot' && DC.shi === 2 && d.id[0] === 'S') { nx = d.x + (nx - d.x) * DC.creep; ny = d.y + (ny - d.y) * DC.creep; } } // hiding it: he stays back until the snap and has to come down to his man
      else if (d.zone && !d.zone[3] && d.id[0] === 'L') { const w = rec.some(r => Math.sign(r.x - C) === Math.sign(d.zone[0] - C) && Math.abs(r.x - C) > 7) ? 0.6 : 0.3; if (Math.abs(d.zone[0] - C) > 3) nx = d.x + clamp((d.zone[0] - d.x) * w, -7, 7); }
      if (nx !== d.x || ny !== d.y) { d.x = nx; d.y = ny; d.hx0 = nx; d.tx = nx; d.ty = ny; d.hx.fill(nx); d.hy.fill(ny); } }
    // reaction time: coverage rating vs the receiver's route running; play-action freezes the second level for a beat
    for (const d of cover) d.react = (d.tf || 0) * 0.05 + clamp(0.28 + ((d.man ? (d.man.p.route || 64) : 66) - d.cov) * 0.006 + (I.hot ? 0.06 : 0) - (d.hawk ? (d.hawk - 1) * 0.06 : 0), 0.06, 0.42);
    // ---------- line: each pair fights; the winner's progress is real time ----------
    const blockers = LU.m.map(x => ({ o: O['OL' + x.o], d: D['DL' + x.d], pb: x.pb + (I.wall || 0) + (I.hot ? 3 : 0) }));
    const freeOL = [O.OL2]; // the center helps (lineUp's help flag)
    const stay = SLOTS.filter(s => O[s] && O[s].route === 'block').map(s => O[s]);
    const pickUps = stay.slice();
    // slide protection: the center (free vs a 4-man rush) takes the first extra rusher, like a real 5-man slide; backs and
    // tight ends kept in take the next ones, then the back's blitz check (12/13 Chat 2: the center used to 'help' and never block)
    let cFree = true;
    rushers.slice(4).forEach(id => { const b = D[id]; let pk = null; if (cFree) { cFree = false; blockers.push({ o: O.OL2, d: b, pb: O.OL2.pb - KS.c0 }); return; } pk = pickUps.shift();
      // the back checks for a blitz before he releases: he stays in if he and the QB diagnose it (QB IQ sets the protection,
      // the back's own feel for it grows with how much of a blocker he is) before his release (~0.5 s)
      const diag = 0.62 - (iq0 - 64) * 0.008 - (((O.RB && O.RB.p.power) || 64) - 64) * 0.005 - (I.tells ? 0.12 : 0) + gauss(R) * 0.09;
      if (!pk && O.RB && O.RB.route !== 'block' && !(O.RB.route === 'screen' && I.prim && I.prim[0] === 'RB') && !O.RB.kept && diag < PHYS.pickT) { pk = O.RB; pk.kept = 1; pk.route = 'block'; const i = rec.indexOf(pk); if (i >= 0) rec.splice(i, 1); }
      if (pk) blockers.push({ o: pk, d: b, pb: (pk.p.block || pk.p.power || 60) - 4 - KS.c0 }); else b.free = 1; });
    // hot read: the QB gets it out quick only if he sees the free man in time (his recognition + release beats the rusher's trip)
    let hot = false; { const fr = rushers.map(id => D[id]).filter(d => d.free);
      if (fr.length) { const arr = Math.min(...fr.map(d => runT(d, hyp(d.x - form.QB[0], d.y - form.QB[1])))) , see = clamp(0.75 - (iq0 - 64) * 0.02 - (I.tells ? 0.25 : 0), 0.15, 1.2) + gauss(R) * 0.12; hot = see + PHYS.hotRel < arr; } }
    if (hot) ev.hotRead = true;
    blockers.forEach(b => { b.d.vs = b; b.d.win = 0; });
    // a bootleg (12/24): the whole front sells the run one way and nobody blocks the end man on the side the QB rolls to. He has to decide for
    // himself whether the back really has the ball; a smart one stays home sooner.
    let bs = 0, bootD = null; if (BOOT) { for (const r of rec) { const w = r.wps[r.wps.length - 1]; if (r.route === 'screen') bs -= r.o * 30; else if (w[1] < 18) bs += clamp(w[0] - C, -16, 16) * (w[1] < 13 ? 1 : 0.6); } bs = bs < 0 ? -1 : 1;
      bootD = D[bs > 0 ? 'DL3' : 'DL0']; const i = blockers.findIndex(b => b.d === bootD); if (i >= 0) { const b = blockers[i]; b.o.bootL = 1; blockers.splice(i, 1); } bootD.vs = null; bootD.free = 1;
      bootD.bootT = QBI.bite + (BOOT.naked ? 0 : 0.2) - ((bootD.iq || dc) - 64) * 0.012 - Math.max(0, ins) * 0.12 + gauss(R) * 0.22; }
    if (RUN) setupRun();
    // ---------- QB plan ----------
    // alignment (Chat 3, Nick 12/13): from the gun he's already 5 yd deep when the ball arrives; from under center he takes the
    // snap and has to get back there; play-action from under center or the pistol means a full fake with his back turned, from
    // the gun only a mesh in place (NGS 2022-25 snap-to-throw: UC no-PA 2.62 / PA 3.23, gun 2.59 / 2.76, pistol 2.35 / 3.12)
    const al = ['gun', 'trips', 'empty', 'bunch', 'split'].includes(I.form) ? 'gun' : I.form === 'pistol' ? 'pistol' : 'uc'; ev.al = al; if (pa) ev.pa = 1;
    const T0 = ({ gun: 0.75, pistol: 0.9, uc: 1.05 }[al] + (pa ? PHYS.paT[al] : 0)) * (hot ? 0.7 : 1);
    const iq = qb.iq || 64, gen = I.down >= 3 ? use0('QB:general') : 0;
    function use0(k) { return F[k] || 0; }
    const rdT = clamp(0.55 - (iq - 64) * 0.006 - gen * 0.08, 0.3, 0.75) - (I.tells && I.rushN > 4 ? 0.1 : 0);
    // read order: the play's primary first, then the men he trusts most (chemistry); a man who's rattled today (confidence) slides
    // to the back, because the coach and the QB stop going to him
    const CH = I.chem || {}, cold = new Set(I.cold || []), prim = (I.prim || []).filter(s => O[s] && O[s].route !== 'block' && !cold.has(s));
    const order = prim.concat(rec.map(r => r.slot).filter(s => !prim.includes(s) && !cold.has(s)).sort((a, b) => (CH[b] || 0) - (CH[a] || 0))).concat(rec.map(r => r.slot).filter(s => cold.has(s)));
    { const tr = order.slice(1).find(s => (CH[s] || 0) >= 0.6); if (tr && order.indexOf(tr) > 1) { order.splice(order.indexOf(tr), 1); order.splice(1, 0, tr); } } // a trusted man is his second look on every play
    // (12/23) crossing and wrapping routes aren't there at their first step: the QB lets the man clear the traffic (yards past the first point)
    const CLEAR = { drag: 6, cross: 8, wheel: 8, slant: 0.5, angle: 2, swing: 2, dig: 1 };
    const armV = 25 + ((qb.arm || 64) - 64) * 0.15; // release speed ~51 mph for an average arm, ~59 for a 90 (NFL QBs ~47-60 mph); was 43 mph
    for (const r of rec) { const w0 = r.wps[0], one = r.wps.length === 1, dy = one && r.deep ? Math.min(w0[1], 15) - r.y : w0[1] - r.y, dx = one && r.deep ? 0 : w0[0] - r.x;
      // ...and never before the QB's drop for that depth is done (3-step for quick routes, 5-step intermediate, 7-step deep)
      const cutv = one ? r.top : (() => { const n = r.wps[1], a1 = Math.atan2(w0[1] - r.y, w0[0] - r.x), a2 = Math.atan2(n[1] - w0[1], n[0] - w0[0]); return cutV(r, Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)))); })();
      const dep = (one && r.deep ? 15 : w0[1]), drop = OPT ? QBI.rpoD : dep <= 1 ? PHYS.drop0 : dep <= 6 ? PHYS.drop3 : dep <= 15 ? PHYS.drop5 : PHYS.drop7;
      r.bt = Math.max(drop + PHYS.dropAl[al], 0.12 + runT(r, hyp(dx, dy) + (one && r.deep ? 0 : CLEAR[r.route] || 0)) + (one ? 0 : clamp((r.top - cutv) / r.brk, 0, 1) * 0.3 + r.plT)); if (r.route === 'bubble') r.bt = Math.min(r.bt, 0.85); if (r.route === 'screen' && !BOOT && (r.slot === 'RB' || r.slot === 'TE')) r.bt = Math.max(r.bt, r.slot === 'TE' ? SC.teW : SC.wait); /* the slow screen: he lets the rush come and the linemen get out first */ /* (12/23) off the line on his own sprint curve, sinking into the cut, the plant */ }
    const brk = r => (hot && !r.deep && r.route !== 'screen' ? 0.95 : r.bt + (pa && !BOOT ? PHYS.paB[al] : 0)) - (CH[r.slot] || 0) * 0.25; // a trusted man gets the ball out on anticipation // deep balls go out on anticipation // a route is ready to throw to at its break
    let t = 0, phase = RUN ? 'mesh' : 'drop', read = 0, readT = 0, ball = null, carrier = null, res = null, pressT = null, feelT = null, pz = null, escaped = false, onRun = false, held = false;
    const looks = [];
    const ALL = Object.keys(O).map(k => O[k]).concat(DEF);
    // ---------- team pursuit (12/14 Chat 6, Nick) on every ball carrier (after the catch, scrambles, returns) ----------
    // The man in front on the sideline side plays contain: he stays outside him, so his open lanes bend back inside. The other men
    // in front come at him inside-out. Everyone else runs the true angle to where he'll meet him (a smarter man aims truer; nobody
    // aims short by design). A man who can't run him down on that line angles for the spot on the goal line ahead of him.
    function pursue(list, c, gy) { if (!list.length) return;
      const cs = hyp(c.vx, c.vy), side = c.vx > 0.8 ? 1 : c.vx < -0.8 ? -1 : (c.x < C ? -1 : 1), gl = gy > 0 ? goal : -I.yl;
      let cont = null, cb = -1e9;
      for (const q of list) { const ah = (q.y - c.y) * gy; if (gy > 0 && !(q.id[0] === 'C' || q.flat)) continue; /* (12/15 Chat 10) contain is a corner's or a flat defender's job, never a lineman's or a linebacker's */ if (ah > 0.5 && hyp(q.x - c.x, q.y - c.y) < 18) { const o = (q.x - c.x) * side + ah * 0.2; if (o > cb) { cb = o; cont = q; } } }
      for (const q of list) {
        if (q.aimE == null) { const iq = q.iq || (q.p && (q.p.iq || q.p.route)) || 60; q.aimE = gauss(R) * clamp(0.14 - (iq - 64) * 0.003, 0.03, 0.25); }
        const rx = c.x - q.x, ry = c.y - q.y, a2 = cs * cs - q.top * q.top, b2 = 2 * (rx * c.vx + ry * c.vy), c2 = rx * rx + ry * ry; let T = null;
        if (Math.abs(a2) > 1e-6) { const dsc = b2 * b2 - 4 * a2 * c2; if (dsc >= 0) { const rr = [(-b2 - Math.sqrt(dsc)) / (2 * a2), (-b2 + Math.sqrt(dsc)) / (2 * a2)].filter(u => u > 0); if (rr.length) T = Math.min(...rr); } }
        else if (b2 < 0) T = -c2 / b2;
        if ((T == null || T > 4) && gy > 0 && rushers.includes(q.id)) { chase(q, c); continue; } // (12/15 Chat 10) a rusher who can't run him down trails him from behind; the goal-line angle is the secondary's job
        if (T == null || T > 4) { const tg = c.vy * gy > 0.3 ? (gl - c.y) / c.vy : 2, tt = clamp(tg, 0.5, 4); q.tx = c.x + c.vx * tt; q.ty = c.y + c.vy * tt; }
        else { T *= 1 + q.aimE; q.tx = c.x + c.vx * T; q.ty = c.y + c.vy * T; }
        const ah = (q.y - c.y) * gy;
        if (q === cont) q.tx += side; else if (ah > 0.5) q.tx -= side * 0.5;
        q.tx = clamp(q.tx, 0.3, W - 0.3); } }
    const tackleTries = [];
    // when each defender breaks on a throw (12/23): an underneath zone man has his eyes on the QB, so he breaks when the arm starts (the wind-up,
    // PHYS.wind before the release); a deep zone man waits until it's thrown; a man defender has his eyes on his receiver and reads it after
    // (12/25) a man defender who is deeper than his man and squared up looks through him to the quarterback, so he sees the arm start too. One who has turned to run with his man doesn't.
    const readT_ = d => Math.max(0.05, (d.react || 0.25) - (d.spy || (d.zone && !d.zone[3]) ? PHYS.wind : FT.align && d.man && d.y > d.man.y + 0.2 && d.sp < 4.5 ? PHYS.wind * 0.8 : 0));
    const vLag = (p, n) => { const [a0, b0] = lag(p, n), [a1, b1] = lag(p, n + 2); return [(a0 - a1) / (2 * DT), (b0 - b1) / (2 * DT)]; }; // how he was running n ticks ago (what the defender has seen so far)
    // (12/15 Chat 10, Nick: every defender keeps his position's role for the whole play) once he reads the throw: the man on the
    // target, the zone it lands in, or anyone who can get there before it arrives plays the ball. Everyone else keeps his level:
    // deep men work over the top of the catch, underneath men (a linebacker never turns into a safety) flow to a spot under and
    // inside it, so they come at the catch inside-out instead of every defender running to the ball
    // (12/25, Nick) and they fight for it: every tenth of a second he looks again. A man who can see the ball goes to the first place on its flight
    // he can really get a hand to (an underneath man cuts the lane, a man in phase looks back for it). A man who can't, but is the closest or has the
    // target, goes for the receiver's hands as the ball gets there. Nobody else leaves his job.
    const flyT = () => ball.sP != null ? ball.sP / Math.max(1, ball.vh) : ball.ft; // when the receiver means to play it
    const seesBall = d => { if (d.zone || d.spy || d.ped || d.bk) return true; const r = ball.to; if (d.man === r && hyp(d.x - r.x, d.y - r.y) < 1.1) return true;
      const qx = d.x - ball.sx, qy = d.y - ball.sy; return (d.vx * qx + d.vy * qy) / Math.max(0.1, hyp(qx, qy)) < 0.5 * (d.sp || 0); };
    // he gets there as the ball does: flat out if that's what it takes, under control if he has time (he used to run through the spot early and be past it)
    const onTime = (d, dist, tl) => { const v = dist / tl; d.thru = v > 3.5 ? 2 : 0; d.cap = clamp(v * (v > 3.5 ? 1.3 : 1.7) + 0.6, 1.5, d.top); };
    function airJob(d) {
      const r = ball.to, px = ball.px == null ? ball.tx : ball.px, py = ball.py == null ? ball.ty : ball.py, left = Math.max(0, flyT() - ball.t);
      if (!FT.dOff && (d.ajT == null || t >= d.ajT)) { d.ajT = t + 0.1; d.ajJ = null; const rr = reachOf(d.ht || 72);
        if (seesBall(d)) { const L = Math.max(0.5, hyp(ball.tx - ball.sx, ball.ty - ball.sy)), ux = (ball.tx - ball.sx) / L, uy = (ball.ty - ball.sy) / L, cz = ceilOf(d) * 0.98, sE = (ball.sP == null ? L : ball.sP) + 0.3, deepY = d.id[0] === 'L' || (d.zone && !d.zone[3]) ? d.y + 9 : 99;
          for (let q = Math.max(ball.vh * ball.t + 0.5, 2.5); q < sE + 0.8; q += 0.8) { const s = Math.min(q, sE), z = ballZ(s); if (z > cz || z < 0.2) continue; const x = ball.sx + ux * s, y = ball.sy + uy * s; if (y > deepY) break;
            if (gapTo(d, x, y, s / ball.vh - ball.t, 1) <= rr * 0.6) { d.ajJ = 'ball'; d.ajx = x; d.ajy = y; d.lnT = s / ball.vh; break; } } }
        if (!d.ajJ && (d === ball.nr || d.man === r || hyp(d.x - r.x, d.y - r.y) < 4 || gapTo(d, px, py, left, 1) < 1.2)) d.ajJ = 'hands'; if (!d.ajJ && d.ajx != null && d.aj == null) d.ajx = null; }
      if (d.ajJ === 'ball') { const tl = Math.max(0.05, d.lnT - ball.t), dd = hyp(d.ajx - d.x, d.ajy - d.y); d.tx = d.ajx; d.ty = d.ajy; onTime(d, dd, tl); return; }
      if (d.ajJ === 'hands') { const dr = hyp(d.x - r.x, d.y - r.y), dp = hyp(d.x - px, d.y - py);
        // on the hip of a man running away with it: he runs with him and gets his hands in when the ball does, not before
        if (dr < 1.3 && left > 0.2 && r.sp > 3.5) { d.fv = [r.vx, r.vy]; d.tx = r.x + (d.x - r.x) / Math.max(dr, 0.1) * 0.5; d.ty = r.y + (d.y - r.y) / Math.max(dr, 0.1) * 0.5; d.cap = null; return; }
        // (12/25, Nick: 'he's more than close enough to break it up and just stands there') otherwise he drives on the catch spot itself the moment he's read it, to be an
        // arm's length off it as the ball gets there. He used to copy the receiver's steps from behind him and wait
        const k = Math.max(0, dp - 0.35) / Math.max(dp, 0.1); d.tx = d.x + (px - d.x) * k; d.ty = d.y + (py - d.y) * k; onTime(d, dp * k, Math.max(0.05, left)); return; }
      d.cap = null;
      if (d.aj == null) { const z = d.zone; d.aj = FT.dOff && (d.man === r || (z && (z[3] ? Math.abs(ball.tx - z[0]) < z[2] && ball.ty > z[1] - 9 : hyp(ball.tx - z[0], ball.ty - z[1]) < z[2])) || gapTo(d, ball.tx, ball.ty, Math.max(0, ball.ft - ball.t)) < 1.5) ? 'ball' : (z ? z[3] : d.id[0] !== 'L' && d.y > 12) ? 'top' : 'under'; d.ajx = null; }
      // the far side (12/23, Nick: left corners were behind receivers on the right almost at once): he keeps his side of the field, squeezes in a few
      // yards and gets depth for the cutback or the long run; he only runs across once somebody has the ball (pursue)
      const far = ball.tx - d.x; if (d.aj !== 'ball' && Math.abs(far) > 16) { if (d.ajx == null) { d.ajx = clamp(d.x + Math.sign(far) * Math.min(5, Math.abs(far) * 0.2), 1, W - 1); d.ajy = d.y + (d.aj === 'top' ? Math.max(0, Math.min(5, ball.ty + 4 - d.y)) : 0); } d.tx = d.ajx; d.ty = d.ajy; return; }
      d.thru = 2;
      if (d.aj === 'ball') { d.tx = ball.tx; d.ty = ball.ty; }
      else if (d.aj === 'top') { d.tx = ball.tx * 0.8 + d.x * 0.2; d.ty = ball.ty + 4; }
      else { d.tx = clamp(ball.tx + (ball.tx < C ? 2 : -2), 1, W - 1); d.ty = ball.ty - 3; } }
    // the receiver goes and gets it: the first place on the flight he can really reach, sooner the closer the coverage is; with nobody near he takes
    // the easy one in stride. He gets his body between the ball and the nearest man.
    function goGet(r) {
      if (r.gT == null || t >= r.gT) { r.gT = t + 0.1; const L = Math.max(0.5, hyp(ball.tx - ball.sx, ball.ty - ball.sy)), ux = (ball.tx - ball.sx) / L, uy = (ball.ty - ball.sy) / L, h = r.ht || 73, cz = ceilOf(r) * 0.98, sr = standOf(r), rr = reachOf(h), ch = h * 0.72 / 36, now = ball.vh * ball.t;
        let nd = null, nq = 99; for (const d of cover) { if (d.down > 0.3) continue; const q = hyp(d.x - r.x, d.y - r.y); if (q < nq) { nq = q; nd = d; } }
        const w = clamp((4.5 - nq) / 3, 0, 1), lo = Math.max(now + 0.4, L - 7), s0 = hyp(r.vx, r.vy), f0 = FT.front * clamp((s0 - 2) / 3, 0, 1) / Math.max(0.1, s0), ox = r.vx * f0, oy = r.vy * f0; let bu = -1e9;
        for (let s = lo; s < L + 6; s += 0.5) { const z = ballZ(s); if (z < 0.05) break; if (z > cz) continue; const x = ball.sx + ux * s, y = ball.sy + uy * s, tb = s / ball.vh - ball.t; if (x < 0.4 || x > W - 0.4 || y > back - 0.4) continue;
          const g = Math.max(0, gapTo(r, x - ox, y - oy, tb, 1) - rr * 0.35), hz = z > sr ? 0.3 + (z - sr) * 0.6 : z > ch + 0.45 ? 0.12 : z < ch - 0.2 ? (ch - 0.2 - z) * 0.4 : 0, dv = hyp((x - ox - r.x) / Math.max(0.1, tb) - r.vx, (y - oy - r.y) / Math.max(0.1, tb) - r.vy);
          const u = -g * 4 - hz * 1.6 - (0.03 + 0.2 * w) * (s - lo) - dv * FT.stride * (1 - 0.6 * w); if (u > bu) { bu = u; ball.sP = s; ball.px = x; ball.py = y; } }
        r.shN = nd && nq < 2.5 ? nd : null; }
      let tx = ball.px == null ? ball.tx : ball.px, ty = ball.py == null ? ball.ty : ball.py; if (r.shN) { const q = Math.max(0.2, hyp(r.shN.x - tx, r.shN.y - ty)); tx += (r.shN.x - tx) / q * 0.28; ty += (r.shN.y - ty) / q * 0.28; }
      // (12/25, Nick: 'still catching from behind their back') his hands get there, not his hips: on the move he times his run so the ball meets him out in front, an
      // arm's bend ahead of his chest, and he gathers or stretches his stride to stay on time instead of getting there early and reaching back for it
      const tb = Math.max(0.05, flyT() - ball.t), sp = hyp(r.vx, r.vy), fr = FT.front * clamp((sp - 2) / 3, 0, 1); if (fr > 0) { tx -= r.vx / sp * fr; ty -= r.vy / sp * fr; }
      const need = hyp(tx - r.x, ty - r.y), al = sp > 0.5 ? ((tx - r.x) * r.vx + (ty - r.y) * r.vy) / sp : need; r.tx = tx; r.ty = ty; r.cap = clamp((FT.front && sp > 3 ? Math.max(al, need * 0.6) : need) / tb * (1 + 0.25 * (FT.front ? clamp((tb - 0.35) / 0.4, 0, 1) : 1)), 2.5, r.top); r.thru = need > tb * 2.2 ? 2 : 0; }
    // selling the break (12/25, Nick: jukes, wrong turns, stumbles, now and then a fall). The receiver sells it with his route running, his speed and how
    // sharp the cut is; the man on him reads it with his coverage, his head, the cushion he has and the side he's playing. What's left is how long
    // he goes with the fake. Then his own body has to get him back (step), and if the turn he needs is more than his feet can hold at the speed he's
    // going, he stumbles, and far past that he goes down.
    function sellBreak(r, ox, oy) { if (FT.fkOff || (ball && phase === 'air') || r.sp < 1.5) return; const v = Math.max(0.1, r.sp), ux = r.vx / v, uy = r.vy / v, c = ux * ox + uy * oy; if (c > 0.85) return; const ang = Math.acos(clamp(c, -1, 1));
      let fx = 2 * c * ux - ox, fy = 2 * c * uy - oy; if (c < -0.5) { fx = ux; fy = uy; } // sell the other side of the stem; on a stop route, sell the deep ball
      for (const d of cover) { if (d.down > 0 || (d.man ? d.man !== r : d.cv !== r)) continue; const dd = hyp(d.x - r.x, d.y - r.y); if (dd > 6.5) continue;
        const side = ((d.x - r.x) * ox + (d.y - r.y) * oy) / Math.max(0.3, dd), sell = ((r.p.route || r.p.hands || 64) - 64) * 0.02 + (v / r.top - 0.6) * 0.8 + (ang / Math.PI - 0.5) * 0.5,
          rd = ((d.cov || 64) - 64) * 0.016 + ((d.iq || 64) - 64) * 0.008 + (dd - 2) * 0.12 + side * 0.25 + (d.zone ? 0.3 : 0), b = clamp(FT.bite + FT.biteK * (sell - rd) + gauss(R) * FT.biteN, 0, FT.biteMax), t0 = t + (d.react || 0.25);
        d.fk = { r, t0, t1: t0 + (b > 0.05 ? b : 0), b, fx, fy, v, x: r.x, y: r.y, tb: t, ox, oy }; if (b > 0.05) TM.fk.push([d.id, r.slot, +t0.toFixed(2), +b.toFixed(2), +fx.toFixed(2), +fy.toFixed(2)]); } }
    // true while he's going with the fake; when he sees it he has to turn, and his footing is tested by what that turn asks of him
    function fooled(d) { const k = d.fk; if (t < k.t0) return false;
      if (t < k.t1) { const dt = t - k.tb; /* he leans and opens his hips the wrong way, he doesn't sprint there */ const lv = k.v * FT.lean; d.tx = d.x + k.fx * lv * 0.3; d.ty = d.y + k.fy * lv * 0.3; d.fv = [k.fx * lv, k.fy * lv]; if (d.man && d.bk && k.b > 0.15) d.flip = Math.max(d.flip || 0, d.flipT * 0.6); return true; }
      d.fk = null; const r = k.r, v = hyp(d.vx, d.vy); if (v < 2) return false; const wx = r.x + r.vx * 0.25 - d.x, wy = r.y + r.vy * 0.25 - d.y, wl = Math.max(0.1, hyp(wx, wy)), cs = (wx * d.vx + wy * d.vy) / (wl * v), over = Math.max(0, v - cutV(d, Math.acos(clamp(cs, -1, 1))));
      if (over <= 0) return false; const lose = clamp((((r.vx - d.vx) * wx + (r.vy - d.vy) * wy) / wl) / 5, 0, 1); // how fast his man is getting away: that's how hard he plants
      const bal = FT.bal * clamp(1 + ((d.cov || 64) - 64) * 0.008 - (wtOf(d) - 200) * 0.003, 0.6, 1.4) * (WX ? Math.sqrt(WX.grip) : 1), sl = over * lose / bal + gauss(R) * FT.foot;
      if (sl > FT.fall) { d.down = 0.8 + 0.3 * Math.min(1.5, sl - FT.fall) + (wtOf(d) - 190) * 0.002; TM.st.push([d.id, +t.toFixed(2), 2, r.slot]); }
      else if (sl > FT.stum) { const k1 = (sl - FT.stum) / (FT.fall - FT.stum); slow(d, 1 - 0.45 * k1 - 0.1); d.land = Math.max(d.land || 0, 0.12 + 0.28 * k1); TM.st.push([d.id, +t.toFixed(2), +k1.toFixed(2), r.slot]); }
      return false; }
    // can he get there? Where his current run takes him by the time the ball arrives, then how far he can bend that path in
    // the time he has after reading it (acceleration-limited; he can't gain on a man running away at his own top speed)
    function gapTo(d, ax, ay, ft, seen) { // seen: he has already read it, no reaction time left to pay
      const k = seen ? 0 : Math.min(ft, d.react || 0.25), tau = Math.max(0, ft - k), px = d.x + d.vx * ft, py = d.y + d.vy * ft, v = hyp(d.vx, d.vy), dx = ax - px, dy = ay - py;
      let dp = 0, dn = hyp(dx, dy); if (v > 0.5) { dp = (dx * d.vx + dy * d.vy) / v; dn = Math.abs(dx * d.vy - dy * d.vx) / v; }
      // (12/14 Chat 6) his body: from a standstill he gets as far as his sprint curve takes him; on the move his grip bends his path only so far
      const run0 = d.top * Math.max(0, tau - d.tau * (1 - Math.exp(-tau / d.tau))), turn = v < 1 ? run0 : Math.min(run0, 0.5 * d.grip * tau * tau),
         fwd = Math.min(run0, Math.max(0, d.top - v) * Math.max(0, tau - d.tau * (1 - Math.exp(-tau / d.tau)))), back = v * tau + turn;
      return hyp(dp > 0 ? Math.max(0, dp - fwd) : Math.max(0, -dp - back), Math.max(0, dn - turn)); }
    // openness: how far the nearest defender is from the catch point once he's done all he can (from where he is now)
    function openness(r, extra) {
      const dq = hyp(r.x - O.QB.x, r.y - O.QB.y), ft = 0.12 + dq / armV, [ax, ay] = routeAhead(r, ft); let best = 9;
      for (const d of DEF) { if ((d.vs && !d.shed) || d.down > ft) continue; const gap = gapTo(d, ax, ay, ft) - 0.6; if (gap < best) best = gap; }
      // (12/25) men who can step into the lane: the quarterback sees them too. Where the ball crosses in front of him, can he get a hand to it there?
      if (!FT.dOff) { const Q = O.QB, L = Math.max(1, hyp(ax - Q.x, ay - Q.y)), ux = (ax - Q.x) / L, uy = (ay - Q.y) / L, v = armV * 0.85, T = L / v, zq = (qb.ht || 75) * PHYS.relH / 36, vz = (1.46 - zq + 0.5 * GRAV * T * T) / T;
        for (const d of cover) { if (d.down > 0 || (d.man && !d.ped && !d.bk)) continue; const al = (d.x - Q.x) * ux + (d.y - Q.y) * uy; if (al < 2.5 || al > L - 3) continue; const sd = Math.abs((d.x - Q.x) * uy - (d.y - Q.y) * ux); if (sd > 4) continue;
          const tb = al / v; if (zq + vz * tb - 0.5 * GRAV * tb * tb > ceilOf(d)) continue; const g = gapTo(d, Q.x + ux * al, Q.y + uy * al, tb) - reachOf(d.ht || 74) * 0.6 + 0.9; if (g < best) best = g; } }
      if (ay > back - 0.5 || ax < 0.8 || ax > W - 0.8) best -= 3;
      return best + (extra || 0);
    }
    // ---------- what the quarterback can see (12/25) ----------
    // His eyes point somewhere (gaze, 0 = straight upfield) and cover only so much, and a lineman or rusher standing between him and a man hides that man if
    // he's taller than the line from the quarterback's eyes to the man's head. Every man he sees goes into p.g, his picture of him; for anybody else he has
    // only his last look, getting older, plus where the route (or the way the man was going) should have put him by now. Every choice he makes uses p.g.
    const sigQ = clamp(PHYS.percB + (80 - iq0) * PHYS.percK, 0.15, 1.2), eyeH = ((qb.ht || 75) - VS.eye) / 36, memT = clamp(VS.mem + (iq0 - 64) * VS.memK, 0.2, 0.9), hearD = clamp(VS.hear + (iq0 - 64) * VS.hearK, 1.3, 2.8), unkK = clamp(VS.unk + (iq0 - 64) * VS.unkK, 0.3, 2);
    const WALL = OLX.map((x, i) => O['OL' + i]).concat(rushers.map(id => D[id])); for (const w of WALL) w.topH = ((w.p && w.p.ht) || w.ht || 76) / 36 * (VS.set + gauss(R) * VS.setN);
    let gaze = 0, eyeR = null, eyeT = 0, nHid = 0, nLook = 0; const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), angTo = p => Math.atan2(p.x - O.QB.x, p.y - O.QB.y);
    const blindT = pa && !OPT && al !== 'gun' ? PHYS.paT[al] + 0.45 : 0; // a full play fake: his back is to the defense until he comes out of it
    function hidden(x, y, h) { const Q = O.QB, L = hyp(x - Q.x, y - Q.y); if (L < 1.5) return false; const ux = (x - Q.x) / L, uy = (y - Q.y) / L;
      for (const w of WALL) { if (w.down > 0) continue; const al = (w.x - Q.x) * ux + (w.y - Q.y) * uy; if (al < 0.4 || al > L - 0.8) continue; if (Math.abs((w.x - Q.x) * uy - (w.y - Q.y) * ux) > 0.3) continue; if (eyeH + (h - eyeH) * al / L < w.topH) return true; }
      return false; }
    function visOf(p) { if (t < blindT) return 0; const a = Math.abs(wrapA(angTo(p) - gaze)); if (a > VS.edge || hidden(p.x, p.y, (p.ht || (p.p && p.p.ht) || 73) / 36)) return 0; return a < VS.cone ? 1 : 1 - 0.7 * (a - VS.cone) / (VS.edge - VS.cone); }
    function snapG(p, q) { const g = p.g || (p.g = new Pic(p)); g.lx = g.x = p.x; g.ly = g.y = p.y; g.vx = p.vx; g.vy = p.vy; g.sp = p.sp; g.down = p.down; g.shed = p.shed || 0; g.vs = p.vs || null; g.react = p.react || 0; g.top = p.top; g.sT = t; g.sQ = q; g.at = t;
      if (p.wps) { g.wps = p.wps; g.wp = p.wp; g.ld = p.ld; g.run = p.run; g.deep = p.deep; g.sit = p.sit; g.qp = p.qp || null; g.qpT = p.qpT || 0; g.now = p.now || 0; } }
    const EYED = rec.concat(DEF); for (const p of EYED) snapG(p, 1); // before the snap he sees how everybody lines up
    function lookAll() { if (t < blindT) return; for (let i = 0; i < EYED.length; i++) { const q = visOf(EYED[i]); if (q > 0) snapG(EYED[i], q); } }
    const ageOf = p => t - p.g.sT;
    // a defender he has lost sight of: if he was on one of the receivers he's still with him, otherwise he carried on for a beat the way he was going
    function pic(d) { const g = d.g; if (g.at === t) return g; g.at = t; const age = t - g.sT; if (age < 0.12) return g;
      if (rushers.includes(d.id)) { const off0 = moveT == null ? 9 : moveT + QBI.offT + 0.2, from = !g.vs || g.shed ? g.sT : Math.max(off0, g.sT); if (t > from) { const Q = O.QB, L = Math.max(0.1, hyp(Q.x - g.lx, Q.y - g.ly)), go = Math.min(Math.max(0, L - hearD), g.top * 0.8 * (t - from)); g.x = g.lx + (Q.x - g.lx) / L * go; g.y = g.ly + (Q.y - g.ly) / L * go; g.vx = (Q.x - g.lx) / L * g.top * 0.8; g.vy = (Q.y - g.ly) / L * g.top * 0.8; if (g.vs) g.shed = 1; } return g; } // a rusher he can't see is still coming: he counts on being chased
      let nr = null, nd = 2.6; for (const r of rec) { const dd = hyp(r.g.lx - g.lx, r.g.ly - g.ly); if (dd < nd && Math.abs(r.g.sT - g.sT) < 0.3 && g.sT > 0.3) { nd = dd; nr = r; } }
      if (nr) { const [x, y] = routeAhead(nr.g, t - nr.g.sT); g.x = x + g.lx - nr.g.lx; g.y = y + g.ly - nr.g.ly; } else { const m = Math.min(age, memT); g.x = g.lx + g.vx * m; g.y = g.ly + g.vy * m;
        if (g.ly > 7.5) { let th = null, ty = 9; for (const r of rec) { const [x, y] = routeAhead(r.g, t - r.g.sT + 0.5); if (y > ty && Math.abs(x - g.lx) < 15) { ty = y; th = [x, y]; } } // a deep man out of sight: he counts on him getting over to the deepest route on his side, a smart quarterback more so
          if (th) { const dx = th[0] - g.x, dy = Math.max(0, th[1] + 1 - g.y), L = Math.max(0.1, hyp(dx, dy)), go = Math.min(L, g.top * clamp(0.45 + (iq0 - 64) * 0.012, 0.2, 0.8) * Math.max(0, age - 0.15)); g.x += dx / L * go; g.y += dy / L * go; g.vx = dx / L * g.top * 0.6; g.vy = dy / L * g.top * 0.6; } } }
      return g; }
    const spotOf = (r, ft) => routeAhead(r.g, ageOf(r) + ft);
    // how open he thinks a man is: the same question openness asks, but only with the men where he pictures them
    function bGap(r) { const Q = O.QB, [gx, gy] = spotOf(r, 0), dq = hyp(gx - Q.x, gy - Q.y), ft = 0.12 + dq / armV, [ax, ay] = spotOf(r, ft); let best = 9, bd = null;
      for (const d of DEF) { const g = pic(d); if ((g.vs && !g.shed) || g.down > ft) continue; const gap = gapTo(g, ax, ay, ft) - 0.6; if (gap < best) { best = gap; bd = g; } }
      const L = Math.max(1, hyp(ax - Q.x, ay - Q.y)), ux = (ax - Q.x) / L, uy = (ay - Q.y) / L, v = armV * 0.85, T = L / v, zq = (qb.ht || 75) * PHYS.relH / 36, vz = (1.46 - zq + 0.5 * GRAV * T * T) / T;
      for (const d of cover) { const g = pic(d); if (g.down > 0 || (d.man && !d.ped && !d.bk)) continue; const al = (g.x - Q.x) * ux + (g.y - Q.y) * uy; if (al < 2.5 || al > L - 3) continue; const sd = Math.abs((g.x - Q.x) * uy - (g.y - Q.y) * ux); if (sd > 4) continue;
        const tb = al / v; if (zq + vz * tb - 0.5 * GRAV * tb * tb > ceilOf(d)) continue; const gp = gapTo(g, Q.x + ux * al, Q.y + uy * al, tb) - reachOf(d.ht || 74) * 0.6 + 0.9; if (gp < best) { best = gp; bd = g; } }
      if (ay > back - 0.5 || ax < 0.8 || ax > W - 0.8) best -= 3;
      r.bAy = ay; r.bAx = ax; return best - unkK * (Math.min(1.2, Math.max(0, ageOf(r) - 0.1)) + (bd ? 0.4 * Math.min(1, Math.max(0, t - bd.sT - 0.1)) : 0)); } // the longer since he saw them, the less he trusts it; a smart QB marks it down more
    // ...plus a read error that shrinks with IQ and grows at the edge of his view, on the run and under pressure; each read holds ~0.3 s, so nothing flickers
    function perc(r) { if (r.pnT == null || t >= r.pnT) { r.pn = gauss(R) * sigQ * (1 + (1 - r.g.sQ) * 1.2) * (onRun ? 1.4 : 1) * (pressT != null ? 1.25 : 1); r.pnT = t + 0.3; } return bGap(r) + r.pn; }
    function bestSeen(minY, side) { let bo = null, bv = -9; for (const r of rec) { if (ageOf(r) > 0.7 || (minY != null && r.g.y < minY) || (side && (r.g.x - O.QB.x) * side < -4) || (t < brk(r) - 0.3 && phase !== 'scramble')) continue; const v = perc(r); if (v > bv) { bv = v; bo = r; } } return [bo, bv]; }
    // a rusher he can see coming, or one close enough to feel
    const knows = d => { const dd = hyp(d.x - O.QB.x, d.y - O.QB.y); return dd < hearD || (t >= blindT && Math.abs(wrapA(angTo(d) - gaze)) < 1.2 && dd < 12); };
    // the lane he thinks he has to run: same idea, one look at a time
    const runY = Math.min(5, I.togo * 0.6); // a man standing short of what he needs doesn't talk him out of an open lane (12/24)
    // what he thinks he'd gain if he took off now (runE, yards past the line): he looks down nine paths and asks how far he'd get before a free man
    // meets him. Men in man coverage have their backs to him and zone men need a beat to see it, so those paths really do look better. One look
    // every QBI.look seconds, with his own error. runW weighs it: past the sticks is worth more, short of them on 3rd down less.
    let feelD = null; const feelW = clamp(QBI.feel - (iq - 64) * 0.007 + gauss(R) * 0.16, 0.5, 1.1);
    let runX = null, runE = -9, runW = -9, lookT = -1, moveT = null; const thinkT = QBI.think - ins * QBI.thinkI + gauss(R) * 0.25 + (pa && !BOOT ? 0.45 : 0);
    function lookRun() { if (t < lookT) return false; lookT = t + QBI.look; const Q = O.QB, v0 = Math.max(0, hyp(Q.vx, Q.vy)) * 0.7, kT = Q.tau * (1 - v0 / Q.top); let best = -9;
      for (const dx of [-13, -8, -4.5, -2, 0, 2, 4.5, 8, 13]) { const lx = Q.x + dx; if (lx < 1 || lx > W - 1) continue; const L0 = hyp(dx, 0.5 - Q.y), ux = dx / L0, uy = (0.5 - Q.y) / L0; let y = Q.y;
        for (let n = 1; n < 11; n++) { const s0 = n * 1.8, x1 = s0 < L0 ? Q.x + ux * s0 : clamp(lx + (s0 - L0) * ux * 0.35, 0.5, W - 0.5), y1 = s0 < L0 ? Q.y + uy * s0 : 0.5 + (s0 - L0) * 0.93, tt = s0 / Q.top + kT * (1 - Math.exp(-s0 / (Q.top * 0.7))); let hit = 0;
          for (const d0 of DEF) { const d = pic(d0); if (d.down > 0) continue; const dd = hyp(d.x - x1, d.y - y1); if (d.vs && !d.shed) { if (dd < 1.25 + Math.max(0, tt - Math.max(0, QBI.offT + 0.15 - (moveT == null ? 0 : t - moveT))) * QBI.comeOff) { hit = 1; break; } continue; } /* (12/25) he knows blocked men come off once he leaves the pocket */
            const tm = tt - (rushers.includes(d.id) || d0.spy ? 0.05 : (I.rd ? I.rd.man > 0.5 : d0.man) && d0.id[0] !== 'D' ? QBI.man : (d.react || 0.25) + 0.25); if (dd - 0.9 < (tm > 0 ? d.top * (tm - d.tau * (1 - Math.exp(-tm / d.tau))) + hyp(d.vx, d.vy) * 0.5 * Math.min(tm, 0.6) : 0)) { hit = 1; break; } }
          if (hit) break; y = y1; }
        y += Math.abs(dx) * QBI.wide; /* outside he can get to the sideline */ if (y > best) { best = y; runX = lx; } }
      runE = Math.min(best, 13, goal + 2) + gauss(R) * sigQ * QBI.err; runW = runE + (runE >= I.togo ? 1.6 : I.down >= 3 ? -clamp((I.togo - runE) * 0.35, 0, 3) : 0) + (runE >= goal ? 2 : 0); return true; }
    function takeOff(k) { ev.rE = +runE.toFixed(1); ev.rPk = phase; if (k) ev[k] = k === 'left' ? 1 : true; carrier = O.QB; phase = 'yac'; ev.scramble = true; ev.scrT = t; carrier.cap = null; carrier.look = 0; if (runX == null) runX = carrier.x; }
    // ---------- what each choice is worth to him (12/25, Nick: 'the QB should weigh each decision on each snap') ----------
    const dn = clamp(I.down || 1, 1, 4), lead = I.lead || 0, late4 = I.q >= 4 && I.clock != null && I.clock < 300, chase0 = late4 && lead < 0, sit0 = late4 && lead > 0;
    const p0 = serP(dn + 1, I.togo), Ug = y => { const S = z => z >= I.togo ? 1 : serP(dn + 1, I.togo - z); return Math.min(y, goal) + QV.K * ((S(y - 2.5) + S(y) + S(y + 2.5)) / 3 - p0) + clamp((y - goal) / 3 + 0.5, 0, 1) * QV.td; }; // against an incompletion = 0
    const intC = a => dn === 4 ? Math.max(3, 12 - a * 0.5) : Math.max(8, (QV.int + QV.K * p0) * (chase0 ? 0.6 : sit0 ? 1.35 : 1) * clamp(1 + (iq - 66) * QV.care, 0.55, 1.6) * (1 - clamp(a, 0, 30) * QV.punt)) /* picked off 30 yards downfield is closer to a punt */, SACK = QV.sack + QV.strip + QV.K * (p0 - serP(dn + 1, I.togo + 7)) + (I.yl < 8 ? 15 : 0), accK = ((qb.acc || 64) - 64) * 0.004, armK2 = ((qb.arm || 64) - 70) * 0.005;
    function evThrow(ay, v, tough, scr) { const a = clamp(ay, 3, 45), w = clamp(v, -1.5, 5), k = a < 8 ? 0 : a < 16 ? 1 : a < 25 ? 2 : 3, f = (a - QV.a[k]) / (QV.a[k + 1] - QV.a[k]), L = q => q[k] + (q[k + 1] - q[k]) * f;
      const pc = clamp(Math.min(L(QV.c2), L(QV.c0) + L(QV.c1) * w) + accK + (a > 18 ? armK2 : 0) - (tough || 0) - (WX ? wxS * WXK.seeW + WX.mph * WXK.seeA * a / 25 : 0), 0.03, 0.9), pi = Math.min(0.35, L(QV.i0) * Math.exp(-L(QV.i1) * w)); let g = L(QV.y0) + L(QV.y1) * w, c = pc, x = pi;
      // behind the line it's another throw (12/27): his table used to stop at 3 yards, so to him a screen man with 9 yards of grass around him was an ordinary 60% throw that could be picked. A called screen is caught more often than a back or tight end on the move
      if (ay < 3) { const u = clamp((3 - ay) / 3, 0, 1), vo = clamp(v, -1.5, 9), B = scr ? SC.bcS : SC.bc, bc = clamp(B[0] + B[1] * vo - Math.max(0, 3 - vo) * 0.15 + accK - (tough || 0), 0.05, 0.98); c += (bc - c) * u; x += (Math.min(0.35, SC.bi[0] * Math.exp(-SC.bi[1] * vo)) - x) * u; g += (SC.by[0] + SC.by[1] * vo + SC.byD * Math.min(0, ay + 2) - g) * u; }
      return c * Ug(ay + Math.max(0.5, g)) - x * intC(ay); }
    const nOpt = clamp(Math.round(3 + (iq - 64) / 7), 2, 5), SEQ = order.map(x => O[x]).filter(r => r && rec.includes(r)), SCR = !BOOT && !OPT && SEQ[0] && /^(screen|bubble)$/.test(SEQ[0].route) ? SEQ[0] : null; // SCR: a called screen, and who it's for. The other routes only clear defenders out, and the line lets the rush come, so there's little to wait for // how many men he can keep in his head at once
    const prior = new Map(SEQ.map((r, i) => { const w = r.wps[r.wps.length - 1], dep = r.deep ? Math.max(20, w[1]) : w[1]; return [r, Math.max(0.5, evThrow(Math.min(dep, back - 1), 2.2, 0)) * (i < prim.length ? 0.95 : 0.72) * (SCR && r !== SCR ? QV.decoy : 1)]; }));
    if (!RUN || OPT === 'rpo') eyeR = SEQ[0] || null; const headUp = iq > 58 ? 0.45 + (iq - 64) * 0.008 : 0; // off the snap a good one looks at the safeties first; a raw one stares at his man
    function turnEyes() { if (carrier) return; const f = phase === 'drop' && t < headUp || !eyeR ? 0 : angTo((() => { const [x, y] = spotOf(eyeR, 0); return { x, y }; })()), k = (VS.turn + (iq - 64) * VS.turnK) * DT; gaze = wrapA(gaze + clamp(wrapA(f - gaze), -k, k)); lookAll(); }
    const onHim = r => { const [x, y] = spotOf(r, 0); return Math.abs(wrapA(Math.atan2(x - O.QB.x, y - O.QB.y) - gaze)); };
    // where he looks next: his progression, the men who are about to break, whoever he hasn't checked in a while, and what he remembers of each
    function nextLook(side) { let bo = null, bs = -99; SEQ.forEach((r, i) => { if (r === eyeR || (side && !always(r) && (r.g.x - O.QB.x) * side < -4)) return; const sc = -0.75 * i - Math.max(0, brk(r) - t - 0.35) * 3 + Math.min(1.6, ageOf(r)) * 1.7 + clamp(r.evL == null ? 4 : r.evL, -4, 14) * 0.1 - (r.hidN || 0) * 0.5; if (sc > bs) { bs = sc; bo = r; } });
      if (eyeR) { if (looks.length < 12) looks.push([eyeR.slot, +t.toFixed(2), +openness(eyeR).toFixed(2)]); nLook++; if (ageOf(eyeR) > 0.2) { nHid++; eyeR.hidN = (eyeR.hidN || 0) + 1; } } if (bo) eyeR = bo; eyeT = t; read++; }
    // the best throw he knows about right now: only men he has seen lately, and only as many as he can keep track of
    function bestThrow(side, minY) { const L = SEQ.filter(r => ageOf(r) < 0.9 && (t >= brk(r) - (r === eyeR ? 0.25 : 0.1) - (phase === 'scramble' ? 1 : 0) || (SLOW && r === SCT && t > 1.1 && (feelT != null || I.rushN > 4 && t > 1.3 || closing(r)))) /* a slow screen goes early when the rush is on him or his man is about to be covered */ && (always(r) || !(side && (r.g.x - O.QB.x) * side < -4) && !(minY != null && r.g.y < minY))).sort((a, b) => (b === eyeR) - (a === eyeR) || ageOf(a) - ageOf(b)).slice(0, nOpt); let bo = null, bv = -99;
      for (const r of L) { const v = perc(r), x = evThrow(r.bAy, v, (onRun ? 0.06 : 0) + (pressT != null ? 0.05 : 0), r === SCT) + (CH[r.slot] || 0) * 1.5 - (cold.has(r.slot) ? 2 : 0); r.evL = x; if (x > bv) { bv = x; bo = r; } } return [bo, bv]; }
    // what he expects if he holds it: the routes that haven't come open yet, against the chance (as he sees it) that somebody gets to him first
    const escP = clamp(0.25 + ((qb.mob || 64) - 64) * 0.012, 0.05, 0.6);
    function evWait(bv, pk, side) { const hz = (hot ? 0.9 : QV.haz) + QV.hazT * Math.max(0, t - 2.2) + (feelT != null ? 0.45 : 0); const c0 = SCR ? brk(SCR) + QV.scrT : QV.clk; let f = Math.max((SCR ? QV.scrL : QV.loose) * Math.exp(-hz * 0.6), bv * QV.second * Math.exp(-hz * 0.3)) - Math.max(0, t - c0) * (SCR ? QV.scrK : QV.clkK) - (SLOW && I.rushN > 4 && t > 1.3 ? SC.hurry : 0); // (12/27) the clock in his head counts against every reason to wait: with nothing open he used to hold it for 15 s
      SEQ.slice().sort((a, b) => Math.abs(brk(a) - t) - Math.abs(brk(b) - t)).slice(0, nOpt).forEach(r => { const tau = brk(r) - t; if (tau < 0.05 || (side && (r.g.x - O.QB.x) * side < -4)) return; f = Math.max(f, prior.get(r) * (r.hidN ? 0.6 : 1) * Math.exp(-hz * (tau + 0.15))); });
      const tH = pk < 99 ? Math.max(0, pk - 0.9) / 5.5 : 9, ps = clamp(1 - (tH - QV.last) / 0.5, 0, 1) * (1 - escP); return (1 - ps) * f - ps * SACK; }
    // (measured: a run he thinks is good for 0 / 2 / 4 yards is caught behind the line about 65 / 37 / 17% of the time.) His urge to run only counts for the part that gets going
    const evRun = () => { const pl = clamp(0.65 - 0.13 * runE, 0.06, 0.95); return (1 - pl) * (Ug(Math.max(runE, 1) + 1.5) + ins * QV.ins + 1) + pl * (Ug(-3) - QV.strip) - QV.run; }, inBox = () => O.QB.x > OLX[0] - 0.6 && O.QB.x < OLX[4] + 0.6;
    const evAway = () => dn === 4 ? -99 : -QV.aw - (inBox() && !SEQ.some(r => ageOf(r) < 0.9 && hyp(r.g.x - O.QB.x, r.g.y - O.QB.y) < QV.near) ? QV.ground : 0);
    const SCT = !RUN && SEQ[0] && /^(screen|bubble)$/.test(SEQ[0].route) ? SEQ[0] : null, always = r => r === SCT && r.route === 'screen', SLOW = SCT && !BOOT && SCT.route === 'screen' && (SCT.slot === 'RB' || SCT.slot === 'TE'); // the man a screen is for: he's never out of the picture, wherever the QB has moved to
    const closing = r => { const q = bGap(r); if (r.scT == null || t - r.scT > 0.3) { r.scC = r.scT == null ? 0 : (r.scP - q) / (t - r.scT); r.scP = q; r.scT = t; } return r.scC > SC.shut && q < SC.shutG; }; // is somebody closing on him?
    let decT = -1;
    // how far he'd get along the way out before a rusher he knows about cuts him off (his own speed against theirs; men still blocked come off once he leaves)
    function wayOut(m) { const Q = O.QB, tx = clamp(Q.x + m * 13, 2, W - 2), ty = Math.min(-3.5, Q.y + 1.5), L = hyp(tx - Q.x, ty - Q.y), v0 = Math.max(0, Q.vx * m) * 0.7, kT = Q.tau * (1 - v0 / Q.top);
      for (let s = 1; s <= 9; s++) { const x = Q.x + (tx - Q.x) * s / L, y = Q.y + (ty - Q.y) * s / L, tt = s / Q.top + kT * (1 - Math.exp(-s / (Q.top * 0.7))); for (const id of rushers) { const d0 = D[id], d = pic(d0); if (d.down > 0) continue; const wait = d.vs && !d.shed ? QBI.offT + 0.2 : 0, u = Math.max(0, tt - wait); if (hyp(d.x - x, d.y - y) - 1 < d.top * Math.max(0, u - d.tau * (1 - Math.exp(-u / d.tau))) + hyp(d.vx, d.vy) * 0.6 * Math.min(u, 0.5)) return s - 1; } }
      return 9; }
    function breakOut(m, away) { const Q = O.QB, r0 = wayOut(m); if (r0 < 3) return -9;
      return r0 * 0.22 + ins * QBI.brk + (Q.top - 8.2) * 0.5 + (!away ? -0.2 : m === away ? 0.5 : -0.9) + Math.min(0.8, (ev.hid || 0) * 0.15) + gauss(R) * sigQ * 0.6; }
    function goOut(m) { const Q = O.QB; phase = 'scramble'; ev.roll = 1; onRun = true; moveT = t; Q.tx = clamp(Q.x + m * 13, 2, W - 2); Q.ty = Math.min(-3.5, Q.y + 1.5); }
    // a spot a step or two over where he can see the man again
    function lane(r) { const Q = O.QB, [x, y] = spotOf(r, 0.2), h = (r.ht || 73) / 36, x0 = Q.x; let b = null; for (const k of [0.6, -0.6, 1.1, -1.1, 1.7, -1.7]) { Q.x = x0 + k; const ok = !hidden(x, y, h); Q.x = x0; if (ok && Math.abs(x0 + k - C) < 4.5) { b = k; break; } } return b; }
    function throwTo(r, why) {
      // the throwing motion takes time (~0.3 s): a rusher who gets there inside it gets the sack before the ball is out, or
      // hits him as he lets it go (12/13 Chat 2: the ball used to leave the tick he decided, so QBs were almost never sacked)
      let HT = null; { let pn = null, pdist = 99; for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free) || d.down > 0 || d.missed) continue; const dd = hyp(d.x - O.QB.x, d.y - O.QB.y); if (dd < pdist) { pdist = dd; pn = d; } }
        if (pn && pdist < 3.5) { const cl = Math.max(2, (pn.vx * (O.QB.x - pn.x) + pn.vy * (O.QB.y - pn.y)) / Math.max(pdist, 0.1)), arr = (pdist - 0.9) / cl;
          if (arr < PHYS.wind * 0.5) { res = { result: 'sack', y: O.QB.y }; ev.sackBy = pn.id; ev.windup = 1;
            if (((pn.wt || 260) / 280) * cl * 0.25 * 1.25 - PHYS.strip0 + wxS * WXK.fum - ((qb.iq || 64) - 64) * 0.015 + gauss(R) * PHYS.fumN > 0) { res = null; fumbleOut(O.QB, pn, 'sack'); }
            return; }
          if (arr < PHYS.wind) { // hit during the forward motion (12/13 Chat 4, Nick: never if/then). How hard (his weight x closing
            // speed, more from the blind side), when in the motion (f 0 = arm just starting forward, 1 = at release) and where
            // (his throwing arm or his body; QB.hand = his real throwing hand) shape the throw below
            const hs = I.hand === 'L' ? -1 : 1, rx = pn.x - O.QB.x, ry = pn.y - O.QB.y, side = rx * hs / Math.max(pdist, 0.1);
            const blind = ry < -0.2 || (side < -0.3 && ry < 0.8), Fh = ((pn.wt || 260) / 280) * cl * 0.25 * (blind ? 1.25 : 1);
            const arm = side * 0.8 + (ry < 0 ? 0.25 : 0) + ((pn.ht || 76) - 76) * 0.03 + gauss(R) * 0.35 > 0.2; // the arm is out on his throwing side
            HT = { d: pn, f: clamp((arr - PHYS.wind * 0.5) / (PHYS.wind * 0.5), 0, 1), F: Fh, arm, blind };
            ev.hitThrow = 1; ev.hitF = +Fh.toFixed(2); ev.hitPh = +HT.f.toFixed(2); ev.hitArm = arm ? 1 : 0; } } }
      const dq = hyp(r.x - O.QB.x, r.y - O.QB.y), depth0 = r.y;
      // throw type from what's around the man: a defender trailing him gets a ball dropped over the top, one sitting over the top
      // gets a bullet; an underneath defender in the lane forces touch over him, otherwise a short ball is a bullet
      const ux0 = (r.x - O.QB.x) / Math.max(dq, 0.1), uy0 = (r.y - O.QB.y) / Math.max(dq, 0.1); let nd = null, ndd = 9, under = false;
      for (const d0 of cover) { const d = pic(d0), dd = hyp(d.x - r.x, d.y - r.y); if (dd < ndd) { ndd = dd; nd = d; } const al = (d.x - O.QB.x) * ux0 + (d.y - O.QB.y) * uy0, sd = Math.abs((d.x - O.QB.x) * uy0 - (d.y - O.QB.y) * ux0); if (al > dq * 0.2 && al < dq * 0.8 && sd < 1.4) under = true; }
      const trail = nd && ndd < 4 && nd.y < r.y - 0.4; let tt = r.deep && deepCall ? (trail || !nd || ndd > 3 ? 'lob' : 'bullet') : dq < 12 ? (under ? 'touch' : 'bullet') : under || trail ? 'touch' : 'bullet';
      const v = (tt === 'lob' ? armV * 0.72 : tt === 'touch' ? armV * 0.85 : armV), ft = 0.12 + dq / v;
      for (const d of DEF) d.unT = ageOf(d); ev.tgtAge = +ageOf(r).toFixed(2); let [ax, ay] = ageOf(r) > 0.12 ? spotOf(r, ft) : routeAhead(r, ft); ay = Math.min(ay, back - 1); ax = clamp(ax, 0.6, W - 0.6);
      // the window (Chat 8, Nick 12/14): he throws to a spot, not a man. Every defender within ~3.5 yd of where his man will be
      // moves it: a trail man = out in front, away from him; a man over the top = back shoulder on a deep ball, low and away
      // short; an underneath man in the lane = up over him; inside/outside leverage = the other shoulder. Two or three close men
      // leave ~one spot (the nudge shrinks, so the same miss hurts more). Height is part of the spot: chest, high or low.
      const rsp = hyp(r.vx, r.vy), mu = rsp > 1 ? [r.vx / rsp, r.vy / rsp] : [0, 1]; let zAim = 0.72, wN = 0;
      { let px = 0, py = 0, wS = 0, hi = 0, lo = 0;
        for (const d0 of cover) { const d = pic(d0), ddx = d.x - ax, ddy = d.y - ay, dd = hyp(ddx, ddy); if (dd > 3.5 || d.down > 0) continue;
          wN++; const al = ddx * mu[0] + ddy * mu[1], sd = ddx * -mu[1] + ddy * mu[0], w = 1 / Math.max(0.6, dd); wS += w;
          let vx = -ddx / Math.max(dd, 0.1), vy = -ddy / Math.max(dd, 0.1); // away from him
          if (al < -0.5) { vx += mu[0] * 0.8; vy += mu[1] * 0.8; } // trailing: lead him away from the chase
          else if (al > 0.8 && ay >= 15) { vx -= mu[0] * 0.6; vy -= mu[1] * 0.6; lo += w * 0.3; } // over the top on a deep ball: back shoulder
          else if (al > 0.8) lo += w; // over the top short: low and away
          const qa = (d.x - O.QB.x) * (ax - O.QB.x) + (d.y - O.QB.y) * (ay - O.QB.y), ql = hyp(ax - O.QB.x, ay - O.QB.y);
          if (qa > 0 && qa < ql * ql && Math.abs(sd) < 1.6 && al < 0.3 && dd < 2.5) hi += w; // underneath in the lane: over him
          px += vx * w; py += vy * w; }
        if (wN) { const pl = Math.max(0.01, hyp(px, py)), k = clamp(0.5 + ((qb.acc || 64) - 64) * 0.012 + ((qb.iq || 64) - 64) * 0.008, 0.5, 1.2) * ((pressT != null && t - pressT < 0.8) || onRun ? 0.5 : 1) / (1 + 0.6 * (wN - 1));
          ax = clamp(ax + px / pl * k, 0.6, W - 0.6); ay = Math.min(ay + py / pl * k, back - 1); ev.lev = +k.toFixed(2);
          zAim = hi > lo && hi > 0.3 * wS ? 0.95 : lo > hi && lo > 0.3 * wS ? 0.5 : 0.72; }
        ev.winN = wN; ev.zAim = zAim; }
      const deepAb = ay >= 15 ? use0('QB:deepball') : 0, clutchQ = I.tight ? use0('QB:clutch') : 0;
      let er = PHYS.er0 + (64 - (qb.acc || 64)) * 0.025 + ay * KS.er + (pressT != null && t - pressT < 0.8 ? 0.45 : 0) + (onRun ? 0.55 : 0) + Math.max(0, 70 - (qb.arm || 64)) * (ay > 15 ? 0.03 : 0);
      er *= 1 + wxS * WXK.er; /* a wet or cold ball comes out of his hand a little differently every time */ er *= (1 - deepAb * 0.35) * (1 - clutchQ * 0.3); er = Math.max(0.15, er);
      if (deepAb) use('QB', 'deepball'); if (clutchQ) use('QB', 'clutch'); if (gen) use('QB', 'general');
      // two ways to miss: placement (accuracy, pressure, on the run) and timing along his path (ball ahead of or behind him).
      // Chemistry is the timing: a QB who trusts this man knows exactly where he'll be (Nick 12/14: lead from his speed + trust)
      const chm = I.chem && I.chem[r.slot] ? I.chem[r.slot] : 0, eL = gauss(R) * er * 0.5 * (1 - 0.6 * chm) * (rsp > 1 ? 1 : 0.4);
      const ex = gauss(R) * er * 0.8 * 0.85 + mu[0] * eL, ey = gauss(R) * er * 0.85 + mu[1] * eL; ev.miss = +hyp(ex, ey).toFixed(2); ev.leadE = +eL.toFixed(2);
      let lx = ax + ex, ly = ay + ey;
      // the wind works on it for as long as it's in the air (the same push as on a kick). He allows for what he expects, a smart one more; a gust he can't know
      if (WX && WX.mph) { const u = 0.5 * WXK.air * ft * ft * (1 + gauss(R) * WXK.gust - clamp(WXK.know + ((qb.iq || 64) - 64) * WXK.knowK, 0.3, 0.92)); lx += WX.wx * u; ly += WX.wy * u; ev.windY = +hyp(WX.wx * u, WX.wy * u).toFixed(2); }
      let ftA = ft, vA = v, wob = 0, wild = false;
      if (HT) { const Q = O.QB, ux = (ax - Q.x) / Math.max(dq, 0.1), uy = (ay - Q.y) / Math.max(dq, 0.1), hd = HT.d;
        Q.down = Math.max(Q.down, 0.5 + HT.F * 0.15); // he takes the hit
        // the hitter's hand in the ball's path as it leaves: tipped at the release, a live ball
        const al = (hd.x - Q.x) * ux + (hd.y - Q.y) * uy, sd = Math.abs((hd.x - Q.x) * uy - (hd.y - Q.y) * ux);
        // at release the ball is in his hand out on the throwing side: a hitter whose arms are on that arm then (arm contact) and
        // who can reach the first yard of its path gets a hand on the ball itself
        const hx0 = Q.x + (I.hand === 'L' ? -0.35 : 0.35), hy0 = Q.y + 0.1, sg = clamp((hd.x - hx0) * ux + (hd.y - hy0) * uy, 0, 1.2), dPath = hyp(hx0 + ux * sg - hd.x, hy0 + uy * sg - hd.y);
        if (HT.arm && dPath < reachOf(hd.ht || 76) * 0.75 && HT.f > 0.5 + gauss(R) * 0.1) {
          ev.hitTip = 1; ev.target = r.slot; ev.tThrow = +t.toFixed(2); ev.whyT = why; ev.depth = Math.round(ay); TM.thr = +t.toFixed(2); TM.tt = tt;
          popPass('hittip', Q.x + ux * 0.7, Q.y + uy * 0.7, v * 0.3, 1, 4, Math.atan2(uy, ux), 0.9, null); return; }
        // the rest of the throw: earlier in the motion and on the arm = less speed, more scatter, more wobble; late on the
        // body = a slight wobble. Then the ball goes where that sends it, not where he meant it.
        const armK = HT.arm ? 1 : 0.4, early = 1 - HT.f, vMul = clamp(1 - HT.F * 0.22 * armK * (0.3 + early) + gauss(R) * 0.04, 0.25, 1);
        const da = gauss(R) * HT.F * 0.3 * armK * (0.2 + early), L = hyp(lx - Q.x, ly - Q.y) * vMul * vMul;
        const a0 = Math.atan2(ly - Q.y, lx - Q.x) + da; lx = Q.x + Math.cos(a0) * L; ly = Q.y + Math.sin(a0) * L;
        vA = v * vMul; ftA = 0.12 + L / vA; wob = HT.F * armK * (0.3 + early); wild = Math.abs(da) > 0.12 || vMul < 0.85;
        ev.hitV = +vMul.toFixed(2); ev.hitDa = +da.toFixed(2);
        // it went backward: a lateral (a live ball on the ground too)
        if (ly < Q.y - 0.3) { ev.lateral = 1; ev.target = r.slot; ev.tThrow = +t.toFixed(2); ev.whyT = why; ev.depth = Math.round(ly - Q.y); TM.thr = +t.toFixed(2); TM.tt = tt;
          startLoose('lateral', Q.x, Q.y, 1.6, Math.cos(a0) * vA * 0.8, Math.sin(a0) * vA * 0.8, 2.5, 'scramble', O.QB, 'lateral'); return; } }
      lx = clamp(lx, 0.3, W - 0.3);
      // the throw type sets the ball's speed; the QB aims his arc so it gets to the man's chest on the spot he picked (the launch
      // angle comes out of that). A hit as he lets it go changes the launch too, so the ball comes in higher or lower than he meant.
      const z0 = (qb.ht || 75) * PHYS.relH / 36, zc = (r.ht || 73) * (zAim === 0.95 ? 1.0 : zAim) / 36, L0 = Math.max(0.5, hyp(lx - O.QB.x, ly - O.QB.y)), vh = L0 / ftA;
      let vz = (zc - z0 + 0.5 * GRAV * ftA * ftA) / ftA;
      if (HT) { vz += gauss(R) * HT.F * (HT.arm ? 1 : 0.4) * (0.3 + (1 - HT.f)) * 2;
        const disc = vz * vz + 2 * GRAV * (z0 - zc), tau = disc >= 0 ? (vz + Math.sqrt(disc)) / GRAV : (vz + Math.sqrt(vz * vz + 2 * GRAV * z0)) / GRAV; // where it gets to chest height (or the turf)
        const L1 = Math.max(0.5, vh * tau); lx = clamp(O.QB.x + (lx - O.QB.x) * L1 / L0, 0.3, W - 0.3); ly = O.QB.y + (ly - O.QB.y) * L1 / L0; ftA = tau; }
      ball = { x: O.QB.x, y: O.QB.y, sx: O.QB.x, sy: O.QB.y, tx: lx, ty: ly, ft: ftA, t: 0, to: r, tt, er, why, depth: Math.round(ay), arrive: [ax, ay], v: vA, wob, wild, z0, vz, vh };
      ev.launch = +Math.atan2(vz, vh).toFixed(2); ev.apex = +(z0 + Math.max(0, vz) * Math.max(0, vz) / (2 * GRAV)).toFixed(1);
      ev.seps = {}; for (const q of rec) ev.seps[q.slot] = +clamp(openness(q), 0, 6).toFixed(2);
      TM.thr = +t.toFixed(2); TM.tt = tt; TM.land = [+lx.toFixed(2), +ly.toFixed(2)]; if (r.qpT > t) ev.offPage = 1; ev.tThrow = +t.toFixed(2); ev.whyT = why + (ev.spotted ? '+spot' : ''); ev.target = r.slot; ev.throwT = tt; ev.depth = Math.round(ay); ev.sepThrow = +openness(r).toFixed(2); ev.gapT = +Math.min(...DEF.filter(d => !(d.vs && !d.shed)).map(d => hyp(d.x - r.x, d.y - r.y))).toFixed(2); phase = 'air';
      // batted at the line: a rusher standing in the ball's path gets a hand on it if his reach is above the ball where it
      // passes him (release height from the QB's size, launch angle from the throw type, a little release wobble).
      // Engaged rushers get their arms up (standing reach); a free rusher on the move can't stop and jump.
      { const bx = ball.tx - O.QB.x, by = ball.ty - O.QB.y, bl = Math.max(0.1, hyp(bx, by)), ux = bx / bl, uy = by / bl, zOf = s => ballZ(s);
        for (const id of rushers) { const d = D[id], al = (d.x - O.QB.x) * ux + (d.y - O.QB.y) * uy, sd = Math.abs((d.x - O.QB.x) * uy - (d.y - O.QB.y) * ux);
          if (al < 0.5 || al > 3 || sd > 0.5 || d.down > 0 || (d.free && d.sp > 4)) continue;
          if ((d.ht || 76) * PHYS.dlReach / 36 > zOf(al)) { ev.batBy = d.id; if ((d.ht || 76) >= 78) ev.sizeTag = 'TALL FRONT · BATTED AT THE LINE'; popPass('batted', d.x, d.y - 0.3, 2, 2, 5, Math.atan2(-uy, -ux), 1.2, null); break; } } }
    }
    // throwing it away is a real throw now, checked for intentional grounding (12/13 Chat 4). Outside the tackle box (wider
    // than where the tackles lined up) he throws it out of bounds past the line: legal. In the pocket it has to land in the
    // area of an eligible receiver: he throws at the feet of the nearest man he can see (within ~60 deg of where his eyes
    // are), with the scatter of a hurried throw. Nobody in view, or it lands nowhere near anyone: grounding, loss of down
    // at the spot (10 yd from the line if the spot is closer; half the distance if that would cross the goal line; a
    // safety from his own end zone). A throw the hit changed is never grounding: hit throws are real passes (throwTo).
    function throwAway(aw) { const Q = O.QB, outBox = Q.x < OLX[0] - 0.6 || Q.x > OLX[4] + 0.6;
      if (outBox) { const sx = Q.x < C ? -1 : W + 1, ly = Math.max(1, Q.y + 2); TM.land = [+sx.toFixed(2), +ly.toFixed(2)]; TM.thr = +t.toFixed(2); ev.awOut = 1; return { result: 'incomplete', how: 'throwaway', aw }; }
      const ea = gaze; let best = null, bd = 99;
      for (const r of rec.concat(stay)) { if (r.down > 0) continue; const a = Math.abs(Math.atan2(r.x - Q.x, r.y - Q.y + 0.01) - ea), dd = hyp(r.x - Q.x, r.y - Q.y); if (a > 1.05 || dd < 2.5 || dd > 45 || (r.g && ageOf(r) > 0.9)) continue; if (dd < bd) { bd = dd; best = r; } }
      const hurried = pressT != null && t - pressT < 1 ? 1 : 0, sc = 1.1 + hurried * 0.9 + Math.max(0, 64 - (qb.acc || 64)) * 0.02;
      const ax = best ? best.x + (Q.x - best.x) * 1.5 / Math.max(bd, 1) : Q.x + Math.sin(ea) * 6, ay = best ? best.y + (Q.y - best.y) * 1.5 / Math.max(bd, 1) : Q.y + Math.cos(ea) * 6;
      const lx = clamp(ax + gauss(R) * sc, -1, W + 1), ly = ay + gauss(R) * sc; TM.land = [+lx.toFixed(2), +ly.toFixed(2)]; TM.thr = +t.toFixed(2);
      const near = rec.concat(stay).some(r => hyp(r.x - lx, r.y - ly) < 5) || lx < 0 || lx > W; // in a man's area (or out of bounds on his side)
      if (near) return { result: 'incomplete', how: 'throwaway', aw };
      ev.grounding = 1; ev.awTo = best ? best.slot : null; let y = Q.y <= -10 ? Q.y : -10;
      if (I.yl + Q.y <= 0) y = -I.yl - 1; else if (I.yl + y <= 0) y = -I.yl / 2; // from his own end zone a safety; never more than half the distance
      return { result: 'grounding', y, aw }; }
    // the catch is a race to the ball: whose hands get there (reach vs distance at arrival), then can those hands hold it.
    // Holding it: hands vs how hard the ball is (speed at arrival, how far he's stretching, a defender's hands at the same
    // time), with a little execution noise. A defender who sees the ball and gets there first can pick it; a trailing man
    // with his back to the ball can only play through the hands.
    // the ball's height s yards from where it left his hand
    function ballZ(s) { const tt0 = s / Math.max(1, ball.vh); return ball.z0 + ball.vz * tt0 - 0.5 * GRAV * tt0 * tt0; }
    // the best place a man can play the ball on its last stretch: from ~4 yd before the arrival spot to where it hits the turf.
    // Earlier on the path he is where he was then (his trail), and a defender only if he'd seen the throw by then (his reaction
    // time). Later he carries on along his own line and his feet can only bend it so far in that time (his grip). A point counts
    // only if the ball's height there is under his ceiling (standing reach + his jump); a ball at his shins is a scoop or a dive.
    // sMax: a defender racing the receiver only counts the path up to where the receiver plays it (who gets his hands there first)
    // a body in the way (12/25): with the other man's body between him and the ball he has to reach around it, and that costs him arm
    function around(x, y, bx, by, o) { const dx = bx - x, dy = by - y, l = hyp(dx, dy); if (l < 0.25) return 0; const u = ((o.x - x) * dx + (o.y - y) * dy) / (l * l); if (u < 0.05 || u > 1) return 0;
      const c = Math.abs((o.x - x) * dy - (o.y - y) * dx) / l; if (c >= FT.body) return 0; const h = FT.body - c; return 2 * (hyp(u * l, h) + hyp((1 - u) * l, h) - l); }
    // of the places he could play it, a runner takes the one in front of him over the one he'd have to reach back for
    const bh = (p, x, y, bx, by) => { if (!FT.front || p !== ball.to || !(p.sp > 3)) return 0; return clamp(0.2 - ((bx - x) * p.vx + (by - y) * p.vy) / p.sp, 0, 1) * 0.8; };
    function pathBest(p, sMax) { const L = Math.max(0.5, hyp(ball.tx - ball.sx, ball.ty - ball.sy)), ux = (ball.tx - ball.sx) / L, uy = (ball.ty - ball.sy) / L;
      const cz = ceilOf(p), sr = standOf(p), isD = !O[p.id], sPl = ball.sP == null ? L : ball.sP, ot = FT.dOff ? null : isD ? ball.to : ball.nr; let rr = reachOf(p.ht || (p.p && p.p.ht) || 72); const qx = ball.sx, qy = ball.sy, dq = Math.max(0.1, hyp(p.x - qx, p.y - qy)), away = (p.vx * (p.x - qx) + p.vy * (p.y - qy)) / dq;
      // a defender running away from the throw with his back to it (a trail man, not a backpedaling or zone man) can't play it before it gets to his man: only through the hands
      const inPh = isD && p.man === ball.to && hyp(p.x - ball.to.x, p.y - ball.to.y) < 1.1; /* in phase (close enough to touch him): he can look back for the ball; out of phase he plays the man */ const sees = !isD || inPh || p.zone || p.spy || p.ped || p.bk || away < 0.5 * (p.sp || 0); let best = { m: -9, need: 0, x: ball.tx, y: ball.ty, z: 0, s: L, blind: isD && !sees ? 1 : 0 };
      // a defender who can't see the ball can't catch it anywhere on its path: he can only get a hand in at his man's hands
      if (best.blind && sMax == null) return best; const s0 = best.blind ? Math.max(0.5, sMax - 1) : p === ball.to && ball.sP != null && !ball.wide ? Math.max(0.5, sPl - 1) : Math.max(0.5, sPl - 4);
      // late hands (12/25): with his back to the ball he plays the receiver's hands, and he can only get his up once he sees them come up. A good route runner shows them late.
      if (best.blind && !FT.rOff) rr *= clamp(clamp(0.42 - ((ball.to.p.route || 64) - 64) * 0.006, 0.18, 0.55) / ((p.react || 0.25) + 0.12), 0.35, 1);
      for (let s = s0; s < Math.min(p === ball.to && ball.sP != null && !ball.wide ? sPl + 2 : L + 12, sMax == null ? 1e9 : sMax); s += 0.25) { const z = ballZ(s); if (z <= 0) break; if (z > cz) continue;
        const dt = ball.sP == null ? (s - L) / Math.max(1, ball.vh) : s / Math.max(1, ball.vh) - ball.t, bx = ball.sx + ux * s, by = ball.sy + uy * s; let px = p.x, py = p.y, mv = 0;
        if (dt < 0) { if (isD && (!sees || s / Math.max(1, ball.vh) + PHYS.wind < (p.react || 0.25))) continue; /* a man facing the QB breaks on the throwing motion, not the release */ [px, py] = lag(p, Math.round(-dt / DT)); } else { px += p.vx * dt; py += p.vy * dt; mv = 0.5 * (p.grip || 12) * dt * dt; }
        const m = rr - Math.max(0, hyp(px - bx, py - by) - mv) - (ot && ot !== p && !(ot.down > 0) ? around(px, py, bx, by, ot) : 0) - (z < 0.3 ? (0.3 - z) * 1.5 : 0);
        const mm = m - bh(p, px, py, bx, by), bb = best.mm == null ? best.m : best.mm; if (mm > bb) best = { mm, m, need: Math.max(0, z - sr), x: bx, y: by, z, s, blind: best.blind }; }
      return best; }
    // where the ball meets his body (Chat 8, Nick 12/14): chest/palms in stride is the easy one; arms out, behind him, at his
    // shoe tops, at the top of a jump and a dive each get harder; past a dive nobody gets it (pathBest). Same for defenders.
    function zoneHard(p, B) { const h = p.ht || (p.p && p.p.ht) || 72, rr = reachOf(h), ext = clamp((rr - B.m) / rr, 0, 2), ch = h * 0.72 / 36;
      let x = 0;
      x += Math.max(0, Math.min(ext, 1) - 0.45) * 0.5; // arms out (0 into the chest, ~0.27 at full reach)
      if (B.m < 0) x += 0.25 + (-B.m) * 1.8; // laid out past his arms
      if (B.need > 0) x += 0.3 + B.need * 0.6; // top of a jump
      else if (B.z > ch + 0.45) x += 0.12; // up over his head
      if (B.z < 0.3) x += 0.3; else if (B.z < ch - 0.5) x += 0.15; // shoe tops / knees
      const vv = hyp(p.vx || 0, p.vy || 0); if (vv > 1 && (B.x - p.x) * p.vx + (B.y - p.y) * p.vy < -0.3 * vv) x += 0.35; // behind him
      if (globalThis.PT && O[p.id]) ev.zp = [+ext.toFixed(2), +B.need.toFixed(2), +(B.z - ch).toFixed(2), B.m < 0 ? 1 : 0, x > 0.34 ? 1 : 0];
      return x - PHYS.zone0 + wxS * WXK.catch + (p.tf || 0) * 0.08 + (p.down > 0 ? 0.6 : 0); } // zone0: the average in-reach ball (0.13) keeps the old catch scale (anchored to real drop rates); chest in stride is easier
    // a man who gets to the lane before the ball does (12/25): as it goes by he can put a hand on it if it's inside his reach and under his jump. Whether he
    // catches it is his hands and how hard a ball it is, like any other catch
    function laneCut() { const s = ball.vh * ball.t, L = Math.max(0.5, hyp(ball.tx - ball.sx, ball.ty - ball.sy)), sE = ball.sP == null ? L : ball.sP; if (s > sE - 1.5) return null; const z = ballZ(s); if (!(z > 0.1)) return null;
      for (const d of cover) { if (d.ajJ !== 'ball' || d.down > 0 || d.hit === ball) continue; const x = ball.x, y = ball.y, m = reachOf(d.ht || 72) - hyp(d.x - x, d.y - y); if (m < 0.1 || z > ceilOf(d)) continue; d.hit = ball;
        const B = { m, need: Math.max(0, z - standOf(d)), x, y, z, s, blind: 0 }; ball.dB = B; TM.ft = { r: ball.to.slot, at: null, d: d.id, dat: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], dneed: +B.need.toFixed(2), dm: +m.toFixed(2), rm: null, lane: 1 }; ev.cov = d.id;
        const sk = PHYS.dbHands + (d.hands != null ? (d.hands - 64) * 0.04 + ((d.cov || 64) - 64) * 0.01 : ((d.cov || 64) - 64) * 0.03) + (I.hawk ? 0.45 : 0);
        if (sk + gauss(R) * PHYS.catchN > ((ball.v || armV) - 16) * 0.04 + zoneHard(d, B) + (ball.wob || 0) * 0.5 + 0.6) return { result: 'int', by: d.id };
        ev.pbu = d.id; return popPass('breakup', x, y, 3, -0.5, 3, Math.atan2(ball.ty - ball.sy, ball.tx - ball.sx), 0.9, null, z); }
      return null; }
    function resolveCatch() {
      if (ball.wild) { let bo = ball.to, bm = pathBest(bo).m; for (const q of rec) { if (q.down > 0) continue; const m = pathBest(q).m; if (m > bm + 0.2) { bm = m; bo = q; } }
        if (bo !== ball.to) { ev.intended = ball.to.slot; ball.to = bo; ev.target = bo.slot; } }
      const r = ball.to; let rB = pathBest(r); if (rB.m < 0 && ball.sP != null) { ball.wide = 1; const b2 = pathBest(r); if (b2.m > rB.m) rB = b2; } // he didn't get to where he meant to: anywhere else on it?
      const at = ball.sP != null && rB.m > -PHYS.dive, tx = at ? rB.x : ball.tx, ty = at ? rB.y : ball.ty, vb = ball.v || armV, rD = hyp(r.x - tx, r.y - ty), rM = rB.m; ball.rB = rB;
      if (globalThis.PTL && ball.arrive) { const pv = {}; pv.oDf = (() => { const dd = DEF.filter(d => !(d.vs && !d.shed) && !(d.down > 0)).map(d => reachOf(d.ht || 72) - hyp(d.x - tx, d.y - ty)); return Math.max(...dd); })(); PTL.last = pv; PTL.push(pv); pv.depth = ball.depth; const bl = Math.max(0.1, hyp(tx - ball.sx, ty - ball.sy)), ux = (tx - ball.sx) / bl, uy = (ty - ball.sy) / bl, [ax, ay] = ball.arrive; pv.ptLead = +((r.x - ax) * ux + (r.y - ay) * uy).toFixed(2); pv.ptPlace = +((tx - ax) * ux + (ty - ay) * uy).toFixed(2); pv.ptSide = +((r.x - tx) * -uy + (r.y - ty) * ux).toFixed(2); pv.ptSp = +(r.sp / r.top).toFixed(2); pv.ptRD = +rD.toFixed(2); pv.sT = ev.sepThrow; }
      const ds = DEF.filter(d => !(d.vs && !d.shed) && !(d.down > 0)).map(d => [d, pathBest(d, rM > -PHYS.dive ? rB.s + 0.5 : null)]).sort((a, b) => b[1].m - a[1].m);
      const cd = ds[0][0], dB = ds[0][1], cdist = hyp(cd.x - tx, cd.y - ty), dM = dB.m; ball.dB = dB; const pz_ = rM > -PHYS.dive ? rB.z : dB.z || 1.3;
      if (globalThis.PTL && PTL.last) { const L = hyp(tx - ball.sx, ty - ball.sy); Object.assign(PTL.last, { oR: reachOf(r.ht) - rD, nR: rM, oD: reachOf(cd.ht || 72) - Math.min(...ds.map(x => hyp(x[0].x - tx, x[0].y - ty))), nD: dM, dS: hyp(dB.x - ball.sx, dB.y - ball.sy) - L, rS: hyp(rB.x - ball.sx, rB.y - ball.sy) - L, dz: dB.z, near: hyp(cd.x - tx, cd.y - ty), dAl: ((cd.x - ball.sx) * (tx - ball.sx) + (cd.y - ball.sy) * (ty - ball.sy)) / (L * L), rAl: ((r.x - ball.sx) * (tx - ball.sx) + (r.y - ball.sy) * (ty - ball.sy)) / (L * L), cont: ev.contested ? 1 : 0, miss: ev.miss, er: ball.er, tt: ball.tt, hit: ev.hitThrow ? 1 : 0, L }); } ev.jumpR = +(rB.need / vertOf(r)).toFixed(2); ev.ballZ = +rB.z.toFixed(2);
      let nD = cd, nd0 = 99; for (const [d] of ds) { const q = hyp(d.x - r.x, d.y - r.y); if (q < nd0) { nd0 = q; nD = d; } }
      ev.sep = +nd0.toFixed(2); ev.cov = dM > -0.45 ? cd.id : nD.id; // (12/23) how far the nearest defender is from the receiver, body to body like NGS (it measured whoever had the best play on the ball: the wrong man on a third of throws)
      ev.contested = dM > -0.45 && rM > -PHYS.dive;
      const hE = clamp(r.ht - (cd.ht || 72), -6, 6), hands = r.p.hands || 64, dirB = Math.atan2(ty - ball.sy, tx - ball.sx);
      const tight = I.tight && use0(r.slot + ':clutch'), pos3 = I.down >= 3 && use0(r.slot + ':possession'), rzA = I.yl >= 80 && use0(r.slot + ':redzone'), valve = ev.pressured && use0(r.slot + ':valve');
      const lg = (tight ? 0.35 : 0) + (pos3 ? 0.4 : 0) + (rzA ? 0.5 : 0) + (valve ? 0.5 : 0) + (I.conf && I.conf[r.slot] ? I.conf[r.slot] * 0.25 : 0); // rattled hands or a hot hand (today's confidence)
      const facing = !!cd.zone || !!cd.spy || hyp(cd.x - ball.sx, cd.y - ball.sy) < hyp(r.x - ball.sx, r.y - ball.sy) - 0.2 || (cd.man === r && cd.react < 0.15);
      const behind = (tx - r.x) * r.vx + (ty - r.y) * r.vy < -0.3 * hyp(r.vx, r.vy);
      const wb = (ball.wob || 0) * 0.5, hard = (extra) => (vb - 16) * 0.04 + zoneHard(r, rB) + wb + extra; ev.zone = +zoneHard(r, rB).toFixed(2);
      const rSkill = PHYS.catch0 + (hands - 64) * 0.04 + lg, dSkill = PHYS.dbHands + (cd.hands != null ? (cd.hands - 64) * 0.04 + ((cd.cov || 64) - 64) * 0.01 : ((cd.cov || 64) - 64) * 0.03) + (I.hawk ? 0.45 : 0) + (I.intX && I.call === 'short' ? (I.intX - 1) * 0.8 : 0);
      const holds = (skill, diff) => skill + gauss(R) * PHYS.catchN > diff;
      const dBehind = (dB.x - cd.x) * cd.vx + (dB.y - cd.y) * cd.vy < -0.3 * hyp(cd.vx, cd.vy);
      const pick = (extra) => !dB.blind && holds(dSkill, (vb - 16) * 0.04 + zoneHard(cd, dB) + wb + extra);
      const over = () => ({ result: 'incomplete', how: ball.ty > r.y + 1.2 || hyp(ball.sx - ball.tx, ball.sy - ball.ty) > hyp(ball.sx - r.x, ball.sy - r.y) + 1 ? 'overthrow' : 'underthrow' });
      ev.reachM = +rM.toFixed(2); // > -dive: a catchable ball (FTN's 'catchable' is the real-world anchor for QB placement)
      ev.pComp = +(1 / (1 + Math.exp(-1.7 * (rSkill - hard(dM > -0.45 ? 0.8 + 0.6 * clamp((dM + 0.45) / 0.6, 0, 1) : 0)) / PHYS.catchN))).toFixed(2);
      if (rM < -PHYS.dive) { // he can't get to it
        if (facing && dM > -0.25 && pick(0.6)) return { result: 'int', by: cd.id };
        const hl = F[r.slot + ':highlight']; if (hl && rM > -PHYS.dive - 0.5 * hl && holds(rSkill + 0.3 * hl, hard(0.9))) { use(r.slot, 'highlight'); return { result: 'complete', catchT: 'onehand' }; }
        return over(); }
      TM.ft = { r: r.slot, at: [+rB.x.toFixed(2), +rB.y.toFixed(2), +rB.z.toFixed(2)], need: +rB.need.toFixed(2), rm: +rM.toFixed(2), d: cd.id, dat: [+dB.x.toFixed(2), +dB.y.toFixed(2), +dB.z.toFixed(2)], dneed: +dB.need.toFixed(2), dm: +dM.toFixed(2), blind: dB.blind, job: cd.ajJ || null, sh: r.shN ? 1 : 0 }; if (trk) { TM.ft.man = [r.x, r.y, r.vx, r.vy]; TM.ft.dman = [cd.x, cd.y, cd.vx, cd.vy]; }
      // the defender wins the race to the ball: his hands are clearly on it, or he's on it before it gets to the receiver
      if (dM > -0.1 && dM > rM + 0.35 || !dB.blind && dM > 0.2 && dB.s < rB.s - 0.9) {
        if (facing) { if (pick(0.35)) return { result: 'int', by: cd.id }; if (hE <= -2) ev.sizeTag = 'GETS A HAND ON IT'; ev.pbu = cd.id; return popPass('breakup', tx, ty, 3, -1.5, 2.5, dirB + (R() < 0.5 ? 1.2 : -1.2), 0.8, null, pz_); }
        if (((cd.cov || 64) - (r.p.route || 64)) * 0.03 + dM * 1.2 + gauss(R) * 0.5 > 0) { ev.pbu = cd.id; return popPass('breakup', tx, ty, 3, -1.5, 2.5, dirB + (R() < 0.5 ? 1.2 : -1.2), 0.8, null, pz_); } }
      const contact = dM > -0.45 ? 0.8 + 0.6 * clamp((dM + 0.45) / 0.6, 0, 1) + Math.max(0, dM - rM) * 0.8 - (ball.sP == null ? hE * 0.04 : clamp(ceilOf(r) - ceilOf(cd), -0.6, 0.6) * (0.3 + 0.9 * clamp((rB.z - 1.6) / 0.9, 0, 1))) : 0; // his hands in there too
      if (holds(rSkill, hard(contact))) { if (tight) use(r.slot, 'clutch'); if (pos3) use(r.slot, 'possession'); if (rzA) use(r.slot, 'redzone'); if (valve) use(r.slot, 'valve'); if (contact && hE >= 2) ev.sizeTag = 'OVER'; return { result: 'complete' }; }
      // it's loose: off both men's hands it pops up, and anyone who gets his hands on it in the air has it
      if (contact) { if (dM > rM - 0.2 && hE <= -2) ev.sizeTag = 'GETS A HAND ON IT'; ev.pbu = cd.id; return popPass('breakup', tx, ty, 3, 1.5, 4.5, dirB, 0.9, null, pz_); }
      return popPass('drop', tx, ty, 2.5, 0.5, 3.5, dirB, 0.6, r, pz_); // a bobble: it pops off his hands, he (or anyone close) can still grab it
    }
    // ---------- live ball (Chat 3, Nick 12/13) ----------
    // A fumble, a tipped or bobbled pass and a ball batted at the line are live balls: the ball flies, bounces and rolls on its
    // own, every player sees it after his own reaction time and goes for it, and whoever's hands get there first (or who wins
    // the pile) has it. A pass that touches the ground is dead; a fumble belongs to whoever comes up with it: the man who
    // dropped it, a teammate or the defense. NFL 2022-25: offense keeps ~46% of strip-sacks, ~32% of catch-and-fumbles.
    let LB = null;
    function startLoose(kind, x, y, z, vx, vy, vz, base, from, how) {
      LB = { kind, x, y, z, vx, vy, vz, t0: t, fx: x, fy: y, base, how, cool: {}, pts: [] }; if (from) LB.cool[from.id] = t + 0.22;
      if (kind === 'tip') for (const p of ALL) if (hyp(p.x - x, p.y - y) < 1.2) LB.cool[p.id] = t + 0.18; // it just came off their hands
      ball = { x, y, loose: 1 }; carrier = null; phase = 'loose'; ev.loose = kind; TM.loose = +t.toFixed(2);
      for (const id of rushers) { D[id].shed = 1; D[id].cap = 0; } for (const p of ALL) p.cap = null; if (RUN) for (const d of DEF) unlock(d); }
    // a pass knocked loose: off both men's hands it pops up, a swat drives it down and away, a bobble pops off his hands
    function popPass(how, x, y, sp, vz0, vz1, dir, spread, from, z) { // z: how high the hands were on it (12/25: it used to start at the waist wherever it was hit)
      const a = dir + gauss(R) * spread, v = sp * (0.5 + R() * 0.7);
      startLoose('tip', x, y, z != null ? Math.max(0.3, z) + (R() - 0.5) * 0.1 : 1.2 + R() * 0.5, Math.cos(a) * v, Math.sin(a) * v, vz0 + R() * (vz1 - vz0), 'pass', from, how); return { result: 'loose' }; }
    // a fumble: the ball leaves his arm the way the hit drives it (plus his own momentum), at hip height
    function fumbleOut(c, hitter, base) { c.down = 0.6; if (hitter) hitter.down = Math.max(hitter.down, 0.6); /* the hit takes both of them to the ground */ const hx = hitter ? hitter.vx : 0, hy = hitter ? hitter.vy : 0, hs = Math.max(0.5, hyp(hx, hy)), k = 2 + R() * 4;
      const a = Math.atan2(hy / hs, hx / hs) + gauss(R) * 0.9; startLoose('fumble', c.x, c.y, 1 + R() * 0.3, c.vx * 0.5 + Math.cos(a) * k, c.vy * 0.5 + Math.sin(a) * k, 0.5 + R() * 2.5, base, c); ev.fumBy = c.id; }
    function looseStep() { const b = LB;
      if (b.z > 0 || b.vz > 0) { b.vz -= 10.7 * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
        if (b.z <= 0) { b.z = 0; if (b.kind !== 'fumble' && b.kind !== 'lateral') return 'ground'; // a pass that hits the turf is dead
          // a prolate ball: landing on its nose or its belly decides the bounce, so it kicks off in a new direction at a new speed
          const sp = hyp(b.vx, b.vy), imp = -b.vz;
          if (imp > 1 && R() < 0.85) { const a = Math.atan2(b.vy, b.vx) + gauss(R) * 0.9 + (R() < 0.2 ? Math.PI : 0), k = 0.35 + R() * 0.5; b.vx = Math.cos(a) * sp * k; b.vy = Math.sin(a) * sp * k; b.vz = imp * (0.25 + R() * 0.4); }
          else b.vz = 0; } }
      else { const sp = hyp(b.vx, b.vy); if (sp > 0) { const ns = Math.max(0, sp - 5 * DT); let a = Math.atan2(b.vy, b.vx); if (sp > 1.5 && R() < 0.08) a += gauss(R) * 0.8; b.vx = Math.cos(a) * ns; b.vy = Math.sin(a) * ns; } // rolls and wobbles to a stop
        b.x += b.vx * DT; b.y += b.vy * DT; }
      ball.x = b.x; ball.y = b.y; b.pts.push([+t.toFixed(2), +b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)]); return null; }
    function looseChase() { const b = LB;
      for (const p of ALL) { if (p.down > 0) continue; const dd = hyp(p.x - b.x, p.y - b.y);
        if (t - b.t0 < 0.22 + (p.react || 0.15) + Math.max(0, dd - 3) * 0.02) continue; // he has to see it first
        const la = Math.min(dd / Math.max(p.top, 1), 0.8) * 0.6; p.tx = b.x + b.vx * la; p.ty = b.y + b.vy * la; p.cap = null; } }
    const handsOf = p => p.p ? (p.p.hands || 64) : p.cov ? p.cov - 6 : 48; // linemen have the worst hands
    function looseGrab() { const b = LB, air = b.z > 0.3; if (b.z > 2.7) return null; // over everyone's hands
      const near = []; for (const p of ALL) { if (p.down > 0 || (b.cool[p.id] && t < b.cool[p.id])) continue; const dd = hyp(p.x - b.x, p.y - b.y);
        if (dd < (air ? reachOf(p.ht || (p.p && p.p.ht) || 74) : 0.9)) near.push([p, dd]); }
      if (!near.length) return null; near.sort((a, c) => a[1] - c[1]);
      if (air) { const p = near[0][0], v = hyp(b.vx, b.vy, b.vz); // in the air: his hands against how fast it's moving and how high he has to go
        // a ball he didn't expect (a deflection or a bobble) is hard to catch: he gets one real try, easier if he's had time to track it
        const saw = t - b.t0 > 0.45 + (p.react || 0.15), base = b.kind === 'fumble' || b.kind === 'lateral' ? 0.3 : saw ? -0.35 : -1;
        if ((handsOf(p) - 64) * 0.04 + base - v * 0.08 - wxS * 0.2 - Math.max(0, b.z - 2) * 0.8 + gauss(R) * 0.55 > 0) return p;
        b.cool[p.id] = t + (b.kind === 'fumble' || b.kind === 'lateral' ? 0.25 : 9); b.vx += gauss(R) * 1.5; b.vy += gauss(R) * 1.5; b.vz = Math.abs(b.vz) * 0.3 + R() * 1.5; return null; } // a hand on it, still alive
      // on the ground: a man diving on it, or a pile (size, strength and a fight for it)
      const pile = near.filter(([, dd]) => dd < near[0][1] + 0.6); let w = near[0][0];
      if (pile.length > 1) { let bs = -1e9; for (const [q] of pile) { const sc = ((q.wt || (q.p && q.p.wt) || 230) - 230) * 0.008 + ((q.tack || (q.p && (q.p.power || q.p.hands)) || q.pb || 64) - 64) * 0.02 + gauss(R) * 0.7; if (sc > bs) { bs = sc; w = q; } }
        for (const [q] of pile) if (q !== w) q.down = 0.8; }
      const sp = hyp(b.vx, b.vy);
      if (sp > 2.5 && (handsOf(w) - 64) * 0.03 + 0.4 - sp * 0.12 - wxS * 0.3 + gauss(R) * 0.6 < 0) { w.down = 0.8; b.cool[w.id] = t + 0.4; const a = R() * Math.PI * 2, k = 1.5 + R() * 2; b.vx = Math.cos(a) * k; b.vy = Math.sin(a) * k; b.vz = R() < 0.4 ? 1 + R() : 0; return null; } // squirts out from under him
      if (pile.length === 1 && sp < 3 && !ALL.some(q => q !== w && q.down <= 0 && !!O[q.id] !== !!O[w.id] && hyp(q.x - w.x, q.y - w.y) < 3)) { ev.scoop = w.id; return w; } // room: he scoops it up
      w.down = 0.6; return w; }
    // ---------- returns (12/13 Chat 4, Nick) ----------
    // A defender who comes up with the ball on his feet runs it back; one on the ground is down when an opponent touches
    // him (a pile, or a man on him), otherwise he gets up and runs. Every offensive player notices the turnover after his own
    // reaction time (later with his back to it, and from farther away), then chases with his own speed on a pursuit angle;
    // his tackle comes from his size, strength and position. The returner's teammates peel back and block the nearest chaser.
    let rc = null, retK = null, retInfo = null, retY0 = 0;
    const TKB = { QB: 50, RB: 60, WR1: 56, WR2: 56, FLEX: 57, TE: 62 }; // OL (not listed) 58: big, but clumsy in space
    const tackOf = q => (TKB[q.id] || 58) + (((q.p && q.p.wt) || q.wt || 220) - 220) * 0.05 + (((q.p && q.p.power) || 64) - 64) * 0.2;
    // (12/14 Chat 5) a diving tackler reaches about his own body length plus the returner's half-width; his height sets it
    const diveOf = q => (((q.p && q.p.ht) || q.ht || 74) / 36) + 0.3;
    // make-you-miss needs momentum: a man still securing the ball or barely moving can only break a tackle with size and strength
    const momOf = c => t < c.gath ? 0 : clamp(hyp(c.vx, c.vy) / Math.max(c.top || 8, 1), 0, 1);
    // and he can only make a man miss if he sees him coming: anyone outside his view (~100 degrees either side of where he's running) gets no make-you-miss
    const seesOf = (c, q) => { const cs = hyp(c.vx, c.vy), dx = q.x - c.x, dy = q.y - c.y, d = hyp(dx, dy); return cs < 0.5 || d < 1e-3 || (c.vx * dx + c.vy * dy) / (cs * d) > -0.17 ? 1 : 0; };
    // a tackle that misses still lands: the hit shoves him away from the tackler (heavier and faster hitters shove harder); across the sideline he's out
    function shove(c, q) { const dx = c.x - q.x, dy = c.y - q.y, d = Math.max(hyp(dx, dy), 0.3), qs = hyp(q.vx, q.vy);
      const m = clamp(0.5 * (((q.p && q.p.wt) || q.wt || 210) / (c.wt || 200)) * clamp(qs / 6, 0.3, 1.3) + gauss(R) * 0.15, 0, 1.4); c.x += dx / d * m; c.y += dy / d * m * 0.3; }
    function startReturn(p0, kind, info) { rc = p0; retK = kind; retInfo = info || {}; retY0 = p0.y; phase = 'ret'; carrier = null; LB = null;
      // he has to secure it and turn upfield first: a pick or a scoop comes with his momentum going the other way
      p0.gath = t + (kind === 'int' ? 0.4 : 0.25) - ((p0.cov || 60) - 64) * 0.004;
      ball = { x: p0.x, y: p0.y, ret: 1 }; TM.ret = [p0.id, +t.toFixed(2)]; ev.retBy = p0.id;
      for (const q of ALL) { q.cap = null; q.eng = 0; q.blk = 0; q.blkd = 0; }
      for (const id in O) { const q = O[id], sp = hyp(q.vx, q.vy), away = sp > 2 && q.vx * (p0.x - q.x) + q.vy * (p0.y - q.y) < 0, iq = q.p ? (q.p.iq || q.p.route || 60) : 60;
        q.seeT = t + clamp(0.3 - (iq - 64) * 0.005, 0.12, 0.5) + (away ? 0.4 : 0) + hyp(q.x - p0.x, q.y - p0.y) * 0.01;
        if (ev.target === q.slot && hyp(q.x - p0.x, q.y - p0.y) < 6) q.seeT = t + 0.12; } // the man it was thrown to was watching the ball: he sees it at once
      for (const d of DEF) { if (d === p0) continue; const sp = hyp(d.vx, d.vy), away = sp > 2 && d.vx * (p0.x - d.x) + d.vy * (p0.y - d.y) < 0; // his teammates have to see it too before they turn into blockers
        d.seeT = t + clamp(0.3 - ((d.iq || 60) - 64) * 0.005, 0.12, 0.5) + (away ? 0.4 : 0) + hyp(d.x - p0.x, d.y - p0.y) * 0.01; }
      if (globalThis.RT) { const fr = []; for (const id in O) { const q = O[id], tt = hyp(q.x - p0.x, q.y - p0.y) / Math.max(q.top, 1); fr.push({ id, dy: +(q.y - p0.y).toFixed(1), d: +hyp(q.x - p0.x, q.y - p0.y).toFixed(1), see: +(q.seeT - t).toFixed(2), top: +q.top.toFixed(1), tt: +tt.toFixed(2) }); }
        ev.rt = { pos: p0.pos || p0.id, y0: +p0.y.toFixed(1), sp: +hyp(p0.vx, p0.vy).toFixed(1), vy: +p0.vy.toFixed(1), top: +(p0.top||0).toFixed(1), fr, tries: [], blk: 0 }; }
      if (p0.y >= goal) { let m = 99; for (const id in O) { const q = O[id]; if (q.down > 0) continue; m = Math.min(m, hyp(q.x - p0.x, q.y - p0.y) / Math.max(q.top, 1)); }
        if (m < 1.4) { ev.kneel = 1; return retEnd(p0.y, 'kneel'); } } // in his own end zone with men close: he downs it
      return null; }
    function retEnd(y, how) { let td = 0, tb = 0, saf = 0; if (how !== 'kneel' && y <= -I.yl) td = 1; else if (y >= goal) { if (how === 'kneel' || retY0 >= goal - 5) tb = 1; else saf = 1; }
      ev.retYds = Math.round(retY0 - Math.max(y, -I.yl)); ev.retHow = how; if (td) ev.dtd = 1; if (tb) ev.touchback = 1; if (saf) ev.retSafety = 1; TM.retEnd = +t.toFixed(2);
      const yy = tb ? goal - 20 : Math.round(clamp(y, -I.yl - 1, goal));
      if (retK === 'int') return Object.assign({ result: 'int', by: rc.id, retY: yy }, retInfo);
      return { result: retInfo.base, y: yy, fumble: 1, fr: 1 }; }
    function retStep() { const c = rc; ball.x = c.x; ball.y = c.y;
      if (globalThis.RT && ev.rt && (ev.rt.k = (ev.rt.k || 0) + 1) % 5 === 1) { const ns = Object.values(O).map(q => [q.id, +q.x.toFixed(1), +q.y.toFixed(1), +hyp(q.x - c.x, q.y - c.y).toFixed(1), q.tried ? 'T' : '', q.down > 0 ? 'D' : '', +hyp(q.vx, q.vy).toFixed(1)]).sort((u, v) => u[3] - v[3]).slice(0, 4); (ev.rt.path = ev.rt.path || []).push([+t.toFixed(2), +c.x.toFixed(1), +c.y.toFixed(1), +hyp(c.vx, c.vy).toFixed(1), ns]); }
      if (c.y <= -I.yl) return retEnd(c.y, 'td');
      if (c.x < 0.2 || c.x > W - 0.2) return retEnd(c.y, 'oob');
      if (c.down > 0) { for (const id in O) { const q = O[id]; if (hyp(q.x - c.x, q.y - c.y) < 1) { ev.retDown = q.id; return retEnd(c.y, 'down'); } } } // down by contact
      else if (t < c.gath) { c.tx = c.x + c.vx * 0.5; c.ty = c.y + c.vy * 0.5; c.cap = null; } // securing the ball: he carries on the way his momentum takes him
      else if (!c.look || t > c.look) { c.look = t + 0.15; c.cap = null; let best = -1e9, bx = c.x, by = c.y - 4; // his lane: the most time before a chaser gets there, toward their end zone
        for (let a = 0; a < 9; a++) { const ang = -(0.35 + a / 8 * 2.44), lx = c.x + Math.cos(ang) * 5, ly = c.y + Math.sin(ang) * 5; if (lx < 0.5 || lx > W - 0.5) continue;
          let m = 9; for (const id in O) { const q = O[id]; if (q.down > 0 || t < q.seeT || q.eng > t) continue; m = Math.min(m, hyp(q.x - lx, q.y - ly) / q.top); }
          const sc = Math.min(m, 1.6) * 2 + (c.y - ly) * 0.45; if (sc > best) { best = sc; bx = lx; by = ly; } }
        c.tx = bx; c.ty = by; c.cap = null; }
      // blockers: each teammate takes the nearest chaser coming at the returner
      for (const d of DEF) { if (d === c || d.down > 0 || t < d.seeT) continue; if (d.eng > t) { d.tx = d.x; d.ty = d.y; continue; } if (d.blk) { chase(d, c, 0.3); continue; } // one block each, then he escorts
        // the chaser closest to the returner who's still in front of him or level (a man already beaten from behind isn't worth it)
        let tq = null, td0 = 12; for (const id in O) { const q = O[id]; if (q.down > 0 || t < q.seeT || q.eng > t || q.blkd || q.y > c.y + 2) continue; const dc = hyp(q.x - c.x, q.y - c.y); if (dc < td0 && dc > 1.2) { td0 = dc; tq = q; } }
        if (!tq) continue; chase(d, tq, 0.5);
        if (hyp(d.x - tq.x, d.y - tq.y) < 1) { const dur = clamp(0.35 + ((d.wt || 220) - ((tq.p && tq.p.wt) || 210)) * 0.003 + gauss(R) * 0.2, 0.1, 0.9); d.eng = tq.eng = t + dur; d.blk = 1; tq.blkd = 1; if (globalThis.RT) ev.rt.blk++; } }
      // chasers: after he's seen it, each one runs him down as a team; contact is one tackle test (same physics as on offense)
      pursue(Object.values(O).filter(q => !(q.down > 0) && t >= q.seeT), c, -1);
      for (const id in O) { const q = O[id]; if (q.down > 0 || t < q.seeT) continue; q.cap = q.eng > t ? 2.5 : null; // a blocked man fights through it, slowed
        // a man just behind him who can't close dives at his legs (a lunge: farther away and from behind is a harder grab)
        const dq = hyp(q.x - c.x, q.y - c.y);
        const behindHim = (c.vx * (q.x - c.x) + c.vy * (q.y - c.y)) < 0, closing = hyp(c.x + c.vx * 0.15 - q.x - q.vx * 0.15, c.y + c.vy * 0.15 - q.y - q.vy * 0.15) < dq - 0.1;
        if (c.down <= 0 && !(q.tried > t) && dq >= KS.tk && dq < diveOf(q) && !closing) { q.tried = t + 0.9; q.down = 0.9; // he's about to get past him: a dive (he can get up and chase again)
          const tack = tackOf(q) - ((c.wt || 220) - ((q.p && q.p.wt) || 210)) * 0.06, el = c.cov ? c.cov - 4 : 46;
          if (globalThis.RT) ev.rt.tries.push(['lunge', q.id, +c.y.toFixed(1)]); if (PHYS.tk0 + (tack - 64) * 0.035 - (behindHim ? 0.45 : 0.15) - (dq - KS.tk) * 0.8 - (el - 64) * 0.03 * momOf(c) * seesOf(c, q) + gauss(R) * PHYS.tkN > 0) { ev.retTk = q.id; ev.retLunge = 1; c.down = 0.8; return retEnd(c.y - 0.5, 'tackle'); }
          if (dq < diveOf(q) - 0.4) shove(c, q); if (gauss(R) > 0.6) slow(c, 0.6); continue; } // a grab that misses can still trip him up a step (or knock him sideways)
        if (c.down <= 0 && hyp(q.x - c.x, q.y - c.y) < KS.tk && !(q.tried > t)) {
          const cs = hyp(c.vx, c.vy), qs = hyp(q.vx, q.vy), head = cs > 0.5 && qs > 0.5 ? -(q.vx * c.vx + q.vy * c.vy) / (cs * qs) : 0;
          const tack = tackOf(q) - ((c.wt || 220) - ((q.p && q.p.wt) || 210)) * 0.06, el = c.cov ? c.cov - 4 : 46;
          if (globalThis.RT) ev.rt.tries.push(['tk', q.id, +c.y.toFixed(1), +head.toFixed(2)]);
          if (PHYS.tk0 + (tack - 64) * 0.035 + head * 0.45 - Math.max(0, cs - qs) * 0.12 - (el - 64) * 0.03 * momOf(c) * seesOf(c, q) + gauss(R) * PHYS.tkN < 0) { q.tried = t + 0.7; q.down = 0.7; shove(c, q); continue; }
          ev.retTk = q.id; const fall = clamp(0.6 + ((c.wt || 220) - ((q.p && q.p.wt) || 210)) * 0.012 + gauss(R) * 0.4, 0, 2); c.down = 0.8; return retEnd(c.y - fall, 'tackle'); } }
      return null; }
    // who has it and what the play becomes (NFL rules: a fumble out of bounds stays with the offense at the spot it went out,
    // never ahead of where it was fumbled; forward out of the far end zone is a touchback; back out of his own end zone a safety)
    function looseEnd(p, why) { const b = LB, mine = p && !!O[p.id]; ev.recBy = p ? p.id : null; TM.rec = p ? p.id : null; TM.lb = b.pts;
      if (b.kind !== 'fumble' && b.kind !== 'lateral') { if (!p) return { result: 'incomplete', how: b.how }; if (!mine) return startReturn(p, 'int', { tip: 1 }) || { ret: 1 }; ev.tipBy = p.id; return null; }
      const y = p ? p.y : b.y;
      if (!p) { if (y >= goal) { ev.touchback = 1; return { result: b.base, y: goal - 20, fumble: 1, fr: 1 }; } if (y <= -I.yl) return { result: b.base, y: -I.yl - 1, fr: 1 }; ev.fumOob = 1; return { result: b.base, y: Math.min(y, b.fy), fr: 1, oob: 1 }; }
      if (mine) { ev.fumOwn = 1;
        // Holy Roller rule: on 4th down or after the two-minute warning only the man who fumbled may advance it; a teammate's
        // recovery is dead at the fumble spot (or where he recovered it, if that's behind it). Otherwise a man on his feet runs with it.
        if (b.kind === 'fumble' && I.hr && p.id !== ev.fumBy) { ev.holyRoller = 1; const yy = Math.min(y, b.fy); return { result: b.base === 'sack' && yy >= 0 ? 'scramble' : b.base, y: yy, fr: 1 }; }
        if (p.down > 0) return { result: b.base === 'sack' && y >= 0 ? 'scramble' : b.base, y, fr: 1 };
        advBase = b.base; return null; }
      if (!p.down || p.down <= 0 || !ALL.some(q => !!O[q.id] && hyp(q.x - p.x, q.y - p.y) < 1)) return startReturn(p, 'fum', { base: b.base }) || { ret: 1 };
      if (y <= -I.yl) ev.dtd = 1; else if (y >= goal) { ev.touchback = 1; return { result: b.base, y: goal - 20, fumble: 1, fr: 1 }; }
      return { result: b.base, y, fumble: 1, fr: 1 }; }
    // ---------- receiver brain (12/24, Nick: receivers adjust and improvise when it makes sense) ----------
    // Every look he takes in who is around him, with an error that shrinks with his route running and football IQ, and weighs every
    // direction he could go next (and sitting down) by the room he thinks he'll have, how far it strays from his route, who else is
    // there, and what he believes the coverage is. Nothing maps a coverage to a move: a bad picture gives a bad choice. The QB makes his
    // own read of the same thing; when the two differ he throws where he thought the man would be (r.qp, routeAhead).
    function brain(r) {
      if (r.bT == null) { const sm = ((r.p.route || r.p.hands || 64) * 0.65 + (r.p.iq || r.p.route || 64) * 0.35); r.sm = sm; r.sgB = clamp(RX.err - (sm - 64) * 0.022, 0.25, 1.5); r.y0L = r.wps[r.wps.length - 1][1]; r.bT = 0.3 + R() * 0.12; r.bel = 0; r.belN = 0;
        // does he notice a blitz as it comes? (the QB's own check for it is separate)
        r.hotT = I.rushN >= 5 ? clamp(0.55 - (sm - 64) * 0.012, 0.2, 1) + gauss(R) * 0.18 : 9; }
      if (t < r.bT || phase === 'air' && ball && ball.to === r) return; r.bT = t + clamp(RX.look - (r.sm - 64) * 0.006, 0.28, 0.65);
      const scr = phase === 'scramble' || escaped || (carrier === O.QB), last = r.wp >= r.wps.length, brk1 = r.wp === r.wps.length - 1 && r.wps.length > 1, near = cover.slice().sort((a, b) => hyp(a.x - r.x, a.y - r.y) - hyp(b.x - r.x, b.y - r.y)).slice(0, 4), d0 = near[0]; if (!d0) return;
      // man or zone? what he sees: is the nearest man running with him. More looks, surer belief.
      { const dd = hyp(d0.x - r.x, d0.y - r.y), rv = hyp(d0.vx - r.vx, d0.vy - r.vy), cue = (dd < 4.5 ? 0.5 : -0.5) + (r.sp > 3 ? (rv < 3 ? 0.6 : -0.5) : 0); r.bel = (r.bel * r.belN + cue + gauss(R) * r.sgB * 0.7) / (r.belN + 1); r.belN = Math.min(4, r.belN + 1); }
      const man = clamp(0.5 + r.bel * 0.6, 0, 1);
      const quick = !last && !r.deep && !scr && t > r.hotT && t < 1.25 && !r.hot1 && r.y > 1.5; // he sees the blitz: the short way to get open now
      if (!last && !brk1 && !scr && !quick) return; if (r.route === 'screen' || r.route === 'bubble') return; // running his stem
      if (brk1 && !quick && !scr && hyp(r.wps[r.wp][0] - r.x, r.wps[r.wp][1] - r.y) < 2) return;
      const v = Math.max(2.5, r.sp), T = scr ? 1.0 : 0.75, w = r.wps[Math.min(r.wp, r.wps.length - 1)], b0 = !last ? Math.atan2(w[1] - r.y, w[0] - r.x) : r.run ? Math.atan2(r.ld[1], r.ld[0]) : r.deep ? Math.PI / 2 : null, cur = Math.atan2(r.vy, r.vx);
      const room = (x, y, T1) => { let m = 5; for (const d of near) { const px = d.x + d.vx * T1 * 0.6, py = d.y + d.vy * T1 * 0.6; m = Math.min(m, hyp(px - x, py - y)); } return m; };
      const crowd = (x, y) => { let c = 0; for (const q of rec) { if (q === r) continue; const qx = q.x + q.vx * T, qy = q.y + q.vy * T; c += Math.max(0, 4.5 - hyp(qx - x, qy - y)); } return c; };
      let bs = -1e9, best = null; const opts = [];
      for (let k = 0; k < 12; k++) opts.push([k * Math.PI / 6, 1]); opts.push([0, 0]); if (b0 != null) for (const dA of [0, -0.3, 0.3]) opts.push([b0 + dA, 1]);
      for (const [a, go] of opts) { const L = go * v * T, x = r.x + Math.cos(a) * L, y = r.y + Math.sin(a) * L; if (x < 1.5 || x > W - 1.5 || y > back - 1.5 || (y < 0.5 && !scr) || (r.deep && !scr && Math.sin(a) * go < 0.8)) continue;
        const dev = b0 != null && go ? Math.abs(Math.atan2(Math.sin(a - b0), Math.cos(a - b0))) : 0, tn = go && r.sp > 2 ? 1 - Math.cos(a - cur) : 0;
        let u = Math.min(4.5, room(x, y, T)) - crowd(x, y) * RX.crowd - tn * RX.turn;
        if (!scr) { u -= dev * RX.fid * (r.deep ? 3 : last ? 0.7 : RX.pre) * (quick ? 0.3 : 1); if (r.deep) u -= Math.max(0, 0.6 - Math.sin(a) * go) * 3;
          else { const wy = r.y0L == null ? r.wps[r.wps.length - 1][1] : r.y0L; u -= Math.max(0, wy - y) * 0.45 + Math.max(0, y - wy - 3) * 0.3; } // he doesn't give back the depth his route is meant to have
          u += go ? man * RX.mv : (1 - man) * RX.sit * (r.deep ? 0 : last || quick ? 1 : 0.3) - (last || quick ? 0 : 1.2); // against a man he wants to keep moving, in a zone to sit in the window
          if (go && d0) { const away = -(Math.cos(a) * (d0.x - r.x) + Math.sin(a) * (d0.y - r.y)) / Math.max(0.6, hyp(d0.x - r.x, d0.y - r.y)); u += away * man * RX.side; } // away from the side his man is on
          if (quick) u += go ? (y < r.y + 5 ? 0.6 : -0.6) - Math.abs(x - O.QB.x) * 0.02 : 0.5; }
        else { const Q = O.QB, dq = hyp(x - Q.x, y - Q.y); // scramble drill: deep men stretch it, short men work back into his view
          u += r.deep || r.y > 14 ? Math.sin(a) * go * 1.2 + (y > r.y - 1 ? 0.8 : 0) : -Math.max(0, dq - 8) * 0.14 + (Q.vx * Math.cos(a) * go > 0 ? 0.5 : 0) - (y < 1.5 ? 1 : 0); }
        u += gauss(R) * r.sgB * 0.6; if (u > bs) { bs = u; best = [a, go, x, y]; } }
      if (!best) return; const [a, go, x, y] = best, same = b0 != null && go && Math.abs(Math.atan2(Math.sin(a - b0), Math.cos(a - b0))) < 0.12;
      if (same && !scr) { r.sit = null; return; }
      const old = { wps: r.wps, wp: r.wp, ld: r.ld, run: r.run, deep: r.deep, sit: r.sit };
      if (quick) { r.hot1 = 1; ev.hotAdj = (ev.hotAdj || 0) + 1; r.bt = Math.min(r.bt, t + RX.hot); }
      if (!go) { r.sit = [x, y]; r.sitV = null; r.wps = r.wps.slice(0, Math.min(r.wp, r.wps.length)).concat([[x, y]]); r.wp = r.wps.length; r.run = false; r.deep = false; }
      else { r.sit = null; const L = last || scr ? Math.max(3.5, v * 0.8) : hyp(w[0] - r.x, w[1] - r.y), nx = clamp(r.x + Math.cos(a) * L, 1.5, W - 1.5), ny = clamp(r.y + Math.sin(a) * L, -1, back - 1.5);
        r.wps = r.wps.slice(0, Math.min(r.wp, r.wps.length)).concat([[nx, ny]]); r.wp = r.wps.length - 1; r.ld = [Math.cos(a), Math.sin(a)]; r.run = !r.deep && !scr; }
      ev.adj = (ev.adj || 0) + 1;
      // did the QB see the same thing? His IQ, how well he knows this man, and whether he's looking there. If not, he pictures the old route for a beat.
      const eye = eyeR === r || (r.g && ageOf(r) < 0.1), miss = Math.abs(gauss(R)) * RX.qK - (iq0 - 64) * 0.012 - (r.sm - 64) * 0.004 - (CH[r.slot] || 0) * 0.35 + (eye ? 0 : 0.2) + (quick ? 0.1 : 0);
      if (miss > 0.5) { r.qp = r.qp && r.qpT > t ? r.qp : old; r.qpT = t + clamp(RX.qsee + (miss - 0.5) * 0.5, 0.2, 0.9); } else r.qpT = 0; }
    // ---------- run plays (12/24, Nick: runs come from what happens on the field) ----------
    // the sideline: a back or receiver saving the clock leans to it (I.edge 1), one killing the clock stays off it (-1)
    function sideW(x) { const e = Math.min(x, W - x); if (!I.edge) return carrier === O.QB ? Math.max(0, 27 - e) * (O.QB.y > Math.min(5, I.togo) ? 0.42 : 0.2) : 0; /* a quarterback works toward the sideline instead of into contact, most of all once he has what he needs */ return I.edge > 0 ? Math.max(0, 14 - e) * 0.12 : -Math.max(0, 5 - e) * 0.5; }
    // how well a man blocks in the run game: linemen by their run-block grade, a back by his power, tight ends and receivers by size
    // (the data has no run-block grade for them)
    function rbOf(p) { if (p.rb != null) return p.rb; const q = p.p || {}, wt = wtOf(p); return p.slot === 'RB' ? (q.power || 60) - 4 : q.pos === 'TE' || p.slot === 'TE' ? 62 + (wt - 250) * 0.15 : q.pos === 'RB' ? (q.power || 60) : 56 + (wt - 200) * 0.15; }
    const rsOf = d => d.rs != null ? d.rs : d.id[0] === 'L' ? dr - 2 : d.id[0] === 'S' ? (dc + dr) / 2 - 5 : dc - 10;
    function unlock(d) { const e = d.vs; if (e && e.os) for (const o of e.os) o.lock = null; d.vs = null; if (d.id[0] === 'D') d.free = 1; }
    function setupRun() {
      const sd = RUN.side, g = RUN.t.includes('g'), out = RUN.t.includes('o'), hx = C + sd * (HOLEX[RUN.hole] || 3); RUN.hx = hx; RUN.out = out; RUN.g = g; RUN.phx = hx; RUN.rv = !!RUN.slot && RUN.slot !== 'RB' && !QBR;
      if (OPT && Math.abs(O.RB.x - C) > 1) { const x = C - sd * Math.abs(O.RB.x - C); O.RB.x = O.RB.hx0 = x; O.RB.hx.fill(x); } // the back lines up opposite the run, so he crosses the quarterback's face
      if ((QBR === 'power' || QBR === 'sweep') && Math.abs(O.RB.x - C) > 1) { const x = C + sd * Math.abs(O.RB.x - C); O.RB.x = O.RB.hx0 = x; O.RB.hx.fill(x); } // his lead blocker lines up on the side he's going
      if (OPT === 'power') { RUN.hx = C + sd * 10; RUN.out = true; } // the back sweeps wide, the guard pulls inside for the quarterback
      RUN.draw = /draw|delay/.test(RUN.id); RUN.cnt = /counter/.test(RUN.id); RUN.toss = /toss|sweep/.test(RUN.id) && !/jet/.test(RUN.id);
      for (const d of DEF) { d.vs = null; d.win = 0; d.shed = 0; if (OPT !== 'rpo') d.man = null; d.rush = 0; d.seeT = 0; if (d.id[0] === 'D') d.free = 1;
        const lv = d.id[0] === 'D' ? 0.12 : d.id[0] === 'L' ? RB_.readLB : d.id[0] === 'S' ? RB_.readS : RB_.readC;
        if (d.id[0] === 'D' && d.rush0 == null) d.rush0 = d.rushR; d.rdT = d.blitz ? 0.05 : Math.max(0.08, lv - ((d.iq || 64) - 64) * 0.006 + gauss(R) * 0.1 * (d.id[0] === 'D' ? 0.3 : 1) + (RUN.draw && d.id[0] !== 'D' ? 0.3 : 0)); d.purs = 0;
        if (QBR === 'draw' && d.id[0] !== 'D' && !d.blitz) d.rdT = Math.max(d.rdT, QR_.draw + 0.12 + clamp(gauss(R) * 0.1 - ((d.iq || 64) - 64) * 0.004, -0.1, 0.3)); } // it's a pass to them until he takes off
      if (box) { D.S0.x = 22; D.S0.y = 6.5; D.S0.hx.fill(22); D.S0.hy.fill(6.5); D.S0.zone = null; D.S0.boxS = 1; for (const [id, x] of [['LB0', C - 4.4], ['LB2', C + 4.4]]) { D[id].x = x; D[id].hx.fill(x); } }
      // one safety fills the alley on the run side, the other stays deep (a two-high look keeps both deeper for a beat longer)
      const Ss = [D.S0, D.S1].filter(d => !d.blitz); const fill = box ? D.S0 : Ss.slice().sort((a, b) => (Math.abs(a.x - hx) + a.y * 0.5) - (Math.abs(b.x - hx) + b.y * 0.5))[0]; for (const s of Ss) { s.deepS = s !== fill || (cov === 'c2' && !box) ? 1 : 0; if (s !== fill) s.last = 1; }
      // assignments. The four down linemen go to the men across from them (I.lu.m); the center doubles with the guard who has the
      // tougher man, then climbs to the middle linebacker. On gap runs the backside guard pulls around to lead and the center blocks back.
      const T = {}; for (const m of LU.m) T['OL' + m.o] = 'DL' + m.d; const hm = LU.m.find(m => m.c) || LU.m[1]; O.OL2.combo = 'DL' + hm.d; O.OL2.climb = 'LB1'; O.OL2.hit = 'DL' + hm.d;
      if (g && RUN.hole !== 'A') { const pg = sd > 0 ? 'OL1' : 'OL3'; O.OL2.hit = T[pg]; O.OL2.combo = null; O.OL2.climb = null; T[pg] = null; O[pg].pull = 1; O[pg].hit = null; O[pg].climb = sd > 0 ? 'LB2' : 'LB0'; }
      for (const id of ['OL0', 'OL1', 'OL3', 'OL4']) if (T[id]) O[id].hit = T[id];
      if (QBR === 'sneak') { O.OL2.climb = null; for (const id of ['OL1', 'OL2', 'OL3']) O[id].rbk0 = QR_.wedge; } // the inside three stay on the pile and drive it
      // the read man: nobody blocks him. How hard he comes down on the back is his own choice (a rusher's nature, his feel for the play, and how
      // much he respects this quarterback's legs); the tackle over him goes up to a linebacker instead
      if (OPT) { const E = D[(OPT === 'power' ? sd : -sd) > 0 ? 'DL3' : 'DL0'], ol = ['OL0', 'OL1', 'OL3', 'OL4'].find(id => T[id] === E.id), lb = E.id === 'DL3' ? 'LB2' : 'LB0'; RUN.E = E; E.rdM = 1;
        E.key = clamp(QBI.key + ((E.rush0 || 64) - (E.rs || 64)) * 0.006 - Math.max(-0.3, kIns) * 0.16 + gauss(R) * 0.3, 0, 1);
        if (ol) { O[ol].hit = lb; O[ol].climb = null; } if (O.OL2.combo === E.id) O.OL2.combo = null; if (O.OL2.hit === E.id) O.OL2.hit = 'LB1'; }
      // on an RPO every receiver the corners don't have is somebody's job: the nearest linebacker or safety. He's the man in conflict, and a run fake
      // can still pull him up (his feel for the play decides)
      if (OPT === 'rpo') { const tk = new Set(DEF.filter(d => d.man).map(d => d.man)); for (const r of rec) { if (tk.has(r) || r.slot === 'WR1' || r.slot === 'WR2') continue; const d = DEF.filter(q => (q.id[0] === 'L' || q.id[0] === 'S') && !q.blitz && !q.man && !q.apex).sort((a, b) => hyp(a.x - r.x, (a.y - r.y) * 0.5) - hyp(b.x - r.x, (b.y - r.y) * 0.5))[0]; if (d) { d.apex = 1; d.man = r; d.zone = null; d.deepS = 0; } }
        for (const d of DEF) d.biteR = gauss(R) * 0.6 - ((d.iq || 64) - 64) * 0.02 - 0.42; }
      const lbs = new Set(['LB0', 'LB1', 'LB2'].filter(id => id !== O.OL2.climb && !Object.values(O).some(o => o.climb === id || o.hit === id)));
      for (const s of SLOTS) { const o = O[s]; if (!o || s === cSlot || rec.includes(o)) continue; const inl = Math.abs(o.x - C) < 9;
        if (!inl) { const cb = [D.CB0, D.CB1, D.S0, D.S1, D.LB0, D.LB2].filter(d => !Object.values(O).some(q => q !== o && q.hit === d.id)).sort((a, b) => hyp(a.x - o.x, (a.y - o.y) * 0.6) - hyp(b.x - o.x, (b.y - o.y) * 0.6))[0]; o.hit = cb && cb.id; o.stalk = 1; }
        else if (o.y < -2) { o.lead = 1; o.hit = null; } // a lead back follows the hole and takes the first man who shows
        else { const e = o.x > C ? 'LB2' : 'LB0'; o.hit = lbs.has(e) ? e : null; lbs.delete(e); } }
      for (const id in O) { const o = O[id]; o.rbk = rbOf(o) + (o.rbk0 || 0); }
    }
    // a blocker gets his hands on a man: they lock up and move as a pair. In space a quick defender can slip him.
    function lockUp(o, d) { if (d.vs) { if (d.vs.os.length < 2) { d.vs.os.push(o); o.lock = d.vs; } return; }
      const lvl = d.id[0] === 'D' ? 0 : 1; if (lvl) { const q = RB_.slip + (o.rbk - rsOf(d)) * 0.014 + gauss(R) * 0.6 - Math.max(0, wtOf(o) - 250) * 0.002 - hyp(d.vx, d.vy) * 0.04; if (q < 0) { o.cool = t + 0.9; d.cool = t + 0.45; slow(o, 0.5); slow(d, 0.75); return; } }
      d.vs = { os: [o], p: 0, n: gauss(R) * RB_.pushN, t0: t }; o.lock = d.vs; o.lockD = d; d.free = 0; }
    function runTick() {
      const rb = O[cSlot], ref = carrier || rb, sd = RUN.side, Q = O.QB;
      // the exchange: he starts on the snap, meets the QB (or catches the pitch) and has the ball
      if (phase === 'mesh' && OPT) optMesh(rb, Q, sd);
      else if (phase === 'rpo') rpoDrop(Q, sd);
      else if (phase === 'mesh' && QBR) qbGo(Q, sd);
      else if (phase === 'mesh') {
        if (RUN.rv) { // reverse: the back takes it one way, the receiver comes back the other way and gets it from him
          const b2 = O.RB, mx = C + sd * -2.5; if (!RUN.h1) { b2.tx = Q.x + sd * -0.9; b2.ty = Q.y + 0.2; if (hyp(b2.x - b2.tx, b2.y - b2.ty) < 1 || t > 0.9) { RUN.h1 = t; TM.hand0 = +t.toFixed(2); } }
          else { b2.tx = C - sd * 9; b2.ty = -4.6; }
          rb.tx = b2.x + b2.vx * 0.3; rb.ty = b2.y - 0.7 + b2.vy * 0.3; rb.thru = 2; if (RUN.h1 && hyp(rb.x - b2.x, rb.y - b2.y) < 1.2 || t > 3.2) { carrier = rb; phase = 'yac'; TM.hand = +t.toFixed(2); RUN.hx = C + sd * 9; void mx; } }
        else { const gun = Q.y < -2, off0 = gun ? Math.sign(rb.x - C) * 0.75 || sd * 0.75 : sd * 0.55;
          if (RUN.toss) { rb.tx = rb.x + sd * 4; rb.ty = rb.y + 0.5; rb.thru = 2; if (t > 0.55) { carrier = rb; phase = 'yac'; TM.hand = +t.toFixed(2); } }
          else { const w = RUN.draw ? 0.45 : RUN.cnt ? 0.3 : 0.05; if (t < w) { rb.tx = RUN.cnt ? rb.x - sd : rb.x; rb.ty = rb.y; } else { rb.tx = Q.x + off0 + (gun ? 0 : sd * 0.3); rb.ty = Math.min(Q.y + 0.2, -2.8); rb.thru = 2; }
            if (!gun) { Q.tx = C + sd * 0.5; Q.ty = -2.6; }
            if (t > w && hyp(rb.x - rb.tx, rb.y - rb.ty) < 0.8 || t > w + 1.3) { carrier = rb; phase = 'yac'; TM.hand = +t.toFixed(2); } } } }
      else if (carrier !== Q && RN) { Q.tx = C - (OPT ? sd * 7 : sd * 2); Q.ty = OPT ? -3 : -6; Q.cap = OPT ? 6 : 4; } // carries out his fake, away from the run
      // ---------- blockers ----------
      for (const id in O) { const o = O[id]; if (o === Q || o === carrier || rec.includes(o)) continue; if (QBR === 'draw' && t < QR_.set) { o.tx = o.x; o.ty = o.y - (o.y > -2 && Math.abs(o.x - C) < 9 ? 1 : 0); o.cap = 2; if (o.stalk) { o.ty = o.y + 4; o.cap = null; } continue; } /* everyone sells the pass */ if (OPT && o === O.RB) { if (carrier !== o) { if (phase === 'mesh') continue; o.tx = RUN.fx; o.ty = OPT === 'power' ? -0.5 : 2.5; o.cap = 6; o.thru = 2; } continue; } /* the back carries out his fake */ if ((phase === 'mesh' && (o === rb || (RUN.rv && id === 'RB')))) continue;
        if (o.down > 0) { if (o.lock) { const e = o.lock, d = o.lockD; e.os = e.os.filter(x => x !== o); o.lock = null; if (!e.os.length && d) unlock(d); } continue; }
        o.cap = null; if (o.lock) { // the double breaks: once the down man is handled he climbs to the next level
          if (o.climb && o.lock.os.length > 1 && o.lock.os[0] !== o && (t > 1.15 || (D[o.climb] && hyp(D[o.climb].x - o.x, D[o.climb].y - o.y) < 2.6))) { o.lock.os = o.lock.os.filter(x => x !== o); o.lock = null; o.hit = o.climb; o.climb = null; } else continue; }
        if (o.cool > t) { o.tx = o.x + o.vx * 0.3; o.ty = o.y + Math.max(0.5, o.vy * 0.3); o.cap = 3; continue; }
        if (o.pull && !(o.x - C > sd * 0 && Math.abs(o.x - RUN.phx) < 1.6)) { o.tx = RUN.phx; o.ty = -1.9; o.thru = 2; if (t < 1.8) continue; o.pull = 0; } o.pull = 0;
        let d = o.hit ? D[o.hit] : null; const open = q => !q.rdM && !(q.down > 0) && !(q.cool > t) && (!q.vs || (q.vs.os.length < 2 && o.combo === q.id));
        if (o.lead && !d && ref.y < 1 && phase !== 'mesh' || o.lead && !d && phase === 'mesh') { o.tx = RUN.hx - sd * 0.4; o.ty = 2; o.thru = 2; }
        if (!d || !open(d) || d.y < o.y - 1.5) { let bs = 7; d = null; for (const q of DEF) { if (!open(q) || q.vs || q.y < o.y - 1) continue; const s0 = hyp(q.x - o.x, q.y - o.y) + hyp(q.x - ref.x, q.y - ref.y) * 0.35; if (s0 < bs + (o.lead ? 1 : 0)) { bs = s0; d = q; } } if (d && !o.lead && !o.stalk) o.hit = d.id; }
        if (!d) { if (!o.lead) { o.tx = o.x + (ref.x - o.x) * 0.1; o.ty = Math.max(o.y + 1.5, Math.min(ref.y + 4, o.y + 4)); } continue; }
        // he works to the spot between his man and the runner
        const rx = ref.x + ref.vx * 0.4 - d.x, ry = Math.min(ref.y + ref.vy * 0.4, d.y - 0.5) - d.y, rl = Math.max(0.5, hyp(rx, ry)), lead = clamp(hyp(d.x - o.x, d.y - o.y) / 6, 0, 0.7);
        o.tx = d.x + d.vx * lead + rx / rl * (o.stalk ? 0.9 : 0.6); o.ty = d.y + d.vy * lead + ry / rl * (o.stalk ? 0.9 : 0.6); o.thru = 1;
        if (o.stalk && hyp(d.x - o.x, d.y - o.y) > 3 && ref.y < -1) o.cap = 5; // a receiver runs at his man under control, then breaks down
        if (hyp(d.x - o.x, d.y - o.y) < 1.0 && (d.y > o.y - 0.7 || d.vy < -1)) lockUp(o, d); }
      if (OPT === 'rpo' && RN !== !!carrier) for (const id in O) if (id[0] === 'O' && id[1] === 'L' && !O[id].lock) O[id].ty = Math.min(O[id].ty, 0.7); // until it's a run for sure the line can't go downfield
      // ---------- locked pairs: leverage, strength and who is on the right side of whom ----------
      for (const d of DEF) { const e = d.vs; if (!e) continue; if (d.down > 0 || !e.os.length) { unlock(d); continue; }
        const o = e.os[0], two = e.os.length > 1, rb1 = e.os.reduce((a, q) => a + q.rbk, 0) / e.os.length, rs = rsOf(d) - (d.id[0] === 'D' ? 0 : 0), dw = clamp((wtOf(o) - wtOf(d)) * 0.004, -0.4, 0.45);
        e.n += (-e.n * 0.6 + gauss(R) * RB_.pushN * 1.1) * DT * 2; // the rep swings back and forth
        const pw = clamp(RB_.push0 + (rb1 - rs) * RB_.pushK + e.n + dw + (two ? RB_.dbl : 0), -1.4, 2.4) * Math.min(1, (t - e.t0) / 0.35 + 0.2);
        // the blocker turns him away from the hole; the defender fights across toward the ball
        const away = RUN.out && !RUN.g ? (d.x > RUN.hx + 0.5 ? 1 : -1) : (d.x >= RUN.hx ? 1 : -1), want = clamp((ref.x + ref.vx * 0.35 - d.x) * 0.7, -1, 1) * RB_.flow * (1 + (rs - rb1) * 0.012) * (t > d.rdT ? 1 : 0.3);
        const vx = away * Math.max(0, pw) * 0.6 + want, vy = pw * (o.stalk ? 0.5 : 0.85); d.drv = [vx, vy];
        const bx = ref.x - d.x, by = Math.min(ref.y, d.y) - d.y - 0.3, bl = Math.max(0.3, hyp(bx, by)); // each blocker stays between him and the ball as best his feet allow
        e.os.forEach((q, i) => { const k = i ? 0.55 : 0, wx = d.x + bx / bl * 0.78 + (i ? Math.sign(q.x - d.x || 1) * k : 0), wy = d.y + by / bl * 0.78; q.drv = [vx + clamp((wx - q.x) * 3, -1.6, 1.6), vy + clamp((wy - q.y) * 3, -1.6, 1.6)]; });
        const cb = ((o.x - d.x) * bx + (o.y - d.y) * by) / (Math.max(0.2, hyp(o.x - d.x, o.y - d.y)) * bl), near = hyp(ref.x - d.x, ref.y - d.y) < 4 && carrier ? 1 : 0.25;
        e.p += (RB_.shed0 + (rs - rb1) * RB_.shedK - (two ? 0.35 : 0) - dw * 0.4 + (1 - cb) * RB_.wrong * near + (o.stalk ? 0.15 : 0)) * DT + gauss(R) * RB_.shedN * DT;
        if (e.p > 1 || (carrier && ref.y > d.y + 2.5 && e.p > 0.15 && t - e.t0 > 0.5)) { for (const q of e.os) { q.cool = t + 0.8; } unlock(d); d.cool = t + 0.6; const v1 = 2.2; d.vx = bx / bl * v1; d.vy = by / bl * v1; if (!ev.shedBy && ref.y < 2) ev.shedBy = d.id; } }
      if (RN) runDef(ref, rb); }
    // ---------- the quarterback has the choice (12/24, Nick: he reads the edge man, then gives, keeps or throws, and can read it wrong) ----------
    // He watches the unblocked man while the back comes through. What he sees is where that man is and where he's going, with an error that
    // shrinks with IQ. Nearer the back = pull it, nearer the outside = give it. His own taste for keeping it (his real designed runs) leans the close ones.
    function optRead(sd) { const E = RUN.E, b = O.RB, lk = 0.3, ex = E.x + E.vx * lk, ey = E.y + E.vy * lk, pw = OPT === 'power', bx = pw ? C + sd * 6 : b.x + sd * 2.2, qx = pw ? C + sd * 1.3 : C - sd * 6.2;
      const real = hyp(ex - bx, ey + 1) - hyp(ex - qx, ey + 0.3); return [real, real + gauss(R) * sigQ * QBI.rdN]; }
    function optMesh(rb, Q, sd) { const ra = Math.abs(rb.hx0 - C) > 1 ? Math.sign(rb.hx0 - C) : -sd; RUN.fx = OPT === 'power' ? C + sd * 11 : RUN.hx;
      rb.tx = Q.x + ra * 0.45; rb.ty = Q.y + 0.55; rb.thru = 2;
      if (hyp(rb.x - rb.tx, rb.y - rb.ty) > 0.75 && t < 1.35) return;
      // the rest of his picture on an RPO: is the man he likes open behind the linebackers who are coming up on the run
      const [real, seen] = optRead(sd); let sP = -9, tg = null; if (OPT === 'rpo') for (const id of order.slice(0, 2)) { const r = O[id]; if (!r || !rec.includes(r)) continue; const v = perc(r) - (r.y < 2 ? QBI.bub : 0) - (id === order[0] ? 0 : 0.5); if (v > sP) { sP = v; tg = r; } }
      const sG = QBI.give + (OPT === 'power' ? 0.45 : 0) + clamp(seen, -4, 4) * 0.35, sK = -clamp(seen, -4, 4) * 0.35 + kIns * QBI.keepI - (OPT === 'rpo' ? 0.8 : 0), sT = (sP - QBI.rpoO) * 0.8;
      ev.opt = OPT; ev.rdBy = RUN.E.name || ''; RUN.tD = t; const reads = d => clamp(0.3 + (d.rdM ? 0.02 : d.id[0] === 'L' ? 0 : d.id[0] === 'C' ? -0.1 : 0.05) - ((d.iq || 64) - 64) * 0.005 + gauss(R) * 0.13, 0.08, 0.8);
      if (tg && sT > sG && sT > sK) { phase = 'rpo'; RUN.tg = tg; ev.pull = 1; for (const d of DEF) d.seeT = t + reads(d); return; }
      if (sK > sG) keepIt(Q, sd, reads); else { carrier = rb; phase = 'yac'; TM.hand = +t.toFixed(2); for (const d of DEF) d.seeT = d.rdM ? t + reads(d) * 0.6 : 0; for (const r of rec) r.hwT = t + 0.35 + R() * 0.2; }
      if ((carrier === Q) !== (real < 0) && Math.abs(real) > 1) ev.misread = 1; }
    // a called run for the quarterback (h47): nobody to hand it to. A draw is a real drop first, a power or a sweep waits a beat for the guard to pull, a sneak
    // goes on the snap. After that he's a runner like any other: his own speed, his own eyes, and whoever gets to him.
    function qbGo(Q, sd) { const w = QR_[QBR];
      if (QBR === 'draw') { Q.tx = Q.x; Q.ty = Q.y - 2; Q.cap = 3.2; } else if (QBR === 'sneak') { Q.tx = C + sd * 0.4; Q.ty = 1.5; Q.thru = 2; } else { Q.tx = Q.x + sd * (QBR === 'sweep' ? 2.5 : 0.8); Q.ty = Q.y - 0.1; Q.cap = QBR === 'sweep' ? 5 : 2.5; }
      if (t < w) return; carrier = Q; phase = 'yac'; ev.kept = 1; TM.keep = +t.toFixed(2); Q.cap = null; Q.look = 0; for (const d of DEF) d.purs = 0; }
    // he pulls it and runs: around the end on a zone read or RPO, behind the pulling guard on a power read. Every man who bought the fake is a beat late.
    function keepIt(Q, sd, reads) { cSlot = 'QB'; carrier = Q; phase = 'yac'; ev.kept = 1; TM.keep = +t.toFixed(2); Q.cap = null; Q.look = 0; for (const d of DEF) { d.purs = 0; if (reads) d.seeT = t + reads(d); }
      for (const r of rec) r.hwT = t + 0.4 + R() * 0.2;
      if (OPT === 'power') { RUN.hx = RUN.phx; RUN.out = false; } else { RUN.side = -sd; RUN.hx = C - sd * 7; RUN.out = true; RUN.g = false; } }
    // the ball is out of the back's belly: he sets his feet and throws it now, or, if the window shut, runs it himself or gets rid of it
    function rpoDrop(Q, sd) { const r = RUN.tg, dt = t - RUN.tD; Q.tx = Q.x - sd * 0.3; Q.ty = Q.y - 0.8; Q.cap = 2.5;
      let nr = 99; for (const d of DEF) if (!d.vs && !(d.down > 0)) nr = Math.min(nr, hyp(d.x - Q.x, d.y - Q.y)); if (nr < 0.9) { const d = DEF.filter(q => !q.vs).sort((a, b) => hyp(a.x - Q.x, a.y - Q.y) - hyp(b.x - Q.x, b.y - Q.y))[0]; res = { result: 'sack', y: Q.y }; ev.sackBy = d.id; return; }
      if (dt < 0.18) return; const v = perc(r);
      if (v > QBI.rpoO - 0.5 && t >= r.bt - 0.35) { RN = false; CRES = 'complete'; for (const p of rushers) if (!D[p].vs) D[p].free = 1; throwTo(r, 'rpo'); return; }
      if (dt > 0.95 || v < 0.2) { if (nr > 2 && kIns > gauss(R) * 0.5 - 0.1) { keepIt(Q, sd); return; } const [bo, bv] = bestSeen(); if (bo && bv > 0.4) { RN = false; CRES = 'complete'; throwTo(bo, 'rpo'); } else { res = throwAway(8); RN = false; } } }
    // on an RPO the men in coverage stay with their receivers until the ball is clearly handed off
    const inCov = d => OPT === 'rpo' && !d.rdM && !d.blitz && (!RN || !(carrier && t > (TM.hand || TM.keep || 0) + (d.man ? 0.55 : 0.35))) && (!RN || d.id[0] === 'C' || d.deepS || ((!!d.man || !!d.apex) && !(d.biteR > 0)));
    // every defender's own job until he's sure where the ball is going
    function runDef(ref, rb) { const sd = RUN.side, Q0 = O.QB; let see = ref;
      for (const d of DEF) { if (d.down > 0 || d.vs) continue; d.cap = null;
        if (RUN.rv) { const home = (d.x - C) * sd > 3; /* the men on the side he's coming to have him in front of them */ const flip = RUN.h1 != null && t > (TM.hand != null ? TM.hand : 99) + (home ? -0.05 : d.rdT * 0.3) + (RUN.sell || 0) || home && RUN.h1 != null && rb.x * sd > (C - sd * 4) * sd && t > RUN.h1 + d.rdT * 0.8 + (RUN.sell || 0); see = flip ? ref : O.RB; if (!flip) d.purs = 0; } else see = OPT && carrier && t < d.seeT && O.RB ? (carrier === O.RB ? Q0 : O.RB) : ref;
        if (d.purs || inCov(d)) continue; const L0 = d.id[0];
        if (d.rdM && (!carrier || t < d.seeT)) { if (t < d.rdT) { d.tx = d.x; d.ty = d.y - 0.6; continue; } // the read man: between the back and the quarterback, wherever his gut puts him
          const b = O.RB, k = d.key, o = d.x > C ? 1 : -1, inX = OPT === 'power' ? d.hx0 + o * (carrier === O.QB ? 5 : 3) : carrier === O.QB ? b.x + b.vx * 0.4 : b.x + b.vx * 0.35 + o * 0.6, stX = OPT === 'power' ? d.hx0 - o * 0.7 : d.hx0 + o * 0.7; d.tx = inX * k + stX * (1 - k); d.ty = -0.8 - k * 0.7; d.cap = 3 + k * 3.5; if (carrier === O.QB) d.tx = inX; continue; }
        if (t < d.rdT) { if (L0 === 'D') { d.tx = d.x; d.ty = d.y - 0.8; } else if (L0 === 'L') { d.tx = d.x; d.ty = d.y - (RUN.draw ? -0.6 : 0.4); } else { d.tx = d.x; d.ty = d.y + (d.deepS ? 0.8 : 0); } continue; }
        // where he'll cross the line if he keeps going (before the exchange: where his path points)
        const T = clamp((0.3 - see.y) / Math.max(see.vy, 2.5), 0, 1.1), px = clamp(see.x + see.vx * T * 0.9, 2, W - 2), wide = Math.abs(see.x - C) > 6.5 && carrier && see === ref;
        if (carrier && see === ref && (L0 === 'D' || (d.blitz && (d.y < 0.4 || ref.y > -1.5)) || (L0 === 'L' && (ref.y > -1.6 || wide || hyp(ref.x - d.x, ref.y - d.y) < 3.5)) || (L0 === 'S' && !d.deepS && (ref.y > -0.8 || wide)) || (L0 === 'C' && (ref.y > 1 || (wide && (ref.x - C) * (d.x - C) > 0))) || (d.deepS && ref.y > (d.last ? 3.5 : 1.5)))) { d.purs = 1; continue; }
        if (d.blitz) { d.tx = clamp(px, d.x - 1.8, d.x + 1.8); d.ty = -1.2; d.thru = 2; } // a run blitz shoots its gap and lands in the backfield under control
        else if (L0 === 'D') chase(d, see, 0.7);
        else if (L0 === 'L') { // scrape to the hole, a half man inside-out; the backside man sits for the cutback
          const back = (d.x - px) * sd < -4.5; d.tx = back ? px - sd * 2.6 : px - sd * 0.7; d.ty = see.y > -3 || T < 0.7 ? RB_.lbY : clamp(d.y - 0.5, RB_.lbY, 5.5); }
        else if (L0 === 'S' && !d.deepS) { d.tx = px + sd * 1.2; d.ty = Math.max(4.2, d.y - 5); }
        else if (d.deepS) { d.tx = d.x + (px - d.x) * 0.45; d.ty = Math.max(11, d.y); d.cap = 4.5; }
        else { const ps = (d.x - C) * sd > 0; d.tx = ps ? clamp(Math.max(Math.abs(px - C) + 3.5, 14) * sd + C, 3, W - 3) : d.x + (C - d.x) * 0.25; d.ty = ps ? 3.5 : Math.max(7, d.y); d.cap = ps ? null : 4; } } }
    // the runner's eyes: he presses the called hole, then every ~0.13 s looks down a fan of lanes and asks how far he'd get before a
    // free man meets him or he runs into a pile. What he sees carries an error that shrinks with his feel (burst + power), and every
    // hard cut costs him speed. No lane is handed to him.
    function runVision(c) { if (c.look && t < c.look) return; c.look = t + 0.13;
      if (QBR === 'sneak' && c.y < 1.2 && t < 1.3) { const f = [-1.05, 1.05].map(x => { let n = 9; for (const d of DEF) if (!(d.down > 0)) n = Math.min(n, hyp(d.x - C - x, (d.y - c.y - 0.6) * 0.8)); return [x, n + gauss(R) * 0.25]; }).sort((a, b) => b[1] - a[1])[0]; c.tx = C + f[0]; c.ty = c.y + 2.5; c.thru = 2; c.hd = Math.PI / 2; return; } // head down, whichever side of the center has room
      if (OPT && c === O.QB && RUN.out && t - TM.keep < 1 && Math.abs(c.x - C) < Math.abs(RUN.E.x - C) + 1.2) { c.tx = RUN.hx + RUN.side * 2; c.ty = -3.6; c.thru = 2; c.hd = RUN.side > 0 ? 0.3 : Math.PI - 0.3; return; } // he gets outside the end first, then turns it up
      const hx = RUN.hx, sd = RUN.side, v0 = Math.max(3.2, hyp(c.vx, c.vy)), q = c.p || {}, feel = c === O.QB ? (q.mob || 64) * 0.7 + 18 : ((q.burst || q.speed || 64) * 0.6 + (q.power || q.yac || 64) * 0.4), sg = clamp(RB_.see - (feel - 64) * 0.012, 0.3, 1.2);
      if (c.y < (RUN.out ? -3.4 : -2.9) && !(DEF.some(d => !d.vs && !(d.down > 0) && hyp(d.x - c.x, d.y - c.y) < 2.6))) { c.tx = RUN.out ? hx : c.x + (hx - c.x) * 0.9; c.ty = RUN.out ? -1.2 : -0.4; c.thru = 2; c.hd = Math.atan2(c.ty - c.y, c.tx - c.x); return; }
      let best = -1e9, ba = Math.PI / 2; const cur = Math.atan2(c.vy, c.vx), N = 15;
      for (let i = 0; i < N; i++) { const a = -0.12 + i / (N - 1) * (Math.PI + 0.24), ux = Math.cos(a), uy = Math.sin(a); let s = 0, stop = 7;
        for (s = 0.9; s <= 7; s += 0.9) { const x = c.x + ux * s, y = c.y + uy * s, tt = runD(c, s / v0, v0 * 0.9) > 0 ? s / Math.min(c.top, v0 + s * 0.35) : s / v0; if (x < 0.8 || x > W - 0.8) { stop = s - 0.5; break; } let hit = 0;
          for (const d of DEF) { if (d.down > 0 || Math.abs(d.x - x) > 8 || Math.abs(d.y - y) > 8) continue; if (d.vs) { if (hyp(d.x + d.vx * tt * 0.6 - x, d.y + d.vy * tt * 0.6 - y) < 0.95) hit = 1; }
            else { const reach = Math.min(d.top * 0.85, hyp(d.vx, d.vy) + 2.6 * tt) * Math.max(0, tt - 0.1); if (hyp(d.x - x, d.y - y) - reach < 0.9) hit = 1; } if (hit) break; }
          if (!hit) for (const id in O) { const o = O[id]; if (o === c || o === O.QB) continue; if (hyp(o.x + o.vx * tt * 0.7 - x, o.y + o.vy * tt * 0.7 - y) < 0.6 && s < 3.5) { hit = 1; break; } }
          if (hit) { stop = s - 0.45; break; } }
        const xc = c.y < 0 && uy > 0.15 ? c.x + ux * (-c.y / uy) : c.x, da = Math.abs(Math.atan2(Math.sin(a - cur), Math.cos(a - cur)));
        const sc = uy * stop + stop * 0.12 - (c.y < 0 ? Math.min(6, Math.abs(xc - hx)) * 0.16 : 0) - (1 - Math.cos(da)) * v0 * 0.14 + (c.hd != null && Math.abs(a - c.hd) < 0.25 ? 0.35 : 0) + sideW(c.x + ux * 4) + gauss(R) * sg; if (sc > best) { best = sc; ba = a; } }
      c.hd = ba; c.tx = c.x + Math.cos(ba) * 5; c.ty = c.y + Math.sin(ba) * 5; c.cap = null; }
    // what the runner had at the line: the daylight between the nearest defenders on either side as he crosses it
    function laneAt(c) { let l = -4, r = 4; for (const d of DEF) { if (d.down > 0 || d.y < c.y - 1.2 || d.y > c.y + 2.6) continue; const dx = d.x - c.x; if (dx <= 0 && dx > l) l = dx; if (dx > 0 && dx < r) r = dx; } return +clamp(r - l - 1, 0, 8).toFixed(1); }
    // bodies are solid: a runner who rubs a man in a block is slowed and slides off him
    function bodies(c) { for (const p of ALL) { if (p === c || p.down > 0 || !(p.lock || p.vs)) continue; const dx = c.x - p.x, dy = c.y - p.y, d = hyp(dx, dy); if (d < 0.6 && d > 1e-3) { const k = (0.6 - d) * 0.7; c.x += dx / d * k; c.y += dy / d * k; slow(c, 0.94); } } }
    // ---------- tick loop ----------
    // tracks for the field (Chat 2): every player + the ball each 0.1 s in hundredths of a yard, plus when things happened (TM)
    const frame = () => ALL.map(p => [Math.round(p.x * 100), Math.round(p.y * 100)]).concat(ball ? [[Math.round(ball.x * 100), Math.round(ball.y * 100)]] : []);
    if (trk) trk.push(frame());
    for (const p of ALL) { p.sx = p.x; p.sy = p.y; } // where each man lined up, for the run back to the line (h46)
    let snapT = 0;
    let advBase = null;
    // ---------- blockers on a called screen (12/27) ----------
    // The receivers who stay in to block go get the man most dangerous to the screen and fight him the way the run game does (lockUp: a quick one slips
    // it, a strong one sheds it). They used to stand where they lined up on every pass. A fair race: nobody is blocked until his man gets there.
    let relOL = 0; const SBL = SCT ? stay.filter(o => o.slot !== 'RB' && !blockers.some(b => b.o === o)) : []; for (const o of SBL) o.rbk = rbOf(o);
    function screenTick() { if (phase === 'ret' || phase === 'loose' || (carrier && carrier !== SCT)) return; const ref = carrier || SCT;
      if (!relOL && SCT.route === 'screen' && SLOW && t > (SCT.slot === 'RB' ? SC.out : SC.teO)) { relOL = 1; const sd = Math.sign(SCT.x - C) || 1; // the center and the guard on that side hit their men, let them go and get out in front
        for (const i of SCT.slot === 'RB' ? (sd > 0 ? [2, 3] : [2, 1]) : (sd > 0 ? [3, 4] : [1, 0])) { const o = O['OL' + i], b = blockers.find(q => q.o === o); if (o.down > 0) continue; if (b && !b.d.shed) { b.d.shed = 1; b.d.cap = 0; b.d.sold = clamp(0.55 - ((b.d.iq || dc) - 64) * 0.008 + gauss(R) * 0.15, 0.15, 1); } o.cap = null; /* he thinks he won, and keeps coming at the QB until he reads the throw */ o.out = 1; o.rbk = rbOf(o); SBL.push(o); } }
      for (const o of SBL) { if (o.down > 0) { if (o.lock && o.lockD) unlock(o.lockD); continue; } if (o.lock || (o.cool || 0) > t) continue; o.cap = null;
        let d = null, bs1 = SC.reach; for (const q of DEF) { if (q.id[0] === 'D' || q.down > 0 || (q.cool || 0) > t || q.vs || (q.blitz && !q.shed && !q.free) || (q.y < o.y - 1.5 && !o.out) || SBL.some(z => z !== o && z.hit === q.id)) continue; const s0 = (hyp(q.x - o.x, q.y - o.y) + hyp(q.x - ref.x, q.y - ref.y)) * 0.6; if (s0 < bs1) { bs1 = s0; d = q; } } o.hit = d && d.id;
        if (!d) { o.tx = ref.x; o.ty = Math.max(o.y, ref.y + 5); continue; } // nobody left: he leads the way
        const rx = ref.x + ref.vx * 0.4 - d.x, ry = Math.min(ref.y + ref.vy * 0.4, d.y - 0.5) - d.y, rl = Math.max(0.5, hyp(rx, ry)), ld = clamp(hyp(d.x - o.x, d.y - o.y) / 6, 0, 0.7);
        o.tx = d.x + d.vx * ld + rx / rl * 0.9; o.ty = d.y + d.vy * ld + ry / rl * 0.9; o.thru = 1; if (hyp(d.x - o.x, d.y - o.y) < 1.0) lockUp(o, d); }
      for (const d of DEF) { const e = d.vs; if (!e || !e.os) continue; const o = e.os[0]; if (d.down > 0 || !o) { unlock(d); continue; }
        const rs = rsOf(d), dw = clamp((wtOf(o) - wtOf(d)) * 0.004, -0.4, 0.45); e.n += (-e.n * 0.6 + gauss(R) * RB_.pushN * 1.1) * DT * 2;
        const pw = clamp(RB_.push0 + (o.rbk - rs) * RB_.pushK + e.n + dw, -1.4, 2.4) * Math.min(1, (t - e.t0) / 0.35 + 0.2), away = d.x >= ref.x ? 1 : -1, want = clamp((ref.x + ref.vx * 0.35 - d.x) * 0.7, -1, 1) * RB_.flow * (1 + (rs - o.rbk) * 0.012), vx = away * Math.max(0, pw) * 0.6 + want, vy = pw * 0.5; d.drv = [vx, vy];
        const bx = ref.x - d.x, by = Math.min(ref.y, d.y) - d.y - 0.3, bl = Math.max(0.3, hyp(bx, by)); o.drv = [vx + clamp((d.x + bx / bl * 0.78 - o.x) * 3, -1.6, 1.6), vy + clamp((d.y + by / bl * 0.78 - o.y) * 3, -1.6, 1.6)];
        const cb = ((o.x - d.x) * bx + (o.y - d.y) * by) / (Math.max(0.2, hyp(o.x - d.x, o.y - d.y)) * bl), near = hyp(ref.x - d.x, ref.y - d.y) < 4 && carrier ? 1 : 0.25;
        e.p += (RB_.shed0 + (rs - o.rbk) * RB_.shedK - dw * 0.4 + (1 - cb) * RB_.wrong * near + SC.stalk) * DT + gauss(R) * RB_.shedN * DT;
        if (e.p > 1 || (carrier && ref.y > d.y + 2.5 && e.p > 0.15 && t - e.t0 > 0.5)) { o.cool = t + 0.8; unlock(d); d.cool = t + 0.6; } } }
    // every man's step, and what it took out of him: yards run, counted by how close to flat out, plus the wrestling on the line
    function moveAll() { if (WX) { WX.now = t; O.QB.up = ev.scramble || RUN ? 0 : 1; /* in the pocket he catches himself */ } for (const p of ALL) { step(p); p.wk += (p.sp * p.sp / p.top + (p.vs && !p.shed && !(p.down > 0) ? 3 : 0)) * DT; } }
    const tickEnd = () => { if (SCT) screenTick(); moveAll(); if (trk) { for (const p of ALL) if (p.down > 0 && !p.fl) { p.fl = 1; TM.fl.push([p.id, +t.toFixed(2)]); } if (Math.round(t / DT) % 2 === 0) trk.push(frame()); } }; // every tick moves everyone and records the frame (the field plays frames at a fixed 0.1 s)
    while (!res && t < 15) {
      t += DT;
      if (phase === 'ret') { res = retStep(); if (res) break; tickEnd(); continue; }
      // rushers vs blockers
      if (RUN) runTick();
      else for (const b of blockers) { const d = b.d; if (d.shed) continue;
        d.win += ((d.rush - b.pb) * KS.rd + KS.rb + gauss(R) * KS.rn) * DT * (t > 3 ? KS.late : 1) + ((moveT != null && t - moveT > QBI.offT) || (ev.scramble && t - ev.scrT > 0.6) ? QBI.off * DT : 0); // once the QB leaves the pocket his blockers don't know where he is, so their men come off sooner
        // the pair meets at the blocker's set point and gets driven back toward the QB as the rusher wins
        const into = clamp(d.win, 0, 1), qx = O.QB.x, ay = -1.6 - into * 2.1, ax = b.o.hx[0] + (qx - b.o.hx[0]) * 0.1 + (d.x - b.o.x) * 0.3;
        b.o.tx = BOOT && t < 1.2 ? b.o.hx[0] - bs * 1.6 * Math.min(1, t) : ax; b.o.ty = BOOT ? ay : Math.max(O.QB.y + 1, ay); b.o.cap = 4;
        d.tx = b.o.x + (d.x - b.o.x) * 0.5; d.ty = b.o.y + 0.75; d.cap = 4;
        if (d.win > 1 + (b.o === freeOL[0] ? 0 : 0)) { d.shed = 1; d.cap = 0; b.o.cap = 0; { const qx1 = O.QB.x - d.x, qy1 = O.QB.y - d.y, ql = Math.max(0.3, hyp(qx1, qy1)), v1 = clamp(2.6 + (d.rush - b.pb) * 0.03, 1.8, 3.6); d.vx = qx1 / ql * v1; d.vy = qy1 / ql * v1; d.pl = 0; } /* he wins by driving through or past his man, so he comes off the block already moving (12/23) */ if (!pz) pz = { by: d.name || '', id: d.id, vs: b.o.name || '', spot: b.o.id, t: +t.toFixed(2) }; } }
      if (!RN) for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free)) continue; if (d.bootT && t < d.bootT) { d.tx = C - bs * 3; d.ty = Math.max(-SC.crash, d.y - 1.5); continue; } /* he chases the back flat down the line (12/27: he used to run to the very spot where the QB was still faking) */ if (carrier && carrier !== O.QB && !(d.sold && t < (TM.thr || 0) + d.sold)) chase(d, carrier); else chase(d, O.QB, 0.4); }
      // receivers: route, then vision (sit in the hole, slide away from the nearest man, scramble drill)
      if (OPT === 'rpo' && RN && carrier) for (let i = rec.length - 1; i >= 0; i--) if (t > rec[i].hwT) { const r = rec[i]; rec.splice(i, 1); r.stalk = 1; r.cap = null; r.hit = null; } // they see it's a run and block
      for (const r of rec) { if (r === carrier || (ball && r === ball.to)) continue;
        if (ball && ball.wild && phase === 'air') { const away = r.vx * (O.QB.x - r.x) + r.vy * (O.QB.y - r.y) < 0, rt = clamp(0.32 - ((r.p.route || 64) - 64) * 0.004, 0.18, 0.45) + (away ? 0.35 : 0);
          if (ball.t > rt && hyp(r.x - ball.tx, r.y - ball.ty) / Math.max(r.top, 1) < ball.ft - ball.t + 0.6) { r.tx = ball.tx; r.ty = ball.ty; r.cap = null; r.thru = 2; continue; } }
        if (phase === 'drop' && t < 0.12) continue; if (SLOW && r.slot === 'TE' && t < SC.te) { r.tx = r.x; r.ty = -1.4; r.cap = 2; continue; } if (SLOW && r.slot === 'TE' && r.cap === 2) r.cap = null; // he shows block first, then slips out
        r.now = t; if (!RX.off) brain(r);
        if (r.sit && r.wp >= r.wps.length) { r.tx = r.sit[0]; r.ty = r.sit[1]; if (r.sitV) r.cap = r.sitV; }
        else if (r.wp < r.wps.length) { const w = r.wps[r.wp]; r.tx = w[0]; r.ty = w[1]; { const nx = r.wps[r.wp + 1]; if (nx) { const a1 = Math.atan2(w[1] - r.y, w[0] - r.x), a2 = Math.atan2(nx[1] - w[1], nx[0] - w[0]); r.vc = cutV(r, Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)))); } } if (r.run && r.wp === r.wps.length - 1) runOn(r, w[0], w[1]); if (hyp(w[0] - r.x, w[1] - r.y) < 0.9) { const nx = r.wps[r.wp + 1]; if (nx) { const l = Math.max(0.1, hyp(nx[0] - w[0], nx[1] - w[1])); sellBreak(r, (nx[0] - w[0]) / l, (nx[1] - w[1]) / l); } r.wp++; if (r.wp === r.wps.length) r.doneT = t; } }
        else if (r.deep) { r.tx = clamp(r.x + r.o * 0.3, 2, W - 2); r.ty = Math.min(back - 1.5, r.y + 6); }
        else if (r.run) runOn(r, r.x, r.y);
        else { r.tx = r.wps[r.wps.length - 1][0]; r.ty = r.wps[r.wps.length - 1][1]; } }
      // coverage
      const clm = new Set(); if (!RUN || OPT === 'rpo') for (const d of cover) { if (RUN && !inCov(d)) continue; d.ped = 0; if (!FT.dOff && phase !== 'air') d.cap = null; if (ball && phase === 'air' && ball.rel != null && t - ball.rel > readT_(d)) { airJob(d); continue; } /* until he's read the throw he keeps covering (12/23: he used to coast to a stop for that beat) */
        // a QB scramble: men in man coverage have their backs to him and zone players need a beat to see it, so they stay with
        // their coverage until they do (real scrambles gain ~7.5 yd because the coverage turns late)
        if (carrier && !(carrier === O.QB && t - (ev.scrT || t) < (d.man ? 0.9 : (d.react || 0.25) + 0.3))) { chase(d, carrier); continue; }
        if (pa && t < 0.55 + (70 - (d.iq || 64)) * 0.008 && d.id[0] !== 'C') { d.tx = d.x; d.ty = d.y - 0.6; continue; }
        if (d.spy) { d.tx = O.QB.x; d.ty = Math.max(O.QB.y + 4, 3); if (phase === 'scramble') chase(d, O.QB); continue; }
        if (phase === 'scramble' && d.zone && !d.zone[3] && hyp(O.QB.x - d.x, O.QB.y - d.y) < 8) { chase(d, O.QB); continue; }
        if (d.fk && fooled(d)) continue;
        if (d.man) { const n = Math.round(d.react / DT), [lx, ly, sx, sy, sk] = seen(d.man, n, d.react + PHYS.look, hipsOf(d)), deep = d.id[0] !== 'L' || !!FT.align, cush = d.id[0] !== 'L' ? 0.9 : 0.4; /* an off linebacker keeps his cushion and pedals like anyone else */
          // lateral breaks fool him for his reaction time; vertically a DB stays on top of a man running past him (speed vs speed decides it)
          const vy = d.man.y > 8 && d.man.vy > 4 && deep ? Math.max(ly, d.man.y - 1.2 + (d.cov - (d.man.p.route || 64)) * 0.02) : ly;
          d.fv = [sx, sy]; // step for step with him
          // leverage (12/23): inside shoulder by default (take away the quick inside throw); with a free safety in the deep middle a corner plays the
          // outside shoulder and funnels his man in to the help
          const inn = d.man.x < C ? 1 : -1, lev = d.lev || 1; d.tx = lx + inn * 0.5 * lev; d.ty = vy + (d.man.y > 12 || d.bracket ? cush + 0.6 : cush);
          // (12/25) patient feet: until he's seen his man really going somewhere he holds his depth. He used to walk up on a receiver who hadn't got going yet, up to 3 yd, and get run by
          if (!d.go && hyp(sx, sy) > 3) d.go = 1; if (FT.align && !d.go && d.y > d.man.y) { d.ty = Math.max(d.ty, d.y); d.tx = d.x + clamp(d.tx - d.x, -1, 1); }
          // off man: while his man is still coming at him vertically, a DB keeps his cushion and pedals (~3 yd/s), never steps
          // up into him (12/13 Chat 2: DBs walked up to the receiver and got run past from a standstill)
          if (deep && d.man.vy > 3 && sk > 0.7 && d.y > d.man.y) { // (12/25) until he sees him put the brakes on d.ty = Math.max(d.ty, d.y + PHYS.pedal);
            // (12/25) he turns and runs while he still has cushion left: enough for the ground he'll lose opening his hips and getting up to speed (he used to pedal until
            // his man was even with him, so on go routes the corner was a median 3.4 yd behind at the throw)
            d.ped = FT.dOff || d.y - ly > Math.max(0, d.fv[1] - d.vy) * ((d.flipT || 0.2) + FT.turnT) + 0.5 ? 1 : 0; } continue; }
        if (d.zone) { const [zx, zy, zr, deepZ] = d.zone; let thr = null, tb = 1e9;
          // underneath men read the QB's eyes: with two men in his zone he takes the one the QB is looking at (once he's had his reaction time on that look)
          if (eyeR !== d.eyeN) { d.eyeN = eyeR; d.eyeT = t + (d.react || 0.25) + 0.1; } if (t >= (d.eyeT || 0)) d.eyeS = d.eyeN; const eye = !deepZ && phase === 'read' ? d.eyeS : null;
          // (12/15 Chat 9) a deep defender owns his slice of the field's width at any depth, not a circle around his landmark: a man who runs past
          // ~28-30 yd used to leave the circle and get dropped. He carries the deepest man in his slice as far as his read and legs allow.
          for (const r of rec) { const dz = hyp(r.x - zx, r.y - zy), inZ = deepZ ? Math.abs(r.x - zx) < zr && r.y > zy - 9 : Math.abs(r.x - zx) < zr && r.y > -3 && r.y < zy + zr, k = deepZ ? -r.y : dz - (r === eye ? 3 : 0) + (clm.has(r) ? 5 : 0); if (inZ && k < tb) { tb = k; thr = r; } } d.cv = thr; if (thr && !deepZ) clm.add(thr);
          // (12/25) an underneath man settles his feet when the quarterback does, so he can break either way on the throw; he only keeps running if somebody is running through his zone
          if (!deepZ && FT.settle && t > T0 + 0.1 && (phase === 'read' || phase === 'air')) { const sv = thr ? hyp(...vLag(thr, Math.round(d.react / DT))) : 0, near = thr ? hyp(thr.x - d.x, thr.y - d.y) : 0; d.cap = FT.settle + Math.max(0, near - 3) * 1.5 + clamp((sv - 3) / 2.5, 0, 1) * 5; } /* (12/23) an underneath man owns his slice of the width from the line up (flats and drags used to run under the circle around his landmark with nobody on them), and two zones don't take the same man while another runs free */
          if (thr) { const nz = Math.round(d.react / DT), [lx, ly, sx, sy] = seen(thr, nz, d.react + PHYS.look, deepZ ? 0 : hipsOf(d)), mV = [sx, sy], up = thr.vy, /* the deep men never sit on a short stop: they stay over the top */ wz = deepZ ? 0.75 : 0.92; /* he matches the man in his zone and passes him off at its edge */ d.fv = deepZ ? [mV[0] * 0.75, d.ped ? 0 : Math.max(0, mV[1])] : [Math.abs(lx - zx) < zr ? mV[0] : 0, Math.abs(ly - zy) < zr ? mV[1] : 0];
            // (12/25) an underneath man doesn't run back stride for stride with somebody still in front of him: he gets to his depth under control, and once he sees the man settling he squats on him
            const sit = FT.hips && !deepZ && t > 0.8 ? clamp((3.2 - hyp(sx, sy)) / 2, 0, 1) * hipsOf(d) : 0; if (FT.hips && !deepZ && ly < zy + 1) d.fv[1] *= clamp((ly - (zy - 3)) / 4, 0, 1) * (1 - sit); d.tx = clamp(lx * wz + zx * (1 - wz), zx - zr, zx + zr); if (deepZ && up > 3 && d.y > thr.y) d.ped = 1; d.ty = deepZ ? Math.max(thr.y + 2.5, zy - 4, up > 3 && d.y > thr.y ? d.y + PHYS.pedal : -99) : clamp((ly < zy - 3 ? ly * 0.65 + zy * 0.35 : ly * 0.92 + zy * 0.08 - 0.4) * (1 - sit) + (ly + 0.8) * sit, 1, zy + zr); if (FT.lev && !deepZ) d.tx += (thr.x < O.QB.x ? 1 : -1) * FT.lev * clamp(Math.abs(thr.x - O.QB.x) / 6, 0, 1) /* top down: over a short man he keeps a couple of yards of depth and drives on the throw */; }
          else { d.tx = zx + (O.QB.x - C) * 0.15; d.ty = zy; } } }
      // once the quarterback is out of the pocket his linemen don't stand and watch: they turn and work back toward him
      if (!RUN && (moveT != null || ev.scramble) && phase !== 'air' && phase !== 'loose' && (!carrier || carrier === O.QB)) for (let i = 0; i < 5; i++) { const o = O['OL' + i]; if (o.down > 0 || o.out || blockers.some(b => b.o === o && !b.d.shed)) continue; o.tx = o.x + clamp((O.QB.x - o.x) * 0.5, -4, 4); o.ty = Math.min(o.y + 1.5, Math.max(O.QB.y + 2, 0)); o.cap = 4.5; }
      // QB
      const Q = O.QB; if (phase === 'drop' && BOOT) { Q.tx = C - bs * SC.fakeX; Q.ty = -SC.fakeD; Q.cap = SC.fakeV; if (O.RB && O.RB.route === 'block' && !O.RB.kept) { O.RB.tx = C - bs * 3; O.RB.ty = -1.5; }
        if (t >= QBI.boot) { phase = 'boot'; ev.boot = 1; Q.cap = null; onRun = true; moveT = t; Q.tx = clamp(C + bs * 15, 5, W - 5); Q.ty = -6.8; } }
      else if (phase === 'drop') { Q.tx = Q.x; Q.ty = Math.min(form.QB[1], -(pa ? 7 : 5.6)); if (SLOW) Q.ty = -SC.back; if (t >= T0) phase = 'read'; }
      let press = 99, pd = null; if (!RUN) for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free) || (d.bootT && t < d.bootT)) continue; const dd = hyp(d.x - Q.x, d.y - Q.y); if (dd < press) { press = dd; pd = d; } }
      if (pd && press < 2.6 && pressT == null) { pressT = t; ev.pressured = true; }
      if (!RUN || phase === 'rpo') turnEyes(); else if (OPT === 'rpo' && phase === 'mesh') turnEyes();
      let pk = 99, pkd = null; if (!RUN) for (const id of rushers) { const d = D[id]; if (!(d.shed || d.free) || d.down > 0 || (d.bootT && t < d.bootT) || !knows(d)) continue; const dd = hyp(d.x - Q.x, d.y - Q.y); if (dd < pk) { pk = dd; pkd = d; } } // the rush as he knows it: men he sees coming or feels
      if (pkd && pk < PHYS.feel && feelT == null) { feelT = t; feelD = pkd; }
      if (!RUN && feelT == null && phase === 'read') for (const b of blockers) if (!b.d.shed && b.d.vs && b.d.win > feelW && !(b.d.down > 0) && knows(b.d)) { feelT = t; feelD = b.d; } // (12/24) he feels his blocker losing before the man is through, a smart QB sooner
      // he sees a man come free well before he's on him (Chat 3: he used to notice only inside 2.2 yd, a quarter second before the hit)
      if ((phase === 'read' || phase === 'scramble' || phase === 'boot' || phase === 'drop') && pd && press < 0.9 && !pd.missed) {
        // he's got him: the rusher's tackle (his tackling, closing speed, size, and coming from where the QB isn't looking)
        // against the QB's elusiveness and strength. A spy nearby takes away the escape route.
        const blind = Math.abs(wrapA(angTo(pd) - gaze)) > 1.2;
        const close = Math.min(9, hyp(pd.vx - Q.vx, pd.vy - Q.vy)), spyN = I.spy && DEF.some(d => d.spy && hyp(d.x - Q.x, d.y - Q.y) < 4);
        const tq = ((pd.tack || 64) - 64) * 0.03 + close * 0.06 + (blind ? 0.9 : 0) + ((pd.wt || 260) - (qb.wt || 222)) * 0.004 + (spyN ? 0.6 : 0);
        const eq = PHYS.esc0 + ((qb.mob || 64) - 64) * 0.03 + ((qb.wt || 222) - 222) * 0.008 + (F['QB:escape'] && !spyN ? 0.6 * F['QB:escape'] : 0) + (blind ? 0 : PHYS.seeHim) + gauss(R) * PHYS.escN; // a man he sees coming he can sidestep
        if (!escaped && eq > tq) { escaped = t; ev.escape = true; pd.down = 0.9; pd.missed = 1; if (F['QB:escape'] && !spyN) use('QB', 'escape'); phase = 'scramble'; moveT = t; const sd = Q.x > pd.x ? 1 : -1; Q.tx = clamp(Q.x + sd * 9, 2, W - 2); Q.ty = Math.min(-2, Q.y + 1); }
        else { res = { result: 'sack', y: Q.y }; ev.sackBy = pd.id; ev.blind = blind || undefined;
          // strip: hit force (his weight x closing speed, more from the blind side) against the QB's grip on the ball
          if (((pd.wt || 260) / 280) * close * (blind ? 1.25 : 1) * 0.25 - PHYS.strip0 + wxS * WXK.fum - ((qb.iq || 64) - 64) * 0.015 + gauss(R) * PHYS.fumN > 0) { res = null; fumbleOut(Q, pd, 'sack'); }
          else break; }
      }
      if (phase === 'read') { const dec = t >= decT; if (dec) decT = t + QV.tick;
        // feels it: once he knows about the pressure for long enough to act (IQ), he steps up, slides away from it or breaks the pocket on the open side
        if (feelT != null && (pkd || (feelD && feelD.win > 0.5)) && !Q.felt && t - feelT > clamp(0.22 - (iq - 64) * 0.005, 0.06, 0.45)) { Q.felt = 1; const fd = pkd || feelD; ev.felt = 1;
          // Breaking out is worth more the more it's his game (instinct, legs), the more room there is outside, and the less he can see from in here
          const away = fd.x > Q.x ? -1 : 1, up = QBI.up + (Math.abs(fd.x - Q.x) > 1.5 && fd.y < Q.y + 2.5 ? 0.7 : 0) + Math.max(0, -ins) * 0.45 + gauss(R) * sigQ * 0.5, oL = breakOut(-1, away), oR = breakOut(1, away);
          if (Math.max(oL, oR) > up) goOut(oR > oL ? 1 : -1);
          else { Q.tx = clamp(Q.x + away * 1.5, C - 5, C + 5); Q.ty = Math.min(Q.y + 1.2, -2.5); } }
        // his man is behind a lineman: he slides to a lane. Losing them again and again, a man with legs gets outside, where nobody is in the way
        else if (dec && eyeR && t - eyeT > 0.12 && ageOf(eyeR) > 0.12 && onHim(eyeR) < 0.4 && !(pk < 3)) { ev.hid = (ev.hid || 0) + 1; const k = lane(eyeR); if (k != null && Math.abs(Q.tx - Q.x) < 0.25) { Q.tx = Q.x + k; ev.laneS = (ev.laneS || 0) + 1; } if (ev.hid >= 5 && !Q.out && ins > -0.3) { Q.out = 1; const oL = breakOut(-1, 0), oR = breakOut(1, 0); if (Math.max(oL, oR) > 1.5 + gauss(R) * 0.3) { ev.seeOut = 1; goOut(oR > oL ? 1 : -1); } } }
      }
      if (phase === 'read' && decT > t) { let done = false;
        if (Math.abs(decT - t - QV.tick) < 1e-6) { const [bo, bv] = bestThrow(), vA = pk < 3.2 || t > 3.8 || SCR && t > brk(SCR) + 0.35 ? evAway() : -99, vW = evWait(Math.max(bv, -5), pk); let vR = -99;
          if (!I.spy && (t > thinkT || (feelT != null && t > feelT + 0.12)) && nLook >= (ins > 0.7 || feelT != null ? 1 : 2)) { lookRun(); vR = evRun(); }
          if (bo && bv >= vW && bv >= vR && bv >= vA) { if (onHim(bo) < 0.6) { if (bo.slot === 'RB' && bo.bAy < 4 && nLook >= 2) ev.checkdown = true; if (ageOf(bo) > 0.2) ev.blindT = +ageOf(bo).toFixed(2); ev.pv = +perc(bo).toFixed(2), throwTo(bo, ev.checkdown ? 'check' : t > 4.2 ? 'late' : bv < 0 ? 'force' : 'read'); done = true; } else { ev.spotted = true; eyeR = bo; eyeT = t; } }
          else if (vR >= vW && vR >= vA && vR > -50) { takeOff(feelT != null ? 'left' : 'covScr'); done = true; }
          else if (vA > vW) { res = throwAway(pk < 3.2 ? 1 : 3); break; } }
        if (!done && phase === 'read') { if (nLook >= 5) held = true;
          // his eyes move on once he's had his look (quicker the smarter he is), or at once to a man who flashes open at the edge of his view
          const dw = rdT * (eyeR && ageOf(eyeR) > 0.12 ? 0.7 : 1); if (!eyeR || (t - eyeT > dw && t >= brk(eyeR) - 0.1) || (t - eyeT > dw && SEQ.some(r => r !== eyeR && brk(r) < brk(eyeR) - 0.2 && ageOf(r) > 0.5))) nextLook();
          if (pkd && t - feelT > 0.5 && Math.abs(Q.tx - Q.x) < 0.4) { const sd = Q.x > pkd.x ? 1 : -1; Q.tx = clamp(Q.x + sd * 2, 3, W - 3); Q.ty = Math.min(Q.y + 0.8, -3); ev.slid = 1; } } }
      // on the move (he broke the pocket, slipped a man, or it's a bootleg): eyes downfield on his side of the field, the same choices, and at the line he has to pick one
      if (phase === 'boot' && t - moveT > 1.9) phase = 'scramble'; // the play is over as drawn: receivers start working back to him
      if (phase === 'scramble' || phase === 'boot') { onRun = true; if (moveT == null) moveT = t; const mv = t - moveT, side = Q.vx > 0.5 ? 1 : Q.vx < -0.5 ? -1 : 0, late = mv > (ev.boot ? 2.7 : 2.1), line = Q.y > -1.1, edgeN = Q.x < 3 || Q.x > W - 3;
        if (t - eyeT > rdT * 0.8 || !eyeR || (side && !always(eyeR) && (eyeR.g.x - Q.x) * side < -4)) nextLook(side);
        if (t >= decT && !(mv < QBI.set && pk > 1.8 && !line)) { decT = t + QV.tick; lookRun(); // his feet first: out of the fake, or away from the man
          if (phase === 'boot' && pkd && pk < 4 && pk > SC.near) { const cs = ((pkd.vx - Q.vx) * (Q.x - pkd.x) + (pkd.vy - Q.vy) * (Q.y - pkd.y)) / pk; if (cs < SC.gain || wayOut(bs) >= SC.way) pk = 4; } // the man chasing him still has to stop and turn, or is beaten to the edge: he keeps rolling
          const [bo, bv0] = bestThrow(side, phase === 'boot' ? -1 : Q.y + 1), bv = line ? -99 : bv0, vR = I.spy || (ev.boot && Math.abs(Q.x - C) < 4) || pk < 1.2 ? -99 : evRun() + 1.5, vA = (line && inBox()) || !(pk < 2.6 || mv > 1.2 || line || edgeN) ? -99 : evAway(), end = late || line || edgeN || t > 7, vK = end ? -99 : evWait(Math.max(bv, -5), pk, side) - Math.max(0, mv - 1) * 2.5;
          if (bo && bv >= vK && bv >= vR && bv >= vA) { if (escaped || ev.roll) ev.improv = true; if (onHim(bo) < 0.7) ev.pv = +perc(bo).toFixed(2), throwTo(bo, ev.boot ? 'boot' : 'run'); else { eyeR = bo; eyeT = t; } }
          else if (vR > vK && vR >= vA && (runE > 0.5 || vR >= evAway())) takeOff(null);
          else if (vR > vK && pk < 90 && !(line && inBox())) { res = throwAway(ev.boot ? 7 : 4); break; }
          else if (vA > vK) { res = throwAway(ev.boot ? 7 : t > 7 ? 5 : 4); break; }
          else if (end) takeOff(null); }
        if (phase === 'scramble' && Math.abs(Q.tx - Q.x) < 1.5) { Q.tx = clamp(Q.x + (Q.vx >= 0 ? 1 : -1) * 5, 1.5, W - 1.5); Q.ty = Math.min(-1.6, Q.y + 1); } }
      if (phase === 'air') { if (ball.rel == null) ball.rel = t; ball.t += DT; const k = ball.sP == null ? Math.min(1, ball.t / ball.ft) : ball.t / ball.ft; ball.x = ball.sx + (ball.tx - ball.sx) * k; ball.y = ball.sy + (ball.ty - ball.sy) * k;
        const r = ball.to; if (ball.t > clamp(0.32 - ((r.p.route || 64) - 64) * 0.004, 0.18, 0.45) * (r.wps && r.wp >= r.wps.length && !r.run && !r.deep ? 0.4 : 1)) /* a man who has sat down is already facing the QB */ { if (FT.rOff) { r.tx = ball.tx; r.ty = ball.ty; r.cap = null; r.thru = 2; } else goGet(r); } // he tracks it once he's read the flight, and goes to get it
        if (!FT.dOff) { if (ball.nrT == null || t >= ball.nrT) { ball.nrT = t + 0.2; let q0 = 1e9; const tl = Math.max(0, flyT() - ball.t); for (const d of cover) { if (d.down > 0 || (RUN && !inCov(d))) continue; const q = gapTo(d, ball.px == null ? ball.tx : ball.px, ball.py == null ? ball.ty : ball.py, tl, 1) + hyp(d.x - r.x, d.y - r.y) * 0.1; if (q < q0) { q0 = q; ball.nr = d; } } }
          const c = laneCut(); if (c) { TM.arr = +t.toFixed(2); if (c.result === 'int') { const pk = D[c.by]; landJump(pk, ball.dB); const r1 = startReturn(pk, 'int', {}); if (r1) { res = r1; break; } } tickEnd(); continue; } }
        if (ball.t >= flyT() - 1e-6) { TM.arr = +t.toFixed(2); if (globalThis.PTL) PTL.last = null; const c = resolveCatch(); if (globalThis.PTL && PTL.last) PTL.last.res = c.result === 'incomplete' ? c.how || 'inc' : c.result; if (c.result === 'loose') ev.place = 'high'; else { ev.place = c.result === 'complete' ? ((ball.rB && ball.sP != null ? hyp(r.x - ball.rB.x, r.y - ball.rB.y) : hyp(r.x - ball.tx, r.y - ball.ty)) < 0.6 ? 'stride' : (ball.rB && ball.sP != null ? ball.rB.y : ball.ty) > r.y ? 'long' : 'behind') : c.how === 'overthrow' ? 'long' : c.how === 'underthrow' ? 'low' : 'high';
          if (c.result === 'int') { const pk = D[c.by]; if (ball.dB && ball.dB.m < 0.1) pk.down = 0.5; else landJump(pk, ball.dB); const r1 = startReturn(pk, 'int', {}); if (r1) { res = r1; break; } tickEnd(); continue; }
          else if (c.result !== 'complete') { res = c; break; }
          ev.catchT = c.catchT || (ev.contested ? 'contested' : ev.place === 'long' && ball.tt === 'lob' ? 'overshoulder' : 'hands');
          if (F[r.slot + ':yac']) { r.top = vCap(r.top + 0.35 * F[r.slot + ':yac']); r.tau *= 0.9; use(r.slot, 'yac'); }
          const cp = ball.rB || { x: ball.tx, y: ball.ty }; carrier = r; r.x = cp.x * 0.5 + r.x * 0.5; r.y = cp.y * 0.5 + r.y * 0.5; ev.catchY = r.y; phase = 'yac'; for (const d of cover) d.cap = null;
          if (r.y >= goal) { res = { result: 'complete', y: r.y }; break; }
          if (ev.place === 'behind') slow(r, 0.35); else if (ev.place !== 'stride') slow(r, 0.7);
          // he comes down with what his jump allowed (landJump); on a contested catch the defender is on him
          ev.landH = +landJump(r, ball.rB).toFixed(2); if (ev.contested) { r.ctd = ev.cov; r.ctT = t; } } } }
      if (phase === 'yac' && carrier) { const c = carrier;
        if (RN && c.y < 9) runVision(c);
        else if (c === O.QB && ev.scramble && c.y < -1) { lookRun(); c.tx = clamp(runX + (runX - c.x) * 0.3, 0.5, W - 0.5); c.ty = 1.5; c.thru = 2; } // he runs to the room he saw, and adjusts as it moves
        else if (!c.look || t > c.look) { c.look = t + 0.15; let best = -1e9, bx = c.x, by = c.y + 4; // pick the lane with the most time before anyone gets there
          for (let a = 0; a < 9; a++) { const ang = (c.x < 7 || c.x > W - 7 ? 0.1 + a / 8 * 2.94 : 0.35 + a / 8 * 2.44); let lx = c.x + Math.cos(ang) * 5, ly = c.y + Math.sin(ang) * 5, out = 0; if (lx < 0.5 || lx > W - 0.5) { const k = ((lx < 0.5 ? 0 : W) - c.x) / (lx - c.x); out = 1; ly = c.y + (ly - c.y) * k; lx = lx < 0.5 ? -1 : W + 1; } /* (12/24) the sideline is a way out: with nothing left inside he takes what he can get and steps out instead of taking the hit */
            let m = 9; for (const d of DEF) { if (d.down > 0) continue; if (d.vs && !d.shed) { if (c === O.QB) { const u = clamp(((d.x - c.x) * (lx - c.x) + (d.y - c.y) * (ly - c.y)) / 25, 0, 1); if (hyp(c.x + (lx - c.x) * u - d.x, c.y + (ly - c.y) * u - d.y) < 1.3) m = Math.min(m, 0.2); } continue; } /* a quarterback doesn't run into the pile */ m = Math.min(m, hyp(d.x - lx, d.y - ly) / d.top); }
            const sc = Math.min(m, 1.6) * 2 + (ly - c.y) * 0.45 + (c.y < 0 && ly > c.y ? 0.4 : 0) + (out ? (I.edge > 0 ? 0.6 : I.edge < 0 ? -3 : c === O.QB ? 0.9 : 0) : sideW(lx)); if (sc > best) { best = sc; bx = lx; by = ly; } }
          c.tx = bx; c.ty = by; c.cap = null; }
        const okD = d => !(d.sold && t < (TM.thr || 0) + d.sold) && !((d.vs && !d.shed) || d.down > 0) && !(!(d.shed || d.free) && rushers.includes(d.id)) && !(c === O.QB && ev.scramble && !rushers.includes(d.id) && t - (ev.scrT || 0) < (d.man ? 0.9 : (d.react || 0.25) + 0.3));
        pursue(DEF.filter(d => okD(d) && (!RN || d.purs)), c, 1);
        for (const d of DEF) { const eng = (RN || ev.scramble) && d.vs && !d.shed && !(d.down > 0) && !d.tried; if (!okD(d) && !eng || (OPT && RN && t < d.seeT)) continue; /* a man who bought the fake is going for the other one */ if (QBR === 'sneak' && d.id[0] === 'D' && !d.shed && c.y < 3 && t < QR_.pile && (d.vs ? (d.drv ? d.drv[1] : 0) > QR_.hold : t < QR_.get)) { if (hyp(d.x - c.x, d.y - c.y) < 0.9) slow(c, 0.9); continue; } /* in the pile: a lineman who is being hit off the snap or going backwards can't wrap him up, one holding his ground can */ // a man still on his block can get an arm on a runner who comes right by him
          if (hyp(d.x - c.x, d.y - c.y) < (eng ? RB_.arm : KS.tk)) { // contact: the tackle comes out of the angle, the speeds and the two men
            const cs = hyp(c.vx, c.vy), rv = hyp(d.vx - c.vx, d.vy - c.vy), qbC = c === O.QB;
            // (12/15 Chat 10) where he is, not which way he's running: +1 in front of the carrier's run, 0 beside him, -1 behind him.
            // Comparing running directions graded a man on a true pursuit angle (running the same way, coming from the side) as a
            // grab from behind: 24% of tries, missing 36%. close = how fast the gap is shrinking (a grab at a man pulling away is the
            // hard one). The carrier only makes a man miss if he sees him coming and has momentum, the same as on returns.
            const ux = c.x - d.x, uy = c.y - d.y, ud = Math.max(hyp(ux, uy), 1e-3), head = cs > 0.5 ? -(ux * c.vx + uy * c.vy) / (ud * cs) : 0, close = ((d.vx - c.vx) * ux + (d.vy - c.vy) * uy) / ud, sees = seesOf(c, d), mo = momOf(c);
            const tack = (d.tack || 64) - (d.tf || 0) * 5 + (c.down > 0 ? 60 : 0) /* he slipped: a hand on him ends it */ - ((c.p.wt || 205) - (d.wt || 210)) * 0.06 + (I.rty && !qbC ? -6 : 0), agil = qbC ? (qb.mob || 64) : (c.p.yac || c.p.burst || 64), inIt = c.ctd === d.id && t - c.ctT < 0.8 ? 0.7 : 0; // he was in on the catch: already wrapped up
            // one test per tackle: his tackling, the angle (head on is surest, from behind he's grabbing at a man running away), the
            // speed difference and the sizes, against the carrier's elusiveness. If the carrier sees him coming (not from behind)
            // his best move for the spot is what he beats him with (moves fire their abilities). League anchor: ~13% missed (NGS 2024)
            let k = null, ab = 0, el = agil; if (!qbC && sees && I.mv) { const short = I.togo <= 2, sc = k0 => I.mv.rate(c.p, k0) + I.mv.ab(c.p, k0) * 6 + (short && (k0 === 'truck' || k0 === 'stiff') ? 8 : 0) + (Math.abs(head) < 0.45 && k0 === 'stiff' ? 5 : 0) + (head > 0.6 && (k0 === 'juke' || k0 === 'spin') ? 4 : 0);
              k = I.mv.set(c.p).sort((a, b) => sc(b) - sc(a))[0]; ab = I.mv.ab(c.p, k); el = Math.max(agil, I.mv.rate(c.p, k) + ab * 6); }
            const tv = PHYS.tk0 + (tack - 64) * (RN ? RB_.tack : 0.035) + head * 0.45 - Math.max(0, 2 - close) * 0.12 + Math.min(0.12, Math.max(0, close - 2) * 0.02) - (el - 64) * (RN ? RB_.el : 0.03) * mo * sees + inIt - (eng ? RB_.armP : 0) - (RN ? RB_.tk : 0), first = !d.tried, miss = first && tv + gauss(R) * PHYS.tkN < 0;
            if (globalThis.TKT && first && !qbC) TKT.push({ id: d.id, role: d.spy ? 'spy' : rushers.includes(d.id) ? 'rush' : d.man ? 'man' : d.zone ? (d.zone[3] ? 'deep' : 'zone') : '?', head: +head.toFixed(2), close: +close.toFixed(1), sees, mv: k, v: +tv.toFixed(2), miss, n: tackleTries.length }); // tools/tackle_trace.js
            if (miss) { d.tried = 1;
              if (eng) { slow(c, 0.7); continue; } if (RN) slow(c, k === 'juke' || k === 'spin' ? 0.8 : 0.65);
              if (k && tackleTries.length < 2) { tackleTries.push({ k, ok: true }); TM.mv.push([c.id, k, +t.toFixed(2), d.id, 1]); if (ab) I.mv.fire(c.p, k); d.down = 1.1; d.vx = -d.vx; } else d.down = 0.7; continue; }
            if (k && !d.tried && tackleTries.length < 2 && el > agil + 4) { tackleTries.push({ k, ok: false }); TM.mv.push([c.id, k, +t.toFixed(2), d.id, 0]); } // tried a move and got wrapped up
            // he falls the way his weight and momentum carry him: a back running downhill at full speed pushes on, one hit standing still doesn't
            const fall = qbC && QBR === 'sneak' && c.y < 2.5 ? (qb.ht || 75) * QR_.reach + ((qb.wt || 220) - 220) * 0.008 + Math.max(0, c.vy) * 0.12 + (['OL1', 'OL2', 'OL3'].reduce((a, k) => a + O[k].rbk / 3, 0) - QR_.wedge - (rsOf(D.DL1) + rsOf(D.DL2)) / 2) * QR_.pileK - (d.id[0] === 'D' ? 0 : Math.max(0, head) * 0.4) + gauss(R) * 0.5 /* he dives with the ball out in front of him; how far depends on which side is winning the pile, and a free man who meets him head on stops him short */ : qbC ? 0.3 : clamp(0.6 + ((c.p.wt || 205) - (d.wt || 210)) * 0.012 + (RN ? Math.max(0, c.vy) * 0.17 * RB_.fall * 2 - 0.5 * RB_.fall + ((c.p.power || 64) - 64) * 0.012 : 0) + gauss(R) * 0.4, 0, RN ? 3 : 2);
            if (RN) ev.gangN = DEF.filter(q => hyp(q.x - c.x, q.y - c.y) < 1.9 && !(q.down > 0)).length;
            res = { result: phase === 'yac' && qbC && ev.scramble ? 'scramble' : CRES, y: c.y + fall, tackler: d.id };
            { const xo = c.x + (c.vx + d.vx * 0.5) * 0.5; if (xo < 0.2 || xo > W - 0.2) res.oob = 1; } // tackled at the sideline: the two of them go over it
            // fumble: hit force (his weight x the closing speed, more from behind) vs the carrier's ball security
            const sec = qbC ? (qb.iq || 64) : c.slot === 'RB' ? ((c.p.power || 64) + (c.p.hands || 64)) / 2 : (c.p.hands || 64);
            if (((d.wt || 210) / 230) * rv * 0.12 * (head < -0.5 ? 1.35 : 1) - PHYS.fum0 + wxS * WXK.fum + (RN ? RB_.fum + Math.max(0, ev.gangN - 1) * RB_.fumN /* a second and third man in there can rip at it */ : 0) - (sec - 64) * 0.03 - (I.sure && I.sure[c.slot] ? 0.8 : 0) + gauss(R) * PHYS.fumN > 0) { const base = res.result; res = null; fumbleOut(c, d, base); }
            break; } }
        if (res) break;
        if (phase === 'yac' && (c.x < 0.2 || c.x > W - 0.2)) { res = { result: c === O.QB && ev.scramble ? 'scramble' : CRES, y: c.y, oob: 1 }; break; }
        if (phase === 'yac' && c.y >= goal) { res = { result: c === O.QB && ev.scramble ? 'scramble' : CRES, y: goal, td: 1 }; break; } }
      if (phase === 'loose') { const g = looseStep(); if (g) { res = looseEnd(null); break; }
        const b = LB, out = b.x < 0 || b.x > W || b.y > goal + 10 || b.y < -I.yl - 10; if (out) { res = looseEnd(null); break; }
        looseChase(); const p = looseGrab();
        if (p || t - b.t0 > 6) { const w = p || ALL.slice().sort((a, c) => hyp(a.x - b.x, a.y - b.y) - hyp(c.x - b.x, c.y - b.y))[0]; const r0 = looseEnd(w);
          if (r0 && r0.ret) {} else if (r0) { res = r0; break; } else { carrier = w; w.cap = null; ball = null; ev.catchY = w.y; phase = 'yac'; } } }
      if (SCT) screenTick(); moveAll();
      if (ev.scramble && carrier === O.QB) bodies(carrier);
      if (RN && carrier === O[cSlot]) { bodies(carrier); if (ev.lane == null && carrier.y >= 0) { ev.lane = laneAt(carrier); ev.crossX = +(carrier.x - C).toFixed(1); ev.tLos = +t.toFixed(2); } }
      if (trk) { for (const p of ALL) if (p.down > 0 && !p.fl) { p.fl = 1; TM.fl.push([p.id, +t.toFixed(2)]); } if (Math.round(t / DT) % 2 === 0) trk.push(frame()); }
      snapT = t;
    }
    if (!res && phase === 'ret') res = retEnd(rc.y, 'clock');
    if (RN && res && res.result === 'complete') res = Object.assign({}, res, { result: 'run' });
    if (advBase && res && (res.result === 'complete' || res.result === 'scramble')) { ev.fumAdv = 1; res = Object.assign({}, res, { result: advBase === 'sack' ? (res.y < 0 ? 'sack' : 'scramble') : advBase, fr: 1 }); } // a fumble his team ran with
    // the dive at the end of a sneak: he and the men around him keep going for a moment, so the picture ends where the ball does
    if (QBR === 'sneak' && res && res.result === 'run' && res.tackler && carrier && res.y > carrier.y + 0.2) { const y0 = carrier.y, x0 = carrier.x, dy = res.y - y0 - 0.25, L = ALL.filter(p => p !== carrier && hyp(p.x - x0, p.y - y0) < 2.2 && p.y > y0 - 1.6).map(p => [p, p.y, p.y > y0 ? 0.85 : 0.5]);
      for (let i = 1; i <= 4; i++) { t += DT * 2; const u = 1 - (1 - i / 4) * (1 - i / 4); carrier.y = y0 + dy * u; for (const [p, py, k] of L) p.y = py + dy * k * u; if (trk && i < 4) trk.push(frame()); } }
    if (!res) res = carrier ? { result: RN ? 'run' : carrier === O.QB ? 'scramble' : 'complete', y: carrier.y } : { result: 'incomplete', how: 'throwaway', aw: 'to-' + phase };
    // ---------- what happened ----------
    ev.looks = looks; ev.readOrder = [...new Set(looks.map(l => l[0]).concat(ev.target ? [ev.target] : []))]; ev.reads = looks.length;
    ev.pocket = +(pz ? pz.t : Math.max(t, 3.2)).toFixed(2); ev.pz = pz || null; ev.cov = ev.cov; ev.shellCov = cov; ev.held = held || undefined;
    ev.moves = tackleTries.filter(m => m.ok).map(m => m.k); ev.broken = ev.moves.length; if (!ev.broken) delete ev.moves; const f = tackleTries.find(m => !m.ok); if (f) ev.mvFail = f.k;
    const out = Object.assign(ev, res);
    if (res.result === 'scramble' && res.y < 0) { out.result = 'sack'; ev.sackBy = res.tackler; } // tackled behind the line on a pass play = a sack
    if (out.result === 'sack') out.yards = Math.round(Math.min(-1, res.y));
    else if (res.result === 'complete' || res.result === 'scramble' || res.result === 'run') out.yards = Math.round(clamp(res.y, -15, goal));
    else if (res.result === 'grounding') out.yards = Math.round(res.y);
    else out.yards = 0;
    if (res.fr) { out.yards = Math.round(clamp(res.y, -I.yl - 1, goal)); delete out.fr; }
    if (res.result === 'complete') out.yac = Math.max(0, out.yards - Math.max(0, Math.round(ev.catchY || 0)));
    if (out.result === 'int' && D[out.by] && D[out.by].unT != null) out.unsAge = +D[out.by].unT.toFixed(2); // how long since he had seen the man who picked it
    out.t = +t.toFixed(2); out.used = used; out.work = {}; for (const p of ALL) out.work[p.id] = +p.wk.toFixed(1); out.endP = {}; for (const p of ALL) out.endP[p.id] = [+p.x.toFixed(1), +p.y.toFixed(1), +p.top.toFixed(2), p.down > 0 || p === carrier && (res.tackler || res.by) ? 1 : 0, +p.sx.toFixed(1), +p.sy.toFixed(1)]; if (WX && WX.log.length) out.slips = WX.log; WX = null; TIR = null;
    if (trk) { trk.push(frame()); out.trk = Object.assign(TM, { dt: DT * 2, ids: ALL.map(p => p.id), f: trk, end: +t.toFixed(2), car: carrier ? carrier.id : null, by: res.tackler || res.by || ev.sackBy || null }); }
    return out;
  }
  root.GridironSim = { pass, FT, DT, KS, RUNK: RB_, RXK: RX, QBK: QBI, VS, QV, DG, WXK, defCall };
  if (typeof module !== 'undefined') module.exports = { pass, FT, DT, KS, RUNK: RB_, RXK: RX, QBK: QBI, VS, QV, DG, WXK, defCall };
})(typeof window !== 'undefined' ? window : globalThis);
