// Gridiron Run season economy (Build E1): 8 facilities x 5 levels, X-Factors (a maxed facility
// unlocks one; equip up to 3), and every income source. Pure logic: window.GridEcon in the game,
// require('./econ.js') in Node (tools/econ_sim.js prices it all against simulated seasons).
(function (root) {
  const MAX = 5, COST = [2, 4, 6, 8, 11]; // $M for levels 1-5: $31M a facility, $248M for all 8 (a playoff team has 3 X-Factors by the playoffs)
  const at = (a, lv) => a[Math.max(0, Math.min(MAX, lv | 0))];
  // per-level effects (index 0 = not built); `lv` = what each level adds, shown in the shop
  const FAC = {
    train: { n: 'Training Complex', xf: 'fuel', off: [0, 0, 0, 0, 1, 1], prac: [0, 0, 1, 1, 1, 1], ready: [0, 1, 1, 2, 2, 2],
      lv: ['Readiness +1 a week', '+1 to practice gains', 'Readiness +2 a week', '+1 to your whole offense', 'Unlocks its X-Factor'] },
    film: { n: 'Film Room', xf: 'tells', plan: [0, 1, 1, 2, 3, 3],
      lv: ['Game plans +1', 'Scouting shows their top playmaker', 'Game plans +2', 'Game plans +3', 'Unlocks its X-Factor'] },
    def: { n: 'Defensive Facility', xf: 'bend', d: [[0, 0, 0], [0, 1, 0], [1, 1, 1], [1, 2, 1], [2, 2, 1], [2, 2, 2]], // rush, cov, rund
      lv: ['+1 coverage', '+1 team D', '+1 more coverage', '+1 more pass rush', '+2 team D'] },
    fans: { n: 'Fan Experience', xf: 'pit', hype: [0, 10, 20, 30, 40, 50], winCash: [0, 1, 1, 2, 2, 3],
      lv: ['Hype +10%, +$1M a win', 'Hype +20%', 'Hype +30%, +$2M a win', 'Hype +40%', 'Hype +50%, +$3M a win'] },
    weight: { n: 'Weight Room', xf: 'rty', rbP: [0, 1, 1, 1, 2, 2], olR: [0, 0, 1, 1, 1, 2], olP: [0, 0, 0, 1, 1, 1],
      lv: ['+1 RB power and burst', '+1 O-line run block', '+1 O-line pass block', '+2 RB power and burst', '+2 O-line run block'] },
    sci: { n: 'Sports Science', xf: 'fresh', ready: [0, 0, 1, 1, 1, 1], chemL: [0, 1, 1, 2, 2, 2], mom: [0, 0, 0, 5, 5, 10],
      lv: ['Losses cost 1 less chemistry', 'Readiness +1 a week', 'Losses cost 2 less chemistry', 'Momentum builds 5% faster', 'Momentum builds 10% faster'] },
    kick: { n: 'Kicking Complex', xf: 'ice', fg: [0, 2, 2, 4, 4, 6], punt: [0, 0, 1, 1, 2, 2],
      lv: ['+2% on field goals', '+1 yd net on punts', '+4% on field goals', '+2 yds net on punts', '+6% on field goals'] },
    media: { n: 'Media Center', xf: 'show', spons: [0, 10, 20, 30, 40, 50], hypeW: [0, 0, 1, 1, 2, 2],
      lv: ['Sponsor checks +10%', '+1 hype a win', 'Sponsor checks +30%', '+2 hype a win', 'Sponsor checks +50%'] }
  };
  const FAC_IDS = Object.keys(FAC);
  const XF = {
    fuel: ['Fourth-Quarter Fuel', '+2 to your whole offense in the 4th quarter'],
    tells: ['Tells', 'Your QB reads the blitz: a hot read cuts sacks on blitzes'],
    bend: ["Bend Don't Break", '+4 team D inside your 20'],
    pit: ['Snake Pit', 'Home games: their QB plays at -3 on 3rd down, and the crowd draws false starts'],
    rty: ['Run Through You', 'More broken tackles on every carry and catch'],
    fresh: ['Fresh Legs', 'Your momentum meter starts each half 25% full'],
    ice: ['Ice in the Veins', '+8% on 4th-quarter kicks in a one-score game'],
    show: ['Showtime', 'Prime-time and marquee games: momentum starts at 50% and hype gains double']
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
      kickAdj: at(F.kick.fg, v('kick')) / 100, puntAdj: at(F.kick.punt, v('kick')),
      spons: 1 + at(F.media.spons, v('media')) / 100, hypeW: at(F.media.hypeW, v('media'))
    };
  }
  // ---------- income ----------
  // a game check: result + hype + gate (marquee and playoff games) + playoff win bonus
  function gameCash(o) { const x = fx(o.fac || {});
    const base = o.won ? 3 + x.winCash : o.tie ? 2 : 1, hype = Math.floor((o.hype || 0) / 25), gate = o.marq || o.po ? 3 : 0, po = o.po && o.won ? 5 : 0;
    return { base, hype, gate, po, total: base + hype + gate + po }; }
  // sponsors pay at the end of each of the 4 season sections, by hype tier
  const SPONSOR = [[0, 3, 'Local'], [25, 5, 'Regional'], [50, 8, 'National'], [75, 12, 'Marquee']];
  function sponsorCash(hype, fac) { let t = SPONSOR[0]; SPONSOR.forEach(s => { if ((hype || 0) >= s[0]) t = s; }); return { tier: t[2], total: Math.round(t[1] * fx(fac || {}).spons) }; }
  const GOAL_CASH = 6; // a season goal paid the week it's reached
  // hype after a game (same rules the game used, now with the facility multipliers + Showtime)
  function hypeAfter(hype, o) { const x = fx(o.fac || {}), big = o.marq || o.po, mul = x.hypeMul * (big && (o.xf || []).includes('show') ? 2 : 1);
    return Math.max(0, Math.min(100, Math.round(hype + (o.won ? (5 + (big ? 3 : 0)) * mul + x.hypeW : o.tie ? 0 : -4)))); }
  const BUILD = 'h10';
  const E = { BUILD, MAX, COST, FAC, FAC_IDS, XF, XF_SLOTS, blank, migrate, nextCost, unlocked, fx, gameCash, SPONSOR, sponsorCash, GOAL_CASH, hypeAfter };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.GridEcon = E;
})(typeof window !== 'undefined' ? window : globalThis);
