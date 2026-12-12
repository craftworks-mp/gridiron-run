// Gridiron Run hooks (Build F part 2): heat, daily draft, weekly era event, packs, card effects,
// rivals, offline AI-rival leagues, achievements + XP. Pure logic: window.GridHooks in the game,
// require('./hooks.js') in Node (tools/hooks_sim.js).
(function (root) {
  const n0 = v => v || 0;
  // ---------- seeded helpers ----------
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0 || 7; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pad = n => (n < 10 ? '0' : '') + n;
  const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  // weeks start Monday 00:00 local time
  function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  const weekKey = d => dayKey(weekStart(d));
  const weekFrac = d => Math.max(0, Math.min(1, (d - weekStart(d)) / (7 * 864e5)));
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  // ---------- heat: opt-in handicaps, +10% Legacy Points per point ----------
  const HEAT = [
    { id: 'norespin', name: 'No re-spins', desc: 'Every re-spin is gone for this run.', h: 1 },
    { id: 'blind', name: 'Blind draft', desc: 'No scouting: tokens and advance scouts are off.', h: 1 },
    { id: 'tough', name: 'Tough schedule', desc: 'Every opponent +1.', h: 2 },
    { id: 'brutal', name: 'Brutal schedule', desc: 'Every opponent +1 more (stacks with Tough).', h: 3 },
    { id: 'poboss', name: 'Playoff gauntlet', desc: 'Playoff opponents +2.', h: 2 },
    { id: 'shorthand', name: 'Short hand', desc: 'Momentum builds 20% slower.', h: 1 },
    { id: 'broke', name: 'Cash-strapped', desc: 'Start with $6M less for staff and facilities.', h: 1 },
    { id: 'nobye', name: 'No bye', desc: 'Even the best record plays the wild-card round.', h: 1 },
    { id: 'cut', name: 'Higher cut', desc: 'One more win to make the playoffs.', h: 2 },
    { id: 'tight', name: 'Tight budget', desc: 'Starting budget and every game, sponsor and goal payout 20% smaller (same as prices +25%).', h: 2 },
    { id: 'nodeal', name: 'No deadline deals', desc: 'No 2-Minute Drill and no trade offers at the deadline.', h: 2 },
    { id: 'prime', name: 'Prime-time pressure', desc: 'Marquee, rival and playoff opponents +2.', h: 2 },
    { id: 'locked', name: 'Locked playbook', desc: 'Game plan stuck on Balanced and no halftime adjustment.', h: 1 },
  ];
  const HEAT_BY = Object.fromEntries(HEAT.map(x => [x.id, x]));
  const heatPts = ids => (ids || []).reduce((a, id) => a + (HEAT_BY[id] ? HEAT_BY[id].h : 0), 0);
  const heatMul = ids => 1 + 0.1 * heatPts(ids);
  const has = (ids, id) => !!(ids && ids.includes(id));
  const oppBump = (ids, po) => (has(ids, 'tough') ? 1 : 0) + (has(ids, 'brutal') ? 1 : 0) + (po && has(ids, 'poboss') ? 2 : 0);

  // ---------- weekly era event + daily draft ----------
  const EVENT_ERAS = ['2000s', '2010s', '2020s'];
  const EVENT_TAG = { '2000s': 'Y2K Gridiron', '2010s': 'Air Raid Decade', '2020s': 'Modern Era' };
  function eventOf(d) { const wk = weekKey(d), i = Math.floor(weekStart(d).getTime() / (7 * 864e5)); const era = EVENT_ERAS[((i % 3) + 3) % 3]; return { wk, era, name: EVENT_TAG[era] + ' Week', ends: new Date(weekStart(d).getTime() + 7 * 864e5) }; }
  const dailySeed = day => hash('gridiron-daily-' + day);
  const dailyScore = r => n0(r.w) * 10 + n0(r.poWins) * 25 + (r.champ ? 50 : 0) + Math.max(0, Math.min(30, Math.round(n0(r.pd) / 10)));

  // ---------- packs (never players: the collection only grows through the draft) ----------
  const FX = [
    { id: 'sparks', name: 'Sparks', desc: 'Gold sparks rise off the card.' },
    { id: 'flame', name: 'Flame trail', desc: 'Fire licks up the card edges.' },
    { id: 'bolt', name: 'Lightning', desc: 'Electric arcs flash across the card.' },
    { id: 'aura', name: 'Aura', desc: 'A pulsing team-color glow.' },
    { id: 'confetti', name: 'Confetti', desc: 'Confetti drifts down the card.' },
    { id: 'glitch', name: 'Glitch', desc: 'A broadcast glitch scans the card.' },
  ];
  // effects live on each player card: shards of an effect are spent on one card to unlock it (Lv 1) and upgrade it (Lv 2, 3)
  const FX_COST = [3, 6, 10];
  const FRAMES = [
    { id: 'gold', name: 'Gold rail' }, { id: 'neon', name: 'Neon' }, { id: 'carbon', name: 'Carbon fiber' },
    { id: 'marble', name: 'Marble' }, { id: 'camo', name: 'Salute camo' }, { id: 'holo', name: 'Holo ribbon' },
  ];
  const CELS = ['robot', 'moon', 'angel', 'windmill', 'boom'];
  // premium helmet gear (12/10 kit editor): from packs or the Legacy shop; basics are free
  const GEAR = [{ id: 'redm', name: 'Red mirror visor', lp: 120 }, { id: 'iri', name: 'Iridescent visor', lp: 180 }, { id: 'rainbow', name: 'Rainbow chrome visor', lp: 240 },
    { id: 'snake', name: 'Snake-eye visor art', lp: 160 }, { id: 'flame', name: 'Flame visor art', lp: 160 }, { id: 'flake', name: 'Metal-flake shell', lp: 200 }, { id: 'chrome', name: 'Chrome shell', lp: 280 }];
  const PACKS = {
    std: { name: 'Standard pack', n: 3, w: { lp: 30, scout: 14, shard: 30, frame: 10, cel: 8, xcard: 8, gear: 6 } },
    gold: { name: 'Gold pack', n: 4, w: { lp: 15, scout: 6, shard: 35, frame: 18, cel: 18, xcard: 8, gear: 14 } },
  };
  // own = {frames: [...], dc: [...]}; dupes of frames / Defense Cards turn into LP
  function openPack(R, kind, own, dcIds) {
    const P = PACKS[kind] || PACKS.std, keys = Object.keys(P.w), tot = keys.reduce((a, k) => a + P.w[k], 0), out = [];
    const fr = new Set(own.frames || []), dc = new Set(own.dc || []), cl = new Set(own.cels || []), gr = new Set(own.gear || []);
    for (let i = 0; i < P.n; i++) {
      let x = R() * tot, k = keys[0]; for (const kk of keys) { x -= P.w[kk]; if (x < 0) { k = kk; break; } }
      if (k === 'lp') out.push({ t: 'lp', v: kind === 'gold' ? 15 + Math.floor(R() * 16) : 5 + Math.floor(R() * 8) });
      else if (k === 'scout') out.push({ t: 'scout', v: 1 });
      else if (k === 'shard') out.push({ t: 'shard', id: FX[Math.floor(R() * FX.length)].id, v: kind === 'gold' ? 2 : 1 });
      else if (k === 'xcard') out.push({ t: 'xcard', v: 1 });
      else if (k === 'frame') { const left = FRAMES.filter(f => !fr.has(f.id)); if (left.length) { const f = left[Math.floor(R() * left.length)]; fr.add(f.id); out.push({ t: 'frame', id: f.id }); } else out.push({ t: 'lp', v: 10, dupe: 'frame' }); }
      else if (k === 'cel') { const left = CELS.filter(c => !cl.has(c)); if (left.length) { const c = left[Math.floor(R() * left.length)]; cl.add(c); out.push({ t: 'cel', id: c }); } else out.push({ t: 'lp', v: 10, dupe: 'cel' }); }
      else if (k === 'gear') { const left = GEAR.filter(g => !gr.has(g.id)); if (left.length) { const g = left[Math.floor(R() * left.length)]; gr.add(g.id); out.push({ t: 'gear', id: g.id }); } else out.push({ t: 'lp', v: 12, dupe: 'gear' }); }
      else if (k === 'dc') { const left = dcIds.filter(d => !dc.has(d)); if (left.length) { const d = left[Math.floor(R() * left.length)]; dc.add(d); out.push({ t: 'dc', id: d }); } else out.push({ t: 'lp', v: 10, dupe: 'dc' }); }
    }
    return out;
  }
  // pack earning: every 3 regular-season wins = a standard pack; each playoff win = a standard pack; a title = a gold pack
  const WINS_PER_PACK = 3;

  // ---------- rivals ----------
  const RIVAL_AT = 4;
  function rivalAfter(rv, won, grudge) {
    rv.w = n0(rv.w) + (won ? 1 : 0); rv.l = n0(rv.l) + (won ? 0 : 1);
    if (won) { rv.m = Math.max(0, n0(rv.m) - (grudge ? 3 : 1)); if (grudge) rv.gw = n0(rv.gw) + 1; } else rv.m = Math.min(10, n0(rv.m) + 2);
    rv.last = won ? 'W' : 'L'; return rv;
  }
  const isRival = rv => !!rv && n0(rv.m) >= RIVAL_AT;

  // ---------- offline AI-rival leagues ----------
  const TIERS = ['Rookie', 'Pro', 'All-Pro', 'Legend', 'Hall of Fame'];
  const TIER_EXP = [55, 85, 120, 160, 205]; // an AI GM's expected weekly points at each tier (median skill)
  const FN = ['Big Mike', 'Slim', 'Coach T', 'Duke', 'Moose', 'Ace', 'Doc', 'Tank', 'Red', 'Lefty', 'Smoke', 'Buck', 'Hoss', 'Skip', 'Chief', 'Bones', 'Flash', 'Gator', 'Tex', 'Rook', 'Sarge', 'Pistol', 'Boomer', 'Wheels'];
  const LN = ['Calloway', 'Baptiste', 'Okafor', 'Lindqvist', 'Marchetti', 'Delgado', 'Whitfield', 'Kowalski', 'Hargrove', 'Pruitt', 'Nakamura', 'Ferreira', 'Brannigan', 'Osei', 'Vandermeer', 'Castellanos', 'Holloway', 'Abernathy', 'Rourke', 'Tillman'];
  function leagueGMs(wk, tier) {
    const R = rng(hash('league-' + wk + '-' + tier)), used = new Set(), out = [];
    while (out.length < 11) { const nm = FN[Math.floor(R() * FN.length)] + ' ' + LN[Math.floor(R() * LN.length)]; if (used.has(nm)) continue; used.add(nm); out.push({ name: nm, skill: 0.55 + R() * 0.9, seed: Math.floor(R() * 1e9) }); }
    return out;
  }
  // an AI GM's points so far this week: one seeded haul a day, scaled by skill and tier
  function gmPts(gm, tier, frac) {
    const R = rng(gm.seed), per = TIER_EXP[tier] * gm.skill / 7, days = frac * 7; let p = 0;
    for (let d = 0; d < 7; d++) { const haul = per * (0.3 + R() * 1.4); if (d + 1 <= days) p += haul; else { p += haul * Math.max(0, days - d); break; } }
    return Math.round(p);
  }
  // your league points for a finished run
  const runPts = (r, pay, heat, daily) => Math.round((n0(r.w) * 2 + n0(r.poWins) * 6 + (r.champ ? 12 : 0)) * pay * (1 + 0.1 * n0(heat)) * (daily ? 1.5 : 1));
  function table(L, now) { const frac = L.wk === weekKey(now) ? weekFrac(now) : 1; const gms = leagueGMs(L.wk, L.tier).map(g => ({ name: g.name, pts: gmPts(g, L.tier, frac), me: false })); gms.push({ name: 'You', pts: n0(L.me), me: true }); return gms.sort((a, b) => b.pts - a.pts || (a.me ? -1 : 1)); }
  // finish the stored week (if a new week has started) and open the new one
  function leagueRoll(L, now) {
    const wk = weekKey(now); if (!L.wk) { L.wk = wk; L.tier = n0(L.tier); L.me = 0; return null; }
    if (L.wk === wk) return null;
    const T = table(L, now), rank = T.findIndex(x => x.me) + 1, t0 = L.tier;
    let move = 0; if (rank <= 3 && t0 < TIERS.length - 1) move = 1; else if (rank >= 10 && t0 > 0) move = -1;
    const lp = Math.max(0, (13 - rank) * 5 * (t0 + 1)), packs = rank <= 3 ? { gold: 1 } : rank <= 6 ? { std: 1 } : {};
    const res = { wk: L.wk, tier: t0, rank, move, lp, packs, pts: n0(L.me), first: rank === 1 };
    L.hist = [res].concat(L.hist || []).slice(0, 12); L.wk = wk; L.tier = t0 + move; L.me = 0; L.best = Math.max(n0(L.best), L.tier);
    return res;
  }

  // ---------- XP + profile level ----------
  const XP = { game: 10, win: 10, poWin: 25, title: 150, run: 40 };
  const xpNeed = lv => 120 + 30 * (lv - 1); // XP from level lv to lv+1
  function levelOf(xp) { let lv = 1, x = n0(xp); while (x >= xpNeed(lv)) { x -= xpNeed(lv); lv++; } return { lv, into: x, need: xpNeed(lv) }; }

  // ---------- achievements (checked against a stats snapshot the game builds) ----------
  const A = (id, name, desc, xp, test) => ({ id, name, desc, xp, test });
  const ACH = [
    A('run1', 'Opening Kickoff', 'Finish your first run.', 50, s => s.runs >= 1),
    A('run10', 'Regular', 'Finish 10 runs.', 100, s => s.runs >= 10),
    A('run50', 'Lifer', 'Finish 50 runs.', 300, s => s.runs >= 50),
    A('w25', 'Winning Culture', '25 career wins.', 75, s => s.wins >= 25),
    A('w100', 'Century Club', '100 career wins.', 150, s => s.wins >= 100),
    A('w500', 'Dynasty Builder', '500 career wins.', 400, s => s.wins >= 500),
    A('po1', 'Playoff Bound', 'Make the playoffs.', 75, s => s.playoffs >= 1),
    A('t1', 'Champions', 'Win a title.', 150, s => s.titles >= 1),
    A('t5', 'Banner Wall', 'Win 5 titles.', 250, s => s.titles >= 5),
    A('t20', 'Hall of Dynasties', 'Win 20 titles.', 500, s => s.titles >= 20),
    A('perf1', 'Unbeaten', 'Finish a regular season unbeaten.', 250, s => s.perfect >= 1),
    A('perf2', 'Perfect Season', 'Unbeaten regular season and the title.', 500, s => s.perfectTitle >= 1),
    A('heat3', 'Turn Up the Heat', 'Win a title with 3+ heat.', 150, s => s.heatTitle >= 3),
    A('heat7', 'Hot Seat', 'Win a title with 7+ heat.', 300, s => s.heatTitle >= 7),
    A('heat11', 'Inferno', 'Win a title with 11+ heat.', 600, s => s.heatTitle >= 11),
    A('heat15', 'Meltdown', 'Win a title with 15+ heat.', 800, s => s.heatTitle >= 15),
    A('hw3', 'Heat Check', 'Win 11+ regular-season games with 3+ heat.', 100, s => s.heatWin11 >= 3),
    A('hw7', 'Sweat Equity', 'Win 11+ regular-season games with 7+ heat.', 175, s => s.heatWin11 >= 7),
    A('hw11', 'Hot Streak', 'Win 11+ regular-season games with 11+ heat.', 300, s => s.heatWin11 >= 11),
    A('hw15', 'Furnace', 'Win 11+ regular-season games with 15+ heat.', 450, s => s.heatWin11 >= 15),
    A('hp3', 'Flawless Heat', 'Unbeaten season and the title with 3+ heat.', 400, s => s.heatPerfT >= 3),
    A('hp7', 'Perfect Storm', 'Unbeaten season and the title with 7+ heat.', 600, s => s.heatPerfT >= 7),
    A('hp11', 'Untouchable', 'Unbeaten season and the title with 11+ heat.', 900, s => s.heatPerfT >= 11),
    A('hp15', 'Immortal', 'Unbeaten season and the title with 15+ heat.', 1500, s => s.heatPerfT >= 15),
    A('dT2', 'All-Pro Champion', 'Win a title on All-Pro or harder.', 200, s => s.diffTitle >= 2),
    A('dT3', 'Legendary Run', 'Win a title on Legend or harder.', 350, s => s.diffTitle >= 3),
    A('dT4', 'Hall of Famer', 'Win a title on Hall of Fame.', 600, s => s.diffTitle >= 4),
    A('heatR', 'Brave Face', 'Finish a run with 5+ heat.', 75, s => s.heatRun >= 5),
    A('d1', 'Daily Driver', 'Play a Daily Draft.', 40, s => s.dailyN >= 1),
    A('d7', 'Seven Straight', 'Play the Daily Draft 7 days in a row.', 200, s => s.dailyStreak >= 7),
    A('dT', 'Daily Double', 'Win a title in a Daily Draft.', 200, s => s.dailyTitle >= 1),
    A('e1', 'Era Tourist', 'Play a weekly era event run.', 40, s => s.eventN >= 1),
    A('eT', 'Era Champion', 'Win an event title.', 200, s => s.eventT >= 1),
    A('eT4', 'Time Traveler', 'Win 4 event titles.', 350, s => s.eventT >= 4),
    A('lg1', 'League Debut', 'Finish a league week.', 50, s => s.lgWeeks >= 1),
    A('lgP', 'Moving Up', 'Earn a promotion.', 120, s => s.lgPromos >= 1),
    A('lgW', 'League Winner', 'Finish a league week in 1st.', 200, s => s.lgFirsts >= 1),
    A('lgH', 'Top Flight', 'Reach the Hall of Fame tier.', 500, s => s.lgBest >= 4),
    A('pk1', 'Rip It Open', 'Open a pack.', 30, s => s.packs >= 1),
    A('pk25', 'Collector', 'Open 25 packs.', 120, s => s.packs >= 25),
    A('pk100', 'Pack Rat', 'Open 100 packs.', 300, s => s.packs >= 100),
    A('fx1', 'Calling Card', 'Unlock an effect on a player card.', 60, s => s.fxOwned >= 1),
    A('fx3', 'Signature Look', 'Upgrade a card effect to level 3.', 200, s => s.fxMax >= 3),
    A('fxAll', 'Special Effects', 'Use all 6 effects across your cards.', 300, s => s.fxOwned >= 6),
    A('dc1', 'New Wrinkle', 'Unlock a Defense Card variant.', 60, s => s.dcOwned >= 1),
    A('dcAll', 'Full Playbook', 'Unlock all 5 Defense Card variants.', 300, s => s.dcOwned >= 5),
    A('pbOwn40', 'Expanded Install', 'Own 40 plays.', 80, s => (s.playsOwned || 0) >= 40),
    A('pbOwn80', 'Thick Binder', 'Own 80 plays.', 200, s => (s.playsOwned || 0) >= 80),
    A('pb14', 'Full Install', 'Win a game with a 14-play gameday set.', 100, s => (s.bk14w || 0) >= 1),
    A('pbEd', 'Drew It Up', 'Score 10 TDs on plays you edited.', 150, s => (s.edTD || 0) >= 10),
    A('pbEpic', 'Rare Find', 'Pull an Epic play from a pack.', 80, s => (s.epicPull || 0) >= 1),
    A('pbCust', 'My Own Scheme', 'Win 10 games with a gameday set you picked yourself.', 150, s => (s.bkCustW || 0) >= 10),
    A('c50', 'Card Binder', 'Collect 50 player-seasons.', 80, s => s.cards >= 50),
    A('c250', 'Card Vault', 'Collect 250 player-seasons.', 250, s => s.cards >= 250),
    A('leg1', 'Legend Pull', 'Draft a Legend card.', 120, s => s.legends >= 1),
    A('mG', 'Gold Standard', 'Get a player to Gold mastery.', 120, s => s.mastTop >= 3),
    A('mD', 'Diamond Hands', 'Get a player to Diamond mastery.', 300, s => s.mastTop >= 5),
    A('rv1', 'Bad Blood', 'Form your first rivalry.', 60, s => s.rivals >= 1),
    A('rvW', 'Payback', 'Win a grudge match.', 100, s => s.grudgeW >= 1),
    A('rvW10', 'Score Settler', 'Win 10 grudge matches.', 250, s => s.grudgeW >= 10),
    A('pr1', 'Prestige', 'Prestige once.', 250, s => s.prestige >= 1),
    A('mvp', 'Most Valuable', 'Have a player win MVP.', 100, s => s.mvp >= 1),
  ];
  // returns the ids newly earned
  function checkAch(st, got) { return ACH.filter(a => !got[a.id] && a.test(st)).map(a => a.id); }

  const api = { hash, rng, dayKey, weekKey, weekStart, weekFrac, daysBetween, HEAT, HEAT_BY, heatPts, heatMul, has, oppBump, EVENT_ERAS, eventOf, dailySeed, dailyScore, FX, FX_COST, FRAMES, CELS, GEAR, PACKS, openPack, WINS_PER_PACK, RIVAL_AT, rivalAfter, isRival, TIERS, TIER_EXP, leagueGMs, gmPts, runPts, table, leagueRoll, XP, xpNeed, levelOf, ACH, checkAch };
  api.BUILD = 'h29';
  if (typeof module !== 'undefined') module.exports = api; else root.GridHooks = api;
})(typeof window !== 'undefined' ? window : this);
