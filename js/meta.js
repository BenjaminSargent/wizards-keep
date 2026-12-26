// Everything that lasts between runs: gold, gems, runes, and what they bought.
import * as D from './data.js';

export const fresh = () => ({ v: 6, vet: false, hints: {}, hintsOff: false, fresh: [], gold: 0, gems: 0, runes: 0, shop: {}, towers: {}, cards: {}, equip: [], cardSlots: 1, weapons: {}, best: {}, claimed: [], plan: [], last: [], auto: true, autoWall: true, autoHorn: false, autoCast: false, autoRecruit: false, jobs: { builder: 1, bowman: 1, gatherer: 1 }, tier: 1, runs: 0, kills: 0, speed: 1, fast: 0, mute: false, snap: null });

export class Meta {
  constructor(data) {
    this.d = Object.assign(fresh(), data || {});
    if (this.d.v < 3) this.toRings();
    if (this.d.v < 4) this.oneWall();
    if (this.d.v < 5) this.dropGoldWave();
    if (this.d.v < 6) { this.d.vet = this.d.runs > 0 || this.d.claimed.length > 0; this.d.hintsOff = this.d.vet; this.d.v = 6; } // played before Tier 1 became a tutorial: nothing is locked again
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
  // unlocked specials with their upgrade levels
  specials() {
    const u = this.unlocks(), o = {};
    for (const id in D.WEAPONS) if (u.has('sp-' + id) || this.d.weapons[id]) o[id] = { ...this.d.weapons[id] };
    return o;
  }

  // Has the player got this far in Tier 1? Screens and extras a newcomer does not need yet wait for it.
  past(w) { return this.d.vet || (this.d.best[1] || 0) >= w || this.maxTier() > 1; }
  unlocks() { return new Set((this.d.vet ? D.STARTERS : []).concat(D.MILESTONES.filter(m => m.unlock && this.d.claimed.includes(m.id)).flatMap(m => m.also ? [m.unlock, m.also] : [m.unlock]))); }
  permits() { return 2 + D.MILESTONES.filter(m => m.unlock === 'slot' && this.d.claimed.includes(m.id)).length; }
  maxTier() { let t = 1; const u = this.unlocks(); while (u.has('tier' + (t + 1))) t++; return t; }

  config(snap) {
    const d = this.d;
    return { tier: snap ? snap.tier : d.tier, shop: { ...d.shop }, unlocks: this.unlocks(), towers: { ...d.towers, ...Object.fromEntries(D.WALLS.map(k => [k, d.towers.palisade || 0])) }, permits: this.permits(), plan: d.plan, auto: d.auto, autoHorn: d.autoHorn, autoCast: d.autoCast, autoWall: d.autoWall, autoRecruit: d.autoRecruit, jobs: { ...d.jobs },
      cards: Object.fromEntries(d.equip.map(id => [id, D.cardLevel(d.cards[id])])), weapons: this.specials(), snap };
  }

  // Record the wave reached; hands out any milestones and returns them.
  reach(tier, wave) {
    const d = this.d; if (wave > (d.best[tier] || 0)) d.best[tier] = wave;
    const got = D.MILESTONES.filter(m => m.t === tier && m.w <= wave && !d.claimed.includes(m.id));
    for (const m of got) { d.claimed.push(m.id); d.gems += m.gems || 0; d.runes += m.runes || 0; }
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
