/* Gridiron Run: 2D human rig (graphics pass part 1, 12/09).
   A 3D joint skeleton in inches, posed by joint angles, scaled by real height and weight,
   projected through the broadcast camera and drawn as shaded, layered body parts.
   Drop-in for fig(): rig(ctx, px, py, s, o) takes the same kit fields (jer, pant, hel, trim, sock, lk, num, face)
   plus o.pose (a name from RIG.POSES or a param object), o.ph (cycle phase), o.yaw (0 = facing the camera,
   PI = facing away; defaults from o.face), o.cam (camera pitch, radians), o.ht / o.wt (inches / lb), o.ball. */
(function (G) {
'use strict';
const U = 37 / 74;                       // drawing units per inch: a 6'2" player reads about as big as today's fig()
const LIGHT = [-.55, -.83];              // light from the upper left
const LINE = 'rgba(10,12,18,.6)';
const SHC = new Map();
function shade(h, a) { const k = h + a; let v = SHC.get(k); if (v === undefined) { v = shade0(h, a); if (SHC.size > 4000) SHC.clear(); SHC.set(k, v); } return v; }
function shade0(h, a) { const n = parseInt(h.slice(1, 7), 16); const c = v => Math.max(0, Math.min(255, v)); return '#' + ((1 << 24) + (c((n >> 16) + a) << 16) + (c((n >> 8 & 255) + a) << 8) + c((n & 255) + a)).toString(16).slice(1); }
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => mul(a, 1 / (len(a) || 1));
const lin = (...t) => t.reduce((s, [v, k]) => add(s, mul(v, k)), [0, 0, 0]);
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
function rot(v, k, t) { k = norm(k); const c = Math.cos(t), s = Math.sin(t), kv = cross(k, v), kd = dot(k, v) * (1 - c); return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd]; }
// frames {R (body right), U (up), F (forward)}
const pitchF = (f, t) => { const c = Math.cos(t), s = Math.sin(t); return { R: f.R, U: add(mul(f.U, c), mul(f.F, s)), F: sub(mul(f.F, c), mul(f.U, s)) }; };
const rollF = (f, t) => { const c = Math.cos(t), s = Math.sin(t); return { F: f.F, U: add(mul(f.U, c), mul(f.R, s)), R: sub(mul(f.R, c), mul(f.U, s)) }; };
const yawF = (f, t) => { const c = Math.cos(t), s = Math.sin(t); return { U: f.U, F: add(mul(f.F, c), mul(f.R, s)), R: sub(mul(f.R, c), mul(f.F, s)) }; };

// ---------- body build from real height + weight ----------
function bodyOf(ht, wt) {
  const H = ht || 74, bmi = (wt || 215) * 703 / (H * H), g = Math.max(.85, Math.min(1.5, bmi / 26.5)), belly = Math.max(0, Math.min(1.4, (bmi - 30.5) / 6));
  const sw = .112 * H * (.88 + .12 * g);
  // real chest depth (front to back, inches) by weight: ~9.6 for a 195-lb WR, ~12.4 for a 315-lb OL; pads add ~1.4 in front and back
  const chestD = (9.5 + 3 * Math.max(0, Math.min(1, ((wt || 215) - 190) / 130))) / 2, padD = chestD + 1.4;
  return { H, g, belly, bmi, chestD, padD, hipY: .53 * H, thigh: .245 * H, shin: .243 * H, ankleH: .042 * H, foot: .105 * H, torso: .29 * H, neck: .03 * H,
    hw: .058 * H * (.86 + .14 * g), sw, padW: sw + 4.6 * (.9 + .1 * g), ua: .186 * H, fa: .15 * H,
    rT: [4.2 * g, 2.75 * (.8 + .2 * g)], rS: [2.95 * (.8 + .2 * g), 1.8], rUA: [2.6 * g, 2.0 * (.75 + .25 * g)], rFA: [2.45 * (.8 + .2 * g), 1.6 * (.85 + .15 * g)],
    rN: 2.7 * (.8 + .2 * g), hand: 1.7 };
}

// ---------- poses: joint angles (radians). legs L/R {hf hip flex, ha abduction, kf knee flex, fp foot pitch};
// arms aL/aR {sf shoulder flex, sa abduction, ef elbow flex, et elbow twist}; lean, roll, tw (shoulder twist), hy (head yaw),
// air (inches off the ground), fall / fallS (whole-body tip forward / sideways about the feet), ball ('R', 'L', 'tuck', 'both')
function runPose(ph, o) {
  const leg = f => ({ hf: .32 + .62 * Math.sin(f), kf: .35 + 1.25 * Math.max(0, Math.cos(f - .35)), fp: .25 * Math.max(0, -Math.sin(f)) });
  const arm = f => ({ sf: .25 + .95 * Math.sin(f), sa: .22, ef: 1.2 + .3 * Math.cos(f) });
  const p = { lean: .3, L: leg(ph), R: leg(ph + Math.PI), aL: arm(ph + Math.PI), aR: arm(ph), air: 1.2 * Math.abs(Math.sin(ph)), hy: 0 };
  if (o && o.carry) { p.aR = { sf: .3, sa: .1, ef: 1.9, to: 'In' }; p.ball = 'tuck'; }
  return p;
}
const POSES = {
  set: () => ({ lean: .2, L: { hf: .28, kf: .5, ha: .1 }, R: { hf: .28, kf: .5, ha: .1 }, aL: { sf: .45, sa: .2, ef: .95 }, aR: { sf: .45, sa: .2, ef: .95 } }),
  stance3: () => ({ lean: 1.4, L: { hf: 1.4, kf: 1.8, ha: .07 }, R: { hf: 1.2, kf: 1.6, ha: .07 }, aR: { sf: 1.5, sa: .04, ef: 0 }, aL: { sf: .85, sa: .05, ef: 1.1, to: 'In' }, hy: 0, hp: -1.3 }),
  // blockers shuffle their feet (the phase moves with their slide) instead of skating
  block: (ph) => ({ lean: .55, L: { hf: .85 + .14 * Math.sin(ph || 0), kf: 1.25 + .15 * Math.max(0, Math.sin(ph || 0)), ha: .28 }, R: { hf: .7 - .14 * Math.sin(ph || 0), kf: 1.1 + .15 * Math.max(0, -Math.sin(ph || 0)), ha: .28 }, aL: { sf: 1.25, sa: .3, ef: .75, et: -.4 }, aR: { sf: 1.25, sa: .3, ef: .75, et: -.4 } }),
  run: (ph) => runPose(ph || 0),
  carry: (ph) => runPose(ph || 0, { carry: 1 }),
  throw: () => ({ lean: .08, tw: .75, hy: -.7, L: { hf: .62, kf: .3, ha: .05 }, R: { hf: -.38, kf: .45, ha: .08, fp: .3 },
    aR: { sf: -.15, sa: 1.4, ef: 1.75, to: 'U', et: .35 }, aL: { sf: 1.35, sa: .35, ef: .45 }, ball: 'R' }),
  catch: () => ({ lean: -.08, air: 5, L: { hf: .12, kf: .25, fp: .7 }, R: { hf: .9, kf: 1.5, fp: .4 }, aL: { sf: 2.45, sa: .3, ef: .45, to: 'B' }, aR: { sf: 2.45, sa: .3, ef: .45, to: 'B' }, hy: 0, hp: -.15, ball: 'both' }),
  cut: () => ({ lean: .38, roll: -.38, L: { hf: .22, kf: .85, ha: .62 }, R: { hf: .6, kf: 1.25, ha: -.12 }, aL: { sf: .35, sa: .95, ef: .55 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hy: .25 }),
  tackled: () => ({ lean: .3, fall: 1.2, fallS: .2, L: { hf: .4, kf: 1.35 }, R: { hf: -.25, kf: .55 }, aL: { sf: 1.95, sa: .35, ef: .35 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hp: -1.0 }),
  spike: () => ({ lean: -.05, L: { hf: .1, kf: .2 }, R: { hf: .1, kf: .2 }, aR: { sf: .1, sa: 2.75, ef: .2 }, aL: { sf: .3, sa: .45, ef: .6 }, hp: -.3, ball: 'R' })
};

// ---------- motion layer (graphics pass part 2) ----------
// Turns per-frame game state into a pose that moves like a body: every pose change blends, strides follow ground
// speed, lean / roll / turns ease in, and falls are driven by gravity (tip speeds up, lands, bounces, settles).
const SETL = () => ({ L: { hf: .28, kf: .5, ha: .1 }, R: { hf: .28, kf: .5, ha: .1 } });
Object.assign(POSES, {
  hold: (ph) => Object.assign(runPose(ph || 0), ARMS.hold),
  wrap: () => ({ lean: .55, L: { hf: .95, kf: 1.15, ha: .15 }, R: { hf: .1, kf: .55, ha: .15, fp: .3 }, aL: { sf: 1.45, sa: .5, ef: 1.0, to: 'In' }, aR: { sf: 1.45, sa: .5, ef: 1.0, to: 'In' }, hp: -.45 }),
  hurdle: () => ({ lean: .42, L: { hf: 1.7, kf: 2.15, ha: .08 }, R: { hf: -.35, kf: .35, ha: .05, fp: .45 }, aL: { sf: 1.35, sa: .6, ef: .45 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hp: -.35 }),
  // motion realism part 2: spin = low and tight, ball locked to the chest, off arm swung out for balance
  spin: () => ({ lean: .32, hy: .15, L: { hf: .55, kf: 1.25, ha: .25 }, R: { hf: .2, kf: .9, ha: .3, fp: .3 }, aL: { sf: .55, sa: 1.35, ef: .35 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hp: -.45 }),
  // truck = shoulder dropped, head down, off forearm up into the tackler, driving legs
  truck: () => ({ lean: .72, roll: .2, L: { hf: 1.0, kf: 1.35, ha: .12 }, R: { hf: -.2, kf: .7, ha: .1, fp: .5 }, aL: { sf: 1.15, sa: .55, ef: 1.75, to: 'In' }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hp: -.15 }),
  // Update 1: victory formation, left knee down, right foot planted, ball held in both hands
  kneel: () => ({ lean: .12, L: { hf: -.05, kf: 1.6, fp: .6 }, R: { hf: 1.5, kf: 1.55 }, aL: { sf: .75, sa: .15, ef: 1.75, to: 'In' }, aR: { sf: .75, sa: .15, ef: 1.75, to: 'In' }, ball: 'both', hp: -.9 }),
  down: () => ({ lean: .15, L: { hf: .35, kf: .5 }, R: { hf: .05, kf: .35 }, aL: { sf: 1.65, sa: .4, ef: .35 }, aR: { sf: 1.65, sa: .4, ef: .35 }, hp: -.7 }),
  downC: () => ({ lean: .3, L: { hf: .4, kf: 1.35 }, R: { hf: -.25, kf: .55 }, aL: { sf: 1.95, sa: .35, ef: .35 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck', hp: -1.0 }),
  point: () => Object.assign(SETL(), { lean: -.1, aR: { sf: 2.95, sa: .25, ef: .1 }, aL: { sf: .4, sa: .25, ef: .9 }, hp: -.55 }),
  flex: () => Object.assign(SETL(), { lean: -.05, aL: { sf: .15, sa: 1.5, ef: 1.95, to: 'U' }, aR: { sf: .15, sa: 1.5, ef: 1.95, to: 'U' }, hp: -.2 }),
  salute: () => Object.assign(SETL(), { lean: -.05, aR: { sf: .9, sa: 1.1, ef: 2.4, to: 'U' }, aL: { sf: .2, sa: .2, ef: .3 }, hp: -.15 }),
  bow: () => Object.assign(SETL(), { lean: -.1, tw: -.5, hy: -.9, aL: { sf: .25, sa: 1.5, ef: .05 }, aR: { sf: .25, sa: 1.45, ef: 2.6, to: 'In' }, hp: -.1 }),
  robot: () => Object.assign(SETL(), { aR: { sf: 1.57, sa: .1, ef: 1.57, to: 'U' }, aL: { sf: .1, sa: .15, ef: 1.57, to: 'F' } }),
  robot2: () => Object.assign(SETL(), { aL: { sf: 1.57, sa: .1, ef: 1.57, to: 'U' }, aR: { sf: .1, sa: .15, ef: 1.57, to: 'F' } }),
  wide: () => Object.assign(SETL(), { lean: -.2, aL: { sf: .1, sa: 1.5, ef: .1 }, aR: { sf: .1, sa: 1.5, ef: .1 }, hp: -.3 }),
  // catch system (12/10) full-body catches: high, high-point (leap at the top), contested (one arm fighting), low scoop,
  // layout dive (stretched flat, lands after), sideline toe-tap (up on the toes, feet together, reaching back in bounds)
  c_high: () => ({ lean: -.12, air: 3, L: { hf: .15, kf: .35, fp: .55 }, R: { hf: .45, kf: .95, fp: .45 }, aL: { sf: 2.6, sa: .25, ef: .35, to: 'B' }, aR: { sf: 2.6, sa: .25, ef: .35, to: 'B' }, ball: 'both', hp: -.6 }),
  c_highpoint: () => ({ lean: -.1, air: 6, L: { hf: .6, kf: 1.35, fp: .6 }, R: { hf: .2, kf: .55, fp: .65 }, aL: { sf: 2.85, sa: .18, ef: .18, to: 'B' }, aR: { sf: 2.85, sa: .18, ef: .18, to: 'B' }, ball: 'both', hp: -.75 }),
  c_contested: () => ({ lean: .05, air: 4, roll: .12, L: { hf: .5, kf: 1.2, fp: .55 }, R: { hf: .15, kf: .5, fp: .6 }, aL: { sf: 2.9, sa: .15, ef: .15, to: 'B' }, aR: { sf: 2.45, sa: .55, ef: .5, to: 'B' }, ball: 'L', hp: -.7 }),
  c_low: () => ({ lean: .85, L: { hf: 1.15, kf: 1.55, ha: .2 }, R: { hf: .5, kf: 1.2, ha: .2, fp: .3 }, aL: { sf: .4, sa: .22, ef: .2, to: 'U' }, aR: { sf: .4, sa: .22, ef: .2, to: 'U' }, ball: 'both', hp: .45 }),
  c_dive: () => ({ lean: 1.3, air: 9, L: { hf: -.3, kf: .35, fp: .8 }, R: { hf: -.1, kf: .7, fp: .7 }, aL: { sf: 2.95, sa: .15, ef: .08, to: 'U' }, aR: { sf: 2.95, sa: .15, ef: .08, to: 'U' }, ball: 'both', hp: -1.1 }),
  c_toetap: () => ({ lean: .1, roll: -.25, tw: .3, L: { hf: .05, kf: .1, fp: .9 }, R: { hf: -.35, kf: .55, fp: .95 }, aL: { sf: 1.45, sa: .1, ef: .3, to: 'B' }, aR: { sf: 1.45, sa: -.2, ef: .3, to: 'B' }, ball: 'both', hp: -.1, hy: -.4 }),
  spikedn: () => ({ lean: .35, L: { hf: .2, kf: .4 }, R: { hf: .6, kf: .9 }, aR: { sf: .6, sa: .2, ef: .3 }, aL: { sf: .3, sa: .3, ef: .6 } }),
  // card art (12/10, card 20261210-side-gridiron-card-poses): picture-day poses, like real football-card photos
  qbCock: () => ({ lean: .02, tw: .9, hy: -.85, L: { hf: .85, kf: .95, ha: .05 }, R: { hf: -.25, kf: .5, ha: .1, fp: .35 },
    aR: { sf: -.35, sa: 1.5, ef: 2.0, to: 'U', et: .3 }, aL: { sf: 1.5, sa: .25, ef: .2 }, ball: 'R' }),
  // dropback: ball high at the back shoulder in both hands, back foot planted, eyes downfield
  qbScan: () => ({ lean: .06, tw: .45, hy: -.75, L: { hf: .5, kf: .7, ha: .1 }, R: { hf: -.3, kf: .55, ha: .12, fp: .3 },
    aL: { sf: 1.3, sa: -.15, ef: 1.85, to: 'In' }, aR: { sf: .75, sa: .55, ef: 2.05, to: 'U' }, ball: 'both', hp: -.2 }),
  qbRoll: () => Object.assign(runPose(1.1), { lean: .14, tw: .6, hy: -.95, aR: { sf: -.3, sa: 1.45, ef: 1.95, to: 'U', et: .3 }, aL: { sf: 1.3, sa: .35, ef: .45 }, ball: 'R' }),
  olDrive: () => ({ lean: .78, L: { hf: 1.05, kf: 1.25, ha: .24 }, R: { hf: .2, kf: .45, ha: .2, fp: .5 },
    aL: { sf: 1.5, sa: .22, ef: .3, et: -.3 }, aR: { sf: 1.5, sa: .22, ef: .3, et: -.3 } }),
  olPass: () => ({ lean: .32, L: { hf: .8, kf: 1.2, ha: .36 }, R: { hf: .55, kf: 1.0, ha: .42 },
    aL: { sf: 1.0, sa: .25, ef: 1.3, et: -.5 }, aR: { sf: 1.0, sa: .25, ef: 1.3, et: -.5 }, hp: -.2 }),
  defSwim: () => ({ lean: .55, tw: .3, L: { hf: 1.05, kf: 1.15, ha: .15 }, R: { hf: -.12, kf: .4, fp: .5 },
    aR: { sf: 2.75, sa: .5, ef: .5 }, aL: { sf: 1.2, sa: .3, ef: .6 } }),
  defBreak: () => Object.assign(runPose(2.1), { lean: .45, aL: { sf: 1.45, sa: .2, ef: .3 }, aR: { sf: 1.55, sa: .2, ef: .25 }, hp: -.25 }),
  // wrap-up: low lunge off the back foot, head up, both arms shooting forward to wrap
  defTackle: () => ({ lean: 1.05, L: { hf: 1.3, kf: 1.45, ha: .16 }, R: { hf: -.05, kf: .3, fp: .6 },
    aL: { sf: 1.75, sa: .32, ef: 1.05, to: 'In' }, aR: { sf: 1.6, sa: .38, ef: 1.2, to: 'In' }, hp: -.55 })

});
const ARMS = {
  hold: { aL: { sf: .75, sa: .15, ef: 1.75, to: 'In' }, aR: { sf: .75, sa: .15, ef: 1.75, to: 'In' }, ball: 'both' },
  block: { aL: { sf: 1.25, sa: .3, ef: .75, et: -.4 }, aR: { sf: 1.25, sa: .3, ef: .75, et: -.4 } },
  stiff: { aL: { sf: 1.62, sa: .28, ef: 0 }, aR: { sf: .3, sa: .1, ef: 1.9, to: 'In' }, ball: 'tuck' },
  // catch system (12/10): hands = thumbs-together diamond out front at chest height; basket = cradled into the belly;
  // over the shoulder = arms out front, palms up, head turned back to find the ball; one-handed = ball arm fully stretched;
  // behind = shoulders twisted back to reach a throw that trails him
  cHands: { aL: { sf: 1.4, sa: -.2, ef: .55, to: 'B' }, aR: { sf: 1.4, sa: -.2, ef: .55, to: 'B' }, ball: 'both', hp: -.2 },
  cBasket: { aL: { sf: .6, sa: .12, ef: 1.5, to: 'U' }, aR: { sf: .6, sa: .12, ef: 1.5, to: 'U' }, ball: 'both', hp: .15 },
  cOver: { aL: { sf: 1.75, sa: .14, ef: .22, to: 'U' }, aR: { sf: 1.75, sa: .14, ef: .22, to: 'U' }, ball: 'both', hp: -.7, hy: .95 },
  cOne: { aR: { sf: 2.75, sa: .75, ef: .08, to: 'B' }, aL: { sf: .6, sa: .6, ef: .8 }, ball: 'R', hp: -.5, hy: .35 },
  cBehind: { tw: .7, aL: { sf: 1.25, sa: -.55, ef: .35, to: 'B' }, aR: { sf: .65, sa: .95, ef: .35, to: 'B' }, ball: 'R', hy: .8 }
};
// strides: amp 0 = standing, 1 = full sprint; back = backpedal (cycle runs backward, shorter knee lift)
function runPoseA(ph, o) {
  const a = Math.max(0, Math.min(1, o.amp == null ? 1 : o.amp)), bk = +o.back || 0, b = 1 - .45 * bk; // back: 0-1, eased, so the legs never snap when he turns out of a backpedal
  const leg = f => ({ hf: .28 + a * b * (.04 + .62 * Math.sin(f)), kf: .5 * (1 - a) + a * (.35 + 1.25 * b * Math.max(0, Math.cos(f - .35))), ha: .1 * (1 - a), fp: a * .25 * Math.max(0, -Math.sin(f)) });
  const arm = f => ({ sf: .45 * (1 - a) + a * (.25 + .95 * b * Math.sin(f)), sa: .2 + .02 * a, ef: .95 * (1 - a) + a * (1.2 + .3 * Math.cos(f)) });
  const p = { lean: .2 + a * (.1 - .22 * bk), L: leg(ph), R: leg(ph + Math.PI), aL: arm(ph + Math.PI), aR: arm(ph), air: a * b * 1.2 * Math.abs(Math.sin(ph)), hy: 0 };
  if (o.carry) { p.aR = { sf: .3, sa: .1, ef: 1.9, to: 'In' }; p.ball = 'tuck'; }
  return p;
}
const NUMK = ['lean', 'roll', 'tw', 'hy', 'air', 'fall', 'fallS', 'yaw'], LIMBS = ['L', 'R', 'aL', 'aR'], LK = ['hf', 'ha', 'kf', 'fp', 'sf', 'sa', 'ef', 'et'];
function lerpP(a, b, w) {
  const o = {};
  for (const k of NUMK) o[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * w;
  if (a.hp != null || b.hp != null) { const ha = a.hp != null ? a.hp : -(a.lean || 0) * .8, hb = b.hp != null ? b.hp : -(b.lean || 0) * .8; o.hp = ha + (hb - ha) * w; }
  for (const l of LIMBS) { const x = a[l] || {}, y = b[l] || {}, r = {}; for (const k of LK) r[k] = (x[k] || 0) + ((y[k] || 0) - (x[k] || 0)) * w; const t = w < .5 ? x.to : y.to; if (t) r.to = t; o[l] = r; }
  const bl = w < .5 ? a.ball : b.ball; if (bl) o.ball = bl;
  return o;
}
// legs-only mirror (the ball arm stays the ball arm)
function mirrorLegs(p) { const o = Object.assign({}, p, { L: p.R, R: p.L, roll: -(p.roll || 0), hy: -(p.hy || 0) }); return o; }
// full mirror for a left-handed QB (12/13 Chat 4, Nick: each QB throws with his real hand): arms and legs swap sides,
// twist / roll / head turn flip, and the ball moves to the other hand
function mirrorFull(p) { const o = Object.assign({}, p, { L: p.R, R: p.L, aL: p.aR, aR: p.aL, roll: -(p.roll || 0), hy: -(p.hy || 0), tw: -(p.tw || 0) }); if (p.ball === 'R') o.ball = 'L'; else if (p.ball === 'L') o.ball = 'R'; return o; }
// throw: load -> release (arm high and forward) -> follow-through across the body
const TK1 = { lean: .25, tw: -.15, hy: 0, L: { hf: .55, kf: .45, ha: .05 }, R: { hf: -.15, kf: .55, ha: .08, fp: .45 }, aR: { sf: 2.35, sa: .45, ef: .35, to: 'F' }, aL: { sf: .6, sa: .3, ef: 1.4, to: 'In' }, ball: 'R' };
const TK2 = { lean: .42, tw: -.6, hy: -.1, L: { hf: .35, kf: .35, ha: .05 }, R: { hf: .45, kf: 1.25, ha: .05, fp: .3 }, aR: { sf: .9, sa: -.25, ef: .5 }, aL: { sf: .25, sa: .3, ef: 1.3, to: 'In' } };
function throwPose(u) {
  const K0 = POSES.throw(), SM = v => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
  if (u < .42) return K0;
  if (u < .62) return lerpP(K0, TK1, SM((u - .42) / .2));
  return lerpP(TK1, TK2, SM((u - .62) / .38));
}
const wrapA = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
function poseOf(g, ph) {
  let p, nm = g.name || 'set';
  if (nm === 'run' || nm === 'carry') p = runPoseA(ph, { amp: g.amp, carry: nm === 'carry', back: g.back });
  else if (nm === 'throw') p = throwPose(g.prog || 0);
  else p = (POSES[nm] || POSES.set)(ph);
  p = Object.assign({}, p); delete p.fall; delete p.fallS;
  if (g.arms && ARMS[g.arms]) Object.assign(p, ARMS[g.arms]);
  if (g.mir) p = mirrorLegs(p);
  if (g.lefty && (nm === 'throw' || nm.slice(0, 2) === 'qb' || nm === 'spike')) p = mirrorFull(p); // his throwing-hand poses
  // g.mix: [[pose name, arms, weight], ...] blended on top in order at the same stride phase (catch fluidity, 12/10)
  if (g.mix) for (const [n, a, w] of g.mix) if (w > 0) p = lerpP(p, poseOf({ name: n, arms: a, amp: g.amp, back: g.back, prog: g.prog }, ph), Math.min(1, w));
  return p;
}
// m: this player's saved motion state; g: the goal for this frame (see wireRig in index.html)
function motion(m, g) {
  const dt = Math.max(0, Math.min(.1, g.dt || 0)), k = tau => 1 - Math.exp(-dt / tau);
  if (g.reset || m.yaw == null) { m.yaw = g.pref || 0; m.fa = 0; m.up = 0; m.dn = 0; m.fw = 0; m.fl = 0; m.prev = null; m.key = null; m.lean = 0; m.roll = 0; m.out = null; m.yw = 0; m.bk = g.back ? 1 : 0; m.am = g.amp || 0; }
  // gait phase locked to ground speed. Motion realism part 2 fix (12/10, 'they're all marching'): most players move 1-4 yd/s mid-play,
  // where the old 1.6-3.1 yd cycle gave a slow, stiff march. Real jog/run cadence: cycle ~0.5 + 0.5 x speed (1.5 yd at 2 yd/s, 4.5 yd at 8),
  // so feet turn over like a jog at jog speed and like a sprint at full speed.
  // effort (stand -> walk -> jog -> sprint) and the backpedal ease in and out (12/24): no pose flips at slow speed
  m.bk = (m.bk || 0) + ((g.back ? 1 : 0) - (m.bk || 0)) * k(.1); if (m.bk < .01) m.bk = 0;
  if (g.live && g.amp != null) { m.am = (m.am || 0) + (g.amp - (m.am || 0)) * k(.09); g = Object.assign({}, g, { amp: m.am }); }
  g = Object.assign({}, g, { back: m.bk });
  const v = g.v || 0, stride = Math.max(1.1, .5 + .5 * Math.min(8, v));
  m.ph = g.ph != null ? g.ph : (m.ph || 0) + dt * 2 * Math.PI * v / stride * (1 - 2 * m.bk);
  // falls: gravity tips the body, it lands flat, bounces a little and settles; getting up eases back
  const lim = 1.42;
  // a player who went down without the ball gets back up after ~1.3 s on the ground
  if (g.fall > 0 && m.fa >= lim && !g.carrier && g.live) { m.dn = (m.dn || 0) + dt; if (m.dn > 1.3) m.up = 1; }
  if (g.fall > 0 && !m.up) {
    if (!m.fl) { m.fl = 1; m.fw = 1 + 1.6 * g.fall; m.fs = g.fs || 0; m.dn = 0; }
    m.fw += 17 * Math.sin(Math.max(.22, m.fa)) * dt; m.fa += m.fw * dt;
    if (m.fa >= lim) { m.fa = lim; m.fw = m.fw > 1.5 ? -m.fw * .22 : 0; }
  } else { if (!(g.fall > 0)) { m.fl = 0; m.up = 0; } m.fw = 0; if (m.fa > 0) m.fa = Math.max(0, m.fa - dt * 2.8); }
  const falling = m.fa > .05, name = falling && g.fall > 0 && !m.up ? (g.carrier ? 'downC' : 'down') : g.name;
  const gg = name === g.name ? g : Object.assign({}, g, { name, arms: null, mir: false });
  const key = gg.name + '|' + (gg.arms || '') + '|' + (gg.mir ? 1 : 0);
  let p = poseOf(gg, m.ph);
  if (m.key !== key) { if (m.out) { m.prev = m.out; m.bt = 0; m.btd = gg.bt || .13; } m.key = key; }
  if (m.prev) { m.bt += dt; const u = m.bt / m.btd, w = u >= 1 ? 1 : u * u * (3 - 2 * u); if (w >= 1) m.prev = null; else p = lerpP(m.prev, p, w); }
  m.out = p;
  // lean, hip roll and body turn ease in rather than snap
  m.lean += ((g.lean || 0) - m.lean) * k(.09); m.roll += ((g.roll || 0) - m.roll) * k(.1);
  let ty = m.yaw;
  if (g.faceYaw != null) ty = g.faceYaw;
  else if (g.live && v > 1.2 && g.vx != null) { ty = Math.atan2(g.vx, -g.vy); if (g.bkT) ty = wrapA(ty + Math.PI); }
  else if (!g.live) ty = g.pref || 0;
  // the body turns with weight: it speeds into the turn and settles (critically damped), up to ~600 degrees a second
  for (let n = Math.max(1, Math.ceil(dt / .017)), h = dt / n, w = 2 / (g.yawTau || .11), i = 0; i < n; i++) {
    const d = wrapA(ty - m.yaw); m.yw = (m.yw || 0) + (w * w * d - 2 * w * (m.yw || 0)) * h; m.yw = Math.max(-10.5, Math.min(10.5, m.yw)); m.yaw = wrapA(m.yaw + m.yw * h); }
  const out = Object.assign({}, p, { lean: (p.lean || 0) + m.lean, roll: (p.roll || 0) + m.roll, air: (p.air || 0) + (g.air || 0) });
  if (m.fa > 0) { out.fall = m.fa; out.fallS = m.fa * (m.fs || 0); }
  if (g.flip) out.fall = (out.fall || 0) + g.flip;
  if (g.armSpin != null) { out.aR = { sf: g.armSpin, sa: .25, ef: .1 }; out.aL = { sf: g.armSpin + Math.PI, sa: .25, ef: .1 }; }
  if (g.noBall) delete out.ball;
  m.yawOut = m.yaw + (g.yawAdd || 0);
  return out;
}

// ---------- forward kinematics ----------
function solve(o) {
  const B = bodyOf(o.ht, o.wt);
  let p = o.pose || 'set'; if (typeof p === 'string') p = (POSES[p] || POSES.set)(o.ph || 0);
  const Y = (o.yaw != null ? o.yaw : (o.face > 0 ? 0 : Math.PI)) + (p.yaw || 0);
  let P = { R: [-Math.cos(Y), 0, Math.sin(Y)], U: [0, 1, 0], F: [Math.sin(Y), 0, Math.cos(Y)] };
  P = rollF(P, p.roll || 0);
  let C = yawF(pitchF(P, p.lean || 0), p.tw || 0);
  const pel = [0, B.hipY, 0], J = { pel };
  for (const [k, side] of [['L', -1], ['R', 1]]) {
    const q = p[k] || {}, hf = q.hf || 0, ha = q.ha || 0, kf = q.kf || 0, ca = Math.cos(ha), sa = Math.sin(ha);
    const hip = add(pel, mul(P.R, side * B.hw));
    const knee = add(hip, mul(lin([P.R, side * sa], [P.U, -Math.cos(hf) * ca], [P.F, Math.sin(hf) * ca]), B.thigh));
    const a2 = hf - kf, ank = add(knee, mul(lin([P.R, side * sa], [P.U, -Math.cos(a2) * ca], [P.F, Math.sin(a2) * ca]), B.shin));
    const fp = Math.min(.7, (q.fp || 0) + Math.max(0, -a2) * .6), ff = norm([P.F[0] + P.R[0] * side * .18, 0, P.F[2] + P.R[2] * side * .18]);
    const fF = add(mul(ff, Math.cos(fp)), [0, -Math.sin(fp), 0]), fD = add([0, -Math.cos(fp), 0], mul(ff, -Math.sin(fp)));
    J[k] = { hip, knee, ank, heel: add(ank, add(mul(fD, B.ankleH * .8), mul(fF, -1.7))), toe: add(ank, add(mul(fD, B.ankleH * .5), mul(fF, B.foot))) };
  }
  // the pelvis tips with the lean, so the body bends through the hips and lower back, not one hinge at the waist
  const Pt = pitchF(P, (p.lean || 0) * .55);
  const top = add(add(pel, mul(Pt.U, B.torso * .35)), mul(C.U, B.torso * .65)); J.top = top;
  for (const [k, side] of [['aL', -1], ['aR', 1]]) {
    const q = p[k] || {}, sf = q.sf || 0, sa = q.sa || 0, ef = q.ef || 0, et = q.et || 0, ca = Math.cos(sa), sn = Math.sin(sa);
    const sh = add(add(top, mul(C.R, side * B.sw)), mul(C.U, -1.6));
    const d = lin([C.R, side * sn], [C.U, -Math.cos(sf) * ca], [C.F, Math.sin(sf) * ca]);
    const el = add(sh, mul(d, B.ua));
    const tgt = { F: C.F, U: C.U, B: mul(C.F, -1), D: mul(C.U, -1), In: mul(C.R, -side), Out: mul(C.R, side) }[q.to || 'F'];
    let ax = cross(d, tgt); if (len(ax) < .25) ax = cross(d, q.to ? C.F : C.U);
    ax = rot(ax, d, et * side);
    const f = rot(d, ax, ef), wr = add(el, mul(f, B.fa));
    J[k] = { sh, el, wr, hand: add(wr, mul(f, 2.4)), thumb: add(add(wr, mul(f, 1.1)), mul(norm(cross(f, C.U)), -side * 1.2)), dir: f };
  }
  let Hf = pitchF(yawF(C, p.hy || 0), p.hp != null ? p.hp : -(p.lean || 0) * .8);
  J.nb = add(top, mul(C.U, .3)); J.nt = add(J.nb, mul(Hf.U, B.neck)); J.hc = add(add(J.nt, mul(Hf.U, 4.6)), mul(Hf.F, .7));
  // anchor: the point between the feet, before any fall
  const anchor = [(J.L.ank[0] + J.R.ank[0]) / 2, 0, (J.L.ank[2] + J.R.ank[2]) / 2];
  // whole-body tip (tackled / falling) about the feet
  const pts = [];
  const each = fn => { for (const k of ['pel', 'top', 'nb', 'nt', 'hc']) J[k] = fn(J[k]); for (const k of ['L', 'R', 'aL', 'aR']) for (const j in J[k]) if (j !== 'dir') J[k][j] = fn(J[k][j]); };
  const frames = fn => { for (const f of [P, C, Hf, Pt]) for (const a of ['R', 'U', 'F']) f[a] = fn(f[a]); };
  if (p.fall || p.fallS) {
    const piv = [anchor[0], Math.min(J.L.heel[1], J.R.heel[1]), anchor[2]], aR = P.R.slice(), aF = P.F.slice();
    const tf = v => { let w = sub(v, piv); if (p.fall) w = rot(w, aR, -p.fall); if (p.fallS) w = rot(w, aF, p.fallS); return add(piv, w); };
    const tv = v => { let w = v; if (p.fall) w = rot(w, aR, -p.fall); if (p.fallS) w = rot(w, aF, p.fallS); return w; };
    each(tf); frames(tv); for (const k of ['aL', 'aR']) J[k].dir = tv(J[k].dir);
  }
  // gravity: the lowest contact (feet, knees, hands, body) rests on the ground, plus air time
  for (const k of ['L', 'R']) pts.push([J[k].heel, 1.1], [J[k].toe, 1.0], [J[k].knee, 2.4]);
  for (const k of ['aL', 'aR']) pts.push([J[k].hand, 1.6], [J[k].el, 1.8]);
  pts.push([J.pel, 5], [J.top, 6], [J.hc, 5.6]);
  // a falling body is centred on its mass, not its feet
  const ctr = p.fall || p.fallS ? [(J.pel[0] + J.top[0] + J.L.ank[0] + J.R.ank[0]) / 4, 0, (J.pel[2] + J.top[2] + J.L.ank[2] + J.R.ank[2]) / 4] : anchor;
  const minY = Math.min(...pts.map(([v, r]) => v[1] - r)), sh = [-ctr[0], -minY + (p.air || 0), -ctr[2]];
  each(v => add(v, sh));
  return { B, p, P, C, Hf, J, Pt };
}

// ---------- drawing ----------
// far-away players (small on screen) skip per-limb gradients: same shapes, flat fills, half the drawing cost
let FLAT = false;
function capsule(x, a, b, ra, rb, col, lw, noLine) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  x.beginPath();
  if (L <= Math.abs(ra - rb) + .01) { const r = Math.max(ra, rb), c = ra >= rb ? a : b; x.arc(c[0], c[1], r, 0, 7); }
  else { const t = Math.atan2(dy, dx), al = Math.acos((ra - rb) / L); x.arc(a[0], a[1], ra, t + al, t + 2 * Math.PI - al); x.arc(b[0], b[1], rb, t - al, t + al); x.closePath(); }
  let nx = -dy / (L || 1), ny = dx / (L || 1); if (!L) { nx = 1; ny = 0; } if (nx * LIGHT[0] + ny * LIGHT[1] > 0) { nx = -nx; ny = -ny; }
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, r = Math.max(ra, rb);
  if (FLAT) { x.fillStyle = col; x.fill(); } else {
  const g = x.createLinearGradient(mx - nx * r, my - ny * r, mx + nx * r, my + ny * r);
  g.addColorStop(0, shade(col, -48)); g.addColorStop(.55, col); g.addColorStop(1, shade(col, 34));
  x.fillStyle = g; x.fill(); } if (!noLine) { x.strokeStyle = LINE; x.lineWidth = lw; x.stroke(); }
}
function smoothClosed(x, pts) {
  const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(pts[n - 1], pts[0]);
  x.beginPath(); x.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const q = m(pts[i], pts[(i + 1) % n]); x.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]); }
  x.closePath();
}

function rig(x, px, py, s, o) {
  o = o || {};
  FLAT = !!o.lod;
  const L = o.lk || {};
  if (o.ht == null && L.bh) o = Object.assign({}, o, { ht: 74 + (L.bh - 1) / .011 });
  if (o.wt == null && L.bw) o = Object.assign({}, o, { wt: 215 + (L.bw - 1) * 215 / .62 });
  const S = solve(o), { B, p, C, Hf, J } = S;
  const cp = o.cam != null ? o.cam : .32, cc = Math.cos(cp), sc = Math.sin(cp), camv = [0, sc, cc];
  const k = U * s, lw = Math.max(.45, .32 * s);
  const pr = v => [px + v[0] * k, py + (-v[1] * cc + v[2] * sc) * k, v[2] * cc + v[1] * sc];
  const p2 = v => [v[0] * k, (-v[1] * cc + v[2] * sc) * k];
  const skin = L.skin || o.skin || '#8a5a3c', jer = o.jer || '#1f4fa0', pant = o.pant || '#e4e7ec', trim = o.trim || '#ffffff', sock = o.sock || jer, hel = o.hel || jer;
  const glove = L.glv === 'black' ? '#151515' : L.glv === 'team' ? trim : (o.glove || '#f1f1f1'), cleat = L.cleat === 'team' ? jer : (L.cleat || '#151515');
  const mask = o.mask || '#cfd4dc', items = [];
  const put = (d, f) => items.push({ d, f, i: items.length });

  // shadow
  x.save(); x.fillStyle = 'rgba(0,0,0,.33)'; x.beginPath(); x.ellipse(px, py, 13 * s * (.8 + .25 * B.g), 13 * s * (.8 + .25 * B.g) * .3, 0, 0, 7); x.fill(); x.restore();

  // legs
  for (const side of ['L', 'R']) {
    const j = J[side], h = pr(j.hip), kn = pr(j.knee), an = pr(j.ank), he = pr(j.heel), to = pr(j.toe);
    const kneeLow = pr(lerp(j.knee, j.ank, .14)), calf = pr(lerp(j.knee, j.ank, .3)), heel2 = pr(lerp(j.ank, j.heel, .75));
    put((h[2] + an[2]) / 2, () => {
      capsule(x, calf, an, B.rS[0] * k, B.rS[1] * k, sock, lw);
      capsule(x, kn, calf, B.rS[0] * .92 * k, B.rS[0] * k, sock, lw);
      capsule(x, h, kneeLow, B.rT[0] * k, B.rT[1] * 1.04 * k, pant, lw);
      x.fillStyle = '#ffffff1c'; x.beginPath(); x.arc(kn[0] - .5 * k, kn[1] - .4 * k, B.rT[1] * .6 * k, 0, 7); x.fill();
      capsule(x, an, heel2, 2.2 * k, 2.3 * k, cleat, lw); capsule(x, heel2, to, 2.3 * k, 1.5 * k, cleat, lw); capsule(x, pr(lerp(j.ank, j.toe, .35)), to, 1.9 * k, 1.5 * k, cleat, 0, true);
      capsule(x, pr(add(lerp(j.ank, j.heel, .75), [0, -1.6, 0])), pr(add(j.toe, [0, -1.1, 0])), .75 * k, .6 * k, shade(cleat, lumOf(cleat) > 128 ? -90 : 60), 0, true);
    });
  }

  // torso (12/10 body proportions): layered, not one barrel. Pants over the hips to the belt; the jersey bloused a touch at the
  // tuck, tapering up through a real-depth chest (B.chestD by weight) to the flat shoulder-pad shelf, which overhangs the delts
  // (padW) and is only ~1.4 in thicker than the chest (B.padD); then a short drop to the collar.
  const T = B.torso, gw = .72 + .28 * B.g + .32 * B.belly, gc = .8 + .2 * B.g, P = S.Pt, cD = B.chestD, bl = B.belly;
  const sec = [[0, .1 * B.H * gw, .066 * B.H * (1 + .3 * bl), 0], [.2, .086 * B.H * gw, cD * .82 * (1 + .45 * bl), .012 * B.H * bl],
    [.25, .09 * B.H * gw, cD * .86 * (1 + .45 * bl), .016 * B.H * bl], [.44, .094 * B.H * gw, cD * .92 * (1 + .4 * bl), .022 * B.H * bl],
    [.64, .108 * B.H * gc, cD, .008 * B.H * bl], [.79, B.padW * .9, cD + .7, .3],
    [.9, B.padW * .99, B.padD, .35], [.985, B.padW * .97, B.padD * .9, .2], [1.035, B.padW * .6, B.padD * .72, 0], [1.08, .064 * B.H, .048 * B.H, 0]];
  const cen = t => t <= .35 ? add(J.pel, mul(P.U, t * T)) : add(add(J.pel, mul(P.U, .35 * T)), mul(C.U, (t - .35) * T));
  const pb = pr(J.pel), pt = pr(J.top);
  let sd = [pt[0] - pb[0], pt[1] - pb[1]]; const sl = Math.hypot(sd[0], sd[1]); sd = sl > .01 ? [sd[0] / sl, sd[1] / sl] : [0, -1];
  const n2 = [-sd[1], sd[0]];
  const edge = ([t, w, d, fw]) => { const fr = t <= .35 ? P : C, c = pr(add(cen(t), mul(fr.F, fw))), a = p2(mul(fr.R, w)), b = p2(mul(fr.F, d));
    const h = Math.hypot(a[0] * n2[0] + a[1] * n2[1], b[0] * n2[0] + b[1] * n2[1]); return [[c[0] - n2[0] * h, c[1] - n2[1] * h], [c[0] + n2[0] * h, c[1] + n2[1] * h], c, h]; };
  const E = sec.map(edge);
  const tdep = (pb[2] + pt[2]) / 2;
  const lit = (n2[0] * LIGHT[0] + n2[1] * LIGHT[1]) > 0 ? -1 : 1;   // which side of the silhouette faces away from the light
  const body = (from, to, col) => {
    const es = E.slice(from, to + 1), pts = [...es.map(e => e[0]), ...es.slice().reverse().map(e => e[1])];
    smoothClosed(x, pts);
    const c = es[Math.floor(es.length / 2)], g = x.createLinearGradient(c[2][0] - n2[0] * c[3] * lit, c[2][1] - n2[1] * c[3] * lit, c[2][0] + n2[0] * c[3] * lit, c[2][1] + n2[1] * c[3] * lit);
    g.addColorStop(0, shade(col, -55)); g.addColorStop(.5, col); g.addColorStop(1, shade(col, 30));
    x.fillStyle = g; x.fill(); x.strokeStyle = LINE; x.lineWidth = lw; x.stroke();
  };
  put(tdep, () => {
    body(1, 9, jer);
    // jersey pulled taut over the pad front: a soft shadow under the pad hem, plus a faint crease toward the tuck
    const e5 = E[6], e6 = E[7], hm = E[5];
    x.save(); x.globalAlpha = .3; x.strokeStyle = shade(jer, -80); x.lineWidth = Math.max(.6, 1.3 * k); x.beginPath(); x.moveTo(...hm[0]);
    x.quadraticCurveTo(hm[2][0] + sd[0] * 1.6 * k, hm[2][1] + sd[1] * 1.6 * k, ...hm[1]); x.stroke(); x.restore();
    // pad crest highlight + yoke stripe
    x.save(); x.globalAlpha = .18; x.fillStyle = '#fff'; x.beginPath(); x.ellipse((e5[2][0] + e6[2][0]) / 2 - n2[0] * e5[3] * .35, (e5[2][1] + e6[2][1]) / 2, e5[3] * .45, e5[3] * .12, Math.atan2(n2[1], n2[0]), 0, 7); x.fill(); x.restore();
    // pants over the hips, belt line
    body(0, 1, pant);
    x.strokeStyle = shade(pant, -70); x.lineWidth = Math.max(.6, 1.1 * k); x.beginPath(); x.moveTo(...E[1][0]); x.quadraticCurveTo(E[1][2][0], E[1][2][1] + 1.2 * k, ...E[1][1]); x.stroke();
    // number on the visible face (front or back)
    const vis = dot(C.F, camv), xs = Math.abs(C.R[0]);
    const fs = 7.6 * k;
    if (Math.abs(vis) > .28 && fs > 3.2 && o.num != null) {
      const c = pr(add(cen(.7), mul(C.F, Math.sign(vis) * (B.chestD + .9))));
      x.save(); x.translate(c[0], c[1]); x.rotate(Math.atan2(sd[1], sd[0]) + Math.PI / 2); x.scale(Math.max(.25, xs), 1);
      x.font = `800 ${fs.toFixed(1)}px BC, 'Barlow Condensed', system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = Math.max(.6, .9 * k); x.strokeStyle = shade(trim, lumOf(trim) > 140 ? -150 : 140); x.strokeText(String(o.num), 0, 0);
      x.fillStyle = trim; x.fillText(String(o.num), 0, 0); x.restore();
    }
  });
  const ball = (w, f) => { const c = pr(w), d2 = p2(f || [0, 0, 1]); const ang = Math.atan2(d2[1], d2[0] || .001);
    x.save(); x.translate(c[0], c[1]); x.rotate(ang); x.fillStyle = '#7a3f17'; x.beginPath(); x.ellipse(0, 0, 3.1 * k, 1.95 * k, 0, 0, 7); x.fill();
    x.strokeStyle = LINE; x.lineWidth = lw; x.stroke(); x.strokeStyle = '#f4efe6'; x.lineWidth = Math.max(.4, .35 * k); x.beginPath(); x.moveTo(-1.1 * k, -.6 * k); x.lineTo(1.1 * k, -.6 * k); x.stroke(); x.restore(); };

  // arms: pad cap + jersey sleeve over the upper arm, forearm, glove
  for (const [side, sg] of [['aL', -1], ['aR', 1]]) {
    const j = J[side], sh = pr(j.sh), el = pr(j.el), wr = pr(j.wr), hd = pr(j.hand);
    // pad cap = a flat plate lying front-to-back on top of the shoulder (reads as a shelf from the side, a narrow cap from the front),
    // plus a short deltoid cup hanging over the sleeve top, so the arm comes out from under the pads
    const ctop = add(add(j.sh, mul(C.U, 1.5)), mul(C.R, sg * .6)), pl0 = pr(add(ctop, mul(C.F, -3.8))), pl1 = pr(add(ctop, mul(C.F, 3.6)));
    const cap0 = pr(add(add(j.sh, mul(C.U, .9)), mul(C.R, sg * .9))), cap1 = pr(lerp(j.sh, j.el, .17)), slv = pr(lerp(j.sh, j.el, .5)), st0 = pr(lerp(j.sh, j.el, .34)), st1 = pr(lerp(j.sh, j.el, .41));
    const fore = L.slv === 'long' ? shade(jer, -30) : skin;
    put((sh[2] + el[2]) / 2, () => {
      capsule(x, sh, el, B.rUA[0] * k, B.rUA[1] * k, skin, lw);
      capsule(x, sh, slv, (B.rUA[0] + .55) * k, (B.rUA[0] + .3) * k, jer, lw);
      capsule(x, st0, st1, (B.rUA[0] + .55) * k, (B.rUA[0] + .5) * k, trim, 0, true);
      capsule(x, cap0, cap1, 3.3 * (.9 + .1 * B.g) * k, 2.9 * k, jer, lw); capsule(x, pl0, pl1, 2.0 * (.9 + .1 * B.g) * k, 1.9 * (.9 + .1 * B.g) * k, jer, lw);
    });
    put((el[2] + wr[2]) / 2 + .01, () => {
      capsule(x, el, wr, B.rFA[0] * k, B.rFA[1] * k, fore, lw);
      if (L.slv === 'bands') capsule(x, pr(lerp(j.el, j.wr, .78)), pr(lerp(j.el, j.wr, .9)), B.rFA[1] * 1.2 * k, B.rFA[1] * 1.2 * k, L.bandW ? '#f4f4f4' : '#141414', lw);
      capsule(x, wr, hd, B.hand * k, B.hand * .85 * k, glove, lw); capsule(x, wr, pr(j.thumb), .8 * k, .7 * k, glove, lw * .7);
      if (p.ball === (side === 'aR' ? 'R' : 'L')) ball(j.hand, j.dir);
    });
  }
  if (p.ball === 'tuck') { const j = J.aR, w = lerp(j.el, j.wr, .45); put(pr(w)[2] + .02, () => { ball(w, sub(j.el, j.wr)); capsule(x, pr(j.wr), pr(j.hand), B.hand * k, B.hand * .9 * k, glove, lw); }); }
  if (p.ball === 'both') { const w = lerp(J.aL.hand, J.aR.hand, .5); w[1] += 2; put(pr(w)[2] + .05, () => ball(w, [1, 0, 0])); }

  // neck + helmet (with face, visor, facemask, stripe, decal, hair)
  const hcP = pr(J.hc);
  put(tdep - .005, () => capsule(x, pr(J.nb), pr(J.nt), B.rN * 1.05 * k, B.rN * k, skin, lw));   // under the collar and helmet
  const AX = [5.4, 5.9, 6.4], HR = Hf.R, HU = Hf.U, HF = Hf.F;
  const dirOf = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const nW = l => norm(lin([HR, l[0]], [HU, l[1]], [HF, l[2]]));
  const surf = (l, r) => add(J.hc, lin([HR, l[0] * AX[0] * (r || 1)], [HU, l[1] * AX[1] * (r || 1)], [HF, l[2] * AX[2] * (r || 1)]));
  const clampL = l => { const n = nW(l), v = dot(n, camv); if (v >= 0) return l; const m = norm(sub(n, mul(camv, v))); return [dot(m, HR), dot(m, HU), dot(m, HF)]; };
  const patch = (a0, a1, e0, e1) => { const b = [], N = 8;
    for (let i = 0; i <= N; i++) b.push(dirOf(a0 + (a1 - a0) * i / N, e0)); for (let i = 0; i <= N; i++) b.push(dirOf(a1, e0 + (e1 - e0) * i / N));
    for (let i = 0; i <= N; i++) b.push(dirOf(a1 - (a1 - a0) * i / N, e1)); for (let i = 0; i <= N; i++) b.push(dirOf(a0, e1 - (e1 - e0) * i / N));
    if (!b.some(l => dot(nW(l), camv) > 0)) return null; return b.map(l => pr(surf(clampL(l)))); };
  const poly = (pts, fill) => { x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.fillStyle = fill; x.fill(); };
  const facing = dot(HF, camv);
  const bars = () => { const ms = o.mstyle || (o.cage ? 'cage' : 'std'), segs = ms === '2bar' ? [[-.32, null], [-.72, null]] : ms === 'cage' ? [[-.2, null], [-.44, null], [-.66, null], [-.86, null]] : [[-.2, null], [-.52, null], [-.8, null]], cage = ms === 'cage';
    const lineAt = pts => { const vis = pts.map(l => dot(nW(l), camv) > -.2); const q = pts.map(l => pr(surf(l, 1.13)));
      for (const [c, w] of [[shade(mask, -90), 1.05], [mask, .62]]) { x.strokeStyle = c; x.lineWidth = w * k; x.lineCap = 'round'; x.beginPath(); let on = false;
        q.forEach((v, i) => { if (!vis[i]) { on = false; return; } on ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1]); on = true; }); x.stroke(); } };
    for (const [e] of segs) { const pts = []; for (let i = 0; i <= 12; i++) pts.push(dirOf(-.9 + 1.8 * i / 12, e)); lineAt(pts); }
    for (const a of cage ? [-.9, -.38, 0, .38, .9] : [-.9, 0, .9]) { const pts = []; for (let i = 0; i <= 6; i++) pts.push(dirOf(a, (a === 0 ? -.2 : -.05) - (a === 0 ? .6 : .75) * i / 6)); lineAt(pts); } };
  const hair = [];
  if (L.hair && L.hair !== 'none' && L.hair !== 'short') {
    const n = L.hair === 'locks' ? 7 : L.hair === 'twists' ? 5 : L.hair === 'pony' ? 1 : 4, ln = L.hair === 'locks' ? 9 : L.hair === 'flow' ? 5 : 6;
    for (let i = 0; i < n; i++) { const u = n > 1 ? -1 + 2 * i / (n - 1) : 0, a = Math.PI + .8 * u, at = surf(dirOf(a, -.86), .9);
      const end = add(at, add(add(mul(HU, -ln), mul(HF, -1.4)), mul(HR, u * 1.6))); hair.push([at, end]); }
  }
  for (const [a, b] of hair) { const A = pr(a), Bp = pr(b); put(A[2] < hcP[2] ? tdep - .01 : hcP[2] - .015, () => capsule(x, A, Bp, (L.hair === 'flow' ? 1.5 : .7) * k, .55 * k, L.hc || '#1a120c', lw * .6)); }
  put(hcP[2], () => {
    if (facing < -.1) bars();
    // shell
    const rx = Math.hypot(HR[0] * AX[0], HU[0] * AX[1], HF[0] * AX[2]) * k, ry = Math.hypot((-HR[1] * cc + HR[2] * sc) * AX[0], (-HU[1] * cc + HU[2] * sc) * AX[1], (-HF[1] * cc + HF[2] * sc) * AX[2]) * k;
    const g = x.createRadialGradient(hcP[0] - rx * .35, hcP[1] - ry * .45, rx * .08, hcP[0], hcP[1], Math.max(rx, ry) * 1.05);
    const fin = o.hfin || 'gloss';
    if (fin === 'matte') { g.addColorStop(0, shade(hel, 28)); g.addColorStop(.55, hel); g.addColorStop(1, shade(hel, -45)); }
    else if (fin === 'chrome') { g.addColorStop(0, '#ffffff'); g.addColorStop(.18, shade(hel, 120)); g.addColorStop(.42, hel); g.addColorStop(.58, shade(hel, -85)); g.addColorStop(.74, shade(hel, 70)); g.addColorStop(1, shade(hel, -95)); }
    else { g.addColorStop(0, shade(hel, 85)); g.addColorStop(.35, shade(hel, 20)); g.addColorStop(.8, hel); g.addColorStop(1, shade(hel, -60)); }
    x.fillStyle = g; x.beginPath(); x.ellipse(hcP[0], hcP[1], rx, ry, 0, 0, 7); x.fill();
    if (fin === 'flake') { x.save(); x.clip(); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; x.fillStyle = '#ffffff';
      for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, r0 = Math.sqrt(rnd()); x.globalAlpha = .25 + rnd() * .6; x.fillRect(hcP[0] + Math.cos(a) * r0 * rx, hcP[1] + Math.sin(a) * r0 * ry, .45 * k, .45 * k); } x.restore(); }
    if (fin === 'chrome') { x.save(); x.globalAlpha = .55; x.strokeStyle = '#ffffff'; x.lineWidth = .5 * k; x.beginPath(); x.ellipse(hcP[0] - rx * .2, hcP[1] - ry * .25, rx * .55, ry * .4, -.4, 3.6, 5.2); x.stroke(); x.restore(); }
    x.strokeStyle = LINE; x.lineWidth = lw; x.stroke();
    // stripes over the crown (team kit: none / single / double / triple)
    const SN = { none: [], single: [[0, 1.3]], double: [[-.17, .75], [.17, .75]], triple: [[-.22, .55], [0, 1.1], [.22, .55]] }[o.stripes || 'single'] || [[0, 1.3]];
    for (const [sa, sw] of SN) { const sp = []; for (let i = 0; i <= 18; i++) sp.push(dirOf(sa, .25 + 2.6 * i / 18));
      const vis = sp.map(l => dot(nW(l), camv) > .03), q = sp.map(l => pr(surf(l, 1.01)));
      x.strokeStyle = o.stripe || trim; x.lineWidth = sw * k; x.lineCap = 'butt'; x.beginPath(); let on = false;
      q.forEach((v, i) => { if (!vis[i]) { on = false; return; } on ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1]); on = true; }); x.stroke(); }
    // side decal + ear hole on whichever side faces us
    for (const sg of [-1, 1]) {
      const dl = dirOf(sg * 1.45, .12), v = dot(nW(dl), camv);
      if (v > .12) { const c = pr(surf(dl, 1.0)); x.save(); x.translate(c[0], c[1]); x.scale(Math.max(.2, v) * -sg * Math.sign(dot(HF, [1, 0, 0]) || 1), 1);
        if (o.logo) { x.font = `italic 800 ${(4.6 * k).toFixed(1)}px BC, system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = Math.max(.5, .7 * k); x.strokeStyle = shade(trim, lumOf(trim) > 140 ? -150 : 140); x.strokeText(o.logo, 0, 0); x.fillStyle = trim; x.fillText(o.logo, 0, 0); }
        else if (o.decal === 'none') { }
        else if (o.decal === 'star') { x.fillStyle = o.decC || trim; x.beginPath(); for (let i = 0; i < 10; i++) { const r2 = (i % 2 ? .95 : 2.3) * k, a2 = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); } x.closePath(); x.fill(); }
        else if (o.decal === 'wing') { x.fillStyle = o.decC || trim; x.beginPath(); x.moveTo(-2.8 * k, 1.2 * k); x.lineTo(2.8 * k, -1.6 * k); x.lineTo(1.6 * k, -.2 * k); x.lineTo(2.4 * k, -.3 * k); x.lineTo(.6 * k, .9 * k); x.lineTo(1.2 * k, .9 * k); x.lineTo(-.6 * k, 1.7 * k); x.closePath(); x.fill(); }
        else if (o.decal === 'num' && o.num != null) { if (x.getTransform().a < 0) x.scale(-1, 1); x.font = `italic 800 ${(4.4 * k).toFixed(1)}px BC, system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = Math.max(.5, .6 * k); x.strokeStyle = shade(trim, lumOf(trim) > 140 ? -150 : 140); x.strokeText(String(o.num), 0, 0); x.fillStyle = o.decC || trim; x.fillText(String(o.num), 0, 0); }
        else { x.fillStyle = o.decC || trim; x.beginPath(); x.moveTo(-2.4 * k, .9 * k); x.quadraticCurveTo(0, -2.6 * k, 2.6 * k, -1.2 * k); x.quadraticCurveTo(.4 * k, -.6 * k, -1.2 * k, 1.6 * k); x.closePath(); x.fill(); }
        x.restore(); }
      const eh = dirOf(sg * 1.3, -.42), ve = dot(nW(eh), camv);
      if (ve > .15) { const c = pr(surf(eh, 1.0)); x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.ellipse(c[0], c[1], .55 * k * ve, .8 * k, 0, 0, 7); x.fill(); }
    }
    // face opening: skin, eyes, beard, full-width visor
    const face = patch(-.8, .8, -.88, .14);
    if (face) {
      x.save(); x.beginPath(); x.ellipse(hcP[0], hcP[1], rx, ry, 0, 0, 7); x.clip();
      poly(face, shade(skin, -35));
      const lower = patch(-.68, .68, -.86, -.18); if (lower) poly(lower, skin);
      if (L.beard && L.beard !== 'none') { const bd = patch(-.62, .62, -.86, -.55); if (bd) poly(bd, L.beard === 'full' ? (L.hc || '#2d1f16') : (L.hc || '#2d1f16') + '77'); }
      for (const sg of [-1, 1]) { const el = dirOf(sg * .3, -.06), v = dot(nW(el), camv); if (v > .1) { const c = pr(surf(el, 1)); x.fillStyle = '#111'; x.beginPath(); x.ellipse(c[0], c[1], .55 * k * v, .4 * k, 0, 0, 7); x.fill(); } }
      if (L.vis && L.vis !== 'none') { const vz = patch(-.8, .8, -.34, .16);
        if (vz) { let vc = { clear: 'rgba(255,255,255,.22)', smoke: 'rgba(14,16,22,.9)', gold: 'rgba(240,160,40,.93)', mirror: 'rgba(110,160,255,.9)', redm: 'rgba(225,40,45,.92)' }[L.vis] || 'rgba(14,16,22,.9)';
          if (L.vis === 'rainbow' || L.vis === 'iri') { const xs = vz.map(q2 => q2[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), lg = x.createLinearGradient(x0, 0, x1, 0);
            (L.vis === 'rainbow' ? ['#ff4d5a', '#ffb02e', '#f6f04a', '#42e08a', '#3fb8ff', '#8a6bff', '#ff5ad1'] : ['#3a1f7a', '#2fb5c9', '#7a5cff', '#d06bff', '#2fc9a0']).forEach((c, i, A) => lg.addColorStop(i / (A.length - 1), c)); vc = lg; }
          poly(vz, vc);
          if (L.vart === 'snake') for (const sg of [-1, 1]) { const ey = patch(sg * .42 - .17, sg * .42 + .17, -.12, .02); if (ey) { poly(ey, '#d6e22a'); const sl = patch(sg * .42 - .025, sg * .42 + .025, -.13, .03); if (sl) poly(sl, '#101010'); } }
          if (L.vart === 'flame') for (let i = 0; i < 5; i++) { const a0 = -.7 + i * .3, fl = patch(a0, a0 + .2, -.33, -.06 - (i % 2) * .08); if (fl) { poly(fl, '#ff7a1a'); const fi = patch(a0 + .05, a0 + .15, -.33, -.18); if (fi) poly(fi, '#ffd23f'); } } x.save(); x.globalAlpha = L.vis === 'clear' ? .35 : .55; const hl = patch(-.5, .1, .02, .09); if (hl) poly(hl, '#ffffff'); x.restore();
          if (L.vis === 'mirror') { x.save(); x.globalAlpha = .45; const h2 = patch(.15, .6, -.2, -.05); if (h2) poly(h2, '#d48cff'); x.restore(); } } }
      x.restore();
      // shell rim around the opening
      x.strokeStyle = shade(hel, -70); x.lineWidth = .7 * k; x.beginPath(); face.forEach((q2, i) => i ? x.lineTo(q2[0], q2[1]) : x.moveTo(q2[0], q2[1])); x.closePath(); x.stroke();
    }
    if (facing >= -.1) bars();
  });

  items.sort((a, b) => a.d - b.d || a.i - b.i).forEach(it => it.f());
}
const lumOf = h => { const n = parseInt(h.slice(1, 7), 16); return .299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255); };

G.RIG = { rig, solve, bodyOf, POSES, U, motion, lerpP, BUILD: 'h33' };
G.rig = rig;
})(typeof window !== 'undefined' ? window : globalThis);
