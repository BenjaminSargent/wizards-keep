// Everything that lasts between runs: gold, gems, runes, and what they bought.
import * as D from './data.js';

export const fresh = () => ({ v: 7, vet: false, hints: {}, hintsOff: false, start: { n: 0, todo: [] }, fresh: [], gold: 0, gems: 0, runes: 0, shop: {}, towers: {}, cards: {}, mastery: {}, equip: [], cardSlots: 1, weapons: {}, best: {}, claimed: [], plan: [], last: [], auto: true, autoWall: true, autoHorn: false, autoCast: false, autoRecruit: false, jobs: { builder: 1, bowman: 1, gatherer: 1 }, tier: 1, runs: 0, kills: 0, speed: 1, fast: 0, mute: false, snap: null, tot: {}, deeds: {}, log: [], day: null, gifts: { chest: 0, days: [], week: '', month: '', owed: [] }, fest: null, looks: {} });

export class Meta {
  constructor(data) {
    this.d = Object.assign(fresh(), data || {});
    if (this.d.v < 3) this.toRings();
    if (this.d.v < 4) this.oneWall();
    if (this.d.v < 5) this.dropGoldWave();
    if (this.d.v < 6) { this.d.vet = this.d.runs > 0 || this.d.claimed.length > 0; this.d.hintsOff = this.d.vet; this.d.v = 6; } // played before Tier 1 became a tutorial: nothing is locked again
    if (this.d.v < 7) this.tidyUpgrades();
    if (data && !data.start) this.d.start.n = Math.min(5, this.d.runs); // saves from before the starter plan join it partway
    const l = this.d.looks; l.own ||= {}; l.on ||= { round: l.lanterns && !l.off ? 'lanterns' : null }; // what is worn, by shelf
    for (const t in this.d.best) this.reach(+t, this.d.best[t]); // rewards added in an update, for waves already reached
  }
  toRings() { // older saves: move square tiles onto the rings, towers first; supplies back for any that no longer fit
    const d = this.d, move = list => {
      const seen = new Set(), keep = new Set();
      for (const wall of [false, true]) for (const p of list) if ((D.BUILD[p.type].kind === 'wall') === wall) { p.c = D.fromSquare(p.c); if (p.c && !seen.has(p.c)) { seen.add(p.c); keep.add(p); } }
      return list.filter(p => keep.has(p));
    };
    d.plan = move(d.plan);
    if (d.snap) {
      const all = d.snap.grid; d.snap.plan = move(d.snap.plan); d.snap.grid = move(all);
      for (const b of all) if (!d.snap.grid.includes(b)) d.snap.mana += D.BUILD[b.type].build;
    }
    d.v = 3;
  }
  oneWall() { // the four walls became one: it keeps the best Workshop level among them, and gold comes back for the rest
    const d = this.d, was = { palisade: 30, timber: 45, stone: 60, runewall: 400 }, sum = (spec, l) => { let v = 0; for (let i = 0; i < l; i++) v += D.cost(spec, i); return v; };
    const top = Math.max(...D.WALLS.map(k => d.towers[k] || 0)), paid = D.WALLS.reduce((a, k) => a + sum([was[k], 1.3], d.towers[k] || 0), 0);
    d.gold += Math.max(0, paid - sum(D.BUILD.palisade.shop, top)); for (const k of D.WALLS) delete d.towers[k]; if (top) d.towers.palisade = top;
    for (const l of [d.plan, d.last, d.snap?.plan]) for (const p of l || []) if (D.isWall(p.type)) p.type = 'palisade';
    d.v = 4;
  }
  dropGoldWave() { // Gold per Wave is gone: everything spent on it comes back
    const d = this.d, back = (c, l) => { let v = 0; for (let i = 0; i < (l || 0); i++) v += D.cost(c, i); return v; };
    d.gold += back([20, 1.1], d.shop.goldWave); delete d.shop.goldWave;
    if (d.snap) { d.snap.mana += back([15, 1.12], d.snap.lv?.goldWave); if (d.snap.lv) delete d.snap.lv.goldWave; }
    d.v = 5;
  }
  notePay(now = Date.now()) { const n = this.d.noted; return !n ? D.NOTE_PAY.first : now - n >= D.NOTE_PAY.days * 864e5 || now < n - 864e5 ? D.NOTE_PAY.again : 0; } // gems the next written note earns
  payNote(text, now = Date.now()) { const g = text.trim().length >= D.NOTE_PAY.min ? this.notePay(now) : 0; if (g) { this.d.gems += g; this.d.noted = now; } return g; }
  tidyUpgrades() { // Moneylender is gone and Soul Siphon is part of Mending Stone: everything spent on them comes back
    const d = this.d, back = (c, l) => { let v = 0; for (let i = 0; i < (l || 0); i++) v += D.cost(c, i); return v; };
    for (const [id, shop, run] of [['interest', [120, 1.13], [30, 1.13]], ['steal', [200, 1.12], [40, 1.12]]]) {
      d.gold += back(shop, d.shop[id]); delete d.shop[id]; d.fresh = d.fresh.filter(x => x !== id);
      for (const s of [d.snap, d.day?.snap]) if (s?.lv?.[id]) { s.mana += back(run, s.lv[id]); delete s.lv[id]; }
    }
    d.v = 7;
  }
  // --- builds: gold and rune upgrades, relics, plan and jobs kept as a set. The one in use lives in d itself; its place in d.builds holds only the name.
  buildsOpen() { return this.maxTier() >= D.BUILDS.from; }
  builds() { const d = this.d; d.builds ||= []; for (let i = 0; i < D.BUILDS.n; i++) d.builds[i] ||= { name: `Build ${i + 1}` }; d.build ||= 0; return d.builds; }
  pack() { const d = this.d; return structuredClone({ shop: d.shop, towers: d.towers, equip: d.equip, weapons: d.weapons, plan: d.plan, jobs: d.jobs }); }
  goldIn(b) { let v = 0; for (const [set, of] of [[b.shop, D.STATS], [b.towers, D.BUILD]]) for (const id in set) if (of[id]?.shop) for (let i = 0; i < set[id]; i++) v += D.cost(of[id].shop, i); return v; }
  runesIn(b) { let v = 0; for (const w of Object.values(b.weapons)) for (const l of Object.values(w)) for (let i = 0; i < l; i++) v += D.weaponCost(i); return v; }
  freeze() { const d = this.d; for (const s of [d.snap, d.day?.snap]) if (s && !s.build) { const { shop, towers, equip, weapons } = this.pack(); s.build = { shop, towers, equip, weapons }; } } // a siege under way keeps the build it began with
  refund(gold = true, runes = true) {
    const d = this.d, g = gold ? this.goldIn(d) : 0, r = runes ? this.runesIn(d) : 0; this.freeze(); d.tot.smith = Math.max(d.tot.smith || 0, this.count('smith'));
    d.gold += g; d.runes += r; if (gold) { d.shop = {}; d.towers = {}; } if (runes) d.weapons = {}; return { gold: g, runes: r };
  }
  useBuild(i, how) { // how, for an empty place: 'copy' keeps everything as it is, 'new' starts with all gold and runes back
    const d = this.d, all = this.builds(), to = all[i]; if (!to || i === d.build || !this.buildsOpen() || !to.shop && !how) return false;
    Object.assign(all[d.build], this.pack()); const next = structuredClone(to); d.build = i; all[i] = { name: to.name };
    if (!next.shop) { if (how === 'new') { this.refund(); d.equip = []; d.plan = []; } return true; }
    this.refund(); d.plan = next.plan; d.jobs = next.jobs; d.equip = next.equip.filter(id => d.cards[id]).slice(0, d.cardSlots);
    const steps = []; // buy it all again, cheapest first, so that anything that no longer fits is only the last few levels
    for (const id in next.shop) if (D.STATS[id]) for (let l = 0; l < next.shop[id]; l++) steps.push([D.cost(D.STATS[id].shop, l), () => this.buyShop(id)]);
    for (const id in next.towers) if (D.BUILD[id]?.shop) for (let l = 0; l < next.towers[id]; l++) steps.push([D.cost(D.BUILD[id].shop, l), () => this.buyTowerShop(id)]);
    steps.sort((a, b) => a[0] - b[0]).forEach(s => s[1]());
    const runes = []; for (const id in next.weapons) for (const k in next.weapons[id]) for (let l = 0; l < next.weapons[id][k]; l++) runes.push([D.weaponCost(l), id, k]);
    runes.sort((a, b) => a[0] - b[0]).forEach(([, id, k]) => this.upgradeWeapon(id, k)); return true;
  }
  nameBuild(i, name) { const n = name.replace(/[<>&"'`]/g, '').trim().slice(0, 18); if (n) this.builds()[i].name = n; }

  // unlocked specials with their upgrade levels
  specials(of = this.d.weapons) {
    const u = this.unlocks(), o = {};
    for (const id in D.WEAPONS) if (u.has('sp-' + id) || of[id]) o[id] = { ...of[id] };
    return o;
  }

  // Has the player got this far in Tier 1? Screens and extras a newcomer does not need yet wait for it.
  past(w) { return this.d.vet || (this.d.best[1] || 0) >= w || this.maxTier() > 1; }
  unlocks() { return new Set((this.d.vet ? D.STARTERS : []).concat(D.MILESTONES.filter(m => m.unlock && this.d.claimed.includes(m.id)).flatMap(m => m.also ? [m.unlock, m.also] : [m.unlock]))); }
  permits() { return 2 + D.MILESTONES.filter(m => m.unlock === 'slot' && this.d.claimed.includes(m.id)).length; }
  maxTier() { let t = 1; const u = this.unlocks(); while (u.has('tier' + (t + 1))) t++; return t; }

  config(snap, daily) {
    const d = this.d, b = snap?.build || d;
    return { build: snap?.build, tier: snap ? snap.tier : daily ? d.day.tier : d.tier, shop: { ...b.shop }, unlocks: this.unlocks(), towers: { ...b.towers, ...Object.fromEntries(D.WALLS.map(k => [k, b.towers.palisade || 0])) }, permits: this.permits(), plan: d.plan, auto: d.auto, autoHorn: d.autoHorn, autoCast: d.autoCast, autoWall: d.autoWall, autoRecruit: d.autoRecruit, jobs: { ...d.jobs },
      fest: !!D.festOn() && this.past(5), twist: daily ? d.day.twist : null, cards: Object.fromEntries(b.equip.map(id => [id, this.relicPower(id)])), weapons: this.specials(b.weapons), snap };
  }

  // Record the wave reached; hands out any milestones and returns them.
  reach(tier, wave) {
    const d = this.d; if (wave > (d.best[tier] || 0)) d.best[tier] = wave;
    const got = D.MILESTONES.filter(m => m.t === tier && m.w <= wave && !d.claimed.includes(m.id));
    for (const m of got) { d.claimed.push(m.id); d.gems += m.gems || 0; d.runes += m.runes || 0; }
    return got;
  }

  // --- goals ---
  count(id) { // how far along an achievement is
    const d = this.d, t = d.tot, under = (d.snap?.kills || 0) + (d.day?.snap?.kills || 0);
    return { slayer: d.kills + under, boss: t.boss || 0, dragon: t.dragon || 0, waves: Math.max(t.waves || 0, Object.values(d.best).reduce((a, b) => a + b, 0)), tiers: this.maxTier(), caster: t.casts || 0, shepherd: t.safe || 0, supplies: Math.floor(t.supplies || 0),
      smith: Math.max(t.smith || 0, Object.values(d.shop).reduce((a, b) => a + b, 0) + Object.values(d.towers).reduce((a, b) => a + b, 0)), evolver: t.evolved || 0, cards: Object.values(d.cards).filter(Boolean).length, daily: t.daily || 0 }[id];
  }
  deedReady(id) { const D1 = D.DEEDS[id], l = this.d.deeds[id] || 0; return l < D1.at.length && this.count(id) >= D1.at[l]; }
  collect(id) { if (!this.deedReady(id)) return null; const l = this.d.deeds[id] || 0, p = D.DEED_PAY[l]; this.d.deeds[id] = l + 1; this.d.gems += p.gems || 0; this.d.runes += p.runes || 0; return p; }
  addUp(now, was) { // add what happened since the last save to the lifetime totals
    const t = this.d.tot; for (const k of ['boss', 'dragon', 'waves', 'casts', 'supplies', 'evolved']) t[k] = (t[k] || 0) + Math.max(0, now[k] - was[k]);
    t.safe = Math.max(t.safe || 0, now.safe);
  }
  daily(day = D.today()) { // today's siege; a new day brings a new one
    const d = this.d; if (d.day?.on !== day) { let t = this.maxTier(); while (t > 1 && (d.best[t] || 0) < 15) t--; d.day = { on: day, twist: D.twistOf(day), tier: t, best: 0, got: 0, snap: null }; }
    return d.day;
  }
  // --- gifts ---
  spans(now) { const m = new Date(now); m.setDate(m.getDate() - (m.getDay() + 6) % 7); const day = D.today(new Date(now)); return { week: D.today(m), month: day.slice(0, 7) }; } // this week's Monday, and this month
  visited(kind, now = Date.now()) { const from = this.spans(now)[kind], day = D.today(new Date(now)); return this.d.gifts.days.filter(x => x >= from && x <= day).length; }
  visit(now = Date.now()) { // count today; a reward that has been earned waits until it is collected, even into the next week
    const g = this.d.gifts, day = D.today(new Date(now)), at = this.spans(now); if (g.chest > now) g.chest = now; // the clock was moved
    if (!g.days.includes(day)) g.days = [...g.days, day].sort().slice(-60);
    for (const k in D.VISITS) if (g[k] !== at[k] && this.visited(k, now) >= D.VISITS[k].days) { g[k] = at[k]; g.owed.push(k); }
  }
  chestIn(now = Date.now()) { return Math.max(0, this.d.gifts.chest + D.CHEST.hours * 36e5 - now); }
  chestGold() { const t = this.maxTier(); return Math.floor(Math.max(D.CHEST.share * (this.d.tot.gold || 0), 25 * D.tierGold(t) * (1 + (this.d.best[t] || 0) / 10))); }
  giftReady(now) { return !this.chestIn(now) || this.d.gifts.owed.length > 0; }
  openGift(k, now = Date.now()) {
    const d = this.d, g = d.gifts; let p;
    if (k === 'chest') { if (this.chestIn(now)) return null; p = { gold: this.chestGold(), gems: D.CHEST.gems }; g.chest = now; }
    else { const i = g.owed.indexOf(k); if (i < 0) return null; g.owed.splice(i, 1); p = D.VISITS[k]; }
    d.gold += p.gold || 0; d.gems += p.gems; d.runes += p.runes || 0; return { gold: p.gold, gems: p.gems, runes: p.runes };
  }
  // --- the festival --- (only playing changes it, so opening the game on two devices never makes two different saves)
  fest(day) { const on = D.festOn(day), f = this.d.fest; return on ? f?.id === on.id ? f : { id: on.id, got: 0, lit: 0, day: '', n: 0 } : f && this.festReady(f) ? f : null; }
  festReady(f = this.fest()) { if (!f) return 0; let sum = 0, n = 0; for (const s of D.FEST.steps) { sum += s; if (f.got >= sum) n++; } return n - f.lit; } // lanterns that can be lit now
  addFlames(n, day = D.today()) { // up to so many a day; returns how many counted
    if (!D.festOn(day) || !n) return 0;
    let f = this.fest(day); if (f !== this.d.fest) { while (this.d.fest && this.light(this.d.fest)); this.d.fest = f; } // a new festival: whatever was earned in the last one is paid out first
    if (f.day !== day) { f.day = day; f.n = 0; }
    const add = Math.max(0, Math.min(n, D.FEST.cap - f.n)); f.n += add; f.got += add; return add;
  }
  ownsLook(id) { const l = this.d.looks; return id === 'lanterns' ? !!l.lanterns : !!l.own[id]; }
  buyLook(kind, id) { const it = D.WARDROBE[kind]?.items[id], d = this.d; if (!it || it[2] || this.ownsLook(id) || d.gems < it[1]) return false; d.gems -= it[1]; d.looks.own[id] = true; d.looks.on[kind] = id; return true; }
  wearLook(kind, id) { if (id && !this.ownsLook(id)) return false; this.d.looks.on[kind] = id || null; return true; }
  festPay(i) { const p = D.FEST.pay[i]; return !p ? null : p.look && this.d.looks[p.look] ? D.FEST.again : p.chests ? { gold: p.chests * this.chestGold() } : p; }
  light(f = this.fest()) { // light the next lantern and take its reward
    if (!f || this.festReady(f) < 1) return null;
    const d = this.d, p = this.festPay(f.lit++); if (p.look) { d.looks[p.look] = true; d.looks.on.round = p.look; } d.gold += p.gold || 0; d.gems += p.gems || 0; d.runes += p.runes || 0; return p;
  }
  reachDaily(wave) { // hands out the day's rewards
    const y = this.d.day, got = []; y.best = Math.max(y.best, wave);
    while (y.got < D.DAILY.length && wave >= D.DAILY[y.got].w) { const p = D.DAILY[y.got++]; this.d.gems += p.gems || 0; this.d.runes += p.runes || 0; got.push(p); if (y.got === D.DAILY.length) this.d.tot.daily = (this.d.tot.daily || 0) + 1; }
    return got;
  }

  shopCost(id) { return D.cost(D.STATS[id].shop, this.d.shop[id] || 0); }
  buyShop(id) {
    const l = this.d.shop[id] || 0, c = this.shopCost(id);
    if (l >= D.STATS[id].max || this.d.gold < c) return false;
    this.d.gold -= c; this.d.shop[id] = l + 1; return true;
  }
  towerShopCost(id) { return D.cost(D.BUILD[id].shop, this.d.towers[id] || 0); }
  buyTowerShop(id) {
    const c = this.towerShopCost(id); if (this.d.gold < c) return false;
    this.d.gold -= c; this.d.towers[id] = (this.d.towers[id] || 0) + 1; return true;
  }

  relicFull(id) { return (this.d.cards[id] || 0) >= D.CARD_COPIES.at(-1); }
  relicPower(id, more = 0) { return D.cardLevel(this.d.cards[id] || 0) + ((this.d.mastery[id] || 0) + more) * D.MASTERY.step; }
  relicPeak(id) { return D.CARDS[id].v(this.relicPower(id)) === D.CARDS[id].v(this.relicPower(id, 1)); } // Frost Aura can only slow so much // its level, with mastery counted
  masterCost(id) { return D.MASTERY.cost(this.d.mastery[id] || 0); }
  master(id) { if (!D.CARDS[id] || !this.relicFull(id) || this.relicPeak(id) || this.d.gems < this.masterCost(id)) return false; this.d.gems -= this.masterCost(id); this.d.mastery[id] = (this.d.mastery[id] || 0) + 1; return true; }
  drawCard() {
    const d = this.d; if (d.gems < D.CARD_COST) return null;
    const open = r => Object.keys(D.CARDS).filter(id => D.CARDS[id].rar === r && (d.cards[id] || 0) < D.CARD_COPIES.at(-1));
    let r = Math.random(), rar = r < D.RARITY_ODDS[2] ? 2 : r < D.RARITY_ODDS[2] + D.RARITY_ODDS[1] ? 1 : 0;
    const pool = [rar, 0, 1, 2].map(open).find(p => p.length);
    if (!pool) return null;
    d.gems -= D.CARD_COST;
    const id = pool[Math.floor(Math.random() * pool.length)], before = D.cardLevel(d.cards[id] || 0);
    d.cards[id] = (d.cards[id] || 0) + 1;
    if (!before && d.equip.length < d.cardSlots) d.equip.push(id);
    return { id, isNew: !before, leveled: before && D.cardLevel(d.cards[id]) > before };
  }
  buyCardSlot() {
    const c = D.CARD_SLOT_COST[this.d.cardSlots]; if (!c || this.d.gems < c) return false;
    this.d.gems -= c; this.d.cardSlots++; return true;
  }
  toggleCard(id) {
    const e = this.d.equip, i = e.indexOf(id);
    if (i >= 0) { e.splice(i, 1); return true; }
    if (e.length >= this.d.cardSlots) return false;
    e.push(id); return true;
  }

  upgradeWeapon(id, track) {
    if (!this.specials()[id]) return false;
    const w = this.d.weapons[id] ||= {}, l = w[track] || 0, c = D.weaponCost(l);
    if (l >= D.WEAPON_MAX || this.d.runes < c) return false;
    this.d.runes -= c; w[track] = l + 1; return true;
  }
}
