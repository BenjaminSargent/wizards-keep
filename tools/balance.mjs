// Plays the whole game with a simple bot and prints how progress feels over time.
//   node tools/balance.mjs [hours=20] [players=1] [layout=gap|full|far|none]
import * as D from '../js/data.js';
import { Run } from '../js/sim.js';
import { Meta } from '../js/meta.js';

const LIMIT = Date.now() + 1000 * (process.env.SECS || 1e9); // stop measuring after this many real seconds
const HOURS = +(process.argv[2] || 20), PLAYERS = +(process.argv[3] || 1);
const DT = 1 / 15;
const LAYOUT_M = process.argv[4] === 'none' ? 0.1 : 2;
// Ways a player might fortify, as slots on the rings. F: the active sides, r: which ring.
const mid = (f, k) => D.SLOTS[k] / 4 * (f.y < 0 ? 0 : f.x > 0 ? 1 : f.y > 0 ? 2 : 3);
const wallsAt = (k, gap, F) => { const o = new Set(), h = Math.ceil(D.SLOTS[k] / 8); for (const f of F) for (let i = 0; i <= h; i++) for (const j of [i, -i]) if (!gap || i) o.add(D.slot(k, mid(f, k) + j)); if (gap) for (const f of F) o.delete(D.slot(k, mid(f, k))); return [...o]; };
const spikesAt = (k, F) => F.flatMap(f => [k, k + 1].map(q => D.slot(q, mid(f, q))));
const LAYOUTS = {
  gap: { walls: (F, r) => wallsAt(r, true, F), spikes: (F, r) => spikesAt(r, F) },
  full: { walls: (F, r) => wallsAt(r, false, F), spikes: () => [] },
  far: { walls: (F, r) => wallsAt(r + 2, true, F), spikes: (F, r) => spikesAt(r + 2, F) },
  moat: { walls: (F, r) => wallsAt(r, false, F), spikes: (F, r) => wallsAt(r + 1, false, F) }, // pits all along the outside of the wall
  none: { walls: () => [], spikes: () => [] },
};
const LAYOUT = process.argv[4] || 'gap', L = LAYOUTS[LAYOUT];
const TSPOT = [0, 3, 9, 6, 1, 11].map(i => D.slot(2, i));
function plan(meta, wave = 1) {
  const u = meta.unlocks(), ok = t => !D.BUILD[t].lock || u.has(D.BUILD[t].lock);
  const wall = 'palisade', out = [], F = D.fronts(wave), r = 3;
  const towers = (process.env.TOWERS?.split(',') || ['ballista', 'obelisk', 'frost', 'bombard', 'cauldron', 'shrine', 'ballista', 'bombard']).filter(ok).slice(0, meta.permits());
  const w = L.walls(F, r).filter(c => !towers.includes('colossus') || c !== D.slot(r, 0)).map(c => ({ c, type: wall }));
  const at = (type, i) => type === 'colossus' ? D.slot(r, 0) : TSPOT[i]; // the guardian stands out in front
  if (towers[0]) out.push({ c: at(towers[0], 0), type: towers[0] });
  out.push(...w); towers.slice(1).forEach((type, i) => out.push({ c: at(type, i + 1), type }));
  if (!process.env.NOPOST) { // shelters just inside the wall
    if (ok('watch')) for (const f of F) out.push({ c: D.slot(2, mid(f, 2) + (f.x ? 0 : 2)), type: 'watch' });
    if (ok('bunker')) out.push({ c: D.slot(2, 5), type: 'bunker' }, { c: D.slot(2, 10), type: 'bunker' });
    if (!process.env.NOWORK) for (const [t, i] of [['tent', 6], ['den', 1], ['yard', 8], ['barracks', 11]]) if (ok(t)) out.push({ c: D.slot(2, i), type: t });
    const seen = new Set(); for (let i = 0; i < out.length; i++) if (seen.has(out[i].c)) out.splice(i--, 1); else seen.add(out[i].c);
  }
  if (ok('spikes')) out.push(...L.spikes(F, r).map(c => ({ c, type: 'spikes' })));
  return out;
}

// Rough "how much do I want this" weights; the bot buys the lowest cost / weight.
const WANT = { damage: 3, speed: 2, crit: 1, critMult: 0.9, range: 0.7, multi: 1.2, bounce: 1, health: 1.8, masonry: LAYOUT_M, drill: 1, folk: 6, grit: 1.2, land: LAYOUT === 'far' ? 12 : 0.4, regen: 1.6, armor: 1.4, thorns: 0.7, manaKill: 1.6, manaWave: 1.2, goldKill: 1.2, hands: 0.9 };
if (process.env.NOGRIT) delete WANT.grit; // never raise Villager Health
function battle(meta, cap = 400) {
  const run = new Run({ ...meta.config(), twist: process.env.TWIST, plan: plan(meta), quiet: true, autoHorn: true, autoCast: !process.env.NOCAST }); run.horn(); let pw = 1;
  if (process.env.ORDERS === 'careful') run.inside.gatherer = true; if (process.env.ORDERS === 'hide') for (const k in run.inside) run.inside[k] = true;
  let think = 0; const share = (process.env.CREW || 'builder,bowman,gatherer,apprentice,guard,healer,bowman,apprentice,bomber,builder,guard,gatherer,bowman,apprentice,bomber').split(',').filter(k => run.hasJob(k));
  while (!run.over && run.wave < cap) {
    const m0 = run.calm, h0 = run.hp; run.step(DT); if (m0) run.calmAll = (run.calmAll || 0) + DT;
    if (run.wave !== pw) { pw = run.wave; run.plan = plan(meta, pw); }
    if ((think -= DT) > 0) continue;
    think = 0.5;
    if (!process.env.OLDJOBS) { const want = {}; for (let i = 0; i < run.folk.length; i++) { const k = share[i % share.length]; want[k] = (want[k] || 0) + 1; } if (run.calm) for (const k in want) if (run.jobs[k] < want[k]) { const from = Object.keys(run.jobs).find(j => run.jobs[j] > (want[j] || 0)); if (from) { run.assign(k); break; } } }
    for (const b of run.grid) if (b?.B.kind === 'post' && b.prog >= 1 && b.lvl < D.POST_MAX && run.mana > D.upgradeCost(b.type, b.lvl) * 3) run.upgrade(b.c);
    for (let n = 0; n < 20; n++) {
      let best = null, bs = Infinity;
      for (const id in WANT) if (run.available(id) && run.level(id) < D.STATS[id].max) {
        const s = run.runCost(id) / WANT[id] / (id.startsWith('gold') || id.startsWith('mana') ? Math.max(0.2, 1 - run.wave / 40) : 1);
        if (s < bs) { bs = s; best = () => run.buy(id); best.c = run.runCost(id); }
      }
      for (const b of run.grid) if (b?.B.kind === 'tower' && b.lvl < D.TOWER_MAX) {
        const c = D.upgradeCost(b.type, b.lvl), v = c / 3; if (v < bs) { bs = v; best = () => run.upgrade(b.c); best.c = c; }
      }
      for (const b of run.grid) if ((b?.B.kind === 'tower' || b?.B.kind === 'post' && !process.env.NOTURRET) && run.knows(b.type) && !b.evo && !process.env.NOEVO) {
        const late = b.lvl >= D.EVOLVE_LV, c = late ? D.evolveCost(b.type) : D.upgradeCost(b.type, b.lvl), v = c / 9; if (v < bs) { bs = v; best = () => late ? run.evolve(b.c) : run.upgrade(b.c); best.c = c; }
      }
      if (!process.env.NOPITS) for (const b of run.grid) if (b?.B.kind === 'trap' && b.prog >= 1) {
        const ev = run.knows(b.type) && !b.evo && b.lvl >= D.EVOLVE_LV, c = ev ? D.evolveCost(b.type) : run.upCost(b), v = c / (ev ? 6 : 1.5); if (c !== null && v < bs) { bs = v; best = () => ev ? run.evolve(b.c) : run.upgrade(b.c); best.c = c; }
      }
      if (run.lost && run.mana >= run.recruitCost() && run.recruitCost() < run.runCost('damage') * 3) run.recruit();
      if (!best || run.mana < best.c || !best()) break;
    }
  }
  run.fallen = run.lost + run.recruits + (run.tally.back || 0); run.spentBuild = run.spent || 0; return run;
}

function spend(meta) {
  for (;;) {
    let best = null, bs = Infinity; const u = meta.unlocks();
    for (const id in WANT) {
      const S = D.STATS[id]; if (S.lock && !u.has(S.lock) || (meta.d.shop[id] || 0) >= S.max) continue;
      const s = meta.shopCost(id) / WANT[id]; if (s < bs) { bs = s; best = [meta.shopCost(id), () => meta.buyShop(id)]; }
    }
    for (const id in D.BUILD) {
      const T = D.BUILD[id]; if (T.stageOf || T.lock && !u.has(T.lock)) continue;
      const s = meta.towerShopCost(id) / (T.kind === 'wall' ? 2 : 3); if (s < bs) { bs = s; best = [meta.towerShopCost(id), () => meta.buyTowerShop(id)]; }
    }
    if (!best || meta.d.gold < best[0]) break;
    best[1]();
  }
  while (meta.d.gems >= D.CARD_COST) {
    if (D.CARD_SLOT_COST[meta.d.cardSlots] <= Object.keys(meta.d.cards).length * 25 && meta.d.cardSlots < 6) { if (meta.buyCardSlot()) continue; break; }
    if (!meta.drawCard()) break;
  }
  const pref = ['blades', 'phoenix', 'sack', 'haste', 'heart', 'volley', 'fury', 'chill', 'tome', 'eye', 'draught', 'glass'];
  meta.d.equip = pref.filter(c => meta.d.cards[c]).slice(0, meta.d.cardSlots);
  for (let go = true; go;) { // runes: raise every special evenly
    go = false; const sp = meta.specials();
    for (const id in sp) { const T = Object.keys(D.WEAPONS[id].tracks), low = Math.min(...T.map(k => sp[id][k] || 0)); for (const k of T) if ((sp[id][k] || 0) <= low) go = meta.upgradeWeapon(id, k) || go; }
  }
}

// ARENA=<shop level>: same upgrades for every layout, many runs; shows wave reached and where the time goes.
if (process.env.ARENA) {
  const lv = +process.env.ARENA, runs = [];
  for (let i = 0; i < PLAYERS; i++) {
    const meta = new Meta(); for (const id of ['damage', 'masonry', 'health', 'grit', 'speed', 'regen', 'manaKill', 'manaWave']) meta.d.shop[id] = lv;
    if (process.env.GRIT) meta.d.shop.grit = +process.env.GRIT;
    if (process.env.LAND) meta.d.shop.land = +process.env.LAND;
    if (process.env.FOLK) meta.d.shop.folk = +process.env.FOLK;
    if (process.env.T) { meta.reach(1, 100); meta.reach(2, 90); meta.d.tier = +process.env.T; } else if (lv >= 25) meta.reach(1, 45); else if (lv >= 8) meta.reach(1, 30); else if (lv >= 3) meta.reach(1, 15);
    if (process.env.MASTER) { meta.d.cardSlots = 6; for (const id in D.CARDS) { meta.d.cards[id] = D.CARD_COPIES.at(-1); meta.d.mastery[id] = +process.env.MASTER; } } // every relic full, with this many steps of mastery
    spend(meta); if (i && Date.now() > LIMIT) break; runs.push(battle(meta));
  }
  runs.sort((a, b) => a.wave - b.wave); const avg = f => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  console.log(LAYOUT.padEnd(5), (process.env.ORDERS || 'careless').padEnd(8), process.env.NOCAST ? 'no-specials' : 'specials   ', 'trained', process.env.FOLK || 0, 'shop', String(lv).padStart(2), ' median wave', runs[runs.length >> 1].wave, ' avg', avg(r => r.wave).toFixed(1), ' fight s/wave', avg(r => (r.time - r.calmAll) / r.wave).toFixed(0), ' calm s/wave', avg(r => r.calmAll / r.wave).toFixed(0), ' people lost', avg(r => r.fallen).toFixed(1), ' pits', (avg(r => ((r.tally.dealt.spikes || 0) + (r.tally.dealt.lava || 0)) / Object.values(r.tally.dealt).reduce((a, b) => a + b, 1)) * 100).toFixed(0) + '%',' spent on building', (avg(r => r.spentBuild) ).toFixed(0), ' last hits by', JSON.stringify(runs.reduce((o, r) => { o[r.killer] = (o[r.killer] || 0) + 1; return o; }, {})));
} else for (let p = 0; p < PLAYERS; p++) {
  const meta = new Meta(); let t = 0, n = 0, lastPrint = -1;
  if (process.env.FROM) { // start as someone who has just opened this tier: FROM=3 SHOP=60
    const f = +process.env.FROM; for (let k = 1; k < f; k++) { const got = meta.reach(k, D.tierWave(k)); void got; } meta.d.tier = f;
    for (const id of ['damage', 'masonry', 'health', 'grit', 'speed', 'regen', 'manaKill', 'manaWave', 'crit', 'goldKill']) meta.d.shop[id] = Math.min(D.STATS[id].max, Math.round(+process.env.SHOP * (['damage', 'masonry', 'health'].includes(id) ? 1 : 0.6)));
    meta.d.shop.folk = 6; meta.d.shop.land = 2; spend(meta);
  }
  console.log(`\nplayer ${p + 1}   (hours are at ×1 speed; ×2 halves them)`);
  while (t < HOURS * 3600 && Date.now() < LIMIT) {
    const run = battle(meta); n++; t += run.time;
    const g = run.earn.gold; meta.d.gold += g; meta.d.gems += run.earn.gems; meta.d.runes += run.earn.runes;
    const got = meta.reach(run.tier, run.wave);
    if (n <= 12 || got.length || t / 3600 - lastPrint > HOURS / 25) {
      lastPrint = t / 3600;
      console.log(`run ${String(n).padStart(3)}  ${(t / 3600).toFixed(2).padStart(6)}h  T${run.tier} wave ${String(run.wave).padStart(3)}  ${(run.time / 60).toFixed(0).padStart(3)}m  gold ${D.fmt(g).padStart(6)}  shop ${Object.values(meta.d.shop).reduce((a, b) => a + b, 0)}  ${got.map(m => m.name || m.id).join(', ')}`);
    }
    spend(meta);
    const mt = meta.maxTier(); // push the newest tier; fall back when it goes badly
    meta.d.tier = mt; if (mt > 1 && n % 3 && (meta.d.best[mt] || 0) < 15 && meta.d.best[mt]) meta.d.tier = mt - 1;
  }
  console.log('best', meta.d.best, 'shop', JSON.stringify(meta.d.shop));
}
