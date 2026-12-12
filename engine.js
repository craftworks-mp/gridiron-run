// Gridiron Run — sim engine. Pure logic, no drawing: the renderer only reads the events it returns.
// Every rating feeds a mechanic the renderer can show (pocket clock, separation, lane width, catch odds).
(function (root) {
  'use strict';
  // ---------- rng ----------
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sig = x => 1 / (1 + Math.exp(-x));
  function gauss(R) { let u = 0, v = 0; while (!u) u = R(); v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const pick = (R, arr) => arr[Math.floor(R() * arr.length)];
  function wpick(R, items, w) { const t = w.reduce((a, b) => a + b, 0); let x = R() * t; for (let i = 0; i < items.length; i++) { x -= w[i]; if (x <= 0) return items[i]; } return items[items.length - 1]; }

  // ---------- data access ----------
  const TC = ['ol', 'pb', 'rb', 'off', 'dfn', 'rush', 'cov', 'rund', 'ppg', 'papg', 'w', 'l', 'passRate', 'deep'];
  const DIFF = { // our defense base, opponent boost, payout multiplier
    rookie: { d: 76, opp: -2, pay: 0.6, label: 'Rookie' }, pro: { d: 70, opp: 2, pay: 1, label: 'Pro' },
    allpro: { d: 65, opp: 5, pay: 1.5, label: 'All-Pro' }, legend: { d: 60, opp: 8, pay: 2.2, label: 'Legend' },
    hof: { d: 56, opp: 11, pay: 3, label: 'Hall of Fame' } };
  // Build H1: opponents get tougher by season section (games 1-5, 6-9, 10-13, 14-17) and again in the playoffs
  const RAMP = [0, 1, 2, 3], RAMP_PO = 4;
  // expansion start: a fresh run opens rusty and earns readiness back during the season (prestige starts it higher)
  const readyPen = r => ({ off: Math.round(6 * (1 - Math.min(100, r) / 100)), def: Math.round(4 * (1 - Math.min(100, r) / 100)) });
  const HALF = [['air', 'Open it up', '+3 route & speed (WR/TE), +2 QB arm, more deep shots'], ['pound', 'Lean on the run', '+3 RB burst & power, +3 run block, more runs'],
    ['protect', 'Max protect', '+4 pass block, +2 QB accuracy'], ['cover', 'Tighten coverage', '+4 coverage, -2 run D'], ['box', 'Load the box', '+4 run D, +2 pass rush, -2 coverage']];
  const ERAS = [{ id: '1990s', from: 1999, to: 1999 }, { id: '2000s', from: 2000, to: 2009 }, { id: '2010s', from: 2010, to: 2019 }, { id: '2020s', from: 2020, to: 2029 }];

  function Engine(DATA) {
    const teamSeason = (fk, s) => { const t = DATA.teams[fk]; const a = t && t.seasons[s]; if (!a) return null; const o = { fk, season: +s, city: t.city }; TC.forEach((c, i) => o[c] = a[i]); return o; };
    // Madden-style scale: the data grades each season on a curve (top ~10% at 89+), so ratings above 70 are squeezed:
    // average starter ~72-76, Pro Bowl season ~84, true elite 88-92. A 99 never comes from a draft alone.
    const cmp = x => x <= 70 ? x : Math.round(70 + (x - 70) * 0.75);
    const PH = DATA.phys || [];
    const P = DATA.players.map((p, i) => { const o = { name: p[0], pos: p[1], season: p[2], fk: p[3], ovr: cmp(p[4]) }; const ph = PH[i]; if (ph) { o.num = ph[0]; o.ht = ph[1]; o.wt = ph[2]; } DATA.attrs[p[1]].forEach((k, i) => o[k] = cmp(p[5 + i])); return o; });
    const byTeamSeason = {}; P.forEach(p => (byTeamSeason[p.fk + p.season] = byTeamSeason[p.fk + p.season] || []).push(p));
    const allTS = []; Object.keys(DATA.teams).forEach(fk => Object.keys(DATA.teams[fk].seasons).forEach(s => allTS.push(teamSeason(fk, s))));
    // ---------- realism pass (12/11): real lines, play library, snap timeline ----------
    // lines.json (tools/build_lines.py): five real starting OL + four front DL per franchise-season, plus offensive tendencies
    let LINES = DATA.lines || null;
    if (!LINES && typeof require === 'function') { try { LINES = require('./lines.json').t; } catch (e) { LINES = null; } }
    const lineOf = (fk, s) => (LINES && fk && LINES[fk] && LINES[fk][s]) || null;
    const OL5 = (fk, s) => { const l = lineOf(fk, s); return l ? l.ol.map(o => ({ name: o[0], spot: o[1], num: o[2], ht: o[3], wt: o[4], pb: cmp(o[5]), rb: cmp(o[6]), starts: o[7] })) : null; };
    const DL4 = (fk, s) => { const l = lineOf(fk, s); return l ? l.dl.map(d => ({ name: d[0], pos: d[1], num: d[2], ht: d[3], wt: d[4], rush: cmp(d[5]), run: cmp(d[6]), sacks: d[7] })) : null; };
    const DB6 = (fk, s) => { const l = lineOf(fk, s); return l && l.db && l.db.length >= 6 ? l.db.map(d => ({ name: d[0], pos: d[1], num: d[2], ht: d[3], wt: d[4] })) : null; }; // Update 1: 2 CB, 2 S, 2 LB (tools/build_secondary.py)
    const TN = (fk, s) => { const l = lineOf(fk, s); return l && l.tn && l.tn.length ? l.tn : null; };
    const OLS = ['LT', 'LG', 'C', 'RG', 'RT'];
    // routes: depth (yd) and break time (s from the snap); 'block' stays in to protect
    const RT = { flat: [2, 1.2], swing: [1, 1.1], screen: [-1, 1.2], bubble: [0, 0.8], slant: [5, 1.3], hitch: [5, 1.4], stick: [6, 1.6], drag: [4, 1.6], whip: [6, 2.0], angle: [6, 1.9], out: [7, 1.9], sit: [8, 1.9], curl: [11, 2.2], dig: [13, 2.5], comeback: [14, 2.7], cross: [16, 2.8], seam: [22, 2.9], post: [20, 3.0], corner: [20, 3.1], wheel: [18, 3.1], fade: [25, 3.2], go: [30, 3.3], block: [0, 0] };
    const LATE = { cross: 1, drag: 1, dig: 1, whip: 1, angle: 1, sit: 1 }; // routes that can uncover late (QB re-checks them)
    // play library: f formation, r routes by slot [WR1, WR2, TE, FLEX, RB], p designed progression, t tags (scheme weights)
    // pass tags: q quick game, m middle of the field, v vertical, s spread/shotgun, u under center, x screen
    const PP = (id, n, c, f, r, p, t) => ({ id, n, c, f, r: { WR1: r[0], WR2: r[1], TE: r[2], FLEX: r[3], RB: r[4] }, p, t });
    // run tags: i inside, o outside, e edge, g gap (pull), z zone, s shotgun, u under center, h short yardage
    const RP = (id, n, c, f, hole, t) => ({ id, n, c, f, hole, t });
    const PLAYS = [
      // quick game / West Coast (short)
      PP('slant_flat', 'Slant-Flat', 'short', 'gun', ['slant', 'slant', 'flat', 'flat', 'block'], ['WR1', 'TE', 'FLEX'], 'qs'),
      PP('stick', 'Stick', 'short', 'trips', ['go', 'stick', 'flat', 'stick', 'swing'], ['FLEX', 'TE', 'RB'], 'qs'),
      PP('quick_out', 'Quick Out', 'short', 'gun', ['out', 'out', 'sit', 'out', 'block'], ['WR2', 'WR1', 'TE'], 'qs'),
      PP('hitch_seam', 'Hitch-Seam', 'short', 'gun', ['hitch', 'hitch', 'seam', 'hitch', 'flat'], ['WR1', 'WR2', 'RB'], 'qs'),
      PP('mesh', 'Mesh', 'short', 'gun', ['corner', 'drag', 'drag', 'sit', 'flat'], ['WR2', 'TE', 'FLEX', 'RB'], 'qms'),
      PP('shallow', 'Shallow Cross', 'short', 'single', ['dig', 'drag', 'sit', 'go', 'flat'], ['WR2', 'WR1', 'TE'], 'qmu'),
      PP('drive', 'Drive', 'short', 'gun', ['dig', 'drag', 'flat', 'go', 'block'], ['WR2', 'WR1', 'TE'], 'qms'),
      PP('snag', 'Snag', 'short', 'trips', ['go', 'sit', 'corner', 'flat', 'block'], ['WR2', 'FLEX', 'TE'], 'qs'),
      PP('spacing', 'Spacing', 'short', 'empty', ['hitch', 'sit', 'hitch', 'flat', 'out'], ['WR2', 'TE', 'RB'], 'qs'),
      PP('curl_flat', 'Curl-Flat', 'short', 'single', ['curl', 'curl', 'flat', 'flat', 'block'], ['WR1', 'TE', 'WR2'], 'qu'),
      PP('dbl_slant', 'Double Slants', 'short', 'gun', ['slant', 'slant', 'block', 'slant', 'flat'], ['WR1', 'FLEX', 'WR2'], 'qms'),
      PP('y_option', 'Y-Option', 'short', 'gun', ['go', 'go', 'sit', 'out', 'flat'], ['TE', 'FLEX', 'RB'], 'qms'),
      PP('texas', 'Texas', 'short', 'single', ['go', 'curl', 'seam', 'out', 'angle'], ['RB', 'WR2', 'TE'], 'qmu'),
      PP('hank', 'Hank', 'short', 'gun', ['curl', 'curl', 'curl', 'curl', 'flat'], ['WR1', 'WR2', 'FLEX'], 'qs'),
      PP('levels_q', 'Levels', 'short', 'trips', ['go', 'dig', 'drag', 'sit', 'block'], ['TE', 'WR2', 'FLEX'], 'qms'),
      PP('flat_wheel', 'Flat-Wheel', 'short', 'gun', ['go', 'slant', 'flat', 'out', 'wheel'], ['FLEX', 'WR2', 'TE'], 'qs'),
      PP('bubble', 'Bubble Screen', 'short', 'trips', ['go', 'block', 'block', 'bubble', 'block'], ['FLEX'], 'qxs'),
      PP('rb_screen', 'RB Screen', 'short', 'gun', ['go', 'go', 'drag', 'go', 'screen'], ['RB'], 'xs'),
      PP('tunnel', 'Tunnel Screen', 'short', 'trips', ['screen', 'go', 'block', 'block', 'block'], ['WR1'], 'xs'),
      PP('te_screen', 'TE Screen', 'short', 'single', ['go', 'go', 'screen', 'go', 'block'], ['TE'], 'xu'),
      PP('swing_curl', 'Swing-Curl', 'short', 'iform', ['curl', 'out', 'flat', 'curl', 'swing'], ['WR1', 'RB', 'TE'], 'qu'),
      PP('choice', 'Choice', 'short', 'empty', ['go', 'slant', 'sit', 'whip', 'out'], ['FLEX', 'TE', 'WR2'], 'qms'),
      PP('rail', 'Rail', 'short', 'gun', ['curl', 'dig', 'drag', 'go', 'wheel'], ['WR2', 'TE', 'RB'], 'qs'),
      PP('stick_nod', 'Stick-Draw', 'short', 'single', ['hitch', 'hitch', 'stick', 'flat', 'block'], ['TE', 'WR1', 'FLEX'], 'qu'),
      // play-action / boot (pa)
      PP('pa_flood', 'Boot Flood', 'pa', 'single', ['go', 'cross', 'out', 'corner', 'flat'], ['TE', 'WR2', 'RB'], 'pmu'),
      PP('pa_dig', 'PA Dig', 'pa', 'iform', ['dig', 'post', 'drag', 'go', 'block'], ['WR1', 'TE', 'WR2'], 'pmu'),
      PP('pa_yankee', 'Yankee', 'pa', 'iform', ['post', 'cross', 'block', 'go', 'block'], ['WR2', 'WR1'], 'pvu'),
      PP('pa_cross', 'PA Crossers', 'pa', 'single', ['cross', 'cross', 'flat', 'go', 'block'], ['WR1', 'WR2', 'TE'], 'pmu'),
      PP('pa_leak', 'TE Leak', 'pa', 'single', ['post', 'dig', 'cross', 'go', 'flat'], ['TE', 'WR2', 'RB'], 'pu'),
      PP('pa_sail', 'PA Sail', 'pa', 'single', ['go', 'out', 'corner', 'curl', 'flat'], ['TE', 'WR2', 'RB'], 'pu'),
      PP('pa_shot', 'PA Shot Post', 'pa', 'iform', ['post', 'go', 'block', 'dig', 'block'], ['WR1', 'FLEX'], 'pvu'),
      PP('boot_drag', 'Bootleg Drag', 'pa', 'single', ['comeback', 'drag', 'corner', 'go', 'flat'], ['WR2', 'TE', 'RB'], 'pmu'),
      PP('naked', 'Naked Boot', 'pa', 'iform', ['go', 'cross', 'flat', 'dig', 'block'], ['TE', 'WR2', 'FLEX'], 'pu'),
      PP('pa_seam', 'PA Seam', 'pa', 'single', ['curl', 'curl', 'seam', 'seam', 'flat'], ['TE', 'FLEX', 'WR1'], 'pvu'),
      PP('pa_comeback', 'PA Comeback', 'pa', 'iform', ['comeback', 'comeback', 'drag', 'go', 'block'], ['WR1', 'WR2', 'TE'], 'pu'),
      PP('pa_over', 'Deep Over', 'pa', 'single', ['go', 'cross', 'dig', 'curl', 'block'], ['WR2', 'TE', 'FLEX'], 'pmu'),
      PP('pa_corner', 'PA Corner', 'pa', 'single', ['corner', 'post', 'flat', 'dig', 'block'], ['WR1', 'FLEX', 'TE'], 'pu'),
      PP('pa_wheel', 'PA Wheel', 'pa', 'iform', ['post', 'dig', 'drag', 'go', 'wheel'], ['RB', 'WR2', 'WR1'], 'pu'),
      PP('rpo_glance', 'RPO Glance', 'pa', 'gun', ['post', 'bubble', 'block', 'slant', 'block'], ['WR1', 'FLEX'], 'pms'),
      PP('rpo_stick', 'RPO Stick', 'pa', 'trips', ['hitch', 'stick', 'block', 'bubble', 'block'], ['WR2', 'FLEX', 'WR1'], 'ps'),
      PP('pa_gun_dig', 'Gun PA Dig', 'pa', 'gun', ['dig', 'go', 'seam', 'drag', 'block'], ['WR1', 'TE', 'FLEX'], 'pms'),
      // vertical / Air Coryell / spread shots (deep)
      PP('four_verts', 'Four Verticals', 'deep', 'gun', ['go', 'go', 'seam', 'seam', 'flat'], ['TE', 'FLEX', 'WR1', 'RB'], 'vs'),
      PP('dagger', 'Dagger', 'deep', 'trips', ['dig', 'go', 'seam', 'go', 'block'], ['TE', 'WR1', 'WR2'], 'vms'),
      PP('mills', 'Mills', 'deep', 'single', ['post', 'dig', 'curl', 'go', 'block'], ['WR1', 'WR2', 'TE'], 'vmu'),
      PP('smash', 'Smash', 'deep', 'gun', ['hitch', 'corner', 'corner', 'hitch', 'flat'], ['WR2', 'TE', 'WR1'], 'vs'),
      PP('sail', 'Sail', 'deep', 'single', ['go', 'out', 'corner', 'curl', 'flat'], ['TE', 'WR2', 'WR1'], 'vu'),
      PP('y_cross', 'Y-Cross', 'deep', 'gun', ['go', 'curl', 'cross', 'post', 'flat'], ['TE', 'FLEX', 'RB'], 'vms'),
      PP('post_wheel', 'Post-Wheel', 'deep', 'trips', ['go', 'post', 'drag', 'wheel', 'block'], ['WR2', 'FLEX', 'TE'], 'vs'),
      PP('go_go', 'Go-Go', 'deep', 'single', ['go', 'go', 'block', 'curl', 'block'], ['WR1', 'WR2', 'FLEX'], 'vu'),
      PP('sluggo', 'Sluggo', 'deep', 'gun', ['go', 'slant', 'seam', 'out', 'block'], ['WR1', 'TE', 'WR2'], 'vs'),
      PP('scissors', 'Scissors', 'deep', 'single', ['post', 'corner', 'flat', 'dig', 'block'], ['WR1', 'WR2', 'FLEX'], 'vu'),
      PP('hi_lo', 'Hi-Lo Cross', 'deep', 'gun', ['cross', 'drag', 'seam', 'go', 'flat'], ['WR1', 'WR2', 'TE'], 'vms'),
      PP('seattle', 'Seattle', 'deep', 'empty', ['go', 'go', 'seam', 'out', 'seam'], ['FLEX', 'TE', 'WR1'], 'vs'),
      PP('dig_post', 'Dig-Post', 'deep', 'gun', ['dig', 'post', 'drag', 'go', 'flat'], ['WR2', 'WR1', 'TE'], 'vms'),
      PP('comeback_go', 'Comeback-Go', 'deep', 'single', ['comeback', 'go', 'seam', 'curl', 'block'], ['WR2', 'TE', 'WR1'], 'vu'),
      PP('fade_seam', 'Fade-Seam', 'deep', 'trips', ['fade', 'seam', 'out', 'go', 'block'], ['TE', 'WR1', 'FLEX'], 'vs'),
      PP('levels_d', 'Deep Levels', 'deep', 'gun', ['dig', 'cross', 'drag', 'go', 'flat'], ['WR2', 'WR1', 'TE'], 'vms'),
      // runs: inside (run_in)
      RP('iz', 'Inside Zone', 'run_in', 'single', 'B', 'iz'),
      RP('iz_gun', 'Gun Inside Zone', 'run_in', 'gun', 'B', 'izs'),
      RP('split_zone', 'Split Zone', 'run_in', 'single', 'A', 'izu'),
      RP('duo', 'Duo', 'run_in', 'iform', 'A', 'iu'),
      RP('power', 'Power', 'run_in', 'iform', 'B', 'igu'),
      RP('counter', 'Counter', 'run_in', 'single', 'B', 'ig'),
      RP('counter_gt', 'Counter GT', 'run_in', 'gun', 'C', 'igs'),
      RP('trap', 'Trap', 'run_in', 'single', 'A', 'igu'),
      RP('iso', 'Iso', 'run_in', 'iform', 'A', 'iu'),
      RP('draw', 'Draw', 'run_in', 'gun', 'A', 'is'),
      RP('delay', 'Delay', 'run_in', 'empty', 'A', 'is'),
      RP('dive', 'Dive', 'run_in', 'jumbo', 'A', 'ihu'),
      RP('gl_lead', 'Goal-Line Lead', 'run_in', 'jumbo', 'B', 'ihgu'),
      RP('wham', 'Wham', 'run_in', 'single', 'A', 'igu'),
      RP('power_read', 'Power Read', 'run_in', 'gun', 'B', 'igs'),
      // runs: outside (run_out)
      RP('oz', 'Outside Zone', 'run_out', 'single', 'C', 'ozu'),
      RP('wide_zone', 'Wide Zone', 'run_out', 'gun', 'D', 'ozs'),
      RP('stretch', 'Stretch', 'run_out', 'iform', 'D', 'ozu'),
      RP('toss', 'Toss', 'run_out', 'iform', 'E', 'oeu'),
      RP('pin_pull', 'Pin-Pull Sweep', 'run_out', 'single', 'E', 'oegu'),
      RP('crack_toss', 'Crack Toss', 'run_out', 'trips', 'E', 'oes'),
      RP('lead_sweep', 'Lead Sweep', 'run_out', 'iform', 'D', 'oegu'),
      RP('buck_sweep', 'Buck Sweep', 'run_out', 'single', 'D', 'ogu'),
      RP('oz_gun', 'Gun Outside Zone', 'run_out', 'gun', 'C', 'ozs'),
      RP('pitch', 'Quick Pitch', 'run_out', 'gun', 'E', 'oes'),
      RP('jumbo_toss', 'Heavy Toss', 'run_out', 'jumbo', 'D', 'ohu'),
      // ---- playbook v1 (12/11): more families and formations (pistol, bunch, ace 2-TE, split backs) ----
      // quick game: Erhardt-Perkins, Air Raid, West Coast, screens
      PP('ghost', 'Ghost', 'short', 'trips', ['slant', 'go', 'flat', 'out', 'block'], ['FLEX', 'TE', 'WR1'], 'qs'),
      PP('spot', 'Spot', 'short', 'bunch', ['slant', 'corner', 'flat', 'sit', 'swing'], ['FLEX', 'TE', 'WR2'], 'qs'),
      PP('dragon', 'Dragon', 'short', 'ace', ['slant', 'slant', 'flat', 'flat', 'block'], ['WR2', 'TE', 'FLEX'], 'qu'),
      PP('y_stick', 'Y-Stick', 'short', 'gun', ['go', 'go', 'stick', 'flat', 'flat'], ['TE', 'FLEX', 'RB'], 'qs'),
      PP('rb_option', 'RB Option', 'short', 'gun', ['go', 'dig', 'seam', 'go', 'sit'], ['RB', 'WR2', 'TE'], 'qms'),
      PP('ole', 'Ole', 'short', 'trips', ['go', 'go', 'whip', 'sit', 'flat'], ['TE', 'FLEX', 'RB'], 'qs'),
      PP('swirl', 'H-Swirl', 'short', 'single', ['out', 'out', 'sit', 'whip', 'flat'], ['FLEX', 'TE', 'WR1'], 'qu'),
      PP('juke', 'Juke', 'short', 'trips', ['curl', 'go', 'flat', 'whip', 'block'], ['FLEX', 'TE', 'WR1'], 'qms'),
      PP('now_screen', 'Now Screen', 'short', 'gun', ['bubble', 'go', 'block', 'go', 'block'], ['WR1'], 'qxs'),
      PP('jailbreak', 'Jailbreak Screen', 'short', 'gun', ['block', 'go', 'block', 'screen', 'block'], ['FLEX'], 'xs'),
      PP('slip_screen', 'Slip Screen', 'short', 'single', ['go', 'go', 'block', 'go', 'screen'], ['RB'], 'xu'),
      PP('middle_screen', 'Middle Screen', 'short', 'gun', ['go', 'go', 'go', 'block', 'screen'], ['RB'], 'xs'),
      PP('bunch_mesh', 'Bunch Mesh', 'short', 'bunch', ['drag', 'corner', 'drag', 'sit', 'flat'], ['TE', 'WR1', 'FLEX', 'RB'], 'qms'),
      PP('pistol_stick', 'Pistol Stick', 'short', 'pistol', ['go', 'stick', 'flat', 'stick', 'block'], ['FLEX', 'TE', 'WR2'], 'qs'),
      PP('banana', 'Banana', 'short', 'split', ['go', 'out', 'seam', 'angle', 'flat'], ['FLEX', 'RB', 'WR2'], 'qs'),
      PP('split_flood', 'Split Flood', 'short', 'split', ['go', 'out', 'sit', 'flat', 'swing'], ['FLEX', 'TE', 'RB'], 'qs'),
      PP('shallow_wheel', 'Shallow-Wheel', 'short', 'gun', ['drag', 'go', 'sit', 'dig', 'wheel'], ['WR1', 'RB', 'TE'], 'qms'),
      PP('quick_hitch', 'All Hitch', 'short', 'empty', ['hitch', 'hitch', 'hitch', 'hitch', 'hitch'], ['WR1', 'WR2', 'FLEX'], 'qs'),
      PP('snag_rub', 'Snag Rub', 'short', 'bunch', ['go', 'sit', 'flat', 'corner', 'block'], ['FLEX', 'TE', 'WR2'], 'qs'),
      PP('ace_spacing', 'Ace Spacing', 'short', 'ace', ['hitch', 'sit', 'flat', 'sit', 'block'], ['TE', 'FLEX', 'WR2'], 'qu'),
      PP('stick_out', 'Stick-Out', 'short', 'ace', ['out', 'stick', 'stick', 'flat', 'block'], ['TE', 'FLEX', 'WR1'], 'qu'),
      PP('x_levels', 'X-Levels', 'short', 'gun', ['dig', 'go', 'go', 'drag', 'flat'], ['FLEX', 'WR1', 'RB'], 'qms'),
      PP('bunch_flat', 'Bunch Flat-Seam', 'short', 'bunch', ['curl', 'out', 'seam', 'flat', 'block'], ['FLEX', 'WR2', 'TE'], 'qs'),
      // play-action, boot, RPO
      PP('pa_drift', 'PA Drift', 'pa', 'single', ['slant', 'go', 'drag', 'go', 'block'], ['WR1', 'TE', 'WR2'], 'pmu'),
      PP('burner', 'Burner', 'pa', 'iform', ['cross', 'go', 'drag', 'flat', 'block'], ['WR1', 'TE', 'WR2'], 'pvmu'),
      PP('boot_screen', 'Boot Screen', 'pa', 'single', ['go', 'go', 'block', 'go', 'screen'], ['RB'], 'pxu'),
      PP('jet_post', 'Jet Fake Post', 'pa', 'ace', ['post', 'dig', 'flat', 'go', 'block'], ['WR1', 'WR2', 'TE'], 'pvu'),
      PP('pa_shallow', 'PA Shallow', 'pa', 'single', ['dig', 'drag', 'go', 'curl', 'flat'], ['WR1', 'WR2', 'RB'], 'pmu'),
      PP('rpo_bubble', 'RPO Bubble', 'pa', 'gun', ['go', 'go', 'block', 'bubble', 'block'], ['FLEX'], 'ps'),
      PP('rpo_now', 'RPO Now', 'pa', 'trips', ['bubble', 'go', 'block', 'hitch', 'block'], ['WR1', 'FLEX'], 'ps'),
      PP('rpo_slant', 'RPO Slant', 'pa', 'pistol', ['slant', 'slant', 'block', 'go', 'block'], ['WR1', 'WR2'], 'pms'),
      PP('rpo_seam', 'RPO Seam', 'pa', 'gun', ['go', 'go', 'seam', 'bubble', 'block'], ['TE', 'FLEX'], 'pms'),
      PP('duo_pop', 'Duo Pop Pass', 'pa', 'ace', ['hitch', 'hitch', 'seam', 'seam', 'block'], ['TE', 'FLEX', 'WR1'], 'pmu'),
      PP('pa_y_flat', 'PA Y-Flat', 'pa', 'jumbo', ['go', 'go', 'flat', 'block', 'block'], ['TE', 'WR1'], 'pu'),
      PP('gl_leak', 'Goal-Line Leak', 'pa', 'jumbo', ['go', 'block', 'cross', 'flat', 'block'], ['TE', 'FLEX'], 'pu'),
      PP('keeper', 'Keeper Comeback', 'pa', 'ace', ['comeback', 'go', 'cross', 'flat', 'block'], ['WR1', 'TE', 'FLEX'], 'pu'),
      PP('pistol_pa', 'Pistol PA Dig', 'pa', 'pistol', ['dig', 'post', 'seam', 'drag', 'block'], ['WR1', 'WR2', 'TE'], 'pms'),
      PP('split_pa', 'Split Flow PA', 'pa', 'split', ['post', 'dig', 'cross', 'flat', 'block'], ['WR2', 'TE', 'FLEX'], 'pms'),
      PP('max_shot', 'Max-Protect Shot', 'pa', 'ace', ['go', 'post', 'block', 'block', 'block'], ['WR2', 'WR1'], 'pvu'),
      PP('fake_toss', 'Fake Toss Pass', 'pa', 'iform', ['corner', 'post', 'flat', 'flat', 'block'], ['TE', 'WR1', 'WR2'], 'pu'),
      // vertical / Coryell
      PP('divide', 'Divide', 'deep', 'gun', ['curl', 'curl', 'seam', 'seam', 'flat'], ['TE', 'FLEX', 'RB'], 'vms'),
      PP('bang8', 'Bang 8 Post', 'deep', 'single', ['post', 'curl', 'seam', 'out', 'block'], ['WR1', 'TE', 'FLEX'], 'vu'),
      PP('go_seam', 'Go-Seam', 'deep', 'trips', ['go', 'go', 'seam', 'seam', 'block'], ['FLEX', 'TE', 'WR1'], 'vs'),
      PP('bench', 'Deep Comeback', 'deep', 'ace', ['comeback', 'comeback', 'seam', 'sit', 'block'], ['WR2', 'WR1', 'TE'], 'vu'),
      PP('y_corner', 'Y-Corner', 'deep', 'gun', ['dig', 'go', 'corner', 'sit', 'flat'], ['TE', 'WR1', 'RB'], 'vms'),
      PP('bunch_post', 'Bunch Corner-Post', 'deep', 'bunch', ['go', 'post', 'corner', 'flat', 'block'], ['TE', 'WR2', 'FLEX'], 'vs'),
      PP('x_post', 'X Post Shot', 'deep', 'pistol', ['post', 'go', 'dig', 'drag', 'block'], ['WR1', 'TE', 'WR2'], 'vms'),
      PP('deep_flood', 'Deep Flood', 'deep', 'trips', ['curl', 'go', 'corner', 'out', 'flat'], ['TE', 'FLEX', 'WR2'], 'vs'),
      PP('slot_wheel', 'Slot Wheel', 'deep', 'gun', ['go', 'post', 'seam', 'wheel', 'flat'], ['FLEX', 'WR2', 'TE'], 'vs'),
      PP('split_verts', 'Split Backs Verts', 'deep', 'split', ['go', 'go', 'seam', 'wheel', 'wheel'], ['TE', 'FLEX', 'RB'], 'vs'),
      PP('ace_mills', 'Ace Mills', 'deep', 'ace', ['dig', 'post', 'seam', 'seam', 'block'], ['WR2', 'WR1', 'TE'], 'vmu'),
      PP('empty_smash', 'Empty Smash', 'deep', 'empty', ['hitch', 'corner', 'corner', 'hitch', 'hitch'], ['TE', 'WR2', 'RB'], 'vs'),
      PP('back_shoulder', 'Back-Shoulder Fade', 'deep', 'single', ['fade', 'fade', 'sit', 'block', 'block'], ['WR1', 'WR2', 'TE'], 'vu'),
      // runs: inside
      RP('pistol_iz', 'Pistol Inside Zone', 'run_in', 'pistol', 'B', 'izs'),
      RP('zone_read', 'Zone Read', 'run_in', 'gun', 'B', 'izs'),
      RP('dart', 'Dart', 'run_in', 'single', 'B', 'igu'),
      RP('lead_draw', 'Lead Draw', 'run_in', 'iform', 'A', 'iu'),
      RP('ace_duo', 'Ace Duo', 'run_in', 'ace', 'A', 'iu'),
      RP('pistol_power', 'Pistol Power', 'run_in', 'pistol', 'B', 'igs'),
      RP('split_counter', 'Split-Back Counter', 'run_in', 'split', 'C', 'igs'),
      RP('ace_iso', 'Ace Iso', 'run_in', 'ace', 'A', 'iu'),
      RP('gun_trap', 'Gun Trap', 'run_in', 'gun', 'A', 'igs'),
      RP('mid_zone', 'Mid Zone', 'run_in', 'single', 'C', 'izu'),
      RP('gl_iso', 'Goal-Line Iso', 'run_in', 'jumbo', 'A', 'ihu'),
      RP('bunch_draw', 'Bunch Draw', 'run_in', 'bunch', 'A', 'is'),
      // runs: outside
      RP('jet_sweep', 'Jet Sweep', 'run_out', 'ace', 'E', 'oeu'),
      RP('pistol_stretch', 'Pistol Stretch', 'run_out', 'pistol', 'D', 'ozs'),
      RP('ace_oz', 'Ace Outside Zone', 'run_out', 'ace', 'C', 'ozu'),
      RP('split_toss', 'Split Toss', 'run_out', 'split', 'E', 'oes'),
      RP('bunch_toss', 'Bunch Crack Toss', 'run_out', 'bunch', 'E', 'oes'),
      RP('power_sweep', 'Power Sweep', 'run_out', 'iform', 'E', 'oegu'),
      RP('wz_weak', 'Wide Zone Weak', 'run_out', 'single', 'D', 'ozu'),
      RP('gl_sweep', 'Goal-Line Sweep', 'run_out', 'jumbo', 'E', 'ohgu'),
    ];
    const PLAY = {}; PLAYS.forEach(p => PLAY[p.id] = p);
    const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
    // a team-season's playbook: weights from its real tendencies (play-by-play) + a seeded taste per team-season, never the last few calls again
    function pickPlay(R, call, st, side) {
      const tn = side && side.tn, tag = side && side.tag || '', recent = side && side.recent || [], book = side && side.book;
      const g = tn ? tn[0] : 0.45, inside = tn ? tn[2] : 0.5, edge = tn ? tn[3] : 0.2, shortP = tn ? tn[4] : 0.42, deepP = tn ? tn[5] : 0.11, mid = tn ? tn[6] : 0.22;
      let pool = PLAYS.filter(p => p.c === call && (!book || book.includes(p.id)));
      if (!pool.length) pool = PLAYS.filter(p => p.c === call);
      const shortY = st.togo <= 2 || st.yl >= 95, rz = st.yl >= 85;
      const w = pool.map(p => {
        const t = p.t; let x = 1;
        x *= t.includes('s') ? 0.4 + 1.3 * g : t.includes('u') ? 0.4 + 1.3 * (1 - g) : 1;
        if (p.c === 'run_in' || p.c === 'run_out') { x *= t.includes('i') ? 0.5 + inside : 0.5 + (1 - inside); if (t.includes('e')) x *= 0.5 + 2.5 * edge; if (t.includes('h')) x *= shortY ? 4 : 0.25; if (shortY && t.includes('g')) x *= 1.5; }
        else { if (t.includes('q')) x *= 0.5 + 1.4 * shortP; if (t.includes('m')) x *= 0.5 + 2.4 * mid; if (t.includes('v')) x *= 0.5 + 4 * deepP; if (t.includes('x')) x *= rz ? 0.3 : 1; if (rz && Object.values(p.r).some(r => r === 'go' || r === 'fade' || r === 'post')) x *= 0.6; }
        x *= 0.55 + 0.9 * hashS(tag + p.id); // this team-season's taste
        const k = recent.indexOf(p.id); if (k >= 0) x *= k >= recent.length - 3 ? 0.05 : 0.35;
        return Math.max(0.001, x);
      });
      const p = wpick(R, pool, w); if (side && side.recent) { side.recent.push(p.id); if (side.recent.length > 8) side.recent.shift(); }
      return side && side.mod && side.mod[p.id] ? side.mod[p.id] : p;
    }
    // ---------- playbook v1 (12/11): owned plays, gameday set, route swaps + primary read, familiarity ----------
    // 30 core plays everyone owns (every family and call type); the rest come from packs and achievements
    const STARTER = ['slant_flat', 'stick', 'quick_out', 'mesh', 'curl_flat', 'spacing', 'dbl_slant', 'bubble', 'rb_screen',
      'pa_flood', 'pa_dig', 'naked', 'rpo_glance', 'pa_cross', 'four_verts', 'dagger', 'smash', 'post_wheel', 'mills',
      'iz', 'power', 'counter', 'draw', 'dive', 'iso', 'oz', 'toss', 'stretch', 'pin_pull', 'jumbo_toss'];
    const CALLS = ['run_in', 'run_out', 'short', 'pa', 'deep'];
    const BOOK_SIZES = [10, 12, 14];
    // a balanced gameday set: share per call type for each size (runs ~40%, like the league)
    const BOOK_MIX = { 10: { run_in: 2, run_out: 2, short: 3, pa: 1, deep: 2 }, 12: { run_in: 3, run_out: 2, short: 4, pa: 1, deep: 2 }, 14: { run_in: 3, run_out: 2, short: 5, pa: 1, deep: 3 } }; // extra slots go where the calls are (short ~25 a game, deep ~10)
    const bookCheck = (book, size) => { const missing = CALLS.filter(c => !book.some(id => PLAY[id] && PLAY[id].c === c)); return { ok: book.length === size && !missing.length, missing, n: book.length }; };
    // fills a gameday set from owned plays: best fits for the team-season's tendencies, one call type at a time
    function autoBook(owned, size, tn, tag) {
      const mix = BOOK_MIX[size] || BOOK_MIX[10], out = [];
      for (const c of CALLS) {
        const st = { togo: 10, yl: 50 }, R0 = rng(hashS((tag || 'auto') + c) * 1e9 | 0), side = { tn, tag: tag || 'auto', recent: [] };
        const pool = owned.filter(id => PLAY[id] && PLAY[id].c === c);
        for (let i = 0; i < mix[c] && pool.length; i++) { const p = pickPlay(R0, c, st, Object.assign({}, side, { book: pool.filter(id => !out.includes(id)) })); if (out.includes(p.id)) break; out.push(p.id); }
      }
      for (const id of owned) { if (out.length >= size) break; if (!out.includes(id)) out.push(id); }
      return out.slice(0, size);
    }
    // route swaps: 2-3 routes of the same kind (depth band) for that spot; screens and blocks stay fixed
    const RBAND = { quick: ['slant', 'hitch', 'stick', 'out', 'flat', 'drag'], mid: ['curl', 'dig', 'sit', 'whip', 'angle', 'comeback', 'cross'], deep: ['go', 'post', 'corner', 'seam', 'fade', 'wheel'], back: ['flat', 'swing', 'angle', 'wheel', 'sit'] };
    function routeAlts(id, slot) {
      const p = PLAY[id]; if (!p || !p.r) return [];
      const cur = p.r[slot]; if (!cur || cur === 'block' || cur === 'screen' || cur === 'bubble') return [];
      const band = slot === 'RB' ? RBAND.back : Object.values(RBAND).slice(0, 3).find(b => b.includes(cur)) || RBAND.mid;
      const d0 = RT[cur] ? RT[cur][0] : 8;
      return band.filter(r => r !== cur && RT[r]).sort((a, b) => Math.abs(RT[a][0] - d0) - Math.abs(RT[b][0] - d0)).slice(0, 3);
    }
    // your edits on one play: rt {slot: route}, pr = primary read slot; only legal swaps are kept
    function modPlay(id, ed) {
      const p = PLAY[id]; if (!p || !ed || !p.r) return null;
      const r = Object.assign({}, p.r); let ch = false;
      for (const s in ed.rt || {}) if (routeAlts(id, s).includes(ed.rt[s])) { r[s] = ed.rt[s]; ch = true; }
      let pr = p.p.slice(); const first = ed.pr;
      if (first && r[first] && r[first] !== 'block') { pr = [first, ...pr.filter(x => x !== first)]; ch = true; }
      return ch ? Object.assign({}, p, { r, p: pr, ed: true }) : null;
    }
    // familiarity: the defense starts sitting on a play you keep calling (1st and 2nd call free, then it adds up)
    // a gameday play is also repped all week (FAM_REP edge on every call), so a 12-play set lands about level with the old engine
    let FAM_K = 2, FAM_CAP = 6, FAM_REP = 3, FAM_FREE = 2, FAM_SET = { 12: 1.4, 14: 1.6 }; // 12/12 Chat D (tools/fam_tune.js 300 avg-roster Pro seasons): 10 / 12 / 14 plays win 41.0 / 43.5 / 45.4%
    // Chat D softened it (was K 4.5, cap 15, rep 8: per-snap swings of -8..+7 flattened small rating bumps); a bigger set now carries a flat variety edge (FAM_SET) and swings stay within -3..+3
    // (12/12 audit: the old famAdj changed `def` after dRush/dCov/dRun were already read, so it did nothing; famPen feeds them directly)
    function famPen(side, id, ev) {
      if (!side || !side.book || !side.used) return 0;
      const n = side.used[id] = (side.used[id] || 0) + 1, pen = Math.min(FAM_CAP, Math.max(0, n - FAM_FREE) * FAM_K) - FAM_REP - (FAM_SET[side.book.length] || 0);
      if (pen >= 1) ev.fam = +pen.toFixed(1);
      return pen;
    }
    // ---------- earning plays (12/11): rarity, pack rolls, achievement plays ----------
    // achievement plays are the more complex concepts (multi-level reads, exotic sets); they never drop from packs
    const ACH_PLAYS = ['y_cross', 'sluggo', 'divide', 'scissors', 'counter_gt', 'power_read', 'seattle', 'jet_sweep', 'zone_read', 'duo_pop', 'jet_post',
      'keeper', 'fake_toss', 'max_shot', 'jailbreak', 'hi_lo', 'bang8', 'deep_flood', 'back_shoulder', 'split_verts', 'rpo_seam'];
    const RAR_HI = /rpo|jet|divide|bang8|back_shoulder|max_shot|sluggo|scissors|seattle|jailbreak|fake_toss|keeper|zone_read|power_read|duo_pop|burner|wheel|swirl|juke/;
    const GHOST_I = PLAYS.findIndex(p => p.id === 'ghost'); // plays after this were the 12/11 scheme-family batch
    // core = starter; common = base concepts; rare = scheme specials; epic = exotic sets (pistol, bunch, split, empty) and signature concepts
    function playRar(id) {
      if (STARTER.includes(id)) return 'core'; if (ACH_PLAYS.includes(id)) return 'ach';
      const p = PLAY[id]; if (!p) return null; const i = PLAYS.indexOf(p), hi = ['pistol', 'bunch', 'split', 'empty'].includes(p.f) || RAR_HI.test(id);
      return i >= GHOST_I ? (hi ? 'epic' : 'rare') : (hi ? 'rare' : 'common');
    }
    const RAR_W = { std: { common: 60, rare: 30, epic: 10 }, gold: { common: 35, rare: 45, epic: 20 } };
    // one play from a pack: never one you own; a tier with nothing left passes its odds to the others; null = every pack play owned
    function rollPlay(R, owned, kind) {
      const W = RAR_W[kind] || RAR_W.std, left = r => PLAYS.filter(p => playRar(p.id) === r && !owned.includes(p.id));
      const tiers = Object.keys(W).filter(r => left(r).length); if (!tiers.length) return null;
      let x = R() * tiers.reduce((a, r) => a + W[r], 0), t = tiers[0]; for (const r of tiers) { x -= W[r]; if (x < 0) { t = r; break; } }
      const L = left(t); return { id: L[Math.floor(R() * L.length)].id, rar: t };
    }
    // the five-on-four (or more) up front: who blocks whom, ratings centred on the unit grades the engine already uses
    function lineUp(ol, front, pbU, rushU, rbU, runU) {
      const five = (ol.five && ol.five.length === 5 ? ol.five : OL5(ol.fk, ol.season)) || OLS.map(s => ({ name: '', spot: s, pb: ol.pb, rb: ol.rb }));
      const fr0 = front && front.length ? front.slice(0, 4) : [{ pos: 'DE' }, { pos: 'DT' }, { pos: 'DT' }, { pos: 'DE' }].map(f => Object.assign({ name: '', rush: rushU, run: runU }, f));
      const edge = fr0.filter(f => f.pos === 'DE' || f.pos === 'OLB'), inner = fr0.filter(f => !(f.pos === 'DE' || f.pos === 'OLB'));
      while (edge.length < 2 && inner.length) edge.push(inner.pop()); while (edge.length > 2) inner.push(edge.pop());
      const order = [edge[0], inner[0] || edge[1], inner[1] || inner[0], edge[1] || inner[0]]; // left edge, two inside, right edge (offense's view)
      const mPb = five.reduce((a, o) => a + o.pb, 0) / 5, mRb = five.reduce((a, o) => a + o.rb, 0) / 5;
      const mR = fr0.reduce((a, f) => a + (f.rush || rushU), 0) / fr0.length, mV = fr0.reduce((a, f) => a + (f.run || runU), 0) / fr0.length;
      const O = five.map(o => ({ name: o.name, spot: o.spot, num: o.num, wt: o.wt, pb: pbU + (o.pb - mPb), rb: rbU + (o.rb - mRb) }));
      const D = order.map(f => ({ name: f.name, pos: f.pos, num: f.num, wt: f.wt, rush: rushU + ((f.rush || rushU) - mR), run: runU + ((f.run || runU) - mV) }));
      // LT v left edge, LG v inside 1, RG v inside 2, RT v right edge, C helps the guard with the tougher man
      const m = [[0, 0], [1, 1], [3, 2], [4, 3]].map(([o, d]) => ({ o, d, pb: O[o].pb, rb: O[o].rb }));
      const help = D[1].rush >= D[2].rush ? 1 : 2; m[help].pb += 4; m[help].rb += 4; m[help].c = 1;
      return { O, D, m };
    }
    const cityOf = (fk, s) => DATA.teams[fk].city + (s ? '' : '');
    const eraOf = s => ERAS.find(e => s >= e.from && s <= e.to).id;
    // a spin's "era" is a single season now ('2007'); decade ids ('2000s') still work for era events and daily runs
    const Y0 = 1999, Y1 = 2025;
    const eraRng = era => ERAS.find(x => x.id === era) || { id: String(era), from: +era, to: +era };
    const teamsInEra = era => { const e = eraRng(era); return Object.keys(DATA.teams).filter(fk => Object.keys(DATA.teams[fk].seasons).some(s => s >= e.from && s <= e.to)); };
    const olUnit = ts => ({ name: ts.city + ' O-Line', pos: 'OL', season: ts.season, fk: ts.fk, ovr: cmp(ts.ol), pb: cmp(ts.pb), rb: cmp(ts.rb), five: OL5(ts.fk, ts.season) });
    // team defense card (Build G): the real season's defense; sets your defense for the whole run
    const defUnit = ts => ({ name: ts.city + ' Defense', pos: 'DEF', season: ts.season, fk: ts.fk, ovr: cmp(ts.dfn), rush: cmp(ts.rush), cov: cmp(ts.cov), rund: cmp(ts.rund), front: DL4(ts.fk, ts.season) });

    // ---------- draft ----------
    const SLOTS = ['QB', 'RB', 'WR1', 'WR2', 'TE', 'FLEX', 'OL'];
    const slotFits = (slot, pos) => slot === 'DEF' ? pos === 'DEF' : pos === 'DEF' ? false : slot === 'OL' ? pos === 'OL' : slot === 'FLEX' ? ['RB', 'WR', 'TE'].includes(pos) : slot.replace(/\d/, '') === pos;
    // Team + Year spin: a season from Y0-Y1 (or inside a decade), then a franchise that played it
    function spinYear(R, lo, hi) { R(); for (let k = 0; k < 20; k++) { const y = String(lo + Math.floor(R() * (hi - lo + 1))), T = teamsInEra(y); if (T.length) { const fk = pick(R, T); return { era: y, fk, city: DATA.teams[fk].city }; } } return spinYear(R, Y0, Y1); }
    function spinEra(R, era) { const e = eraRng(era); if (e.from === e.to) { const fk = pick(R, teamsInEra(era)); return { era: String(era), fk, city: DATA.teams[fk].city }; } return spinYear(R, e.from, Math.min(e.to, Y1)); }
    function spin(R) { return spinYear(R, Y0, Y1); }
    // other seasons this franchise played (for a Year re-spin that keeps the team)
    const yearsOf = (fk, not) => Object.keys(DATA.teams[fk].seasons).filter(s => +s >= Y0 && +s <= Y1 && s !== String(not));
    // pool for a spin: every player-season of that franchise in that decade, plus each season's O-line unit
    function pool(fk, era) {
      const e = eraRng(era); const out = [];
      Object.keys(DATA.teams[fk].seasons).filter(s => s >= e.from && s <= e.to).forEach(s => {
        (byTeamSeason[fk + s] || []).forEach(p => out.push(p)); out.push(olUnit(teamSeason(fk, s)));
      });
      return out.sort((a, b) => a.pos.localeCompare(b.pos) || b.season - a.season);
    }

    // ---------- opponents ----------
    function opponent(ts, diff, extra) {
      const b = DIFF[diff].opp + (extra || 0), pl = byTeamSeason[ts.fk + ts.season] || [];
      const best = (pos, n) => pl.filter(p => p.pos === pos).sort((a, b) => b.n - a.n || b.ovr - a.ovr).slice(0, n);
      // starters by usage proxy: highest ovr among that team-season's qualifiers
      const top = (pos, n) => pl.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(0, n);
      const fill = (p, pos) => p || { name: ts.city + ' ' + pos, pos, ovr: 60, acc: 64, arm: 64, iq: 64, mob: 60, burst: 64, power: 64, hands: 64, route: 64, speed: 64, yac: 64 };
      const wr = top('WR', 2);
      const off = { QB: fill(top('QB', 1)[0], 'QB'), RB: fill(top('RB', 1)[0], 'RB'), WR1: fill(wr[0], 'WR'), WR2: fill(wr[1], 'WR'), TE: fill(top('TE', 1)[0], 'TE'), FLEX: fill(top('WR', 3)[2] || top('RB', 2)[1], 'WR'), OL: olUnit(ts) };
      const bump = x => clamp(x + b, 40, 99);
      return { ts, name: ts.season + ' ' + ts.city, short: ts.city, roster: off,
        def: { rush: bump(ts.rush), cov: bump(ts.cov), rund: bump(ts.rund), dfn: bump(ts.dfn) },
        offRating: bump(ts.off), passRate: ts.passRate, deep: ts.deep, record: ts.w + '-' + ts.l };
    }
    // 17-game schedule that ramps: early opponents weaker, late ones stronger (like 82-0's sections)
    function schedule(R, diff) {
      const picks = []; const used = new Set();
      for (let g = 0; g < 17; g++) {
        const target = 52 + g * 2.2 + (R() - 0.5) * 14; let best = null, bd = 1e9;
        for (let k = 0; k < 40; k++) { const ts = pick(R, allTS); const key = ts.fk + ts.season; if (used.has(key)) continue; const str = (ts.dfn + ts.off) / 2; const dd = Math.abs(str - target); if (dd < bd) { bd = dd; best = ts; } }
        used.add(best.fk + best.season); picks.push(opponent(best, diff, RAMP[Math.min(3, Math.floor(g / 4.25))]));
      }
      return picks;
    }
    function playoffOpp(R, diff, round) { // elite team-seasons, tougher each round
      const min = 60 + round * 3; const pool = allTS.filter(t => (t.dfn + t.off) / 2 >= min && t.w >= 9 + (round >= 2 ? 1 : 0));
      return opponent(pick(R, pool.length ? pool : allTS), diff, RAMP_PO);
    }

    // ---------- play resolution ----------
    // off = roster {QB,RB,WR1,WR2,TE,FLEX,OL}; def = {rush,cov,rund}; call = run_in|run_out|short|deep|pa
    const LEAGUE = { pocket: 2.85, sep: 1.62 }; // realism pass: timed reads find the open man more often, so base separation came down 0.1 (calib vs main)
    // Motion realism part 2 (12/09): moves are real. Every carrier has Juke + Stiff Arm, scaled by his ratings;
    // Spin, Truck and Hurdle come only from tier abilities (Spin Cycle / Ankle Breaker, Bulldozer, Hurdler).
    // MV_OFF takes the average move gain back off every snap, so league yards per play hold level (tools/move_sim.js).
    // Catch system (12/10): every throw gets a type (bullet / touch / lob) and a placement (in stride, high, low, behind, long),
    // and every catch a type that mirrors it. Looks + a small YAC effect: in stride keeps running, behind kills momentum,
    // diving and toe-tap catches end the play. CY takes the average back so league yards hold level (tools/calib.js).
    const CATCH_YAC = { stride: 1.25, high: 0.8, low: 0.75, behind: 0.55, long: 0.9 }, CY = 1.035;
    const MOVES = ['juke', 'spin', 'stiff', 'hurdle', 'truck'];
    const MV_ABIL = { spin: ['spin', 'ankle'], truck: ['truck'], hurdle: ['hurdle'] };
    const MV_GAIN = { juke: [2, 6], spin: [3, 6], stiff: [1.5, 5], truck: [2, 5], hurdle: [4, 7] };
    const MV_OFF = { run: 1.11, pass: 0.98 }, MV_TRY = { run: [0.5, 0.35], pass: [0.45, 0.35] };
    function mvRate(p, k) { const rb = p.pos === 'RB', wt = p.wt || (rb ? 215 : p.pos === 'TE' ? 250 : 200);
      const jk = rb ? (p.burst || 64) : ((p.speed || 64) + (p.yac || 64)) / 2;
      const pw = rb ? (p.power || 64) : (p.yac || 64) * 0.6 + 26 + (wt - 205) * 0.2;
      return k === 'juke' ? jk : k === 'spin' ? jk + 3 : k === 'stiff' ? pw + (rb ? (wt - 215) * 0.1 : 0) : k === 'truck' ? pw + (rb ? (wt - 215) * 0.25 : 0) + 2 : jk + 2 - Math.max(0, wt - 225) * 0.4; }
    function mvSet(p) { return ['juke', 'stiff'].concat(Object.keys(MV_ABIL).filter(k => MV_ABIL[k].some(a => hasA(p, a)))); }
    // one open-field contact: the carrier picks a move he owns (leaning on what he's good at) and wins or loses it vs the tackler
    function moveTry(R, p, tack, short, fire) {
      const ks = mvSet(p);
      const k = wpick(R, ks, ks.map(k => Math.max(0.15, (MV_ABIL[k] ? 1.6 : 1) + (mvRate(p, k) - 64) * 0.04 + (short && (k === 'truck' || k === 'stiff') ? 0.8 : 0))));
      const ab = MV_ABIL[k] ? MV_ABIL[k].find(a => hasA(p, a)) : null;
      const ok = R() < sig(-0.55 + (mvRate(p, k) - 64) * 0.06 + (ab ? 0.55 * aM(p) : 0) - (tack - 64) * 0.03);
      if (ok && ab) fire(p, ab);
      const g = MV_GAIN[k]; return { k, ok, gain: ok ? g[0] + R() * g[1] + (k === 'truck' && short ? 1.5 : 0) : 0 }; }
    const fIn = h => `${Math.floor(h / 12)}'${h % 12}"`, lastN = n => String(n || '').split(' ').slice(-1)[0].toUpperCase();
    function contact(R, p, tack, short, fire, kind, ev) { const mv = []; let add = -MV_OFF[kind];
      for (let n = 0; n < 2 && R() < MV_TRY[kind][n]; n++) { const t = moveTry(R, p, tack, short, fire); mv.push(t); add += t.gain; if (!t.ok) break; }
      ev.moves = mv.filter(t => t.ok).map(t => t.k); ev.broken = ev.moves.length; if (!ev.broken) delete ev.moves;
      const f = mv.find(t => !t.ok); if (f) ev.mvFail = f.k; return add; }
    const K = { pocket: 0.03, lane: 0.045, hands: 0.035, shade: 0.5 }; // Build H1: weak slots cost more
    // pregame defensive schemes (12/10): one a game, aimed at a named player, each with a built-in cost (tools/scheme_sim.js)
    const SCH = { dblSep: 1.8, dblOthers: 0.05, dblRush: 1, dblLook: 0.75, boxRun: 11, boxDeep: 10, boxShort: 4 }; // str (Defense prep) scales the gain only, never the cost

    // ---- trick plays (Build H2): a momentum spend (half the meter, one per half), each with its own risk ----
    // base set: flea flicker, WR reverse (drive start), fake punt / fake FG (4th down); OC Schemer ★ adds hook-and-ladder, ★★ the Philly Special
    const TRICKS = {
      flea: { label: 'Flea flicker', sub: 'handoff, pitch back, deep shot', when: 'drive' },
      reverse: { label: 'WR reverse', sub: 'run one way, hand to the WR coming back', when: 'drive' },
      hook: { label: 'Hook-and-ladder', sub: 'short hook, lateral to the trailing RB', when: 'drive', sch: 1 },
      philly: { label: 'Philly Special', sub: 'direct snap, pitch to the TE, QB leaks out', when: 'drive', sch: 2, inside: 80 },
      fakepunt: { label: 'Fake punt', sub: 'up-back takes the direct snap', when: 'fourth' },
      fakefg: { label: 'Fake field goal', sub: 'holder flips it to the TE', when: 'fourth' },
    };
    // Build H3: arm one trick (drive start), the engine calls it on the first snap that fits its window.
    // Tier = Playbook (Legacy shop) + Schemer stars past the first, capped at 3: cost 50/40/40/30, wider windows, bigger bonus, a 2nd trick a half at tier 3.
    const TCOST = [50, 40, 40, 30], TBON = [0.06, 0.08, 0.1, 0.13], TCAP = [1, 1, 1, 2], TFORCE = -0.06;
    const trickTier = (sch, pb) => Math.min(3, (pb || 0) + Math.max(0, (sch || 0) - 1));
    function trickWin(k, st, dr, T) {
      const w = T >= 2, late = (st.q === 2 || st.q >= 4) && st.clock <= (T >= 1 ? 240 : 120);
      if (k === 'flea') return st.down <= 2 && dr.runs >= (w ? 1 : 2);
      if (k === 'reverse') return st.down <= 2 && dr.outs >= (w ? 1 : 2);
      if (k === 'hook') return late && (T >= 3 ? st.lead <= 0 : st.lead < 0) && st.togo >= (w ? 5 : 8);
      if (k === 'philly') return (st.down === 4 && st.togo <= (w ? 3 : 2) && st.yl >= 50) || (st.yl >= 90 && st.togo >= 100 - st.yl);
      if (k === 'fakepunt') return st.down === 4 && st.togo <= (w ? 4 : 3) && st.yl >= (w ? 25 : 30) && st.yl <= (w ? 55 : 50);
      if (k === 'fakefg') return st.down === 4 && st.togo <= (w ? 4 : 3) && st.yl >= (w ? 70 : 75);
      return false;
    }
    function trickWinTxt(k, T) {
      const w = T >= 2;
      return { flea: `1st/2nd down after ${w ? 'a run' : '2 straight runs'}`, reverse: `1st/2nd down after ${w ? 'an outside run' : '2 outside runs'}`,
        hook: `last ${T >= 1 ? 4 : 2} min of a half, ${T >= 3 ? 'tied or trailing' : 'trailing'}, ${w ? 5 : 8}+ to go`,
        philly: `4th and ${w ? 3 : 2} or less past midfield, or goal-to-go`, fakepunt: `4th and ${w ? 4 : 3} or less, own ${w ? 25 : 30} to ${w ? 45 : 50}`,
        fakefg: `4th and ${w ? 4 : 3} or less inside the ${w ? 30 : 25}` }[k];
    }
    const TSAMPLE = { flea: { down: 1, togo: 10, yl: 45 }, reverse: { down: 2, togo: 6, yl: 45 }, hook: { down: 2, togo: 10, yl: 55 }, philly: { down: 4, togo: 2, yl: 70 }, fakepunt: { down: 4, togo: 2, yl: 40 }, fakefg: { down: 4, togo: 2, yl: 80 } };
    function trickPlay(R, off, def, st, k, sch, adj) {
      adj = adj || 0; const a8 = Math.round(adj * 80); def = { rush: def.rush - a8, cov: def.cov - a8, rund: def.rund - a8 };
      const edge = ((sch || 0) >= 3 ? 0.06 : 0) + adj, rem = 100 - st.yl; let ev;
      if (k === 'flea') {
        ev = resolvePlay(R, off, { rush: def.rush - 4, cov: def.cov - 13, rund: def.rund }, st, 'deep', {});
        if (!ev.fumble && R() < Math.max(0.01, 0.035 - edge / 3)) { ev.result = 'incomplete'; ev.fumble = true; ev.yards = -4; ev.trickFail = 'pitch dropped'; }
      } else if (k === 'reverse') {
        const wr = off.WR1 || off.WR2; ev = resolvePlay(R, off, { rush: def.rush, cov: def.cov, rund: def.rund - 9 }, st, 'run_out', {});
        ev.carrier = wr.name; ev.rev = true;
        if (!ev.fumble && R() < clamp(0.2 - edge, 0.05, 0.35)) { ev.yards = -3 - Math.floor(R() * 6); ev.big = false; ev.trickFail = 'sniffed out'; }
        else if (!ev.fumble) ev.yards = Math.round(ev.yards * (0.8 + (wr.speed - 60) * 0.012) + 2);
      } else if (k === 'hook') {
        ev = resolvePlay(R, off, def, st, 'short', {});
        if (ev.result === 'complete') { if (R() < Math.max(0.015, 0.05 - edge / 2)) { ev.fumble = true; ev.trickFail = 'lateral loose'; } else { ev.ladder = off.RB.name; ev.yards += Math.round(4 + R() * 9 + (off.RB.burst - 60) * 0.12); if (ev.yards >= 20) ev.big = true; } }
      } else if (k === 'philly') {
        ev = resolvePlay(R, off, { rush: def.rush - 6, cov: def.cov - 10, rund: def.rund }, st, 'short', {});
        ev.target = off.QB.name; ev.slot = 'TE'; ev.philly = true;
        if (ev.result === 'complete') ev.yards = Math.max(ev.yards, Math.min(rem, ev.yards + 4));
      } else if (k === 'fakepunt' || k === 'fakefg') {
        const run = k === 'fakepunt', pl = run ? off.RB : off.TE || off.WR1, pc = clamp(0.64 - 0.045 * (st.togo - 1) + ((run ? pl.power : pl.hands) - 64) * 0.008 + edge, 0.18, 0.86);
        const ok = R() < pc; ev = { call: run ? 'run_in' : 'short', down: st.down, togo: st.togo, yl: st.yl, why: [], abil: [], type: run ? 'run' : 'pass', clock: run ? 6 : 5 };
        if (run) { ev.carrier = pl.name; ev.lane = ok ? 1.4 : 0.3; ev.yards = ok ? st.togo + Math.floor(R() * 9) : Math.floor(R() * Math.max(1, st.togo)); ev.result = 'run'; }
        else { ev.target = pl.name; ev.slot = off.TE ? 'TE' : 'WR1'; ev.pocket = 2.2; ev.need = 1.6; ev.sep = ok ? 1.8 : 0.4; ev.pComp = pc; ev.result = ok ? 'complete' : 'incomplete'; ev.yards = ok ? st.togo + Math.floor(R() * 12) : 0; ev.depth = ok ? Math.max(2, Math.min(ev.yards, st.togo + 2)) : 6; }
        if (ok && ev.yards >= 14) ev.big = true;
      }
      ev.trick = k; ev.yards = Math.min(ev.yards || 0, rem);
      return ev;
    }
    // real odds: replay the trick 80 times on a side stream (gain the line to gain, no turnover)
    function trickOdds(off, def, st, k, sch, adj) {
      const R2 = rng(7919 + st.yl * 31 + st.down * 7 + k.length * 101); let ok = 0;
      for (let i = 0; i < 80; i++) { const e = trickPlay(R2, off, def, st, k, sch, adj); if (!e.fumble && e.result !== 'int' && (e.yards || 0) >= (k === 'philly' ? Math.min(st.togo, 100 - st.yl) : st.togo)) ok++; }
      return ok / 80;
    }
    function trickMenu(off, def, sch, T) {
      return Object.entries(TRICKS).filter(([k, t]) => (sch || 0) >= (t.sch || 0))
        .map(([k, t]) => { const p = trickOdds(off, def, Object.assign({ q: 2, clock: 100, lead: -3 }, TSAMPLE[k]), k, sch, TBON[T]); return { id: k, label: t.label, sub: `fires on ${trickWinTxt(k, T)} · ~${Math.round(p * 100)}% to ${k === 'philly' ? 'convert' : 'move the chains'} there`, odds: p, trick: 1 }; });
    }
    function resolvePlay(R, off, def, st, call, ctx) {
      ctx = ctx || {}; const ol = off.OL, qb = off.QB, ev = { call, down: st.down, togo: st.togo, yl: st.yl, why: [] };
      const fired = []; const fire = (p, id) => { const sg = !!(ctx.sig && p.tier === 'legend' && !ctx.sig.has(p.name)); if (sg) ctx.sig.add(p.name); fired.push(sg ? { who: p.name, id, sig: 1 } : { who: p.name, id }); return aM(p) * (sg ? SIG_MUL : 1); }; ev.abil = fired; // a Legend's first ability of the game is his signature moment (live and sim plays; odds samples pass no ctx.sig)
      const tight = st.q >= 4 && Math.abs(st.lead || 0) <= 8;
      // defense: a Defense Card if one was played, else the base call (4-man rush, blitz ~25%)
      const card = ctx.card ? CARDS[ctx.card] : null; const deepish = call === 'deep' || call === 'pa';
      const blitz = card ? !!card.blitz : ctx.blitz != null ? ctx.blitz : R() < clamp(0.25 + (st.down === 3 && st.togo >= 7 ? 0.12 : 0) - (st.down === 1 ? 0.08 : 0), 0.05, 0.5);
      ev.blitz = blitz; ev.rush = blitz ? (st.togo >= 7 ? 6 : 5) : 4; if (card) { ev.card = ctx.card; }
      const cf = k => card && card[k] || 0;
      const sc = ctx.scheme || null, scS = sc ? sc.str || 1 : 0, dbl = sc && sc.k === 'double' ? sc.slot : null, box = !!(sc && sc.k === 'box');
      let dRush = def.rush + (blitz ? (card ? 0 : 12) : 0) + cf('rush') - (dbl ? SCH.dblRush : 0);
      let dCov = def.cov - (blitz && !card ? 6 : 0) + cf('cov') + (deepish ? cf('deepCov') : call === 'short' ? cf('shortCov') : 0) + (ctx.hurry ? 2 : 0) - (box ? (deepish ? SCH.boxDeep : SCH.boxShort) : 0);
      if (ctx.tells && blitz) dCov -= 8; // Tells (12/12 Chat D): the hot read beats the coverage behind a blitz
      let dRun = def.rund + (blitz && !card ? 2 : 0) + cf('rund') + (call === 'run_out' ? cf('outRun') : 0) + (box ? SCH.boxRun * scS : 0);
      if (call === 'run_in' || call === 'run_out') {
        const rb = off.RB.pos === 'RB' ? off.RB : off.RB; ev.type = 'run'; ev.carrier = rb.name; if (box) ev.box = 1;
        const shortSit = st.togo <= 2 || st.yl >= 95;
        let lane = 1.0 + (ol.rb - dRun) * K.lane + (ctx.hot ? 0.3 : 0) + gauss(R) * 0.45; // yards of daylight at the line
        if (hasA(ol, 'grader')) lane += 0.3 * fire(ol, 'grader'); if (shortSit && hasA(ol, 'goalline')) lane += 0.6 * fire(ol, 'goalline');
        lane = clamp(lane, 0.1, 2.9);
        { const play = pickPlay(R, call, st, ctx.side); ev.play = play.id; ev.form = play.f; if (play.ed) ev.rt = { r: play.r, p: play.p }; { const fp = famPen(ctx.side, play.id, ev); if (fp) { dRun += fp; dRush += fp * 0.5; dCov += fp; lane = clamp(lane - fp * K.lane, 0.1, 2.9); } }
          const LU = lineUp(ol, ctx.front, ol.pb, dRush, ol.rb, dRun), sd = R() < 0.5 ? -1 : 1;
          ev.line = LU.m.map(x => [LU.O[x.o].spot, LU.O[x.o].name, LU.D[x.d].name, LU.D[x.d].pos, Math.round(x.rb - LU.D[x.d].run), x.c || 0]);
          const df = LU.m.map(x => x.rb - LU.D[x.d].run), avg = df.reduce((a2, b2) => a2 + b2, 0) / 4;
          const at = (h, s2) => { const i = s2 < 0 ? (h === 'A' ? [1] : h === 'B' ? [0, 1] : [0]) : (h === 'A' ? [2] : h === 'B' ? [2, 3] : [3]); return i.reduce((a2, k) => a2 + df[k], 0) / i.length; };
          const holeL = (h, s2) => clamp(lane + (at(h, s2) - avg) * 0.03 + (h === 'E' || h === 'D' ? gauss(R) * 0.45 : gauss(R) * 0.3), 0.1, 2.9);
          const d0 = play.hole, l0 = holeL(d0, sd), ins = d0 === 'A' || d0 === 'B';
          const alts = ins ? [[d0 === 'A' ? 'B' : 'A', sd], ['C', sd], ['B', -sd]] : [['B', sd], ['A', -sd]];
          const al = alts.map(([h, s2]) => [h, s2, holeL(h, s2)]).sort((x, y) => y[2] - x[2])[0];
          ev.hole = { d: d0, to: d0, side: sd, def: LU.D[sd < 0 ? (ins ? 1 : 0) : (ins ? 2 : 3)].name };
          if (l0 < 1.0 && al[2] > l0 + 0.3 && R() < clamp(0.55 + (rb.burst - 64) * 0.012, 0.3, 0.8)) { lane = al[2] * 0.85; ev.hole.to = al[0]; ev.hole.side2 = al[1]; ev.hole.cut = al[1] !== sd ? 'cutback' : 'bounce'; }
          else lane = l0; }
        ev.lane = +lane.toFixed(2);
        const shortYd = st.togo <= 2 && call === 'run_in';
        let base = (call === 'run_in' ? 2.6 : 2.1) + lane * 1.0 + (rb.power - 64) * (shortYd ? 0.04 : 0.015) + (rb.burst - 64) * 0.02;
        let y = base + gauss(R) * 2.6 + (call === 'run_out' ? gauss(R) * 1.4 : 0);
        if (ctx.rty && R() < 0.10) y += 3 + R() * 4; // 12/12 audit: was 0.22 (+1.7 wins)
        if (shortSit && hasA(rb, 'workhorse')) y += 1.6 * fire(rb, 'workhorse'); if (tight && hasA(rb, 'clutch')) y += 1.2 * fire(rb, 'clutch');
        let breakaway = sig(-4.2 + (rb.burst - 60) * 0.05 + lane * 0.5) * (call === 'run_out' ? 1.4 : 1);
        if (hasA(rb, 'homerun')) breakaway *= 1 + 0.5 * aM(rb);
        if (R() < breakaway) { const free = sig(-1.7 + (rb.burst - 64) * 0.05 + lane * 0.3); y += R() < free ? 999 : 10 + (-Math.log(1 - R())) * (8 + Math.max(0, rb.burst - 60) * 0.22); ev.big = true; if (hasA(rb, 'homerun')) fire(rb, 'homerun'); }
        if (R() < (0.08 - (ol.rb - dRun) * 0.0015) * (shortSit && hasA(rb, 'workhorse') ? 0.5 : 1)) { y = -1 - R() * 3; ev.stuff = true; }
        const lbs = ctx.db ? ctx.db.slice(4, 6) : null, wR = lbs && rb.wt ? clamp(rb.wt - (lbs[0].wt + lbs[1].wt) / 2 + 26, -40, 40) : 0;
        if (!ev.stuff && y >= 1 && y < 900) { y += contact(R, rb, dRun - wR * 0.06, shortSit, fire, 'run', ev); if (lbs && ev.broken && wR >= 15) ev.sizeTag = `${rb.wt} LB ${lastN(rb.name)} RUNS THROUGH ${lastN(lbs[0].name)}`; }
        ev.yards = Math.round(clamp(y, -6, 100 - st.yl));
        ev.broken = ev.broken || 0; ev.gang = ev.yards <= 2 && !ev.stuff; ev.cut = !ev.stuff && ev.yards >= 4 && (lane < 0.95 || call === 'run_out' && ev.yards >= 9);
        ev.fumble = !hasA(rb, 'surehands') && R() < 0.008; ev.why.push(lane > 1.3 ? `${ol.name} opened a ${ev.lane}-yd lane` : lane < 0.6 ? `Run D clogged the lane (${ev.lane} yd)` : `${ev.lane}-yd lane`);
        ev.clock = 38;
        return ev;
      }
      ev.type = 'pass';
      const need = { short: 2.1, deep: 3.1, pa: 3.3 }[call];
      let pocket = clamp(LEAGUE.pocket + (ol.pb - dRush) * K.pocket + (ctx.hot ? 0.3 : 0) + (call === 'pa' ? 0.25 : 0) + (hasA(ol, 'wall') ? 0.25 * aM(ol) : 0) + gauss(R) * 0.45, 1.2, 5);
      ev.pocket = +pocket.toFixed(2);
      // realism pass: the called play, the five-on-four up front and who wins it
      const play = pickPlay(R, call, st, ctx.side); ev.play = play.id; ev.form = play.f; if (play.ed) ev.rt = { r: play.r, p: play.p }; { const fp = famPen(ctx.side, play.id, ev); if (fp) { dRush += fp * 0.5; dCov += fp; dRun += fp; pocket = clamp(pocket - fp * 0.5 * K.pocket, 1.2, 5); ev.pocket = +pocket.toFixed(2); } }
      const LU = lineUp(ol, ctx.front, ol.pb, dRush, ol.rb, dRun);
      ev.line = LU.m.map(x => [LU.O[x.o].spot, LU.O[x.o].name, LU.D[x.d].name, LU.D[x.d].pos, Math.round(x.pb - LU.D[x.d].rush), x.c || 0]);
      const stay = ['TE', 'RB', 'FLEX'].filter(k => play.r[k] === 'block').length;
      let pz; { const mi = wpick(R, [0, 1, 2, 3], LU.m.map(x => Math.exp((LU.D[x.d].rush - x.pb) * 0.07)));
        if (ev.rush > 4 && R() < clamp((ev.rush - 4 - stay) * 0.35 + 0.1, 0.05, 0.7)) pz = { by: '', pos: 'LB', side: R() < 0.5 ? -1 : 1, free: 1, move: 'free' };
        else { const x = LU.m[mi], dd = LU.D[x.d], oo = LU.O[x.o], edgeR = x.o === 0 || x.o === 4; pz = { by: dd.name, pos: dd.pos, num: dd.num, vs: oo.name, spot: oo.spot, side: x.o === 0 ? -1 : x.o === 4 ? 1 : 0, move: edgeR ? (R() < 0.55 ? 'speed' : 'rip') : (dd.wt || 300) >= 310 && R() < 0.6 ? 'bull' : 'swim' }; }
        pz.t = ev.pocket; ev.pz = pz; }
      let improv = false;
      // pressure: QB had less time than the route needs
      if (pocket < need) {
        const short = need - pocket; let sackP = clamp(0.15 + short * 0.32 - (qb.mob - 64) * 0.006 - (qb.iq - 64) * 0.004, 0.05, 0.75);
        if (!cf('spy') && hasA(qb, 'escape') && R() < 0.5 * aM(qb)) { sackP = 0; fire(qb, 'escape'); }
        if (ctx.tells && blitz) { sackP *= 0.45; ev.hotRead = true; }
        const sk = R() < sackP;
        if (sk && R() < clamp(0.3 + (qb.iq - 64) * 0.012 + (ctx.hot ? 0.1 : 0), 0.12, 0.55)) { ev.result = 'incomplete'; ev.how = 'throwaway'; ev.target = null; ev.yards = 0; ev.clock = 7; ev.pressured = true; ev.need = need; ev.why.push(`Pocket held ${ev.pocket}s, ${qb.name} threw it away`); return ev; }
        if (sk) { ev.result = 'sack'; ev.yards = -Math.round(4 + R() * 6); ev.fumble = R() < (pz.side === -1 || pz.free ? 0.09 : 0.035); ev.strip = ev.fumble; ev.need = need; ev.clock = 35; ev.why.push(`Pocket held ${ev.pocket}s, ${pz.by || 'a blitzer'} got home`); return ev; }
        if (R() < (cf('spy') ? 0.04 : 0.18 + (qb.mob - 64) * 0.008)) {
          if (R() < clamp(0.22 + (qb.acc - 64) * 0.008 + (qb.iq - 64) * 0.004, 0.08, 0.4)) { improv = true; ev.escape = true; }   // escapes and throws on the run (scramble drill)
          else { ev.result = 'scramble'; ev.escape = true; ev.carrier = qb.name; ev.yards = Math.round(clamp(2 + (qb.mob - 60) * 0.12 + gauss(R) * 3, -2, 25)); ev.need = need; ev.clock = 35; ev.why.push(`${qb.name} escaped pressure`); return ev; } }
        ev.pressured = true;
      }
      // target: every route runner on the play, weighted by route + ovr and the play's design
      const cands = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'].filter(k => off[k] && play.r[k] && play.r[k] !== 'block' && (k !== 'RB' || call === 'short' || play.p.includes('RB')));
      if (!cands.length) cands.push('WR1');
      const rz = st.yl >= 80;
      const w = cands.map(s => { const p = off[s]; const boost = (rz && hasA(p, 'redzone') ? 2 : 1) * (ev.pressured && call === 'short' && hasA(p, 'valve') ? 2 : 1); const r = (p.route || p.hands || 64); const d = call === 'short' ? 0 : (p.speed || 60) - 64; return Math.exp((r - 64) * 0.04 + d * 0.03 + (p.ovr - 70) * 0.02) * (s === 'RB' ? 0.45 : s === 'TE' && call !== 'short' ? 0.6 : 1) * boost * (s === dbl ? SCH.dblLook : 1) * (play.p[0] === s ? 1.8 : play.p.includes(s) ? 1.25 : 0.8); });
      const topS = cands.slice().sort((a, b) => ((off[b].route || 60) + (off[b].speed || 60)) - ((off[a].route || 60) + (off[a].speed || 60)))[0];
      const sepOf = s0 => { const p = off[s0]; return clamp(LEAGUE.sep - (s0 === topS && !dbl ? K.shade : 0) - (s0 === dbl ? SCH.dblSep * scS : 0) + (dbl && s0 !== dbl ? SCH.dblOthers : 0) + (ctx.hot ? 0.4 : 0) + ((p.route || 62) - dCov) * 0.05 + (call !== 'short' ? ((p.speed || 60) - dCov) * 0.03 : 0) + (call === 'pa' ? 0.5 : 0) + gauss(R) * 0.9, 0, 6); };
      const seps = {}; cands.forEach(c => seps[c] = sepOf(c)); if (dbl && cands.includes(dbl)) ev.dbl = dbl;
      // timed reads (realism pass): each route opens at its break and closes as the defender recovers; crossers can uncover late
      const brk = {}, late = {}; cands.forEach(c => { const rr = RT[play.r[c]] || [8, 1.6]; brk[c] = rr[1] + (call === 'pa' ? 0.15 : 0); late[c] = LATE[play.r[c]] && R() < 0.35 ? 0.9 : 0; });
      const sepAt = (c, t) => { const s0 = seps[c], b0 = brk[c]; if (t < b0 - 0.25) return s0 * 0.45; const win = 0.85 + (s0 > 2 ? 0.3 : 0); if (t <= b0 + win) return s0; return Math.max(0.2, s0 - 0.9 * (t - b0 - win) + late[c] * Math.min(1, t - b0 - win)); };
      const T0 = (['gun', 'trips', 'empty', 'bunch', 'split'].includes(play.f) ? 0.75 : play.f === 'pistol' ? 0.9 : 1.05) + (call === 'pa' ? 0.35 : 0), rdT = clamp(0.55 - (qb.iq - 64) * 0.006, 0.32, 0.75);
      const pi = c => play.p.indexOf(c) < 0 ? 9 : play.p.indexOf(c);
      const first = wpick(R, cands, w), order = [first, ...cands.filter(c => c !== first).sort((a, b) => pi(a) - pi(b) || w[cands.indexOf(b)] - w[cands.indexOf(a)])];
      const limit = ev.pressured ? Math.max(T0 + 0.3, pocket) : Math.max(pocket, need + 0.5);
      let slot = null, sep = 0, tSel = 0, tq = T0; const looks = [];
      for (let ps = 0; ps < 2 && !slot; ps++) for (const c of order) { const tl = Math.max(tq, brk[c] - 0.2); if (tl > limit) break; const th = 1.35 - 0.2 * Math.max(0, tl - 2.4) - (ps ? 0.2 : 0);
        // re-check: a man he already passed over who has come open since (crossers uncovering, late breaks) gets the ball
        const back = [...new Set(looks.map(l => l[0]))].filter(x => x !== c).find(x => sepAt(x, tl) >= th + 0.25 && sepAt(x, tl) > looks.filter(l => l[0] === x).pop()[2] + 0.4);
        if (back) { const s2 = sepAt(back, tl); looks.push([back, +tl.toFixed(2), +s2.toFixed(2), 1]); slot = back; sep = s2; tSel = tl; ev.recheck = back; break; }
        const s1 = sepAt(c, tl); looks.push([c, +tl.toFixed(2), +s1.toFixed(2)]); tq = tl + rdT; if (s1 >= th) { slot = c; sep = s1; tSel = tl; break; } }
      if (!slot) {
        // nobody came open in time: a mobile QB takes off when everyone's covered, otherwise he throws to the best look he has
        if (!ev.pressured && !improv && !cf('spy') && R() < clamp((qb.mob - 58) * 0.012, 0, 0.3)) { ev.result = 'scramble'; ev.covScr = true; ev.carrier = qb.name; ev.looks = looks; ev.yards = Math.round(clamp(2.5 + (qb.mob - 60) * 0.12 + gauss(R) * 3, -1, 25)); ev.need = limit; ev.clock = 35; ev.why.push(`Everyone covered, ${qb.name} took off`); return ev; }
        slot = cands.slice().sort((a, b) => sepAt(b, limit) - sepAt(a, limit))[0]; sep = sepAt(slot, limit); tSel = limit; ev.held = true; }
      if (improv) { slot = cands.slice().sort((a, b) => seps[b] - seps[a])[0]; sep = seps[slot] + 0.6; tSel = pocket + 1.0; ev.improv = true; ev.pressured = true; }
      ev.reads = looks.length; ev.looks = looks; ev.readOrder = [...new Set(looks.map(l => l[0]))]; if (!ev.readOrder.includes(slot)) ev.readOrder.push(slot);
      // off-script: a man WIDE OPEN (3+ yds, 1+ more than the read he's on) outside the progression gets spotted by IQ (~50% at 60, ~90% at 80+), less under pressure
      { const wide = cands.filter(c => !ev.readOrder.includes(c) && seps[c] >= 3 && seps[c] > sep + 1).sort((a, b) => seps[b] - seps[a]);
        if (wide.length && R() < clamp(0.5 + (qb.iq - 60) * 0.02 - (ev.pressured ? 0.15 : 0), 0.2, 0.92)) { slot = wide[0]; sep = seps[slot]; ev.spotted = true; ev.readOrder.push(slot); } }
      // never force it into coverage: if the man he's on is covered (<1 yd) and anyone is 3+ yd open, he throws to the open man (motion realism part 1)
      if (sep < 1) { const wide = cands.filter(c => c !== slot && seps[c] >= 3).sort((a, b) => seps[b] - seps[a]); if (wide.length) { slot = wide[0]; sep = seps[slot]; ev.spotted = true; if (!ev.readOrder.includes(slot)) ev.readOrder.push(slot); } }
      ev.seps = {}; cands.forEach(c => ev.seps[c] = +seps[c].toFixed(2));
      // everyone covered: a smart QB checks it down to the back instead of forcing it
      let chk = false;
      if (sep < 0.8 && off.RB && slot !== 'RB' && R() < clamp(0.3 + (qb.iq - 64) * 0.025, 0.15, 0.8)) { slot = 'RB'; sep = 1.6 + R() * 1.4; chk = true; ev.checkdown = true; }
      ev.tThrow = +(tSel + 0.12).toFixed(2); ev.need = ev.tThrow; ev.route = play.r[slot];
      const tg = off[slot]; ev.target = tg.name; ev.slot = slot;
      // size matchups (Update 1): the real cover man on this target; height / weight gaps measured against the usual gap for that matchup
      const DBs = ctx.db || null, cv = DBs ? DBs[{ WR1: 0, WR2: 1, FLEX: 3, TE: R() < 0.5 ? 2 : 4, RB: 5 }[slot]] : null;
      const BH = { WR1: 1.35, WR2: 1.35, FLEX: 0.8, TE: 3.45, RB: -2.8 }[slot] || 0, BW = { WR1: 9, WR2: 9, FLEX: -3, TE: 28, RB: -26 }[slot] || 0; // mean gaps (data.json vs lines.json db)
      const hE = cv && tg.ht ? clamp(tg.ht - cv.ht - BH, -6, 6) : 0, wE = cv && tg.wt ? clamp(tg.wt - cv.wt - BW, -40, 40) : 0;
      if (cv) { ev.cov = { name: cv.name, pos: cv.pos, ht: cv.ht, wt: cv.wt }; ev.hE = +hE.toFixed(1); }
      const rd0 = RT[play.r[slot]] ? RT[play.r[slot]][0] : 8, scr = rd0 <= 0, rng0 = call === 'short' ? [1, 9] : call === 'deep' ? [14, 38] : [8, 24];
      const depth = chk ? 1 + R() * 3 : improv ? 5 + R() * 12 : scr ? Math.max(0, rd0 + R() * 1.5) : clamp(rd0 + gauss(R) * 2.2, rng0[0], rng0[1]); ev.depth = Math.round(depth);
      let sepB = 0, lg = 0;
      if (call !== 'short' && hasA(tg, 'deepthreat')) sepB += 0.5 * fire(tg, 'deepthreat');
      if (call !== 'short' && hasA(tg, 'seam')) sepB += 0.5 * fire(tg, 'seam');
      if (st.down >= 3 && hasA(qb, 'general')) sepB += 0.4 * fire(qb, 'general');
      const sep2 = clamp(sep + sepB, 0, 6); ev.sep = +sep2.toFixed(2);
      if (call !== 'short' && hasA(qb, 'deepball')) lg += 0.35 * fire(qb, 'deepball');
      if (tight && hasA(qb, 'clutch')) lg += 0.35 * fire(qb, 'clutch');
      if (tight && hasA(tg, 'clutch')) lg += 0.3 * fire(tg, 'clutch');
      if (st.down >= 3 && hasA(tg, 'possession')) lg += 0.4 * fire(tg, 'possession');
      if (rz && hasA(tg, 'redzone')) lg += 0.5 * fire(tg, 'redzone');
      if (ev.pressured && hasA(tg, 'valve')) lg += 0.5 * fire(tg, 'valve');
      const armPen = call === 'short' ? 0 : (70 - qb.arm) * 0.03;
      const fr = ctx.front && ctx.front.length ? ctx.front : null, dlH = fr ? fr.reduce((a, d) => a + (d.ht || 75.5), 0) / fr.length : 75.5, batK = clamp(1 + ((dlH - 75.5) - ((qb.ht || 75) - 75.1)) * 0.12, 0.55, 1.8);
      const pC = sig(0.55 + sep2 * 0.45 + (qb.acc - 64) * 0.04 + ((tg.hands || 64) - 64) * K.hands - depth * 0.055 - armPen - (ev.pressured ? 0.6 : 0) + lg + hE * (sep2 < 1.4 || call === 'deep' ? 0.045 : 0.015));
      ev.pComp = +pC.toFixed(2);
      const pInt = clamp((0.003 + Math.max(0, 1.9 - sep2) * (0.06 - (qb.iq - 64) * 0.0013) + (sep2 < 1.9 && ev.pressured ? 0.02 : 0) + (sep2 < 1.9 && call === 'deep' ? 0.012 : 0)) * (call === 'short' && cf('intX') ? cf('intX') : 1) * (ctx && ctx.hawk ? 1.6 : 1) * 1.3 * clamp(1 - hE * 0.035, 0.75, 1.25), 0.004, 0.14); // x1.3: realism pass (timed reads) kept INT% level with main
      const throwType = () => (ev.throwT = chk ? 'touch' : call === 'deep' ? (sep2 >= 1.8 || R() < 0.5 ? 'lob' : 'bullet') : call === 'short' ? (sep2 >= 2 && R() < 0.3 ? 'touch' : 'bullet') : (R() < (depth >= 15 || sep2 >= 2.2 ? 0.7 : 0.35) ? 'touch' : 'bullet'));
      const placeW = tt => ({ stride: Math.max(0.4, 1.6 + (qb.acc - 64) * 0.06 + sep2 * 0.3 - (ev.pressured ? 0.6 : 0)), high: 0.35 + (tt === 'bullet' ? 0.2 : 0) + (sep2 < 1.1 ? 0.3 : 0), low: 0.3 + (tt === 'bullet' ? 0.15 : 0) + (ev.pressured ? 0.2 : 0), behind: 0.3 + (call === 'short' ? 0.15 : 0) + (ev.pressured ? 0.2 : 0), long: tt === 'lob' ? 0.45 : 0.12 });
      const wideR = slot === 'WR1' || slot === 'WR2';
      const catchPick = () => { const tt = throwType(), W = placeW(tt), pk = Object.keys(W), pl = ev.place = wpick(R, pk, pk.map(k => W[k]));
        const hands = tg.hands || 64, tall = (tg.ht || 73) >= 75; let c;
        if (hasA(tg, 'highlight') && (pl === 'behind' || pl === 'high' || pl === 'long') && R() < 0.35 * aM(tg)) { c = 'onehand'; fire(tg, 'highlight'); }
        else if (wideR && call !== 'deep' && (pl === 'stride' || pl === 'high' || pl === 'long') && R() < 0.08) c = 'toetap';
        else if (sep2 < 1.1) c = (pl === 'high' || pl === 'long' || tt === 'lob') && (tall || hands >= 70 || R() < 0.35) ? 'highpoint' : 'contested';
        else if (pl === 'long') c = R() < clamp(0.3 + (hands - 64) * 0.025, 0.1, 0.6) ? 'diving' : 'overshoulder';
        else if (pl === 'low') c = R() < clamp(0.16 + (hands - 64) * 0.02, 0.05, 0.4) ? 'diving' : 'basket';
        else if (pl === 'high') c = tall && R() < 0.5 ? 'highpoint' : 'hands';
        else if (pl === 'stride') c = tt === 'lob' ? 'overshoulder' : (slot === 'TE' || slot === 'RB' || hands < 62) && R() < 0.5 ? 'basket' : 'hands';
        else c = 'hands';
        ev.catchT = c; ev.sideline = c === 'toetap'; };
      const x = R();
      if (x < pInt) { ev.result = 'int'; throwType(); ev.place = sep2 < 1 ? 'behind' : 'high'; ev.yards = 0; ev.clock = 8; ev.why.push(`Only ${ev.sep} yd of separation on ${tg.name}`); return ev; }
      if (x < pInt + pC * (1 - pInt)) {
        catchPick();
        const yacTk = ((tg.yac || 62) - (dCov + dRun) / 2);
        const yA = hasA(tg, 'yac') ? aM(tg) : 0;
        let yac = Math.max(0, 1.4 + yacTk * 0.05 + sep2 * 0.45 + yA * 2.5 + gauss(R) * 2); if (R() < sig(-4.3 + sep2 * 0.45 + ((tg.speed || 60) - 64) * 0.04) * (1 + yA * 0.4)) { yac += R() < sig(-1.6 + ((tg.speed || 60) - 64) * 0.06) ? 999 : 12 + (-Math.log(1 - R())) * 13; ev.big = true; if (yA) fire(tg, 'yac'); }
        if (ctx.rty && R() < 0.09) yac += 3 + R() * 4;
        if (ev.catchT === 'diving' || ev.catchT === 'toetap') { yac = 0; ev.big = false; ev.endCatch = true; }
        else { if (yac < 900) yac *= CATCH_YAC[ev.place] * CY; if (yac < 900) yac = Math.max(0, yac + contact(R, tg, (dCov + dRun) / 2 - wE * 0.06, false, fire, 'pass', ev)); }
        if (cv && sep2 < 1.4 && hE >= 2) ev.sizeTag = `${fIn(tg.ht)} ${lastN(tg.name)} OVER ${fIn(cv.ht)} ${lastN(cv.name)}`; else if (cv && ev.broken && wE >= 15) ev.sizeTag = `${tg.wt} LB ${lastN(tg.name)} RUNS THROUGH ${lastN(cv.name)}`;
        ev.result = 'complete'; ev.contested = sep2 < 1.1; ev.broken = ev.broken || 0; ev.yards = Math.round(clamp(depth + yac, 0, 100 - st.yl)); ev.yac = Math.max(0, ev.yards - Math.round(depth)); ev.clock = 36; ev.fumble = R() < 0.006;
        ev.why.push(`${ev.sep} yd open, ${Math.round(pC * 100)}% catch odds`);
      } else {
        ev.result = 'incomplete'; ev.contested = sep2 < 1.1; ev.yards = 0; ev.clock = 7;
        const hw = { drop: 0.16 + (64 - (tg.hands || 64)) * 0.012 + (sep2 > 2 ? 0.22 : 0), breakup: (0.14 + Math.max(0, 2 - sep2) * 0.35) * clamp(1 - hE * 0.07, 0.6, 1.45), overthrow: 0.12 + (call !== 'short' ? 0.18 : 0) + (ev.pressured ? 0.15 : 0) + (64 - qb.acc) * 0.008, underthrow: call === 'deep' ? 0.14 + (70 - qb.arm) * 0.01 : 0.03, batted: (call === 'short' ? 0.06 + Math.max(0, dRush - 70) * 0.004 : 0.01) * batK };
        const hk = Object.keys(hw); ev.how = wpick(R, hk, hk.map(k => Math.max(0.01, hw[k])));
        if (cv && ev.how === 'breakup' && hE <= -2) ev.sizeTag = `${fIn(cv.ht)} ${lastN(cv.name)} GETS A HAND ON IT`;
        if (ev.how === 'batted' && batK >= 1.25) ev.sizeTag = `TALL FRONT · BATTED AT THE LINE`;
        throwType(); ev.place = { drop: R() < 0.6 ? 'stride' : 'behind', breakup: R() < 0.5 ? 'high' : 'behind', overthrow: R() < 0.6 ? 'long' : 'high', underthrow: 'low', batted: 'low' }[ev.how];
        if (hasA(tg, 'highlight') && (ev.how === 'overthrow' || ev.how === 'breakup' || ev.how === 'underthrow') && R() < 0.16 * aM(tg)) {
          fire(tg, 'highlight'); ev.result = 'complete'; ev.catchT = 'onehand'; ev.how = undefined; ev.place = ev.place === 'low' ? 'low' : ev.place;
          const y1 = ev.place === 'long' || ev.place === 'high' ? 1 + R() * 3 : R() * 2; ev.yards = Math.round(clamp(depth + y1, 0, 100 - st.yl)); ev.yac = Math.max(0, ev.yards - Math.round(depth)); ev.clock = 36; ev.broken = 0;
          ev.why = ev.why.filter(w => !/^\d+% throw/.test(w)); ev.why.push(`${tg.name} made a one-handed grab`); return ev; }
        ev.why.push(`${Math.round(pC * 100)}% throw, ${{ drop: 'dropped', breakup: 'broken up', overthrow: 'overthrown', underthrow: 'underthrown', batted: 'batted at the line' }[ev.how]}`);
      }
      return ev;
    }

    // ---------- play calling ----------
    function autoCall(R, st, off, passRate, deep) {
      passRate = passRate == null ? 0.58 : passRate; deep = deep == null ? 0.12 : deep;
      let pr = passRate; if (st.down === 3 && st.togo > 4) pr = 0.88; if (st.togo <= 1 && st.down >= 3) pr = 0.3; if (st.down === 1) pr -= 0.08;
      if (st.lead != null && st.q === 4 && st.lead > 7) pr -= 0.25; if (st.lead != null && st.q >= 4 && st.lead < 0) pr += 0.2;
      if (R() < pr) { const r = R(); return r < deep * 2.2 && st.yl < 80 ? 'deep' : r < deep * 2.2 + 0.12 && st.down <= 2 ? 'pa' : 'short'; }
      return R() < 0.6 ? 'run_in' : 'run_out';
    }
    const keyMoment = st => st.down >= 3 || st.yl >= 80 || (st.q >= 4 && st.clock <= 120);
    const kickP = d => clamp(1.02 - (d - 20) * 0.012 - (d > 45 ? (d - 45) * 0.02 : 0), 0.3, 0.99);
    // their likely call in this spot, using the same logic autoCall uses (what the Defense Card prompt shows)
    function sitHint(st, passRate, deep) {
      let pr = passRate; if (st.down === 3 && st.togo > 4) pr = 0.88; if (st.togo <= 1 && st.down >= 3) pr = 0.3; if (st.down === 1) pr -= 0.08;
      if (st.lead != null && st.q === 4 && st.lead > 7) pr -= 0.25; if (st.lead != null && st.q >= 4 && st.lead < 0) pr += 0.2;
      pr = clamp(pr, 0.05, 0.97); const dp = st.yl < 80 ? Math.min(0.9, deep * 2.2 + (st.down <= 2 ? 0.12 : 0)) : (st.down <= 2 ? 0.12 : 0);
      return { run: 1 - pr, short: pr * (1 - dp), deep: pr * dp };
    }
    const cardFit = (id, h) => { const v = CARDS[id].vs; return h.run * v.run + h.short * v.short + h.deep * v.deep; };
    // shown odds for coach calls: replay the snap 80 times on a side stream (never touches the game's own rolls)
    function convOdds(off, def, st, call, need) {
      const T = rng((st.yl * 131 + st.togo * 17 + st.down * 7 + call.length * 977 + (off.QB ? off.QB.ovr : 0)) >>> 0 || 1); let ok = 0; const n = 80;
      for (let i = 0; i < n; i++) { const e = resolvePlay(T, off, def, st, call, {}); if (!(e.result === 'int' || e.fumble) && e.yards >= (need || st.togo)) ok++; }
      return ok / n;
    }
    const bestGo = (off, def, st) => { const a = convOdds(off, def, st, 'run_in'), b = convOdds(off, def, st, 'short'); return a >= b ? { call: 'run_in', p: a } : { call: 'short', p: b }; };

    // ---------- game ----------
    // A game is a generator of events; the UI pulls them one at a time and may answer a prompt:
    // coach calls on our side (4th down, PAT / 2-pt, onside, hurry-up) and Defense Cards on their key downs.
    // Headless callers pass auto=true: the AI coach and DC make the same calls with their default logic.
    // clock (Update 1): real NFL clock rules, timeouts, spikes, kneels, 2-/4-minute offense. Call Sheet clock style per side.
    const CLK = { aggr: { to: 120, spike: 45, dTo: 180, hurry4: 330, fourMin: 360, q2h: 150 }, bal: { to: 75, spike: 30, dTo: 140, hurry4: 300, fourMin: 300, q2h: 120 }, cons: { to: 45, spike: 20, dTo: 100, hurry4: 240, fourMin: 240, q2h: 120 } };
    let PACEK = 1.04; // snap-to-snap scale (tuned so a team runs ~62 plays)
    const playDur = ev => ev.kneel ? 2 : ev.spike ? 1 : ev.result === 'incomplete' || ev.result === 'sack' ? 5 : ev.result === 'int' ? 6 : Math.round(clamp(4 + Math.abs(ev.yards || 0) / 9, 4, 12));
    function clockPlay(off, st, k) { const qb = off.QB || {};
      return k === 'kneel' ? { call: 'kneel', kneel: true, type: 'run', result: 'run', carrier: qb.name, yards: st.yl > 2 ? -1 : 0, down: st.down, togo: st.togo, yl: st.yl, why: ['Victory formation: kneels to run the clock'], abil: [] }
        : { call: 'spike', spike: true, type: 'pass', result: 'incomplete', how: 'spike', target: null, yards: 0, down: st.down, togo: st.togo, yl: st.yl, why: ['Spikes it to stop the clock'], abil: [] }; }
    function* game(R, myRoster, opp, opts) {
      opts = Object.assign({}, opts || {}); const auto = !!opts.auto; const diff = opts.diff || 'pro'; const myDef = Object.assign({ rush: DIFF[diff].d, cov: DIFF[diff].d, rund: DIFF[diff].d }, opts.myDef || {});
      const SF = opts.staff || {}, SL = k => SF[k] || 0; myDef.rush += SL('rush'); myDef.cov += [0, 1, 3, 4][SL('cov')]; myDef.rund += 3 * SL('rund'); // staff trees v2 (12/12 audit: Run D is +3/+6/+9): DC branches every snap
      const sideMe = { tn: opts.myTn || (myRoster.OL ? TN(myRoster.OL.fk, myRoster.OL.season) : null), tag: 'me' + (myRoster.OL ? myRoster.OL.fk + myRoster.OL.season : ''), recent: [], book: opts.book || null, used: opts.book ? {} : null, mod: opts.book && opts.bookEd ? Object.fromEntries(opts.book.map(id => [id, modPlay(id, opts.bookEd[id])]).filter(x => x[1])) : null };
      const sideOpp = { tn: opp.ts ? TN(opp.ts.fk, opp.ts.season) : null, tag: opp.ts ? opp.ts.fk + opp.ts.season : 'opp', recent: [], book: null };
      const frontOpp = (opp.def && opp.def.front) || (opp.ts ? DL4(opp.ts.fk, opp.ts.season) : null), frontMe = opts.myFront || null;
      const dbOpp = opp.ts ? DB6(opp.ts.fk, opp.ts.season) : null, dbMe = opts.myDb || null;
      const CAPS = new Set(opts.caps || []); // capstones (econ.js CAP): caller / hawk / hidden
      const dcUpK = k => !!(opts.dcUp && opts.dcUp.includes(k)); // DC branch level 3: that unit's calls play as ★ with wider windows
      const HR = rng(Math.floor(R() * 4294967295) || 7); const hand = [];
      const CP = opts.cardPool && opts.cardPool.length ? opts.cardPool : CARD_IDS; for (let i = 0; i < (opts.cards ? opts.handSize || 4 : 0); i++) hand.push(CP[Math.floor(HR() * CP.length)]);
      const sigUsed = opts.noSig ? null : new Set(); const g = { to: { me: 3, them: 3 }, run: false, tmw: {}, ld: 5, me: 0, them: 0, q: 1, clock: 900, poss: R() < 0.5 ? 'me' : 'them', log: [], stats: { me: { yds: 0, plays: 0 }, them: { yds: 0, plays: 0 } }, impact: { pocketGain: 0, sepGain: 0, laneGain: 0, cards: 0, cardStops: 0, calls: 0, callsWon: 0, big: 0, mom: 0, momWon: 0, half: null }, mom: 0, split: { me: { p: 0, r: 0 }, them: { p: 0, r: 0 } } };
      // Build E1 X-Factors (econ.js): equipped ids in opts.xf; opts.home / opts.marquee from the schedule
      const XF = new Set(opts.xf || []), mom0 = XF.has('show') && opts.marquee ? 50 : XF.has('fresh') ? 25 : 0; g.mom = Math.max(mom0, opts.momStart || 0); // momStart: Tunnel speech boost (E2b)
      const bumpRo = (ro, b) => { const o = {}; for (const k in ro) { const p = ro[k]; if (!p) { o[k] = p; continue; } const c = Object.assign({}, p); ['acc', 'arm', 'iq', 'mob', 'burst', 'power', 'hands', 'route', 'speed', 'yac', 'pb', 'rb'].forEach(x => { if (typeof c[x] === 'number') c[x] = clamp(c[x] + b, 30, 99); }); o[k] = c; } return o; };
      // Fourth-Quarter Fuel: +2 once the 4th starts, however the 3rd ended (12/12 audit: mid-drive rollovers skipped it, so it fired in ~2% of games)
      let fuelOn = false; const fuel = () => { if (g.q === 4 && !fuelOn && XF.has('fuel')) { fuelOn = true; myRoster = bumpRo(myRoster, 3); } if (opts.speech && g.q === 3 && !g.spOff) { g.spOff = 1; myRoster = bumpRo(myRoster, -1); } };
      if (opts.speech) myRoster = bumpRo(myRoster, 1); // Tunnel speech (12/12 Chat D): +1 offense in the 1st half
      if (XF.has('show') && opts.marquee) myRoster = bumpRo(myRoster, 2); // Showtime: +2 offense in prime-time/marquee games (12/12)
      const bumpK = (ro, ks, b) => { const o = {}; for (const k in ro) { const p = ro[k]; if (!p) { o[k] = p; continue; } const c = Object.assign({}, p); ks.forEach(x => { if (typeof c[x] === 'number') c[x] = clamp(c[x] + b, 30, 99); }); o[k] = c; } return o; };
      const RUNK = ['burst', 'power', 'rb'], PASSK = ['route', 'pb']; // OC Run game / Pass game branches
      g.wind = Math.round((HR() * 2 - 1) * 14); const fgR = fgRange(opts);
      const kR = !opts.sheet ? fgR : opts.sheet.kick === 'safe' ? fgR - 6 : opts.sheet.kick === 'long' ? fgR + 4 : fgR;
      // Call Sheet (12/09): presets replace the in-game prompts (live and sims); only halftime stays live, plus the FG meter on a late tying/winning kick
      const SH = opts.sheet ? Object.assign({ trick: ['none', 'none'], dcall: ['none', 'none'], fourth: 'odds', two: 'chart', mom: 'both', kick: 'range', clock: 'bal' }, opts.sheet) : null;
      const LIVE = opts.live || null, sty = k => CLK[(k === 'me' && SH && SH.clock) || 'bal'] || CLK.bal;
      const tick = s => { if (s <= 0) return false; if ((g.q === 2 || g.q === 4) && !g.tmw[g.q] && g.clock > 120 && g.clock - s <= 120) { g.clock = 120; g.tmw[g.q] = 1; return true; } g.clock -= s; return false; };
      const bigKick = () => g.q >= 4 && g.clock <= 120 && g.me - g.them <= 0 && g.me - g.them >= -3;
      function* kickFG(mine, dist, pK, pK0, clutch) { if (mine && !auto && (!SH || bigKick())) { const M = fgMeter(dist, fgR, pK0, g.wind, clutch && XF.has('ice')); const a = yield Object.assign({ kind: 'fgMeter', dist, g: snap(g) }, M); if (a && typeof a.p === 'number') return meterOk(M, a); } return R() < pK; }
      const momG = (opts.momGain || 1) * (XF.has('fresh') ? 1.25 : 1); const addMom = x => { g.mom = clamp(g.mom + (x > 0 ? x * momG : x), 0, 100); };
      let myDefH = myDef;
      if (!auto && opts.toss) { const a = yield { kind: 'toss', ot: false, g: snap(g) }; if (a === 'me' || a === 'them') g.poss = a; }
      let half2Receive = g.poss === 'me' ? 'them' : 'me', yl = 25; g.ko = 1;
      const lead = mine => mine ? g.me - g.them : g.them - g.me;
      function* coach(type, options, def, extra) { if (SH && type !== 'halftime') return sheetAns(type, options, def, extra); if (auto) return def; g.impact.calls++; const a = yield Object.assign({ kind: 'coach', type, options, def, g: snap(g) }, extra || {}); return a || def; }
      function sheetAns(type, options, def, x) { const ids = options.map(o => o.id), hN = g.q <= 2 ? 0 : 1;
        if (type === 'momentum') { const m = SH.mom; if (m === 'off') return 'save'; if (m === 'hot') return x && x.mine ? 'hot' : 'save'; if (m === 'stand') return x && x.mine ? 'save' : 'stand'; return def; }
        if (type === 'trick') return ids.includes(SH.trick[hN]) ? SH.trick[hN] : 'none';
        if (type === 'dcall') return ids.includes(SH.dcall[hN]) ? SH.dcall[hN] : 'none';
        return def; }
      yield { kind: 'hand', hand: hand.slice() };
      while (true) {
        if (g.clock <= 0) {
          if (g.q === 2) { g.q = 3; fuel(); g.clock = 900; g.to = { me: 3, them: 3 }; g.run = false; g.poss = half2Receive; yl = 25; g.ko = 1; g.mom = Math.max(g.mom, mom0); yield { kind: 'quarter', q: 3, g: snap(g) };
            const sp = g.split, ai = g.me >= g.them ? (sp.them.r > sp.them.p * 0.8 ? 'box' : 'cover') : (sp.me.r >= sp.me.p * 0.6 ? 'pound' : 'air');
            const h = opts.noHalf ? null : yield* coach('halftime', HALF.map(x => ({ id: x[0], label: x[1], sub: x[2] })), ai, { info: `Their offense: ${sp.them.p} pass, ${sp.them.r} rush yds · Yours: ${sp.me.p} pass, ${sp.me.r} rush yds` });
            g.impact.half = h; const ad = (p, ks, b) => { const c = Object.assign({}, p); ks.forEach(k => { if (typeof c[k] === 'number') c[k] = clamp(c[k] + b, 30, 99); }); return c; };
            const mr = Object.assign({}, myRoster); myDefH = Object.assign({}, myDefH);
            if (h === 'air') { ['WR1', 'WR2', 'TE', 'FLEX'].forEach(k => mr[k] = ad(mr[k], ['route', 'speed'], 3)); mr.QB = ad(mr.QB, ['arm'], 2); opts.myPass = (opts.myPass || 0.58) + 0.08; opts.myDeep = (opts.myDeep || 0.12) + 0.04; }
            if (h === 'pound') { mr.RB = ad(mr.RB, ['burst', 'power'], 3); mr.OL = ad(mr.OL, ['rb'], 3); opts.myPass = (opts.myPass || 0.58) - 0.1; }
            if (h === 'protect') { mr.OL = ad(mr.OL, ['pb'], 4); mr.QB = ad(mr.QB, ['acc'], 2); }
            if (h === 'cover') { myDefH.cov += 4; myDefH.rund -= 2; }
            if (h === 'box') { myDefH.rund += 4; myDefH.rush += 2; myDefH.cov -= 2; }
            myRoster = mr; continue; }
          if (g.q < 4) { g.q++; g.clock = 900; g.run = false; fuel(); yield { kind: 'quarter', q: g.q, g: snap(g) }; }
          else if (g.me === g.them && !g.ot) { g.ot = true; g.q = 5; g.clock = 600; g.to = { me: 2, them: 2 }; g.run = false; g.poss = R() < 0.5 ? 'me' : 'them'; if (!auto && opts.toss) { const a = yield { kind: 'toss', ot: true, g: snap(g) }; if (a === 'me' || a === 'them') g.poss = a; } yl = 25; g.ko = 1; yield { kind: 'quarter', q: 5, g: snap(g) }; continue; }
          else break;
        }
        // one drive
        const mine = g.poss === 'me'; const off = mine ? myRoster : opp.roster;
        const offC = mine && opts.ocCall ? bumpRo(off, opts.ocCall) : off; // OC Calls branch + Analytics: your offense on coach-called snaps
        // ST Returns / Coverage (staff trees v2): a share of kicks and punts swing field position; tagged on the drive banner
        let stTag = null; const cDone = {}; if (g.ko) { g.ko = 0; const rv = mine, lv = rv ? SL('ret') : SL('kcov'), pc = (rv ? 0.12 : 0.16) * lv + (rv ? opts.kickRet || 0 : opts.kickPin || 0); // + Kicking Complex returns/pins (12/12)
          if (pc > 0 && R() < pc) { const d = rv ? 8 + Math.floor(R() * 8) : (lv ? 8 + Math.floor(R() * 8) : 6 + Math.floor(R() * 7)); yl = clamp(yl + (rv ? d : -d), 5, 60); stTag = rv ? `ST · RETURNS +${d} YDS` : `ST · COVERAGE PINS THEM −${d}`; g.impact.stHelp = (g.impact.stHelp || 0) + 1; }
          else if (!rv && opts.koDeep) yl = clamp(yl - opts.koDeep, 5, 60); // ST Kicking (12/12): deeper kicks, their drive starts back
          else if (rv && CAPS.has('hidden') && (g.capRet || 0) < (g.q >= 3 ? 2 : 1)) { g.capRet = g.q >= 3 ? 2 : 1; const d = 10 + Math.floor(R() * 9); yl = clamp(yl + d, 5, 60); stTag = `★ ST · HIDDEN YARDAGE +${d} YDS`; g.impact.cap = (g.impact.cap || 0) + 1; } }
        const st = { down: 1, togo: Math.min(10, 100 - yl), yl, q: g.q, clock: g.clock }; let driveYds = 0, plays = 0, result = null;
        g.run = false; // after a change of possession the clock starts on the snap
        const hurryAI = () => { const c = sty(mine ? 'me' : 'them'), ld = lead(mine);
          if (g.q === 2) return g.clock <= c.q2h && ld <= 14 && !(st.yl < 20 && g.clock < 45) && !(ld >= 0 && st.yl < 30 && g.clock <= 40);
          if (g.q >= 4) return (ld <= 0 && g.clock <= (g.q === 5 ? 150 : c.hurry4)) || (ld <= -9 && g.clock <= 600);
          return false; };
        let hurry = hurryAI(), fourMin = false;
        const key = g.q === 5 || (hurry && (g.q >= 4 || mine)) || (g.q >= 4 && g.clock <= 420 && Math.abs(g.me - g.them) <= 8);
        yield { kind: 'drive', mine, team: mine ? 'You' : opp.short, yl: st.yl, hurry, key, stTag, g: snap(g) };
        let momUse = null;
        if (g.mom >= 100) {
          const o = mine ? [{ id: 'hot', label: 'Hot Drive', sub: '+0.4 yd separation, +0.3 s pocket, +0.3 yd run lanes this drive' }, { id: 'save', label: 'Save it', sub: 'keep the meter full for later' }]
            : [{ id: 'stand', label: 'Goal-Line Stand', sub: '+6 pass rush, coverage and run D this drive' }, { id: 'save', label: 'Save it', sub: 'keep the meter full for later' }];
          const u = yield* coach('momentum', o, mine ? 'hot' : 'stand', { mine });
          if (u === 'hot' || u === 'stand') { momUse = u; g.mom = 0; g.impact.mom++; yield { kind: 'momUse', use: u, mine, g: snap(g) }; }
        }
        let dOn = null; let def = mine ? opp.def : myDefH; if (momUse === 'stand') def = { rush: def.rush + 6, cov: def.cov + 6, rund: def.rund + 6 };
        const halfN = g.q <= 2 ? 1 : 2, T = Math.min(3, trickTier(opts.schemer, opts.playbook) + (opts.trickPlus || 0)), cost = TCOST[T]; g.trk = g.trk || {}; let trickNext = null, trickAdj = 0, trickLast = false; const dr = { runs: 0, outs: 0 };
        if (mine && (!auto || SH) && !momUse && !g.armed && g.mom >= cost && (g.trk[halfN] || 0) < TCAP[T]) {
          let u = 'none';
          if (!auto || SH) { const tm = trickMenu(off, def, opts.schemer, T); u = yield* coach('trick', tm.concat([{ id: 'none', label: 'Not now', sub: 'keep the meter for later' }]), 'none', { st: Object.assign({}, st), mom: g.mom, cost }); }
          if (TRICKS[u]) { g.armed = u; g.mom -= cost; g.trk[halfN] = (g.trk[halfN] || 0) + 1; g.impact.tricks = (g.impact.tricks || 0) + 1; if (!auto) yield { kind: 'trickArm', id: u, g: snap(g) }; }
        }
        const dCost = opts.dcCost || DCOST;
        if (!mine && (!auto || SH) && !momUse && !g.darmed && g.mom >= dCost && ((g.dtk && g.dtk[halfN]) || 0) < (opts.dcTwo ? 2 : 1)) {
          const w = k => dcWide(opts.dcStars) || dcUpK(k), own = opts.dcOwn || [], pk = k => dcUpK(k) || dcallPack(k, own);
          const o = Object.keys(DCALLS).map(k => ({ id: k, label: DCALLS[k].label + (pk(k) ? ' ★' : ''), sub: DCALLS[k].tag + ' · ' + dcallWinTxt(k, w(k)) + (pk(k) ? ' · stronger version' : '') }));
          const u = yield* coach('dcall', o.concat([{ id: 'none', label: 'Not now', sub: 'keep the meter for later' }]), 'none', { mom: g.mom, cost: dCost });
          if (DCALLS[u]) { g.darmed = u; g.mom -= dCost; (g.dtk = g.dtk || {})[halfN] = ((g.dtk[halfN]) || 0) + 1; g.impact.dcalls = (g.impact.dcalls || 0) + 1; yield { kind: 'dcArm', id: u, pack: pk(u), g: snap(g) }; }
        }
        while (!result) {
          st.q = g.q; st.clock = g.clock; st.lead = lead(mine);
          // clock: between snaps it runs unless the last play stopped it; timeouts, spikes and kneels decided here
          const sK = mine ? 'me' : 'them', dK = mine ? 'them' : 'me', cS = sty(sK), cD = sty(dK), late2 = (g.q === 2 || g.q >= 4) && g.clock <= 120, ld0 = lead(mine);
          hurry = mine && LIVE && LIVE.hurry != null && late2 ? !!LIVE.hurry : hurryAI();
          fourMin = !hurry && g.q >= 4 && ld0 >= 1 && ld0 <= 16 && g.clock <= cS.fourMin;
          let spikeNow = false, kneelNow = false;
          if (g.run) {
            const tn = (mine ? sideMe : sideOpp).tn, nh = tn ? tn[1] : 0.1;
            let gap = Math.round((hurry ? 23 : fourMin ? 44 : 40 - 11 * nh) * PACEK + (HR() - 0.5) * 6) - g.ld - (g.run === 'oob' ? 6 : 0);
            gap = Math.max(hurry ? 8 : 12, gap);
            const needPts = g.q === 2 || g.q === 5 || ld0 <= 0, fgOk = 100 - st.yl + 17 <= (mine ? kR : 52);
            let toBy = null;
            if (LIVE && LIVE.to && g.to.me > 0) { toBy = 'me'; LIVE.to = false; }
            else if (hurry && needPts && g.to[sK] > 0 && (g.clock <= cS.to || g.clock - gap <= 3)) toBy = sK;
            else if (!hurry && g.q >= 4 && g.to[dK] > 0 && ld0 > 0 && ld0 <= 16 && g.clock <= cD.dTo) toBy = dK;
            if (!toBy && hurry && needPts && g.clock > 9 && (st.down < 3 || (st.down === 3 && fgOk)) && (g.clock <= cS.spike || g.clock - gap <= 3)) { spikeNow = true; gap = g.clock < 25 ? 7 : 10; }
            if (toBy) { g.to[toBy]--; g.impact.to = (g.impact.to || 0) + (toBy === 'me' ? 1 : 0); g.run = false; yield { kind: 'timeout', side: toBy, mine: toBy === 'me', left: g.to[toBy], g: snap(g) }; }
            else if (tick(gap)) yield { kind: 'twoMin', g: snap(g) };
            g.run = false;
            if (g.clock <= 0) { if (g.q === 2 || g.q >= 4) { result = 'clock'; break; } g.q++; g.clock = 900; fuel(); }
            st.q = g.q; st.clock = g.clock;
          }
          if (!hurry && !spikeNow && (g.q >= 4 ? ld0 > 0 : g.q === 2 && ld0 >= 0 && st.yl < 40)) { const k = 4 - st.down, burn = k * 2 + Math.max(0, k - g.to[dK]) * 40; if (st.down < 4 ? g.clock <= burn : g.clock <= 3) kneelNow = true; }
          const special = spikeNow || kneelNow;
          let forced = null;
          if (!special && mine && (!auto || SH) && st.down < 4 && g.clock <= 20 && 100 - st.yl + 17 <= kR && (g.q === 2 || (g.q >= 4 && st.lead <= 0 && st.lead >= -3))) {
            const d = 100 - st.yl + 17, p0 = clamp(kickP(d) + (opts.kickAdj || 0), 0.3, 0.995);
            const u = yield* coach('fglate', [{ id: 'kick', label: `Kick the ${d}-yd field goal`, sub: `timing meter · ~${Math.round(p0 * 100)}% for a clean kick`, odds: p0 }, { id: 'play', label: 'Run one more play', sub: `${g.clock}s left · the clock may run out` }], 'kick', { st: Object.assign({}, st) });
            if (u === 'kick') { const ok = yield* kickFG(true, d, p0, p0, g.q >= 4); g.clock -= 5; result = ok ? 'FG' : 'missed FG'; if (ok) g.me += 3; yield { kind: 'kick', mine, dist: d, ok, g: snap(g) }; break; }
          }
          if (st.down === 4 && !special) {
            const clutch = st.q >= 4 && Math.abs(st.lead) <= 3, fgDist = 100 - st.yl + 17, pK0 = clamp(kickP(fgDist) + (mine ? (opts.kickAdj || 0) : 0), 0.3, 0.995), pK = clamp(pK0 + (mine && XF.has('ice') && clutch ? 0.08 : 0), 0.3, 0.995), late4 = st.q >= 4 && st.lead < 0 && g.clock < 300;
            const aiGo = (st.togo <= 1 && st.yl > 45) || late4 || (st.togo <= 3 && st.yl >= 60 && st.yl < 70);
            let dec = aiGo ? 'go' : fgDist <= (mine && !auto ? Math.min(56, fgR) : 56) ? 'fg' : 'punt';
            if (mine && SH) { const inR = fgDist <= kR, sty = SH.fourth;
              const go = sty === 'safe' ? late4 || (st.togo <= 1 && st.yl >= 60 && !inR) : sty === 'aggr' ? late4 || (st.togo <= 2 && st.yl >= 40) || (st.togo <= 4 && st.yl >= 55) || (st.togo <= 6 && st.yl >= 62 && !inR) : aiGo;
              dec = go ? 'go' : inR ? 'fg' : 'punt'; if (go) forced = bestGo(offC, def, st).call; }
            else if (mine && !auto && (late4 || (st.yl >= 40 && st.togo <= 2) || (st.yl >= 55 && st.togo <= 5) || (st.yl >= 60 && fgDist <= 60))) {
              const bg = bestGo(offC, def, st); const net = Math.round(clamp(100 - st.yl - 10, 20, 40));
              const o = [{ id: 'go', label: 'Go for it', sub: `${Math.round(bg.p * 100)}% to convert · ${bg.call === 'run_in' ? 'inside run' : 'quick pass'}`, odds: bg.p }];
              if (fgDist <= fgR) o.push({ id: 'fg', label: `${fgDist}-yd field goal`, sub: `timing meter · ~${Math.round(pK * 100)}% for a clean kick · +3`, odds: pK });
              o.push({ id: 'punt', label: 'Punt', sub: `pins them ~${net} yds deeper` });
              const ak = g.armed && !trickWin(g.armed, st, dr, T) ? g.armed : null;
              if (ak) { const p = trickOdds(off, def, st, ak, opts.schemer, TFORCE); o.push({ id: 'force', label: `Force the ${TRICKS[ak].label}`, sub: `outside its window · ${Math.round(p * 100)}% to convert`, odds: p, trick: 1 }); }
              dec = yield* coach('fourth', o, dec, { st: Object.assign({}, st) }); if (dec === 'go') forced = bg.call;
              if (dec === 'force') { trickNext = ak; trickAdj = TFORCE; g.armed = null; dec = 'trick'; }
            }
            if (g.armed && !trickNext && trickWin(g.armed, st, dr, T) && mine) { trickNext = g.armed; trickAdj = TBON[T]; g.armed = null; dec = 'trick'; }
            if (dec === 'fg') { const ok = yield* kickFG(mine, fgDist, pK, pK0, clutch); g.clock -= 5; result = ok ? 'FG' : 'missed FG'; if (ok) { mine ? g.me += 3 : g.them += 3; } const kTag = mine && ok && fgDist >= 48 && SL('kick') ? `ST · KICKING +${SL('kick')}` : null; if (kTag) g.impact.stHelp = (g.impact.stHelp || 0) + 1; yield { kind: 'kick', mine, dist: fgDist, ok, stTag: kTag, g: snap(g) }; break; }
            if (dec === 'punt') { const net = Math.round(clamp(40 + gauss(R) * 6 + (mine ? opts.puntAdj || 0 : 0), 25, 64)); yl = clamp(100 - (st.yl + net), 5, 40); if (st.yl + net >= 100) yl = 20; g.clock -= 8; result = 'punt'; yield { kind: 'punt', mine, net, g: snap(g) }; g.poss = mine ? 'them' : 'me'; g.ko = 1; break; }
          }
          if (special);
          else if (mine && g.armed && !trickNext && st.down < 4 && trickWin(g.armed, st, dr, T)) { trickNext = g.armed; trickAdj = TBON[T]; g.armed = null; }
          // last chance: an armed trick never goes unused. Inside the last 4:00 of Q4 (or OT) it fires on the next snap before 4th down, at plain odds
          else if (mine && g.armed && !trickNext && st.down < 4 && (g.q > 4 || (g.q === 4 && g.clock <= 240)) && TRICKS[g.armed].when !== 'fourth') { trickNext = g.armed; trickAdj = 0; g.armed = null; trickLast = true; }
          const fmP = ld0 <= 8 ? 0.3 : 0.18; let call = special ? (spikeNow ? 'spike' : 'kneel') : forced || (mine ? autoCall(R, st, off, hurry ? 0.8 : fourMin ? fmP : opts.myPass, opts.myDeep) : autoCall(R, st, off, hurry ? Math.max(0.8, opp.passRate) : fourMin ? fmP : opp.passRate, opp.deep));
          const ctx = { sig: mine ? sigUsed : null, hurry, hot: momUse === 'hot', tells: mine && XF.has('tells'), rty: mine && XF.has('rty'), scheme: mine ? null : opts.scheme || null, front: mine ? frontOpp : frontMe, db: mine ? dbOpp : dbMe, side: mine ? sideMe : sideOpp };
          let offS = forced && mine && opts.ocCall ? offC : off, defS = def;
          // OC branches (staff trees v2): Run game on runs, Pass game on passes, Situational on 3rd down and in the red zone
          let cTag = null; if (mine && !trickNext) { const run = call.indexOf('run') === 0, lb = run ? [0, 2, 3, 5][SL('run')] : SL('pass'), sit = (st.down === 3 || st.yl >= 80 ? [0, 1, 1, 2][SL('sit')] : 0) + (st.down === 3 ? opts.an3 || 0 : 0); // 12/12 audit: Situational trimmed, Analytics adds 3rd downs
            if (lb) offS = bumpK(offS, run ? RUNK : PASSK, lb); if (sit && !forced) offS = bumpRo(offS, sit); if (lb || sit) cTag = { run, lb, sit };
            if (CAPS.has('caller') && (g.capCall || 0) < (g.q >= 3 ? 2 : 1) && st.down === 3 && st.togo >= 4 && !forced) { g.capCall = g.q >= 3 ? 2 : 1; offS = bumpRo(offS, 8); cTag = Object.assign(cTag || { run, lb: 0, sit: 0 }, { cap: 1 }); } }
          if (!mine && CAPS.has('hawk') && g.q >= 3) ctx.hawk = true;
          if (!mine && XF.has('bend') && (st.yl >= 70 || st.down === 3)) defS = { rush: def.rush + 5, cov: def.cov + 5, rund: def.rund + 5 };
          if (mine && XF.has('ice') && g.q >= 4 && Math.abs(g.me - g.them) <= 8) offS = bumpRo(offS, 3);
          if (!mine && (ctx.hawk || (XF.has('fresh') && g.q >= 3))) { const fr = XF.has('fresh') && g.q >= 3 ? 4 : 0, b = (ctx.hawk ? 1.5 : 0) + fr; defS = { rush: defS.rush + b, cov: defS.cov + b, rund: defS.rund + fr }; } // 12/12: Takeaway Artist +1.5 coverage/rush late, Fresh Legs +4 team D after halftime
          if (!mine && opts.home && XF.has('pit') && !trickNext) { const pp = st.down >= 3 ? 6 : 2; offS = Object.assign({}, off, { QB: Object.assign({}, off.QB, { acc: off.QB.acc - pp, iq: off.QB.iq - pp }) });
            if (R() < 0.07 && st.yl > 6) { st.yl -= 5; st.togo += 5; ctx.flag = 'FALSE START · CROWD NOISE'; } }
          // once it fires, the call holds for the rest of that drive
          if (special);
          else if (!mine && dOn) ctx.card = dOn;
          else if (!mine && g.darmed && dcallWin(g.darmed, st, dcWide(opts.dcStars) || dcUpK(g.darmed))) { const k = g.darmed; g.darmed = null; ctx.card = dOn = 'dc_' + k + (dcUpK(k) || dcallPack(k, opts.dcOwn) ? '_p' : ''); ctx.dcall = k; g.impact.dcFired = (g.impact.dcFired || 0) + 1; }
          if (!special && !mine && !ctx.card && keyMoment(st) && hand.length) {
            const hint = sitHint(st, opp.passRate, opp.deep); let pc = null;
            const aiPick = () => { if ((st.down === 3 && st.togo >= 5) || st.yl >= 85 || (st.q >= 4 && st.clock <= 120)) { const b = hand.slice().sort((x, y) => cardFit(y, hint) - cardFit(x, hint))[0]; if (cardFit(b, hint) > 3) return b; } return null; };
            if (auto) pc = aiPick();
            else { pc = yield { kind: 'dcard', st: Object.assign({}, st), hint, hand: hand.slice(), fit: hand.map(id => +cardFit(id, hint).toFixed(1)), g: snap(g) }; if (pc === 'auto') pc = aiPick(); }
            if (pc && hand.includes(pc)) { hand.splice(hand.indexOf(pc), 1); ctx.card = pc; g.impact.cards++; }
          }
          const ev = special ? clockPlay(off, st, call) : trickNext ? trickPlay(R, off, def, st, trickNext, opts.schemer, trickAdj) : resolvePlay(R, offS, defS, st, call, ctx); if (trickNext) { ev.trickWin = trickAdj > 0; ev.trickLast = trickLast; ev.trickCost = cost; } trickNext = null; trickAdj = 0; trickLast = false;
          if (mine) { dr.runs = ev.type === 'run' && !ev.trick ? dr.runs + 1 : 0; dr.outs = ev.call === 'run_out' && !ev.trick ? dr.outs + 1 : 0; } ev.kind = 'play'; ev.mine = mine; ev.team = mine ? 'You' : opp.short; ev.ctx = ctx; ev.hurry = hurry;
          ev.fourMin = fourMin; ev.cs = g.clock;
          if (forced) ev.goForIt = true;
          if (ctx.card) { ev.cardStop = !!(ev.result === 'int' || ev.fumble || (ev.yards || 0) < st.togo); if (ev.cardStop) g.impact.cardStops++; }
          if (!ev.trick) { const ok = !ev.fumble && ev.result !== 'int', fd = ok && (ev.yards || 0) >= st.togo, td = ok && st.yl + (ev.yards || 0) >= 100; let ct = null;
            if (cTag && cTag.cap && fd) ct = ['★ OC', 'PLAY-CALLER', 6];
            else if (cTag) { if (cTag.sit && ((st.down === 3 && fd) || (st.yl >= 80 && td))) ct = ['OC', 'SITUATIONAL', cTag.sit];
              else if (cTag.lb && cTag.run && ev.type === 'run' && ok && ((fd && st.down >= 3) || (ev.yards || 0) >= 12)) ct = ['OC', 'RUN GAME', cTag.lb];
              else if (cTag.lb && !cTag.run && ev.result === 'complete' && ok && ((fd && st.down >= 3) || ev.big)) ct = ['OC', 'PASS GAME', cTag.lb]; }
            if (!mine && ctx.hawk && ev.result === 'int') ct = ['★ DC', 'TAKEAWAY ARTIST', 0];
            else if (!mine) { if (ev.result === 'sack' && SL('rush')) ct = ['DC', 'PASS RUSH', SL('rush')]; else if ((ev.result === 'int' || ev.how === 'breakup') && SL('cov')) ct = ['DC', 'COVERAGE', SL('cov')]; else if (ev.type === 'run' && (ev.yards || 0) <= 0 && SL('rund')) ct = ['DC', 'RUN D', SL('rund')]; }
            if (ct && !cDone[ct[0]]) { cDone[ct[0]] = 1; ev.coach = `${ct[0]} · ${ct[1]}${ct[2] ? ' +' + ct[2] : ''}`; g.impact.coach = (g.impact.coach || 0) + 1; if (ct[0][0] === '★') g.impact.cap = (g.impact.cap || 0) + 1; } }
          if (mine) { if (ev.pocket) g.impact.pocketGain += ev.pocket - LEAGUE.pocket; if (ev.sep != null) g.impact.sepGain += ev.sep - LEAGUE.sep; if (ev.lane != null) g.impact.laneGain += ev.lane - 1; if (ev.big) g.impact.big++; if (forced && (ev.yards || 0) >= st.togo && !ev.fumble && ev.result !== 'int') g.impact.callsWon++; }
          { let oob = false; const r = ev.result; if (!special && !ev.fumble && st.yl + (ev.yards || 0) < 100 && (r === 'complete' || r === 'run' || r === 'scramble')) { let p = r === 'complete' ? (hurry ? 0.32 : 0.18) : r === 'scramble' ? 0.25 : ev.call === 'run_out' ? 0.2 : 0.05; if (hurry && r !== 'complete') p *= 1.5; if (fourMin) p *= 0.3; oob = HR() < p; }
            ev.oob = oob; const dur = playDur(ev); ev.clock = dur; g.ld = dur; const tw = tick(dur); if (tw) ev.twoMin = true;
            const stopWin = (g.q === 2 && g.clock <= 120) || (g.q >= 4 && g.clock <= 300), in2 = (g.q === 2 || g.q >= 4) && g.clock <= 120;
            g.run = r === 'incomplete' || r === 'int' || ev.fumble || tw ? false : r === 'sack' ? !in2 : oob ? (stopWin ? false : 'oob') : true; }
          plays++; const side = g.stats[mine ? 'me' : 'them']; side.plays++; side.yds += ev.yards || 0;
          g.split[mine ? 'me' : 'them'][ev.type === 'run' || ev.result === 'scramble' ? 'r' : 'p'] += ev.yards || 0;
          if (mine) { if (ev.big) addMom(20); if (ev.result === 'int' || ev.fumble) addMom(-15); } else { if (ev.result === 'int' || ev.fumble) addMom(25); if (ev.result === 'sack') addMom(8); if (ev.big) addMom(-8); }
          if (st.yl + (ev.yards || 0) >= 100) addMom(mine ? 15 : -10);
          if (ev.result === 'int' || ev.fumble) { ev.turnover = true; result = ev.result === 'int' ? 'INT' : 'fumble'; const spot = clamp(100 - (st.yl + (ev.yards || 0) + (ev.result === 'int' ? ev.depth : 0)), 1, 99); yl = clamp(spot, 5, 95); yield Object.assign(ev, { g: snap(g) }); g.poss = mine ? 'them' : 'me'; break; }
          st.yl += ev.yards; driveYds += ev.yards;
          if (st.yl >= 100) {
            ev.td = true; mine ? g.me += 6 : g.them += 6; result = 'TD'; yield Object.assign(ev, { g: snap(g) });
            if (!g.ot) {
              const la = lead(mine); let pat = st.q >= 4 && g.clock < 720 && [-2, -5, -10, 1, 5].includes(la) ? 'two' : 'kick';
              const two = { down: 4, togo: 2, yl: 98, q: st.q, clock: g.clock };
              if (mine && SH) pat = SH.two === 'never' ? 'kick' : SH.two === 'always' ? 'two' : pat;
              else if (mine && !auto && st.q >= 3) { const bg = bestGo(offC, def, two); pat = yield* coach('pat', [{ id: 'kick', label: 'Kick the PAT', sub: '94% good · +1', odds: 0.94 }, { id: 'two', label: 'Go for 2', sub: `${Math.round(bg.p * 100)}% · +2 · ${bg.call === 'run_in' ? 'inside run' : 'quick pass'}`, odds: bg.p }], pat, { lead: la }); }
              let ok; if (pat === 'kick') ok = R() < 0.94; else { const e2 = resolvePlay(R, mine && (!auto || SH) ? offC : off, def, two, R() < 0.45 ? 'run_in' : 'short', {}); ok = !(e2.result === 'int' || e2.fumble) && e2.yards >= 2; }
              if (ok) { const pts = pat === 'kick' ? 1 : 2; mine ? g.me += pts : g.them += pts; }
              yield { kind: 'pat', mine, pat, ok, g: snap(g) };
            }
            g.poss = mine ? 'them' : 'me'; yl = 25; g.ko = 1; break;
          }
          if (st.yl <= 0) { ev.safety = true; mine ? g.them += 2 : g.me += 2; result = 'safety'; yield Object.assign(ev, { g: snap(g) }); yl = 35; break; }
          if (ev.yards >= st.togo) { st.down = 1; st.togo = Math.min(10, 100 - st.yl); ev.firstDown = true; } else { st.down++; st.togo -= ev.yards; }
          yield Object.assign(ev, { g: snap(g) });
          if (st.down > 4) { result = 'downs'; yl = clamp(100 - st.yl, 1, 99); g.poss = mine ? 'them' : 'me'; break; }
          if (g.clock <= 0 && (g.q === 2 || g.q >= 4)) { result = 'clock'; break; }
          if (g.clock <= 0) { g.q++; g.clock = 900; g.run = false; fuel(); if (g.q === 3) { result = 'half'; break; } }
        }
        if (!mine && (result === 'punt' || result === 'downs')) addMom(10); if (mine && result === 'downs') addMom(-15); // Call Sheet: a failed 4th-down try costs momentum like a turnover
        if (momUse && (mine ? result === 'TD' : result !== 'TD')) g.impact.momWon++;
        if (result === 'FG' || result === 'missed FG') { if (result === 'missed FG') yl = clamp(100 - st.yl - 7, 20, 80); else { yl = 25; g.ko = 1; } g.poss = mine ? 'them' : 'me'; }
        if (result === 'safety') g.poss = mine ? 'them' : 'me';
        yield { kind: 'driveEnd', mine, team: mine ? 'You' : opp.short, result, yds: driveYds, plays, summary: summary(mine ? 'You' : opp.name, result, driveYds, plays), g: snap(g) };
        if (g.ot && g.me !== g.them) break;
        // kickoff after a score: the trailing team can try an onside kick late
        if ((result === 'TD' || result === 'FG') && g.clock > 0) {
          const lk = lead(mine); const aiOn = g.q >= 4 && lk < 0 && lk >= -16 && g.clock <= 150; let ko = aiOn ? 'onside' : 'deep';
          if (mine && !auto && g.q >= 4 && lk < 0 && g.clock <= 360) ko = yield* coach('kickoff', [{ id: 'onside', label: 'Onside kick', sub: `~${Math.round((opts.onsideP || 0.14) * 100)}% to recover near midfield`, odds: opts.onsideP || 0.14 }, { id: 'deep', label: 'Kick deep', sub: 'they start at their 25' }], ko, { lead: lk });
          if (ko === 'onside') { const rec = R() < (mine ? opts.onsideP || 0.14 : 0.14); g.poss = rec === mine ? 'me' : 'them'; yl = rec ? 46 : 56; g.ko = 0; g.clock -= 4; yield { kind: 'onside', mine, rec, g: snap(g) }; }
        }
        if (result === 'clock' && g.q === 2) { g.clock = 0; }
      }
      const won = g.me > g.them;
      return { kind: 'final', me: g.me, them: g.them, won, tie: g.me === g.them, impact: g.impact, stats: g.stats, opp: opp.name };
    }
    function summary(team, result, yds, plays) { const r = { TD: 'TD', FG: 'FG', 'missed FG': 'missed FG', punt: 'punt', INT: 'INT', fumble: 'fumble', downs: 'turnover on downs', safety: 'safety', clock: 'end of half', half: 'end of half' }[result] || result; return `${team} drove ${yds} yds in ${plays} plays, ${r}`; }
    function snap(g) { return { to: g.to ? [g.to.me, g.to.them] : null, run: !!g.run, me: g.me, them: g.them, q: g.q, clock: Math.max(0, g.clock), mom: Math.round(g.mom || 0), armed: g.armed || null, darmed: g.darmed || null }; }
    // pregame scouting (12/10): simulate their snaps the way the game will play them; scheme = your pregame scheme (or null)
    function scoutOff(opp, def, scheme, n) {
      n = n || 600; const R = rng(4243 + (opp.ts ? opp.ts.season * 31 + opp.ts.fk.length : 7)), off = opp.roster, slots = ['WR1', 'WR2', 'TE', 'FLEX', 'RB'];
      const t = { pass: 0, run: 0, tgt: {}, car: 0, yds: {}, big: 0, plays: 0, rzP: 0, rzN: 0, rzT: {}, sack: 0, scr: 0, int: 0, comp: 0, att: 0, ydsP: 0, ydsR: 0 }; slots.forEach(s => { t.tgt[s] = 0; t.yds[s] = 0; t.rzT[s] = 0; });
      for (let i = 0; i < n; i++) {
        const down = 1 + Math.floor(R() * 3), togo = down === 1 ? 10 : 1 + Math.floor(R() * 10), yl = i % 4 === 0 ? 80 + Math.floor(R() * 15) : 20 + Math.floor(R() * 55);
        const st = { down, togo: Math.min(togo, 100 - yl), yl, q: 2, clock: 600, lead: 0 }, call = autoCall(R, st, off, opp.passRate, opp.deep), rz = yl >= 80;
        const ev = resolvePlay(R, off, def, st, call, { scheme }); t.plays++; if (rz) t.rzN++;
        if (ev.type === 'run') { t.run++; t.car++; t.ydsR += ev.yards; if (ev.yards >= 20) t.big++; continue; }
        t.pass++; if (rz) t.rzP++; if (ev.result === 'sack') { t.sack++; continue; } if (ev.result === 'scramble') { t.scr++; continue; }
        const s = ev.slot && slots.includes(ev.slot) ? ev.slot : null; if (ev.how === 'throwaway') continue; t.att++;
        if (s) { t.tgt[s]++; if (rz) t.rzT[s]++; } if (ev.result === 'int') t.int++; if (ev.result === 'complete') { t.comp++; t.ydsP += ev.yards; if (s) t.yds[s] += ev.yards; if (ev.yards >= 20) t.big++; } }
      const tt = slots.reduce((a, k) => a + t.tgt[k], 0) || 1, rzt = slots.reduce((a, k) => a + t.rzT[k], 0) || 1;
      return { passRate: t.pass / t.plays, share: Object.fromEntries(slots.map(k => [k, t.tgt[k] / tt])), rzShare: Object.fromEntries(slots.map(k => [k, t.rzT[k] / rzt])), rzPass: t.rzP / Math.max(1, t.rzN),
        big: t.big / t.plays, ypa: t.ydsP / Math.max(1, t.att), ypc: t.ydsR / Math.max(1, t.car), comp: t.comp / Math.max(1, t.att), sack: t.sack / Math.max(1, t.pass), scr: t.scr / Math.max(1, t.pass), int: t.int / Math.max(1, t.att) };
    }
    function playAuto(R, my, opp, opts) { const it = game(R, my, opp, Object.assign({ auto: true }, opts)); let r = it.next(); const evs = []; while (!r.done) { evs.push(r.value); r = it.next(); } return { final: r.value, events: evs }; }

    // ---------- 2-Minute Drill v2 (Big Move gate) ----------
    // own 25, 2:00 left, every snap is yours. Before each snap the Deadline D shows a look, and every look has a real weakness:
    // blitz -> quick pass; two-high shell -> run or underneath; stacked box -> deep / play-action; soft zone -> time to throw deep.
    // The look is applied as a real Defense Card effect, so reading it right is a real edge. Every drive ends in an offer:
    // TD = pick 1 of 3 elite, FG range = pick 1 of 2 solid, stalled (or a turnover) = 1 depth offer for your weakest starter.
    const DLOOKS = {
      blitz: { label: 'Blitz look', tell: 'Safety walked down, linebackers creeping into the A-gaps', eff: { rush: 18, cov: -10, shortCov: -4, blitz: true } },
      two: { label: 'Two-high shell', tell: 'Both safeties 15 yards deep, six in the box', eff: { deepCov: 18, rund: -22, shortCov: -6 } },
      box: { label: 'Stacked box', tell: 'Eight in the box, one safety deep', eff: { rund: 18, cov: -12, shortCov: 16, rush: -5 } },
      soft: { label: 'Soft zone', tell: 'Corners bailing 8 yards off, only three rushing', eff: { rush: -16, shortCov: 14, deepCov: -4 } } };
    const DLOOK_IDS = Object.keys(DLOOKS);
    const DRILL_D = { rush: 76, cov: 76, rund: 76 }, DRILL_T = { incomplete: 6, run: 20, sack: 30, play: 12 }; // completions = hurry-up to the line or out of bounds;
    const drillDef = diff => ({ rush: DRILL_D.rush + DIFF[diff].opp, cov: DRILL_D.cov + DIFF[diff].opp, rund: DRILL_D.rund + DIFF[diff].opp });
    function drillLook(R, last) { // never the same look three snaps running
      let ids = DLOOK_IDS; if (last.length >= 2 && last[0] === last[1]) ids = ids.filter(k => k !== last[0]);
      return pick(R, ids);
    }
    function* drill(R, myRoster, diff) {
      const def = drillDef(diff);
      const st = { down: 1, togo: 10, yl: 25, q: 4, clock: 120 }; let clock = 120; const last = [];
      const fgRangeNow = () => (100 - st.yl + 17) <= 50;
      while (clock > 0) {
        const look = drillLook(R, last); last.unshift(look);
        const call = yield { kind: 'callPlay', st: Object.assign({}, st, { clock }), drill: true, look, lookInfo: { label: DLOOKS[look].label, tell: DLOOKS[look].tell } };
        const ev = resolvePlay(R, myRoster, def, st, call || 'short', { card: 'dl_' + look }); ev.kind = 'play'; ev.mine = true; ev.look = look;
        clock -= ev.result === 'incomplete' ? DRILL_T.incomplete : ev.result === 'sack' ? DRILL_T.sack : ev.type === 'run' ? DRILL_T.run : DRILL_T.play;
        ev.cardStop = !!(ev.turnover || ev.result === 'int' || ev.fumble || (ev.yards || 0) < st.togo);
        if (ev.turnover || ev.result === 'int' || ev.fumble) { yield ev; return 'depth'; }
        st.yl += ev.yards; if (st.yl >= 100) { ev.td = true; yield ev; return 'elite'; }
        if (ev.yards >= st.togo) { st.down = 1; st.togo = Math.min(10, 100 - st.yl); } else { st.down++; st.togo -= ev.yards; }
        yield ev; if (st.down > 4) return fgRangeNow() ? 'solid' : 'depth'; // in range on 4th, you'd have kicked it
      }
      return fgRangeNow() ? 'solid' : 'depth';
    }
    // offer ladder: elite = pick 1 of 3 (87-93), solid = pick 1 of 2 (81-86), depth = 1 (76-82) for the weakest starter.
    // Each choice is a different slot; a slot with no upgrade in the band hands its spot to the next slot. Clout can lift the band +3.
    const WAR_CHEST = 6; // $M per deadline: one more choice at every rung of the offer ladder
    const OFFER = { elite: { lo: 87, hi: 93, n: 3, hit: 6 }, solid: { lo: 81, hi: 86, n: 2, hit: 3 }, depth: { lo: 76, hi: 82, n: 1, hit: 2 } };
    function offer(R, tier, clout, roster, extra) {
      const O = OFFER[tier]; if (!O) return null; const n = O.n + (extra || 0); // war chest: +1 choice at every rung
      const bump = tier !== 'depth' && R() < clout / 140 ? 3 : 0;
      const have = new Set(Object.values(roster).filter(Boolean).map(x => x.name));
      let slots = SLOTS.filter(s => s !== 'OL' && roster[s]);
      if (tier === 'depth') slots.sort((a, b) => roster[a].ovr - roster[b].ovr);
      else slots = slots.map(s => [R(), s]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const picks = [];
      for (const slot of slots) {
        if (picks.length >= n) break; const cur = roster[slot];
        const cands = P.filter(p => slotFits(slot, p.pos) && p.ovr >= Math.min(O.lo + bump, 91) && p.ovr <= O.hi + bump && p.ovr > cur.ovr && !have.has(p.name));
        if (!cands.length) continue; const p = pick(R, cands); have.add(p.name);
        // the cost: a different slot takes a hit, or you spend a trade chip
        const costSlot = pick(R, SLOTS.filter(s => s !== slot && roster[s]));
        picks.push({ slot, current: cur, player: p, cost: { slot: costSlot, ovrHit: O.hit, altRespin: 1 } });
      }
      return picks.length ? { tier, picks } : null;
    }

    // ---------- special draft cards ----------
    // One roll per spin: at most one card in the pool turns special. Odds per spin: Legend 1/24 (~1 per 3 drafts),
    // All-Pro 1/12, Pro Bowl 1/8, archetype 1/8 (so ~1 in 4 spins shows a Pro Bowl or archetype). Tuned with tools/card_sim.js.
    const ATTRS = { QB: ['acc', 'arm', 'iq', 'mob'], RB: ['burst', 'power', 'hands'], WR: ['route', 'hands', 'speed', 'yac'], TE: ['route', 'hands', 'speed', 'yac'], OL: ['pb', 'rb'], DEF: ['rush', 'cov', 'rund'] };
    const ARCH = {
      QB: [['Gunslinger', { arm: 8, iq: 2, acc: -3 }], ['Field General', { iq: 8, acc: 3, mob: -4 }], ['Dual Threat', { mob: 10, acc: -1, arm: -2 }]],
      RB: [['Bruiser', { power: 8, hands: 1, burst: -2 }], ['Scat Back', { burst: 7, hands: 4, power: -4 }]],
      WR: [['Deep Threat', { speed: 7, route: 3, hands: -3 }], ['Possession', { hands: 7, route: 4, speed: -4 }], ['YAC Monster', { yac: 8, speed: 3, route: -3 }]],
      TE: [['Seam Stretcher', { speed: 6, route: 4, hands: -2 }], ['Safety Valve', { hands: 7, route: 3, speed: -3 }]],
      OL: [['Pass-Pro Wall', { pb: 7, rb: -3 }], ['Road Graders', { rb: 8, pb: -3 }]] };
    const LEG_SIG = { QB: ['acc', 'iq'], RB: ['burst', 'power'], WR: ['route', 'speed'], TE: ['route', 'hands'], OL: ['pb', 'rb'] };
    const LEG_TOP = { QB: 84, OL: 80, RB: 93, WR: 89, TE: 91 };
    const TIER_ODDS = [['legend', 1 / 24], ['allpro', 1 / 12], ['probowl', 1 / 8], ['arch', 1 / 8]];
    const cardKey = p => p.pos + '|' + p.name + '|' + p.season;
    function cardVariant(p, v) {
      if (!v || !ATTRS[p.pos]) return p; const q = Object.assign({}, p), A = ATTRS[p.pos]; let d = 0;
      const add = (k, x) => { const o = q[k]; q[k] = clamp(Math.round(o + x), 30, 99); d += q[k] - o; };
      if (v.tier === 'probowl') A.forEach(k => add(k, 2));
      else if (v.tier === 'allpro') A.forEach(k => add(k, 4));
      else if (v.tier === 'arch') { const a = ARCH[p.pos][(v.arch || 0) % ARCH[p.pos].length]; Object.keys(a[1]).forEach(k => add(k, a[1][k])); q.arch = a[0]; }
      else if (v.tier === 'legend') A.forEach(k => LEG_SIG[p.pos].includes(k) ? add(k, Math.max(0, LEG_TOP[p.pos] - q[k])) : add(k, 2));
      else return p;
      q.ovr = v.tier === 'legend' ? Math.min(99, Math.max(p.ovr + 4, 93)) : clamp(p.ovr + Math.round(d / A.length), 30, 99);
      q.tier = v.tier; return q;
    }
    function rollSpecial(R, list) {
      if (!list.length) return null; const u = R(); let tier = null, c = 0;
      for (const [k, w] of TIER_ODDS) { c += w; if (u < c) { tier = k; break; } }
      if (!tier) return null; const top = list.slice().sort((a, b) => b.ovr - a.ovr).slice(0, Math.max(1, Math.ceil(list.length * 0.6)));
      const p = top[Math.floor(R() * top.length)];
      return { key: cardKey(p), tier, arch: Math.floor(R() * 3) };
    }

    // ---------- draft pool v2 (Build C) ----------
    // A spin shows each real contributor of that franchise-decade ONCE. Who shows is weighted by tenure (not rating), and
    // each card carries hidden rolls: which of his seasons there, and its tier. Nothing is shown until you draft it.
    const POOL_N = { QB: 1, RB: 2, WR: 3, TE: 1 }; // + the team's OL and DEF units = 9 cards a spin (Nick 12/07: 8-10 max)
    const ABIL = {
      QB: [['clutch', 'Clutch', '4th quarter, one-score game: sharper reads and throws'], ['deepball', 'Deep Ball', 'Deep shots land more often'], ['escape', 'Escape Artist', 'Slips about half the sacks'], ['general', 'Field General', 'Finds the open man on 3rd down']],
      RB: [['workhorse', 'Workhorse', 'Moves the chains in short yardage'], ['homerun', 'Home Run', 'Breakaway runs come more often'], ['surehands', 'Sure Hands', 'Never fumbles'], ['clutch', 'Clutch', 'Extra push in a tight 4th quarter'], ['spin', 'Spin Cycle', 'Unlocks the spin move: spins out of open-field tackles'], ['truck', 'Bulldozer', 'Unlocks the truck: runs through tacklers, extra push in short yardage'], ['hurdle', 'Hurdler', 'Unlocks the hurdle: leaps over diving tacklers for big gains']],
      WR: [['deepthreat', 'Deep Threat', 'Gets behind the defense on deep calls'], ['possession', 'Possession', 'Reliable catches on 3rd down'], ['yac', 'YAC Monster', 'More yards after the catch'], ['redzone', 'Red Zone Threat', 'Wins near the goal line'], ['clutch', 'Clutch', 'Extra edge in a tight 4th quarter'], ['ankle', 'Ankle Breaker', 'Unlocks the spin move after the catch: defenders grab air'], ['highlight', 'Highlight Hands', 'Unlocks the one-handed stab: hauls in throws that are off target']],
      TE: [['seam', 'Seam Stretcher', 'Splits the safeties on deep calls'], ['valve', 'Safety Valve', 'QB\'s outlet under pressure'], ['redzone', 'Red Zone Threat', 'Wins near the goal line'], ['possession', 'Possession', 'Reliable catches on 3rd down'], ['truck', 'Bulldozer', 'Unlocks the truck after the catch: runs through tacklers'], ['highlight', 'Highlight Hands', 'Unlocks the one-handed stab: hauls in throws that are off target']],
      DEF: [],
      OL: [['wall', 'Pass-Pro Wall', 'Longer pocket on every dropback'], ['grader', 'Road Graders', 'Wider run lanes'], ['goalline', 'Goal-Line Push', 'Big push in short yardage and at the goal line']] };
    const ABIL_BY = {}; Object.values(ABIL).forEach(L => L.forEach(([id, label, desc]) => ABIL_BY[id] = { id, label, desc }));
    // tier odds per card (hidden). Big seasons earn honors more often, like the real Pro Bowl.
    // honors follow the real season: no Pro Bowl below 70, no All-Pro below 78, Legends only from 82+ seasons
    function rollTier(R, ovr) { const u = R();
      if (ovr >= 82 && u < 0.03) return 'legend'; if (ovr >= 78 && u < 0.11) return 'allpro'; if (ovr >= 70 && u < (ovr >= 78 ? 0.33 : 0.16)) return 'probowl'; return null; }
    // abilities follow the player's real profile: a fast WR leans Deep Threat, a big TE Red Zone Threat, a mobile QB Escape Artist
    const AFF = { deepball: p => p.arm, escape: p => p.mob, general: p => p.iq, homerun: p => p.burst, workhorse: p => p.power, surehands: p => p.hands, deepthreat: p => p.speed, possession: p => p.hands, yac: p => p.yac, seam: p => p.speed, valve: p => p.hands, wall: p => p.pb, grader: p => p.rb, goalline: p => ((p.pb || 70) + (p.rb || 70)) / 2, clutch: p => p.ovr, redzone: p => (p.ht ? 70 + (p.ht - 72) * 3 : 70), spin: p => p.burst, ankle: p => ((p.speed || 64) + (p.yac || 64)) / 2, highlight: p => (p.hands || 64) - 4, hurdle: p => (p.burst || 64) - Math.max(0, (p.wt || 215) - 212) * 0.8, truck: p => p.pos === 'RB' ? (p.power || 64) + ((p.wt || 215) - 215) * 0.3 : (p.yac || 64) * 0.6 + 26 + ((p.wt || 250) - 240) * 0.3 };
    const abW = (p, id) => Math.max(0.35, 1 + ((AFF[id] && AFF[id](p)) - 72 || 0) / 8);
    function rollAbil(R, p, tier) { const n = tier === 'probowl' ? 1 : tier ? 2 : 0; const L = ABIL[p.pos].map(a => a[0]); const out = [];
      while (out.length < n && out.length < L.length) { const C = L.filter(a => !out.includes(a)); out.push(wpick(R, C, C.map(a => abW(p, a)))); } return out; }
    function draftPool(R, fk, era) {
      const e = eraRng(era); const seasons = Object.keys(DATA.teams[fk].seasons).filter(s => s >= e.from && s <= e.to);
      const byP = {}; seasons.forEach(s => (byTeamSeason[fk + s] || []).forEach(p => { const k = p.pos + '|' + p.name; (byP[k] = byP[k] || []).push(p); }));
      const out = [];
      Object.keys(POOL_N).forEach(pos => {
        let c = Object.values(byP).filter(L => L[0].pos === pos); const n = Math.min(POOL_N[pos], c.length);
        for (let i = 0; i < n; i++) { const L = wpick(R, c, c.map(L => Math.pow(L.length, 1.5))); c = c.filter(x => x !== L); out.push(pick(R, L)); }
      });
      if (seasons.length) out.push(olUnit(teamSeason(fk, pick(R, seasons))));
      if (seasons.length) out.push(defUnit(teamSeason(fk, pick(R, seasons))));
      return out.map(p => { const tier = rollTier(R, p.ovr); return Object.assign({}, p, { tier, abil: rollAbil(R, p, tier), hid: 1 }); });
    }
    // Defense Cards: one per opponent key down at most; a hand of 4 per game
    const CARDS = {
      blitz: { label: 'All-Out Blitz', desc: '+16 pass rush, −8 coverage. Wrecks long throws; a quick pass can beat it.', rush: 16, cov: -8, rund: 2, blitz: true, vs: { run: 2, short: -4, deep: 8 } },
      cover2: { label: 'Cover 2 Shell', desc: '+14 coverage on deep shots and play-action, −6 run D.', deepCov: 14, rund: -6, vs: { run: -6, short: 0, deep: 14 } },
      box: { label: 'Stack the Box', desc: '+16 run D, −6 coverage.', rund: 16, cov: -6, vs: { run: 16, short: -6, deep: -6 } },
      robber: { label: 'Robber', desc: '+10 coverage on short throws and 1.5x picks, −4 deep.', shortCov: 10, deepCov: -4, intX: 1.5, vs: { run: 0, short: 12, deep: -4 } },
      spy: { label: 'QB Spy', desc: 'No scrambles or escapes, +10 vs outside runs, +4 rush.', spy: 1, rush: 4, outRun: 10, vs: { run: 5, short: 3, deep: 3 } },
      // pack variants (Build F part 2): join the hand only once you own them
      zero: { label: 'Zero Blitz', desc: '+22 pass rush, −14 coverage. Boom or bust against the pass.', rush: 22, cov: -14, blitz: true, vs: { run: 0, short: -8, deep: 10 } },
      bear: { label: 'Bear Front', desc: '+20 run D, +4 rush, −10 coverage.', rund: 20, rush: 4, cov: -10, vs: { run: 18, short: -8, deep: -8 } },
      tampa: { label: 'Tampa 2', desc: '+10 deep coverage, +6 short, −6 run D.', deepCov: 10, shortCov: 6, rund: -6, vs: { run: -6, short: 6, deep: 10 } },
      press: { label: 'Press Man', desc: '+9 short coverage, +5 deep, −4 rush, no QB spy.', shortCov: 9, deepCov: 5, rush: -4, vs: { run: -2, short: 9, deep: 5 } },
      fire: { label: 'Fire Zone', desc: '+10 pass rush and +4 short coverage, −6 deep.', rush: 10, shortCov: 4, deepCov: -6, blitz: true, vs: { run: 2, short: 5, deep: -2 } },
    };
    const CARD_IDS = ['blitz', 'cover2', 'box', 'robber', 'spy'], CARD_VAR = ['zero', 'bear', 'tampa', 'press', 'fire'];
    // drill looks ride the card system (never in a hand): CARDS['dl_<look>']
    DLOOK_IDS.forEach(k => { CARDS['dl_' + k] = Object.assign({ label: DLOOKS[k].label, desc: DLOOKS[k].tell, vs: { run: 0, short: 0, deep: 0 } }, DLOOKS[k].eff); });

    // ---- armed defensive calls (Build E2a): the defense's twin of trick plays. Half the meter, one per half, armed when their drive starts;
    // it fires on the first snap that fits its window. A ★★★ DC widens every window; owning the matching pack Defense Card makes it the stronger version.
    const DCOST = 50, DPACK = 1.35;
    const DCALLS = {
      zero: { tag: 'sack hunt', label: 'Zero Blitz', eff: { rush: 28, cov: -5, blitz: true }, pack: ['zero', 'fire'] },
      prevent: { tag: 'nothing deep', label: 'Prevent', eff: { deepCov: 18, shortCov: 8, intX: 1.6, rund: -4, rush: -3 }, pack: ['tampa'] },
      robber: { tag: 'jump the short route, 3x picks', label: 'Robber', eff: { shortCov: 15, intX: 3, deepCov: -2 }, pack: [] },
      bear: { tag: 'stuff the run', label: 'Bear Front', eff: { rund: 26, rush: 5, cov: -5 }, pack: ['bear'] },
      press: { tag: 'jam every route', label: 'Press Man', eff: { shortCov: 16, deepCov: 7, intX: 1.7, rush: -2 }, pack: ['press'] },
    };
    Object.keys(DCALLS).forEach(id => { const d = DCALLS[id], up = {};
      for (const k in d.eff) up[k] = typeof d.eff[k] !== 'number' ? d.eff[k] : k === 'intX' ? 1 + (d.eff[k] - 1) * DPACK : Math.round(d.eff[k] * DPACK);
      CARDS['dc_' + id] = Object.assign({ label: d.label, vs: {} }, d.eff); CARDS['dc_' + id + '_p'] = Object.assign({ label: d.label + ' ★', vs: {} }, up); });
    const dcWide = stars => (stars || 0) >= 3;
    const dcallPack = (k, own) => (DCALLS[k].pack || []).some(v => (own || []).includes(v));
    // st is their offense's view: st.lead < 0 means they trail; st.yl >= 96 means inside your 4
    function dcallWin(k, st, w) {
      if (k === 'zero') return st.down === 3 && st.togo >= (w ? 5 : 6);
      if (k === 'prevent') return st.lead < 0 && ((st.q === 2 && st.clock <= (w ? 150 : 90)) || (st.q >= 4 && st.clock <= (w ? 360 : 240)));
      if (k === 'robber') return (st.down === 2 || st.down === 3) && st.togo >= 4 && st.togo <= (w ? 12 : 10) && st.yl < 80;
      if (k === 'bear') return (st.down >= 3 && st.togo <= (w ? 3 : 2)) || st.yl >= (w ? 94 : 96);
      if (k === 'press') return st.down === 3 && st.togo >= (w ? 1 : 2) && st.togo <= (w ? 7 : 6);
      return false;
    }
    const dcallWinTxt = (k, w) => ({ zero: `fires on their 3rd & ${w ? 5 : 6}+`, prevent: `fires when they trail late (last ${w ? '2:30' : '1:30'} of the half, ${w ? '6:00' : '4:00'} of the game)`,
      robber: `fires on their 2nd/3rd & 4-${w ? 12 : 10}`, bear: `fires on 3rd/4th & ${w ? 3 : 2} or less, or inside your ${w ? 6 : 4}`, press: `fires on their 3rd & ${w ? 1 : 2}-${w ? 7 : 6}` })[k];
    // ---- FG timing meter (Build E2a): live kicks only; sims keep kickP. Power must reach `need` (distance vs the ST coach's range);
    // overpowering past need + sweet narrows the aim window. Aim: stop a swinging needle (-1..1) within gw of center (wind pushes the center).
    function fgMeter(dist, range, pK, wind, ice) {
      const need = clamp((dist - 17) / (range - 12), 0.15, 0.97), w = Math.abs(wind) / 15;
      const gw = clamp(0.1 + 0.4 * (pK - 0.3) / 0.7 - 0.03 * w, 0.08, 0.5) * (ice ? 1.4 : 1);
      return { need: +need.toFixed(3), sweet: 0.2, gw: +gw.toFixed(3), center: +(wind / 15 * 0.3).toFixed(3), wind, range, ice: !!ice, period: +(1.35 - 0.45 * need).toFixed(2) };
    }
    const meterOk = (M, a) => !!a && a.p >= M.need && Math.abs(a.a - M.center) <= M.gw * (a.p > M.need + M.sweet ? 0.7 : 1);
    const fgRange = o => 52 + 3 * ((o && o.stStars) || 0) + (o && o.stLeg ? 3 : 0) + ((o && o.stRange) || 0); // + ST Range branch (E2b)
    const hasA = (p, id) => !!(p && p.abil && p.abil.includes(id));
    const aM = p => p && p.tier === 'legend' ? 1.5 : 1;
    const SIG_MUL = 2.5;

    return { DB6, CLK, setPace: k => { PACEK = k; }, setFam: (k, cap, rep, free, step) => { FAM_K = k; FAM_CAP = cap; FAM_REP = rep; if (free != null) FAM_FREE = free; if (step != null) FAM_SET = { 12: step[0], 14: step[1] }; }, OL5, DL4, TN, PLAYS, PLAY, pickPlay, STARTER, CALLS, BOOK_SIZES, BOOK_MIX, bookCheck, autoBook, routeAlts, modPlay, ACH_PLAYS, playRar, rollPlay, RAR_W, RBAND, FAM_K, FAM_CAP, FAM_REP, lineUp, RT, SCH, scoutOff, MOVES, MV_ABIL, MV_OFF, mvSet, mvRate, contact, DCALLS, DCOST, dcallWin, dcallWinTxt, fgMeter, meterOk, fgRange, TRICKS, trickPlay, trickOdds, trickTier, trickWinTxt, TCOST, TCAP, DATA, P, ERAS, RAMP, RAMP_PO, readyPen, HALF, draftPool, ABIL, ABIL_BY, rollTier, cmp, SLOTS, DIFF, spin, spinYear, yearsOf, Y0, Y1, pool, slotFits, schedule, playoffOpp, opponent, teamSeason, game, playAuto, drill, offer, OFFER, WAR_CHEST, DLOOKS, DLOOK_IDS, DRILL_D, DRILL_T, drillDef, resolvePlay, autoCall, CARDS, CARD_IDS, CARD_VAR, spinEra, rng, eraOf, POOL_SIZE: Object.values(POOL_N).reduce((a, b) => a + b, 0) + 2, defUnit, allTS, ATTRS, cardKey, cardVariant, rollSpecial };
  }
  root.GridironEngine = Engine; root.gridRng = rng; root.GR_BUILD_ENGINE = 'h31';
  if (typeof module !== 'undefined') module.exports = { Engine, rng };
})(typeof window !== 'undefined' ? window : globalThis);
