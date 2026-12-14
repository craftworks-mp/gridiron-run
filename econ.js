// Gridiron Run season economy (Build E1): 8 facilities x 5 levels, X-Factors (a maxed facility
// unlocks one; equip up to 3), and every income source. Pure logic: window.GridEcon in the game,
// require('./econ.js') in Node (tools/econ_sim.js prices it all against simulated seasons).
(function (root) {
  const MAX = 5, COST = [2, 4, 6, 8, 11]; // $M for levels 1-5: $31M a facility, $248M for all 8 (a playoff team has 3 X-Factors by the playoffs)
  const at = (a, lv) => a[Math.max(0, Math.min(MAX, lv | 0))];
  // per-level effects (index 0 = not built); `lv` = what each level adds, shown in the shop
  const FAC = {
    train: { n: 'Training Complex', xf: 'fuel', off: [0, 0, 0, 1, 1, 1], prac: [0, 0, 1, 1, 2, 2], ready: [0, 1, 1, 1, 1, 1], // 12/12 audit: readiness +2 a week made it +2.5 wins; trimmed
      lv: ['Readiness +1 a week', '+1 to practice gains', '+1 to your whole offense', '+2 to practice gains', 'Unlocks its X-Factor'] },
    film: { n: 'Film Room', xf: 'tells', plan: [0, 1, 2, 2, 3, 4], // 12/12 Chat D: was +0.47 wins; Balanced = 1 + half the plan bonus
      lv: ['Game plans +1', 'Game plans +2; Balanced grows to +2; scouting shows their top playmaker; unlocks the Play-Action plan', 'Unlocks the West Coast plan', 'Game plans +3', 'Game plans +4; Balanced +3; unlocks its X-Factor and the Power Spread plan'] },
    def: { n: 'Defensive Facility', xf: 'bend', d: [[0, 0, 0], [0, 1, 0], [1, 1, 1], [1, 2, 1], [2, 3, 1], [3, 3, 2]], // rush, cov, rund (12/12 Chat D: top levels +1, was +0.74 wins)
      lv: ['+1 coverage', '+1 team D', '+1 more coverage', '+1 pass rush, +1 coverage', '+1 to all three (+3 / +3 / +2 in all)'] },
    fans: { n: 'Fan Experience', xf: 'pit', hype: [0, 10, 20, 30, 40, 50], winCash: [0, 1, 1, 2, 2, 3],
      lv: ['Hype +10%, +$1M a win', 'Hype +20%', 'Hype +30%, +$2M a win', 'Hype +40%', 'Hype +50%, +$3M a win'] },
    weight: { n: 'Weight Room', xf: 'rty', rbP: [0, 1, 2, 2, 3, 4], olR: [0, 0, 1, 2, 2, 3], olP: [0, 0, 0, 1, 2, 2], // 12/12 Chat D: was +0.49 wins for $31M
      lv: ['+1 RB power and burst', '+2 RB power and burst, +1 O-line run block', '+2 O-line run block, +1 pass block', '+3 RB power and burst, +2 pass block', '+4 RB power and burst, +3 O-line run block'] },
    sci: { n: 'Sports Science', xf: 'fresh', ready: [0, 0, 1, 1, 2, 2], chemL: [0, 1, 1, 2, 2, 2], mom: [0, 0, 0, 10, 10, 20], // 12/12 Chat D: was +0.55 wins
      lv: ['Losses cost 1 less chemistry', 'Readiness +1 a week', 'Losses cost 2 less chemistry', 'Momentum builds 10% faster', 'Readiness +2 a week; momentum builds 20% faster'] },
    kick: { n: 'Kicking Complex', xf: 'ice', fg: [0, 3, 3, 6, 6, 9], punt: [0, 0, 2, 2, 3, 4], rng: [0, 0, 3, 3, 5, 7], pin: [0, 0, 0, 15, 15, 20], ret: [0, 0, 10, 10, 20, 20], // 12/12 audit: was +0.32 wins for $31M
      lv: ['+3% on field goals', '+2 yds net on punts, +3 yds of FG range, 10% of kicks you field become big returns', '+6% on field goals', '15% of your kicks and punts pin them 6-12 yds deeper', '+9% on FGs, +7 yds of range, +4 yds net on punts, 20% big returns and 20% pins'] },
    media: { n: 'Media Center', xf: 'show', spons: [0, 10, 20, 30, 40, 50], hypeW: [0, 0, 1, 1, 2, 2],
      lv: ['Sponsor checks +10%', '+1 hype a win', 'Sponsor checks +30%', '+2 hype a win', 'Sponsor checks +50%'] }
  };
  const FAC_IDS = Object.keys(FAC);
  const XF = {
    fuel: ['Fourth-Quarter Fuel', '+3 to your whole offense in the 4th quarter'],
    tells: ['Tells', 'Your QB reads the blitz: a hot read cuts sacks on blitzes and beats the coverage behind it (-6 coverage on their blitzes)'],
    bend: ["Bend Don't Break", '+5 team D on 3rd down and inside your 30'],
    pit: ['Snake Pit', 'Home games: their QB plays at -2 on every snap and -6 on 3rd and 4th down, and the crowd draws false starts'],
    rty: ['Run Through You', 'More broken tackles on every carry and catch'],
    fresh: ['Fresh Legs', '+4 team D after halftime; momentum starts each half 25% full and builds 25% faster'],
    ice: ['Ice in the Veins', '4th quarter and overtime of a one-score game: +3 to your offense, +8% on kicks'],
    show: ['Showtime', 'Prime-time and marquee games: +2 to your offense, momentum starts at 50% and hype gains double']
  };
  const XF_SLOTS = 3;
  const blank = () => { const o = {}; FAC_IDS.forEach(k => o[k] = 0); return o; };
  // old saves had 4 facilities x 3 levels: keep what was paid for
  function migrate(f) { const o = blank(), old = f || {}; let was3 = !('weight' in old); FAC_IDS.forEach(k => { const v = old[k] || 0; o[k] = was3 ? [0, 2, 3, 5][Math.min(3, v)] : Math.min(MAX, v); }); return o; }
  const nextCost = lv => lv >= MAX ? null : COST[lv];
  const unlocked = fac => FAC_IDS.filter(k => (fac[k] || 0) >= MAX).map(k => FAC[k].xf);
  // every number the season uses, from the facility levels
  function fx(fac) {
    const v = k => fac[k] || 0, F = FAC, dd = at(F.def.d, v('def'));
    return {
      off: at(F.train.off, v('train')), prac: at(F.train.prac, v('train')), ready: at(F.train.ready, v('train')) + at(F.sci.ready, v('sci')),
      plan: at(F.film.plan, v('film')), star: v('film') >= 2,
      def: { rush: dd[0], cov: dd[1], rund: dd[2] },
      hypeMul: 1 + at(F.fans.hype, v('fans')) / 100, winCash: at(F.fans.winCash, v('fans')),
      rbP: at(F.weight.rbP, v('weight')), olR: at(F.weight.olR, v('weight')), olP: at(F.weight.olP, v('weight')),
      chemL: at(F.sci.chemL, v('sci')), momGain: 1 + at(F.sci.mom, v('sci')) / 100,
      kickAdj: at(F.kick.fg, v('kick')) / 100, puntAdj: at(F.kick.punt, v('kick')), kickRng: at(F.kick.rng, v('kick')), kickPin: at(F.kick.pin, v('kick')) / 100, kickRet: at(F.kick.ret, v('kick')) / 100,
      spons: 1 + at(F.media.spons, v('media')) / 100, hypeW: at(F.media.hypeW, v('media'))
    };
  }
  // ---------- income ----------
  // a game check: result + hype + gate (marquee and playoff games) + playoff win bonus
  function gameCash(o) { const x = fx(o.fac || {});
    const base = o.won ? 4 + x.winCash : o.tie ? 2 : 1, hype = Math.floor((o.hype || 0) / 25), gate = o.marq || o.po ? 3 : 0, po = o.po && o.won ? 5 : 0;
    return { base, hype, gate, po, total: base + hype + gate + po }; }
  // sponsors pay at the end of each of the 4 season sections, by hype tier
  const SPONSOR = [[0, 4, 'Local'], [25, 7, 'Regional'], [50, 11, 'National'], [75, 16, 'Marquee']]; // E2b retune (was 3/5/8/12)
  function sponsorCash(hype, fac) { let t = SPONSOR[0]; SPONSOR.forEach(s => { if ((hype || 0) >= s[0]) t = s; }); return { tier: t[2], total: Math.round(t[1] * fx(fac || {}).spons) }; }
  const GOAL_CASH = 6; // a season goal paid the week it's reached
  // hype after a game (same rules the game used, now with the facility multipliers + Showtime)
  function hypeAfter(hype, o) { const x = fx(o.fac || {}), big = o.marq || o.po, mul = x.hypeMul * (big && (o.xf || []).includes('show') ? 2 : 1);
    return Math.max(0, Math.min(100, Math.round(hype + (o.won ? (5 + (big ? 3 : 0)) * mul + x.hypeW : o.tie ? 0 : -4)))); }
  // ---------- Build E2b: the front office (staff trees, position coaches, analytics, marketing, single-game boosts) ----------
  // every buy is in-season and resets with the run; levels show as 3 boxes like facilities
  // Staff trees v2 (12/10): every-snap branches, 3 per coordinator, 3 levels each; a maxed branch is +3 to its unit (noticeable, never decisive)
  const TREE = {
    oc: { run: { n: 'Run game', lv: ['+2 run block and RB burst/power on every run', '+3 on every run', '+5 on every run'] },
          pass: { n: 'Pass game', lv: ['+1 route running and pass block on every pass', '+2 on every pass', '+3 on every pass'] },
          sit: { n: 'Situational', lv: ['+1 to your offense on 3rd down and in the red zone; +1 on 4th-down/2-pt calls; +1 trick tier', '+1 on those snaps, +2 on calls, +2 trick tiers', '+2 on those snaps, +3 on calls, +3 trick tiers (caps at 3 with your Playbook)'] } },
    dc: { rush: { n: 'Pass rush', lv: ['+3 pass rush on every snap', '+6 pass rush', '+9 pass rush; Zero Blitz plays as its ★ version with a wider window'] },
          cov: { n: 'Coverage', lv: ['+1 coverage on every snap', '+3 coverage', '+4 coverage; Prevent, Robber and Press Man play as ★ with wider windows'] },
          rund: { n: 'Run D', lv: ['+3 run D on every snap', '+6 run D', '+9 run D; Bear Front plays as its ★ version with a wider window'] } },
    st: { kick: { n: 'Kicking', lv: ['+3 yds of FG range, +4% on kicks, +1 yd net on punts; drives after your kicks start 1 yd deeper', '+6 yds, +8%, +2 yds; 2 yds deeper', '+9 yds, +12%, +3 yds; 3 yds deeper'] },
          ret: { n: 'Returns', lv: ['12% of kicks and punts you field become a big return (+8 to +15 yds)', '24%', '36%'] },
          kcov: { n: 'Coverage', lv: ['16% of your kicks and punts pin them 8-15 yds deeper', '32%', '48%'] } }
  };
  // capstones (12/10): one per coach, free once all 3 of his branches are maxed; a named moment, about half an X-Factor (tools/staff_sim.js)
  const CAP = { oc: { id: 'caller', n: 'Play-Caller', d: 'Your first two 3rd downs of 4+ yards in each half get his best call: +8 to your offense on those snaps' },
    dc: { id: 'hawk', n: 'Takeaway Artist', d: 'In the 2nd half and overtime: +1.5 coverage and pass rush, and their throws into tight windows get picked off 60% more often' },
    st: { id: 'hidden', n: 'Hidden Yardage', d: 'The first two kicks or punts you field in each half are big returns (+10 to +18 yds)' } };
  const capOn = (fo, r) => Object.keys(TREE[r]).every(b => fo.tree[r][b] >= 3);
  const TREE_OLD_COST = [3, 5, 8]; // the 12/09 two-branch trees, refunded on load
  const DC_UNIT = { zero: 'rush', prevent: 'cov', robber: 'cov', press: 'cov', bear: 'rund' }; // which DC branch's level 3 strengthens each defensive call
  const TREE_COST = [3, 5, 8]; // $M per level: $16M a branch, $144M for all 9 (tuned by tools/econ_sim.js)
  const POS = {
    qb: { n: 'QB coach', slots: ['QB'], keys: ['acc', 'iq', 'arm'], what: 'QB accuracy, arm and IQ' },
    rb: { n: 'RB coach', slots: ['RB'], keys: ['burst', 'power', 'speed', 'yac'], plus: [['OL', ['rb', 'pb']]], what: 'RB burst, power, speed and YAC, plus run block and blitz pickup up front' },
    wr: { n: 'WR/TE coach', slots: ['WR1', 'WR2', 'TE', 'FLEX'], keys: ['route', 'hands'], what: 'route and hands for WRs and the TE' },
    ol: { n: 'O-line coach', slots: ['OL'], keys: ['pb', 'rb'], what: 'pass and run block' }
  };
  const POS_IDS = Object.keys(POS), POS_COST = [3, 4, 6], POS_B = [0, 1, 2, 3];
  const posHire = () => 3; // hiring is level 1: a flat $3M, so a coach's stars stay hidden until Analytics LV 2
  const POS_K = { qb: 1.6, rb: 1, wr: 1.34, ol: 1.34 }; // Chat 3: QB 1.34 -> 1.6 (+0.46 wins on the player sim, +0.35 with arm added) // 12/12 Chat D: QB +0.68, WR/TE +0.57, O-line +0.48 vs RB +0.92 at the same bonus
  const posBonus = (lv, stars, k) => lv ? Math.round((POS_B[Math.min(3, lv)] + ((stars || 1) >= 3 ? 1 : 0)) * (POS_K[k] || 1)) : 0; // a ★★★ coach adds +1 more
  const AN = { n: 'Analytics dept', cost: [4, 7, 10], lv: ['+1 to your offense on 3rd down; scouting shows their weakest unit', 'Every game plan +1 (Balanced too); coach ratings shown on every hire', 'Tips: the best deadline offer and the best hire are marked'] };
  const MKT = { cost: 4, hype: 12 }; // once per season section, before its sponsor check
  const BOOSTS = { hype: ['Hype video', '+1 to your whole offense this game', 4], film: ['Film binge', '+2 team D this game', 4], speech: ['Tunnel speech', 'Momentum starts this game at 50%, and +1 to your offense and defense in the 1st half', 3] };
  const treeBlank = () => ({ oc: { run: 0, pass: 0, sit: 0 }, dc: { rush: 0, cov: 0, rund: 0 }, st: { kick: 0, ret: 0, kcov: 0 } });
  const foBlank = () => ({ tree: treeBlank(), pos: {}, an: 0, mkt: {}, boost: null });
  // a run saved with the old two-branch trees: every level bought goes back into the season budget (Nick 12/10)
  const foOf = f => { if (!f.fo) f.fo = foBlank(); const t = f.fo.tree;
    if (t && t.oc && 'calls' in t.oc) { let back = 0; ['oc', 'dc', 'st'].forEach(r => Object.keys(t[r] || {}).forEach(b => { for (let i = 0; i < Math.min(3, t[r][b] || 0); i++) back += TREE_OLD_COST[i]; }));
      f.budget = (f.budget || 0) + back; f.fo.tree = treeBlank(); if (back) f.fo.refund = back; }
    return f.fo; };
  const treeNext = lv => lv >= 3 ? null : TREE_COST[lv];
  // boosts open once every tree branch and every position coach is maxed (the last money sink)
  const boostsOpen = fo => Object.keys(TREE).every(r => Object.keys(TREE[r]).every(b => fo.tree[r][b] >= 3)) && POS_IDS.every(k => fo.pos[k] && fo.pos[k].lv >= 3);
  // every number a game uses from the front office
  function fofx(fo) { const t = fo.tree, a = fo.an || 0;
    return { ocCall: t.oc.sit, an3: a >= 1 ? 1 : 0, trickPlus: t.oc.sit, dcUp: Object.keys(DC_UNIT).filter(k => t.dc[DC_UNIT[k]] >= 3),
      staff: { run: t.oc.run, pass: t.oc.pass, sit: t.oc.sit, rush: t.dc.rush, cov: t.dc.cov, rund: t.dc.rund, kick: t.st.kick, ret: t.st.ret, kcov: t.st.kcov },
      caps: Object.keys(CAP).filter(r => capOn(fo, r)).map(r => CAP[r].id), stRange: 3 * t.st.kick, kickAdj: 0.04 * t.st.kick, puntAdj: t.st.kick, koDeep: t.st.kick, plan: a >= 2 ? 1 : 0, scout: a >= 1, rate: a >= 2, tips: a >= 3,
      pos: POS_IDS.reduce((o, k) => { const c = fo.pos[k]; o[k] = c ? posBonus(c.lv, c.stars, k) : 0; return o; }, {}) }; }
  const BUILD = 'h33';
  const E = { BUILD, MAX, COST, FAC, FAC_IDS, XF, XF_SLOTS, blank, migrate, nextCost, unlocked, fx, gameCash, SPONSOR, sponsorCash, GOAL_CASH, hypeAfter, TREE, TREE_COST, CAP, capOn, DC_UNIT, POS, POS_IDS, POS_COST, posHire, posBonus, AN, MKT, BOOSTS, foBlank, foOf, treeNext, boostsOpen, fofx };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.GridEcon = E;
})(typeof window !== 'undefined' ? window : globalThis);
