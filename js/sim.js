// One siege. Pure logic: no DOM, so tools/balance.mjs can play thousands of waves quickly.
import * as D from './data.js';

const { WIZ, CS, CELLS: N, KEEP_R } = D;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Face the way you are going or hitting. dir: 0 toward the viewer, 1 sideways, 2 away. Diagonals keep the current view.
function turn(o, dx, dy) {
  const ax = Math.abs(dx), ay = Math.abs(dy); if (ax + ay < 0.5) return;
  if (ax * (o.dir === 1 ? 1.35 : 0.75) > ay) { o.dir = 1; o.flip = dx < 0; } else o.dir = dy < 0 ? 2 : 0;
}

export class Run {
  // cfg comes from Meta.config(): {tier, shop, unlocks:Set, towers, permits, plan, auto, jobs, cards, weapons, snap}; quiet drops visual events
  constructor(cfg) {
    Object.assign(this, { cfg, tier: cfg.tier, time: 0, wave: 1, waveT: 0, mana: D.START_SUPPLIES, kills: 0, over: false, usedPhoenix: false, rebornT: 0 });
    this.lv = Object.fromEntries(Object.keys(D.STATS).map(k => [k, 0]));
    this.grid = Array(N).fill(null);
    this.plan = (cfg.plan || []).map(p => ({ ...p })); // the layout, in build order; villagers put it up when auto is on
    this.auto = cfg.auto !== false; this.autoT = 0;
    this.earn = { gold: 0, gems: 0, runes: 0, flames: 0 };
    this.enemies = []; this.shots = []; this.fx = []; this.timers = {}; this.rifts = []; this.goldenT = 0; this.fires = []; this.towers = [];
    this.atkT = 0; this.pending = []; this.newWave = false; this.drops = []; this.calm = true; this.calmT = 0; this.autoHorn = !!cfg.autoHorn; this.started = !!cfg.snap; this.folk = []; this.dirty = true;
    this.tally = { dealt: {}, slain: {}, tower: {}, last: {}, ruined: 0, supplies: 0, casts: 0, evolved: 0 }; // for the recap: damage by source, kills, and what hit the tower (whole siege, latest wave)
    const each = v => Object.fromEntries(Object.keys(D.JOBS).map(k => [k, v])); this.jobs = { ...each(0), ...cfg.jobs }; this.lost = 0; this.recruits = 0; this.fell = each(0); this.inside = each(false);
    const s = cfg.snap; this.twist = D.TWISTS[cfg.twist] || {}; if (this.twist.start) this.mana = this.twist.start; // the daily siege's twist
    if (s) {
      Object.assign(this, { wave: s.wave, mana: s.mana, kills: s.kills, usedPhoenix: s.usedPhoenix, auto: s.auto });
      Object.assign(this.lv, s.lv); Object.assign(this.earn, s.earn); Object.assign(this.jobs, s.jobs);
      if (s.folk) { this.lost = s.lost; this.recruits = s.recruits; Object.assign(this.fell, s.fell); Object.assign(this.inside, s.inside); this.saved = s.folk; }
      if (s.tally) { this.tally = structuredClone(s.tally); const d = this.tally.dealt; for (const k in D.WAS) if (d[k]) { d[D.WAS[k]] = (d[D.WAS[k]] || 0) + d[k]; delete d[k]; } }
      this.plan = s.plan; this.drops = s.drops.map(d => ({ ...d }));
    }
    this.topWall = s ? s.topWall ?? Math.max(0, ...s.grid.map(b => D.WALLS.indexOf(b.type))) : 0; this.autoCast = !!cfg.autoCast; this.autoRecruit = !!cfg.autoRecruit; this.autoWall = cfg.autoWall !== false; this.wardT = 0; Object.assign(this.timers, s?.timers);
    this.recalc();
    if (s) for (const b of s.grid) { const o = this.make(b.c, b.type, b.evo); o.lvl = b.lvl; o.first = b.first; o.prog = b.prog; o.hp = o.max * b.hp; this.grid[b.c] = o; }
    this.recalc();
    this.hp = s ? Math.min(s.hp, this.S.health) : this.S.health;
    if (s?.fight) this.rejoin(s.fight);
  }
  // Saved in the middle of a wave: everyone goes back to where they were. Shots in the air are not kept.
  battle() {
    const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k]).map(k => [k, o[k]]));
    return { waveT: this.waveT, wrath: this.wrath || 0, rebornT: this.rebornT, wardT: this.wardT, goldenT: this.goldenT, pending: this.pending.map(p => ({ ...p })), fires: this.fires.map(f => ({ ...f })), rifts: this.rifts.map(v => ({ ...v })),
      enemies: this.enemies.filter(e => !e.dead).map(e => pick(e, ['type', 'lamp', 'x', 'y', 'ox', 'oy', 'hp', 'max', 'dmg', 't', 'wave', 'dir', 'flip', 'frozen', 'stun', 'shatter', 'under', 'deep', 'cool', 'called', 'trait', 'guard', 'shield', 'risen', 'raised', 'last', 'same'])),
      folk: this.folk.map(f => ({ ...(f.at || f.in ? { in: true } : { x: f.x, y: f.y }), salve: f.salve })) };
  }
  rejoin(b) {
    this.calm = false; Object.assign(this, { waveT: b.waveT, wrath: b.wrath || 0, rebornT: b.rebornT || 0, wardT: b.wardT, goldenT: b.goldenT, pending: b.pending.map(p => ({ ...p })), fires: b.fires.map(f => ({ ...f })), rifts: b.rifts.map(v => ({ ...v })) });
    this.enemies = b.enemies.filter(e => D.ENEMIES[e.type]).map(e => ({ x: 0, y: 0, ox: 0, oy: 0, t: 0.4, dir: 0, slow: 0, weak: 0, flash: 0, ph: Math.random() * 40, ...e, E: D.ENEMIES[e.type] }));
    this.folk.forEach((f, i) => Object.assign(f, b.folk[i]));
  }

  snapshot() {
    return { ...(this.cfg.build ? { build: this.cfg.build } : {}), ...(this.calm ? {} : { fight: this.battle() }), tally: structuredClone(this.tally), tier: this.tier, wave: this.wave, mana: this.mana, hp: this.hp, kills: this.kills, usedPhoenix: this.usedPhoenix, auto: this.auto,
      topWall: this.topWall, lv: { ...this.lv }, earn: { ...this.earn }, jobs: { ...this.jobs }, lost: this.lost, timers: { ...this.timers }, recruits: this.recruits, fell: { ...this.fell }, inside: { ...this.inside }, folk: this.folk.map(f => ({ job: f.job, waves: f.waves, wound: 1 - f.hp / this.maxOf(f) })), plan: this.plan.map(p => ({ ...p })), drops: [...this.drops, ...this.folk.filter(f => f.load).map(f => ({ x: f.x, y: f.y, v: f.load }))].map(({ x, y, v }) => ({ x, y, v })),
      grid: this.grid.filter(Boolean).map(b => ({ c: b.c, type: b.type, evo: b.evo, first: b.first, lvl: b.lvl, prog: b.prog, hp: b.max ? b.hp / b.max : 1 })) };
  }

  emit(e) { if (!this.cfg.quiet) this.fx.push(e); }
  fervor() { const l = this.card('phoenix'); return l && this.usedPhoenix ? D.PHOENIX.might(l) : 0; } // what the phoenix leaves behind
  card(id) { const l = this.cfg.cards[id]; return l ? D.CARDS[id].v(l) : 0; }
  set(id) { return D.setPower(id, this.cfg.cards); } // 0 unless all three of its relics are worn
  weapon(id, track) { const w = this.cfg.weapons[id]; return w ? D.WEAPONS[id].tracks[track].val(w[track] || 0) * (track === 'cd' && this.twist.cd || 1) : 0; }
  level(id) { return Math.min(D.STATS[id].max, (this.cfg.shop[id] || 0) + this.lv[id]); }
  available(id) { const l = D.STATS[id].lock; return !l || this.cfg.unlocks.has(l); }

  recalc() {
    const old = this.S?.health, S = {};
    for (const id in D.STATS) S[id] = D.STATS[id].val(this.level(id)); // locked upgrades still have their starting value
    S.steal = D.siphon(this.level('regen')); S.aim = D.aim(this.level('range'));
    const both = 1 + D.UNION * D.unionPower(this.cfg.cards); S.masonry *= both; S.health *= both; S.grit *= both;
    S.damage *= (1 + this.card('blades')) * (1 + this.fervor()) * both;
    S.speed *= 1 + this.card('haste');
    S.health *= 1 + this.card('heart');
    S.masonry *= 1 + this.card('heart') * D.RELIC.stone;
    S.regen *= 1 + this.card('draught'); S.steal *= 1 + this.card('draught'); S.drill *= 1 + this.card('draught') * D.RELIC.might; S.grit *= 1 + this.card('draught') * D.RELIC.tough;
    S.crit += this.card('eye'); S.critMult += this.card('eye') * D.RELIC.crit;
    S.range *= 1 + this.card('glass'); S.aim *= 1 + this.card('glass') * D.RELIC.aim;
    S.multi += this.card('volley');
    S.magic = (1 + this.card('prism')) * (1 + D.SETS.elements.force * this.set('elements')); S.spell *= S.magic; // towers and specials
    const band = this.set('warband'); S.drill *= (1 + this.card('warhorn')) * (1 + D.SETS.warband.force * band); S.grit *= 1 + D.SETS.warband.tough * band; this.band = band;
    const wall = this.set('bulwark'); if (wall) { S.thorns *= 1 + D.SETS.bulwark.thorns * wall; S.masonry *= 1 + D.SETS.bulwark.stone * wall; } this.knit = wall * D.SETS.bulwark.mend;
    S.damage *= this.twist.damage || 1; S.range *= this.twist.range || 1;
    S.spell = S.damage * S.aim * (1 + Math.min(1, S.crit) * (S.critMult - 1) / 2); // the specials he casts: true aim and half the gain from overcharge count for them too
    let shrine = 0;
    for (const b of this.grid) if (b?.type === 'shrine' && b.prog >= 1) shrine += D.shrineBonus(b.lvl, this.cfg.towers.shrine || 0) * (b.B.income || 1) * (1 + (b.boost || 0));
    this.towers = this.grid.filter(b => b?.B.kind === 'tower' && b.prog >= 1);
    S.manaMult = (this.twist.mana || 1) * S.manaKill * (1 + this.card('tome')) * (1 + shrine);
    S.goldMult = S.goldKill * (1 + this.card('sack')) * (1 + shrine) * D.tierGold(this.tier);
    this.S = S;
    if (old && S.health > old) this.hp += S.health - old; // buying health also heals by the amount gained
    for (const b of this.grid) if (b?.max) { const m = this.maxHp(b.type, b.evo, b.lvl); b.hp *= m / b.max; b.max = m; }
    this.staff();
  }

  // --- upgrades -------------------------------------------------------------
  runCost(id) { return D.cost(D.STATS[id].run, this.lv[id]); }
  canBuy(id) { return this.available(id) && this.level(id) < D.STATS[id].max && this.mana >= this.runCost(id); }
  buy(id) {
    if (!this.canBuy(id)) return false;
    this.mana -= this.runCost(id); this.lv[id]++; this.recalc(); return true;
  }

  // --- building -------------------------------------------------------------
  maxHp(type, evo, lvl = 1) { return (D.BUILD[type].hp || 0) * (evo ? D.EVOLVE_HP : 1) * (D.BUILD[type].kind === 'post' ? D.postHp(lvl) : 1) * this.S.masonry * D.shopPower(this.cfg.towers[type] || 0); }
  make(c, type, evo = false) { const B = D.formOf(type, evo), max = this.maxHp(type, evo); return { c, type, evo, B, ...D.cellPos(c), lvl: 1, prog: 0, max, hp: max * 0.3, t: 0, tick: 0 }; }
  count(f) { return this.grid.filter(b => b && f(b)).length; }
  solid(c) { return this.grid[c] && this.grid[c].B.kind !== 'trap'; }
  unlocked(type) { const l = D.BUILD[type].lock; return !l || this.cfg.unlocks.has(l); }
  buildCost(type) { return Math.ceil(D.BUILD[type].build * Math.pow(D.BUILD[type].grow || 1, this.count(b => b.type === type))); }
  // New and rebuilt walls go straight to the best stage reached this siege, for what the steps there would cost, or as far as supplies stretch.
  wallNow(mana = this.mana) {
    let type = 'palisade', cost = this.buildCost(type);
    for (let i = 1; i <= this.topWall; i++) { const n = D.WALLS[i], c = this.stepCost(n); if (cost + c > mana) break; cost += c; type = n; }
    return { type, cost };
  }
  stepCost(n) { return Math.ceil((D.BUILD[n].build - D.BUILD[D.WALLS[D.WALLS.indexOf(n) - 1]].build) * Math.pow(D.BUILD[n].grow, this.count(o => o.type === n))); }
  placeCost(type) { return D.isWall(type) ? this.wallNow().cost : this.buildCost(type); } // what placing one takes right now
  // Returns '' when allowed, otherwise the reason.
  why(c, type) {
    const B = D.BUILD[type], cur = this.grid[c];
    if (!(D.ring(c) <= this.S.land)) return 'Outside your land. Buy more under Walls';
    if (D.ring(c) < 2) return 'The tower stands here';
    if (!this.unlocked(type)) return 'Locked';
    if (cur) return 'Already built here';
    if (B.kind === 'tower' && this.count(b => b.B.kind === 'tower') >= this.cfg.permits) return 'No tower permits left';
    if (B.kind === 'tower' && this.count(b => b.type === type) >= (B.one ? 1 : 2)) return `Only ${B.one ? 'one' : 'two'} allowed`;
    if (B.cap && this.count(b => b.type === type) >= B.cap) return `Only ${B.cap} allowed`;
    if (B.kind !== 'trap' && !cur && this.enemies.some(e => D.cellAt(e.x, e.y) === c)) return 'Enemies in the way';
    if (this.mana < this.buildCost(type)) return 'Not enough supplies';
    return '';
  }
  build(c, type, planned) {
    if (this.why(c, type)) return false;
    const w = D.isWall(type) && this.wallNow(), c0 = w ? w.cost : this.buildCost(type); this.mana -= c0; this.spent = (this.spent || 0) + c0;
    this.grid[c] = this.make(c, w ? w.type : type); this.dirty = true;
    if (!planned) { this.plan = this.plan.filter(p => p.c !== c); this.plan.push({ c, type }); }
    this.emit({ k: 'build', ...D.cellPos(c) });
    return true;
  }
  upCost(b) { // null when it cannot go any higher
    if (b.B.kind !== 'wall') return b.lvl < D.maxLv(b.type) ? D.upgradeCost(b.type, b.lvl) : null;
    const n = D.nextWall(b.type); return n && b.prog >= 1 && this.unlocked(n) ? this.stepCost(n) : null;
  }
  rank(b) { return b.B.kind === 'wall' ? D.WALLS.indexOf(b.type) : b.lvl; }
  lowest(type) { // the pieces of this kind that are furthest behind
    const all = this.grid.filter(b => b && D.sameKind(b.type, type) && this.upCost(b) !== null), r = Math.min(...all.map(b => this.rank(b))); return all.filter(b => this.rank(b) === r);
  }
  allCost(type) { // raising all of those by one step (walls get dearer as you go), and how many of them the supplies cover
    const l = this.lowest(type), g = l[0]?.B.kind === 'wall' ? D.BUILD[D.nextWall(l[0].type)].grow : 1, o = { n: l.length, cost: 0, can: 0, canCost: 0, first: l[0] };
    l.forEach((b, i) => { o.cost += Math.ceil(this.upCost(b) * Math.pow(g, i) - 1e-6); if (o.cost <= this.mana) { o.can++; o.canCost = o.cost; } }); return o;
  }
  ripe(type) { return this.knows(type) ? this.grid.filter(b => b?.type === type && !b.evo && b.prog >= 1 && b.lvl >= D.EVOLVE_LV).length : 0; } // ready to evolve, but for the supplies
  upgradeAll(type) { let n = 0; for (const b of this.lowest(type)) { if (!this.upgrade(b.c)) break; n++; } return n; }
  evolveAll(type) { let n = 0; for (const b of this.grid) if (b?.type === type && this.evolve(b.c)) n++; return n; }
  upgrade(c) {
    const b = this.grid[c], cost = b ? this.upCost(b) : null;
    if (cost === null || this.mana < cost) return false;
    this.mana -= cost;
    if (b.B.kind === 'wall') { this.spent = (this.spent || 0) + cost; b.type = D.nextWall(b.type); b.B = D.BUILD[b.type]; b.max = this.maxHp(b.type); this.topWall = Math.max(this.topWall, D.WALLS.indexOf(b.type)); this.dirty = true; } // stays standing; builders bring it up to its new strength
    else b.lvl++;
    this.recalc(); this.emit({ k: 'build', x: b.x, y: b.y }); return true;
  }
  knows(type) { return !!D.EVOLVE[type] && this.cfg.unlocks.has('evo-' + type); }
  canEvolve(b) { return !!b && b.prog >= 1 && !b.evo && this.knows(b.type) && b.lvl >= D.EVOLVE_LV && this.mana >= D.evolveCost(b.type); }
  evolve(c) {
    const b = this.grid[c]; if (!this.canEvolve(b)) return false;
    this.mana -= D.evolveCost(b.type); Object.assign(b, { evo: true, B: D.EVOLVE[b.type], t: 0, tick: 0 }); this.recalc();
    this.emit({ k: 'evolve', x: b.x, y: b.y, name: b.B.name }); this.tally.evolved = (this.tally.evolved || 0) + 1; return true;
  }
  of(type) { return this.towers.filter(b => b.type === type); } // the finished ones
  bannerAt(p, f) { let v = 0; for (const b of this.towers) if (b.type === 'banner' && b !== p && dist(b, p) < b.B.range) v = Math.max(v, f(b.lvl, this.cfg.towers.banner || 0) * (1 + (b.boost || 0))); return v; } // two banners do not add up
  haste(p) { return (1 + (p.job ? this.card('warhorn') * D.RELIC.march : this.card('hourglass') * D.RELIC.sand)) * this.cheer(p); }
  cheer(p) { return 1 + this.bannerAt(p, D.bannerHaste) * (this.wardT > 0 ? D.WARD_HASTE : 1); }
  guarded(p) { return (1 - Math.min(0.65, this.bannerAt(p, D.bannerGuard))) * (this.wardT > 0 ? 1 - this.weapon('ward', 'power') : 1); } // share of damage that gets through
  link(type) { return 1 + D.LINK * (this.cfg.weapons[D.BUILD[type].with]?.power || 0); } // runes spent on a special also strengthen its tower
  force(type, B, lvl) { return this.S.damage * (B.kind === 'tower' ? this.S.magic : 1) * B.mult * D.towerPower(lvl, this.cfg.towers[type] || 0) * this.link(type); }
  echo(b) { return D.echoShare(b.lvl, this.cfg.towers[b.type] || 0, b.evo) * (1 + (b.boost || 0)); }
  forceOf(b) { return this.force(b.type, b.B, b.lvl) * (1 + (b.boost || 0)); }
  refund(c) { const b = this.grid[c]; let v = b.B.build; for (let l = 1; l < b.lvl; l++) v += D.upgradeCost(b.type, l); if (b.evo) v += D.evolveCost(b.type); return Math.floor(v * 0.5); }
  remove(c) {
    this.plan = this.plan.filter(p => p.c !== c);
    const b = this.grid[c];
    if (b) { this.mana += this.refund(c); this.grid[c] = null; this.dirty = true; this.eject(b); this.recalc(); }
  }
  left() { return this.plan.filter(p => !D.sameKind(this.grid[p.c]?.type, p.type)); } // planned pieces not standing yet
  planned(c) { return this.plan.find(p => p.c === c); }
  reorder(c, first) { const p = this.planned(c); if (!p) return; this.plan = this.plan.filter(q => q !== p); first ? this.plan.unshift(p) : this.plan.push(p); }
  dropRest() { const l = new Set(this.left()); this.plan = this.plan.filter(p => !l.has(p)); }
  damageBuilding(b, dmg, e) {
    dmg *= (1 - this.S.armor) * this.guarded(b); b.hp -= dmg; b.shake = 0.15;
    if (e && !e.dead) {
      if (b.B.burn) this.hit(e, this.S.damage * b.B.burn * D.shopPower(this.cfg.towers[b.type] || 0), b.type);
      this.thorn(e);
    }
    if (b.hp <= 0 && this.grid[b.c] === b) {
      this.grid[b.c] = null; this.dirty = true; this.recalc(); this.tally.ruined++; this.emit({ k: 'crumble', x: b.x, y: b.y, type: b.type }); this.eject(b, true); this.mourn(b);
    }
  }

  // --- castle folk ----------------------------------------------------------
  rookie() { return this.cfg.unlocks.has('elite') ? D.RANKS[2][1] : this.cfg.unlocks.has('vets') ? D.RANKS[1][1] : 0; } // waves of experience people start with
  skill(f) { return 1 + D.RANK_GAIN * D.rankOf(f); }
  maxOf(f) { return this.S.grit * D.JOBS[f.job].tough * this.skill(f); }
  join1(job, wound = 0, waves = this.rookie()) {
    const f = { job, waves, x: (Math.random() - 0.5) * 60, y: 44, t: Math.random(), ph: 0, load: 0, n2: 0, salve: D.SALVE }; f.hp = this.maxOf(f) * (1 - wound); this.folk.push(f); return f;
  }
  staff() { // hire up to the number of villagers trained, minus those who fell
    const J = this.jobs, keys = Object.keys(D.JOBS), sum = () => keys.reduce((a, k) => a + J[k], 0), g = this.S.grit;
    if (this.grit && g > this.grit) for (const f of this.folk) f.hp += this.maxOf(f) * (1 - this.grit / g); // better gear, same wounds
    this.grit = g;
    const total = Math.max(0, this.S.folk - this.lost);
    if (this.saved) { for (const f of this.saved) this.join1(f.job, f.wound, f.waves || 0); this.saved = null; for (const k of keys) J[k] = this.folk.filter(f => f.job === k).length; }
    if (!this.folk.length) { while (sum() > total) J[keys.reduce((a, k) => J[k] > J[a] ? k : a)]--; for (const k of keys) for (let i = 0; i < J[k]; i++) this.join1(k); }
    while (this.folk.length < total) { const k = keys.filter(k => J[k]).reduce((a, k) => J[k] < J[a] ? k : a, 'gatherer'); J[k]++; this.join1(k); }
    for (const k of keys) this.folk.filter(f => f.job === k).forEach((f, i) => { f.n = i; });
  }
  hasJob(k) { const l = D.JOBS[k].lock; return !l || this.cfg.unlocks.has(l); }
  assign(job) { // move one person into this job from the busiest other one, healthiest first
    const from = Object.keys(D.JOBS).filter(k => k !== job).reduce((a, k) => this.jobs[k] > this.jobs[a] ? k : a);
    if (!this.jobs[from] || !this.hasJob(job)) return false;
    const w = f => f.hp / this.maxOf(f), f = this.folk.filter(f => f.job === from).reduce((a, b) => w(b) > w(a) ? b : a), h = w(f);
    if (f.at) this.leave(f); if (f.drop) { f.drop.by = null; f.drop = null; }
    this.jobs[from]--; this.jobs[job]++; f.job = job; f.hp = this.maxOf(f) * h; f.tgt = f.goal = null; f.post = undefined; f.look = 0; f.working = f.aim = f.mending = false; this.staff(); return true;
  }
  recruitCost() { return D.recruitCost(this.wave, this.recruits); }
  recruit() { // replace someone who fell
    if (!this.lost || this.mana < this.recruitCost()) return false;
    this.mana -= this.recruitCost(); this.recruits++; this.bringBack(); return true;
  }
  bringBack() {
    this.lost--;
    const k = Object.keys(this.fell).reduce((a, k) => this.fell[k] > this.fell[a] ? k : a); // take the place of the fallen
    if (this.fell[k]) this.fell[k]--;
    this.jobs[k]++; Object.assign(this.join1(k), { x: 0 }); this.staff();
  }
  wound(f, dmg, arrow) {
    if (f.in || f.hp <= 0) return;
    if (arrow && this.grid.some(b => b && b.B.kind === 'wall' && b.prog >= 1 && dist(b, f) < 27)) dmg *= D.COVER;
    dmg *= D.peopleHit(this.wave, this.tier) / (D.waveDmg(this.wave) * D.tierDmg(this.tier)) * this.guarded(f) * (f.job === 'guard' && this.postNear('barracks', f) ? D.GUARD_COVER : 1); f.hp -= dmg; f.flash = 0.12; this.emit({ k: 'ouch', x: f.x, y: f.y });
    if (f.hp <= 0) this.die(f);
  }
  die(f) {
    if (f.drop) f.drop.by = null;
    if (f.load) this.drops.push({ x: f.x, y: f.y, v: f.load });
    this.folk.splice(this.folk.indexOf(f), 1); this.lost++; this.jobs[f.job]--; this.fell[f.job]++;
    this.emit({ k: 'slain', x: f.x, y: f.y, job: f.job, flip: f.flip, dir: f.dir }); this.mourn(f); this.staff();
  }
  staysIn(f) {
    if (this.calm) return false;
    f.rest = f.hp < this.maxOf(f) * (f.rest && (this.jobs.healer || f.job === 'guard' && this.grid.some(b => b?.type === 'barracks' && b.prog >= 1)) ? D.REST_TO : D.BADLY_HURT); // with a healer about, the badly hurt wait to be mended
    return this.inside[f.job] || f.rest;
  }
  // --- people inside buildings: f.at is where someone is, f.goal where they are heading
  roomIn(b, f) { return (b.B.kind === 'post' ? D.postRoom(b) : b.evo ? 2 : 1) - this.folk.filter(o => o !== f && (o.at === b || o.goal === b)).length; }
  stands(b) { return this.grid[b.c] === b && b.prog >= 1; }
  door(b) { const q = Math.hypot(b.x, b.y) || 1; return { x: b.x - b.x / q * 17, y: b.y - b.y / q * 17 }; }
  man(b) { // count the apprentices stationed here
    b.boost = this.folk.reduce((a, f) => a + (f.at === b && f.job === 'apprentice' && b.B.kind === 'tower' ? D.CREW * this.skill(f) : 0), 0); if (b.type === 'shrine') this.recalc();
  }
  enter(f, dt) { // walk to the goal and get in; true once inside
    const b = f.goal; if (f.at === b) return true;
    const p = this.door(b); if (!this.walk(f, p.x, p.y, dt)) return false;
    if (f.load) this.deposit(f);
    f.at = b; f.in = true; f.moving = false; this.man(b); return true;
  }
  leave(f) { const b = f.at; f.at = null; f.in = false; this.man(b); }
  eject(b, crushed) {
    for (const f of [...this.folk]) { if (f.goal === b) f.goal = null; if (f.at === b) { f.at = null; f.in = false; if (crushed) { f.hp -= this.maxOf(f) * D.FALL; f.flash = 0.3; if (f.hp <= 0) this.die(f); } } }
    b.boost = 0;
  }
  might(b) { return D.postPower(b.lvl) * (b.B.strong || 1) * D.shopPower(this.cfg.towers[b.type] || 0); }
  postNear(type, p) { let best = null; for (const b of this.grid) if (b?.type === type && b.prog >= 1 && dist(b, p) < b.B.range && (!best || b.lvl > best.lvl)) best = b; return best; }
  harbors(b, f) { return b.type === 'bunker' || f.rest && (b.type === 'tent' && this.jobs.healer > 0 || b.type === 'barracks' && f.job === 'guard'); }
  bunkerFor(f, within) { // the hurt would rather go where they are looked after; patients leave a healer's place free
    let best = null; for (const b of this.grid) if (b?.B.kind === 'post' && b.prog >= 1 && this.harbors(b, f)) { const d = dist(f, b) - (b.type === 'bunker' ? 0 : 80); if (d < within && this.roomIn(b, f) > (b.type === 'tent' && f.job !== 'healer' ? 1 : 0)) { within = d; best = b; } }
    return best;
  }
  shelter(f, dt, far = dist(f, { x: 0, y: 44 })) { // into the nearest bunker, or the wizard's tower
    if (!f.goal || !this.harbors(f.goal, f) || !this.stands(f.goal)) f.goal = f.at && this.harbors(f.at, f) ? f.at : this.bunkerFor(f, far);
    if (!f.goal) return this.home(f, dt);
    if (!this.enter(f, dt)) return;
    if (f.at.type === 'barracks') { const m = this.maxOf(f); f.hp = Math.min(m, f.hp + m * D.BARRACKS_MEND * this.might(f.at) * dt); }
    else if (f.job === 'healer' && f.at.type === 'tent') this.nurse(f, dt); else if (D.JOBS[f.job].shoots && f.at.type === 'bunker') this.shoot(f, dt);
  }
  afraid(f, dt) {
    if (this.calm || f.job === 'guard' || (f.at && f.at.type !== 'bunker')) return false;
    if ((f.wary = (f.wary || 0) - dt) <= 0) {
      f.wary = 0.25; const b = f.at || this.bunkerFor(f, 150);
      if (b && this.enemies.some(e => dist(e, f) < D.FEAR + (f.at ? 20 : 0) && this.clear(e, f, f.at?.c))) f.fear = 1.5;
    }
    return f.fear > 0 && (f.fear -= dt) > 0;
  }
  blow() { return this.band && Math.random() < this.S.crit * this.band ? this.S.critMult : 1; } // the Warband's people overcharge too
  shoot(f, dt) { // archers, alchemists and apprentices
    const J = D.JOBS[f.job], up = f.at?.B.far ? f.at : null;
    f.t -= dt * this.haste(f); if (f.t > 0) return;
    const range = J.range * (up ? up.B.far : 1), e = this.nearest(f, range)[0]; f.aim = !!e; if (!e) return;
    f.t = J.cd; turn(f, e.x - f.x, e.y - f.y);
    const from = up ? { x: up.x, y: up.y - 34 } : { x: f.x, y: f.y - 8 }, dmg = this.S.damage * this.blow() * this.S.drill * J.mult * this.skill(f) * (up ? this.might(up) : 1);
    if (J.blast) { const c = this.crowd(f, range) || e; this.shots.push({ k: 'shell', by: f.job, size: 13, small: true, ...from, tx: c.x, ty: c.y, t: 0, dur: 0.55, r: J.blast * (up?.B.wide || 1), dmg, burn: dmg * (up?.B.fire || 0), burnT: up?.B.fireT }); }
    else this.shots.push({ k: 'bow', by: f.job === 'bowman' ? 'bow' : f.job, ...from, e, spd: 260, dmg });
  }
  walk(f, x, y, dt) {
    if (f.at) this.leave(f); f.in = false;
    const dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy), m = (this.calm ? 105 : 70) * this.S.hands * dt;
    f.moving = d > 2; if (f.moving) turn(f, dx, dy); if (d <= m) { f.x = x; f.y = y; return true; }
    f.x += dx / d * m; f.y += dy / d * m; f.ph += m; return d < 4;
  }
  // Archers spread over the active sides, each behind the outermost building there.
  posts() {
    const out = [], F = D.fronts(this.wave).map(f => {
      const best = {};
      for (const b of this.grid) if (b && b.B.kind !== 'trap' && b.prog >= 1) {
        const q = Math.hypot(b.x, b.y), p = b.x * f.x + b.y * f.y, side = Math.round((b.x * f.y + b.y * f.x) / CS);
        if (p > q * 0.7 && !(best[side]?.q >= q)) best[side] = { q, x: b.x - b.x / q * 15, y: b.y - b.y / q * 15 };
      }
      const list = Object.entries(best).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0])).map(e => e[1]);
      return list.length ? list : [-1, 0, 1].map(i => ({ x: f.x * 52 + f.y * i * 18, y: f.y * 52 + f.x * i * 18 }));
    });
    for (let i = 0; i < 16; i++) { const f = F[i % F.length]; out.push(f[Math.floor(i / F.length) % f.length]); }
    return out;
  }
  deposit(f) { const v = f.load * (f.job === 'gatherer' ? 1 + D.HAUL : 1); this.mana += v; this.tally.supplies += v; this.emit({ k: 'deposit', x: f.x, y: f.y, v }); f.load = 0; f.n2 = 0; }
  home(f, dt) {
    f.goal = null;
    if (this.walk(f, f.load ? 0 : -40 + (f.n * 17 + (f.job === 'builder' ? 0 : 9)) % 80, f.load ? 40 : 46, dt)) { f.in = !this.calm; if (f.load) this.deposit(f); } // in battle, the tower door shuts behind them
  }
  collect(f, dt) { // returns false when there is nothing left to fetch
    if (f.drop && !this.drops.includes(f.drop)) f.drop = null;
    const risky = d => !this.calm && (dist(d, WIZ) > (this.S.land + 1) * CS || this.enemies.some(e => dist(e, d) < D.WARY));
    if (f.drop && risky(f.drop)) { f.drop.by = null; f.drop = null; }
    if (!f.drop && f.n2 < D.JOBS[f.job].carry) {
      let bd = Infinity; for (const d of this.drops) if (!d.by) { const q = dist(d, f); if (q < bd && !risky(d)) { bd = q; f.drop = d; } }
      if (f.drop) f.drop.by = f;
    }
    if (f.drop) { if (this.walk(f, f.drop.x, f.drop.y, dt)) { f.load += f.drop.v; f.n2++; this.drops.splice(this.drops.indexOf(f.drop), 1); f.drop = null; if (f.job === 'gatherer') { f.stoop = D.STOOP; f.moving = false; } } return true; }
    if (f.load) { this.home(f, dt); return true; }
    return false;
  }
  people(dt) {
    const busy = new Set(); let posts;
    for (const f of [...this.folk]) {
      f.working = f.mending = false; if (f.flash > 0) f.flash -= dt;
      if (f.goal && !this.stands(f.goal)) f.goal = null;
      const stay = this.staysIn(f);
      if (stay || this.afraid(f, dt)) { if (f.drop) { f.drop.by = null; f.drop = null; } f.tgt = null; this.shelter(f, dt, stay ? undefined : 200); continue; }
      if (f.stoop > 0) { f.stoop -= dt; continue; }
      if (f.job === 'builder') {
        if (f.tgt && (this.grid[f.tgt.c] !== f.tgt || (f.tgt.prog >= 1 && f.tgt.hp >= f.tgt.max))) f.tgt = null;
        if (!f.tgt && !f.load) {
          let bs = Infinity;
          for (const b of this.grid) if (b && (b.prog < 1 || b.hp < b.max * 0.97)) { const s = dist(f, b) + (busy.has(b) ? 120 : 0) + (b.prog < 1 ? -60 : b.hp / b.max * 80); if (s < bs) { bs = s; f.tgt = b; } }
          if (f.tgt && f.drop) { f.drop.by = null; f.drop = null; }
        }
        const b = f.tgt, shed = b && !this.calm && this.yardFor(f, b);
        if (shed) { busy.add(b); f.goal = shed; if (this.enter(f, dt)) { f.working = true; this.work(b, dt * this.skill(f) * this.might(shed)); if ((f.puff = (f.puff || 0) - dt) <= 0) { f.puff = 0.6; this.emit({ k: 'mend', x: b.x, y: b.y }); } } }
        else if (!b && !this.calm && f.at?.type === 'yard') f.moving = false; // wait there for the next job
        else if (b) { busy.add(b); const q = Math.hypot(b.x, b.y) || 1, o = f.n % 2 ? 7 : -7; f.working = this.walk(f, b.x - b.x / q * 19 + b.y / q * o, b.y - b.y / q * 19 + b.x / q * o, dt); if (f.working) { turn(f, b.x - f.x, b.y - f.y); this.work(b, dt * this.skill(f)); } }
        else if (!this.calm && !f.load || !this.collect(f, dt)) this.home(f, dt);
      } else if (f.job === 'gatherer') { if (!this.collect(f, dt)) this.home(f, dt); }
      else if (f.job === 'healer') { if (!this.inTent(f, dt) && !this.heal(f, dt)) { if (!this.calm && !f.load || !this.collect(f, dt)) this.home(f, dt); } }
      else if (this.calm) { if (!this.collect(f, dt)) this.home(f, dt); }
      else if (f.load) this.home(f, dt);
      else this.fight(f, dt, posts ||= this.posts());
    }
    for (const b of this.grid) if (b && b.prog < 1) this.work(b, dt * 0.25); // sites creep along even with no builders
  }
  fight(f, dt, posts) {
    const J = D.JOBS[f.job];
    if ((f.look = (f.look || 0) - dt) <= 0 || !f.goal && !f.post && f.post !== 0) { // where to stand: a tower to man, a platform to climb, or behind the wall where the enemy is closest
      f.look = 0.8; const now = f.goal; let bs = Infinity; f.goal = null;
      if (f.job === 'apprentice') for (const b of this.towers) if (this.roomIn(b, f) > 0) { const q = -(b.first ? 1000 : 0) - (b.evo ? 50 : 0) - b.lvl - (now === b ? 6 : 0); if (q < bs) { bs = q; f.goal = b; } }
      if (!f.goal) {
        const used = new Set(this.folk.filter(o => o !== f && !o.goal && o.post !== undefined).map(o => o.post)), near = (p, r) => { const e = this.nearest(p, r)[0]; return e ? dist(e, p) : 0; };
        for (let i = 0; i < posts.length; i++) { const q = (near(posts[i], 260) || 300 + i) + (used.has(i) ? 45 : 0) + dist(f, posts[i]) * 0.3; if (q < bs) { bs = q; f.post = i; } }
        if (J.shoots) for (const b of this.grid) if (b?.B.far && (!b.B.crew || b.B.crew === f.job) && b.prog >= 1 && this.roomIn(b, f) > 0) { const q = (near(b, 260) || 300) - (b.B.crew ? 130 : 70) - (now === b ? 40 : 0) + dist(f, b) * 0.3; if (q < bs) { bs = q; f.goal = b; } }
      }
    }
    if (f.goal) { if (this.enter(f, dt) && f.at.B.far) this.shoot(f, dt); return; }
    const p = posts[f.post];
    if (f.job === 'guard') {
      f.t -= dt * this.haste(f); const e = this.nearest(f, 80, 4).find(e => !e.E.flies && dist(e, f) - e.E.r <= J.range || dist(e, WIZ) < (this.S.land + 0.7) * CS && this.clear(e, f)); f.aim = false;
      if (!e) { this.walk(f, p.x, p.y, dt); return; }
      if (dist(e, f) - e.E.r > J.range) { this.walk(f, e.x, e.y, dt); return; }
      f.moving = false; f.aim = true; turn(f, e.x - f.x, e.y - f.y);
      if (f.t <= 0) { f.t = J.cd; this.emit({ k: 'jab', x: f.x, y: f.y - 5, to: { x: e.x, y: e.y } }); const hall = this.postNear('barracks', f); this.hit(e, this.S.damage * this.blow() * this.S.drill * J.mult * this.skill(f) * (hall ? this.might(hall) : 1), 'guard'); }
      return;
    }
    if (this.walk(f, p.x + (f.n % 3 - 1) * 3, p.y, dt)) this.shoot(f, dt); else f.t -= dt;
  }
  yardFor(f, b) { let best = null; for (const y of this.grid) if (y?.type === 'yard' && y !== b && y.prog >= 1 && dist(y, b) < y.B.range && (f.at === y || this.roomIn(y, f) > 0) && (!best || dist(y, f) < dist(best, f))) best = y; return best; }
  inTent(f, dt) { // in battle healers work from the tent; false when there is none, or when someone out of its reach needs them
    if (this.calm) return false;
    if (!(f.goal?.type === 'tent' && this.stands(f.goal))) { f.goal = null; for (const b of this.grid) if (b?.type === 'tent' && b.prog >= 1 && this.roomIn(b, f) > 0 && (!f.goal || dist(b, f) < dist(f.goal, f))) f.goal = b; }
    if (!f.goal) return false;
    const go = f.goal; if (!this.enter(f, dt)) return true;
    if (!this.nurse(f, dt) && (f.eye = (f.eye || 0) - dt) <= 0) { f.eye = 1; if (f.salve > 0 && this.folk.some(o => o !== f && o.hp < this.maxOf(o) * 0.6 && dist(o, go) >= go.B.range) && this.heal(f, dt)) return true; }
    return true;
  }
  nurse(f, dt) { // mend the worst off within the tent's range
    let o = null, bw = 0.99; for (const p of this.folk) { const w = p.hp / this.maxOf(p); if (w < bw && dist(p, f.at) < f.at.B.range && !this.folk.some(h => h !== f && h.at?.type === 'tent' && h.pat === p)) { bw = w; o = p; } }
    f.pat = o; f.mending = false; if (!o) return false;
    const m = this.maxOf(o), v = Math.min(m - o.hp, m * D.HEAL * this.skill(f) * this.might(f.at) * dt); o.hp += v; this.tally.healed = (this.tally.healed || 0) + v; f.working = f.mending = true;
    if ((f.puff = (f.puff || 0) - dt) <= 0) { f.puff = 0.5; this.emit({ k: 'mend', x: o.at ? o.at.x : o.x, y: o.at ? o.at.y : o.y }); }
    return true;
  }
  heal(f, dt) { // go to whoever is worst off; false when there is no one to help or no salve left
    const w = o => o.hp / this.maxOf(o);
    if (f.salve <= 0 || f.load) return false;
    if (!f.pat || !this.folk.includes(f.pat) || w(f.pat) >= 1 || (f.eye = (f.eye || 0) - dt) <= 0) {
      f.eye = 1; f.pat = null; let bw = 0.93; const safe = o => this.calm || o.in || !this.enemies.some(e => dist(e, o) < D.WARY);
      for (const o of this.folk) if (o !== f && w(o) < bw && safe(o) && !this.folk.some(h => h !== f && h.pat === o)) { bw = w(o); f.pat = o; } }
    const o = f.pat; if (!o) return false;
    if (f.drop) { f.drop.by = null; f.drop = null; }
    if (dist(f, o) > 16) { const to = o.at ? this.door(o.at) : o; if (!this.walk(f, to.x, to.y, dt)) return true; }
    const m = this.maxOf(o), v = Math.min(m - o.hp, m * D.HEAL * this.skill(f) * dt * (this.calm ? 3 : 1), m * f.salve);
    o.hp += v; f.salve -= v / m; this.tally.healed = (this.tally.healed || 0) + v; f.moving = false; f.working = f.mending = true; turn(f, o.x - f.x, o.y - f.y);
    if ((f.puff = (f.puff || 0) - dt) <= 0) { f.puff = 0.5; this.emit({ k: 'mend', x: o.x, y: o.y }); }
    return true;
  }
  promote() { // everyone still standing has one more wave behind them
    for (const f of this.folk) {
      const r = D.rankOf(f), h = f.hp / this.maxOf(f); f.waves = (f.waves || 0) + 1; f.salve = D.SALVE * this.skill(f);
      if (D.rankOf(f) > r) { f.hp = this.maxOf(f) * h; this.emit({ k: 'rank', x: f.at ? f.at.x : f.x, y: f.at ? f.at.y : f.y, name: D.RANKS[r + 1][0] }); }
    }
  }
  work(b, dt) {
    dt *= this.S.hands * (this.calm ? D.CALM_WORK : 1);
    if (b.prog < 1) {
      const p = Math.min(dt / b.B.work, 1 - b.prog); b.prog += p; b.hp = Math.min(b.max, b.hp + b.max * 0.7 * p);
      if (b.prog >= 0.9999) { b.prog = 1; this.recalc(); }
    } else b.hp = Math.min(b.max, b.hp + b.max * D.REPAIR * dt);
  }
  autoBuild(dt) {
    if (!this.auto || (this.autoT -= dt) > 0) return;
    this.autoT = 0.4;
    let next = null; // the next piece in order that is allowed
    for (const p of this.plan) { if (D.sameKind(this.grid[p.c]?.type, p.type)) continue; const w = this.why(p.c, p.type); if (!w || w === 'Not enough supplies') { next = p; break; } }
    if (this.autoWall) { // the weakest wall first, once the plan stands, or while saving for something much dearer
      const b = this.lowest('palisade').filter(b => b.hp >= b.max * 0.9)[0], c = b && this.upCost(b);
      if (b && (!next || c * 4 <= this.buildCost(next.type))) { if (this.mana >= c) this.upgrade(b.c); return; }
    }
    if (next && !this.why(next.c, next.type)) this.build(next.c, next.type, true);
  }

  // --- enemies --------------------------------------------------------------
  horn() { // the wave begins
    if (!this.calm) return;
    this.calm = false; this.started = true; this.waveT = 0; this.wrath = 0; this.tally.last = {}; this.tally.shut = this.shut(); this.tally.fire = this.jobs.bomber > 0 || this.grid.some(b => b && (b.type === 'ballista' || b.type === 'bombard')); this.queueWave(); this.emit({ k: 'horn' });
    for (const f of this.folk) if (f.drop) { f.drop.by = null; f.drop = null; }
  }
  shut() { // is there no way in to the tower except through a wall or a building?
    const seen = new Uint8Array(D.CELLS), todo = []; for (let c = 1; c < D.CELLS; c++) if (D.ring(c) === D.ring(D.CELLS - 1) && !this.solid(c)) { seen[c] = 1; todo.push(c); }
    while (todo.length) for (const v of D.NEAR[todo.pop()]) { if (!v) return false; if (!seen[v] && !this.solid(v)) { seen[v] = 1; todo.push(v); } }
    return true;
  }
  settled() { return !this.drops.length && !this.folk.some(f => f.mending) && !this.folk.some(f => f.load) && !this.grid.some(b => b && (b.prog < 1 || b.hp < b.max * 0.97)); }
  endWave() {
    const S = this.S;
    if (this.cfg.fest) this.earn.flames++; this.wave++; this.calm = true; this.calmT = 0; this.newWave = true; this.rebornT = 0; this.wrath = 0; this.rifts = []; this.fires = [];
    this.mana += S.manaWave * (1 + this.card('tome'));
    this.promote();
    for (let i = 0; i < D.FREE_RETURN && this.lost; i++) { this.bringBack(); this.tally.back = (this.tally.back || 0) + 1; this.emit({ k: 'back' }); } // so losing everyone is never the end
    this.emit({ k: 'wave', w: this.wave });
  }
  queueWave() {
    const w = this.wave, n = Math.ceil(D.waveCount(w) * D.soft(w, this.tier) * D.crowd(w, this.tier) * (this.twist.count || 1)), bursts = D.BURSTS;
    this.pending = [];
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let type = 'goblin';
      if (w >= 3 && r < 0.16) type = 'wolf';
      else if (w >= 5 && r < 0.45) type = 'orc';
      else if (w >= 9 && r < 0.6) type = 'archer';
      else if (w >= 12 && r > 0.93) type = 'troll';
      if (type !== 'troll') { let s = Math.random(); for (const k of D.NEWCOMERS) { const N = D.ENEMIES[k]; if (this.tier < N.t || w < N.w) continue; if ((s -= D.shareOf(N, this.tier)) < 0) { type = k; break; } } }
      this.pending.push({ type, at: ((i % bursts) * D.BURST_GAP + Math.random() * 3) / (D.crowd(w, this.tier) > 1 ? 6 : D.brisk(w, this.tier) ** 2) });
    }
    if (w % 5 === 0 && w >= 5 && w % 10) this.pending.push({ type: 'troll', at: 2 });
    if (w >= 14 && w % 3 === 2) for (let i = 0; i < 1 + Math.floor(w / 40); i++) this.pending.push({ type: 'ram', at: 5 + i * 2 });
    if (w % 10 === 0 || w % this.twist.kings === 0) this.pending.push({ type: D.bossOf(this.tier), at: 3 });
    for (const k of D.NEWCOMERS) if (this.tier === D.ENEMIES[k].t && w === D.ENEMIES[k].w && !this.pending.some(p => p.type === k)) this.pending.push({ type: k, at: 2 }); // the first one always turns up
    if (this.cfg.fest && w % 5 === 3) this.pending.push({ type: 'goblin', at: 4, lamp: true }); // a lamp thief, during the festival
    this.pending.sort((a, b) => a.at - b.at);
  }

  spawn(type, by) { // by: the boss who called it, or nobody
    const E = D.ENEMIES[type], soft = D.soft(this.wave, this.tier) * (E.boss ? D.bossEase(this.tier, this.wave) : 1), hp = E.hp * D.waveHp(this.wave) * D.tierHp(this.tier) * soft * (E.boss ? 1 : this.twist.hp || 1);
    const F = D.fronts(this.wave), f = F[E.boss ? 0 : Math.floor(Math.random() * F.length)], d = D.spawnDist(this.S.land), a = (Math.random() - 0.5) * 2 * Math.min(110 / d, 0.5), c = Math.cos(a) * d, l = Math.sin(a) * d;
    this.enemies.push({ type, E, x: f.x * c + f.y * l, y: f.y * c + f.x * l, ox: (Math.random() - 0.5) * 18, oy: (Math.random() - 0.5) * 14, hp, max: hp,
      dmg: E.dmg * D.waveDmg(this.wave) * D.tierDmg(this.tier) * soft * (E.boss ? 1 : this.twist.dmg || 1), t: 0.4, wave: this.wave, slow: 0, weak: 0, flash: 0, ph: Math.random() * 40, dir: 0 });
    const e = this.enemies.at(-1), tr = D.traitFor(this.tier, this.wave, type); if (tr) { e.trait = tr; if (tr === 'shield') e.guard = e.shield = hp * D.TRAITS.shield.guard; }
    if (E.every) e.cool = E.every * 0.6; if (by) { const a = Math.random() * 6.3; e.x = by.x + Math.cos(a) * 26; e.y = by.y + Math.sin(a) * 22; const c = D.cellAt(e.x, e.y); if (c >= 0 && this.solid(c) && !E.ghost) { e.x = by.x; e.y = by.y; } e.called = true; }
    return e;
  }
  // What some enemies do besides walking and hitting.
  tricks(e, dt) {
    const E = e.E; if (e.trait === 'caller') return this.raise(e, dt); if (!E.mend && !E.every || (e.cool = (e.cool ?? 1) - dt) > 0) return;
    if (E.mend) {
      e.cool = 0.5; const hurt = this.enemies.filter(o => !o.dead && o !== e && o.hp < o.max * 0.95 && dist(o, e) < 72); if (!hurt.length) return;
      e.cool = 3; e.lunge = D.FOLLOW; for (const o of hurt.sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, 5)) { o.hp = Math.min(o.max, o.hp + o.max * E.mend * (o.E.boss ? 0.15 : 1)); this.emit({ k: 'hex', x: o.x, y: o.y - o.E.r, from: { x: e.x, y: e.y - 22 } }); }
      return;
    }
    e.cool = 0.5; const near = this.grid.filter(b => b && b.B.kind !== 'trap' && dist(b, e) < (E.stomp || 0));
    if (E.calls && dist(e, WIZ) < D.spawnDist(this.S.land) - 20) {
      const n = Math.min(E.calls[1], D.CALLED_MAX - this.enemies.filter(o => o.called && !o.dead).length); if (n > 0) { e.cool = E.every; for (let i = 0; i < n; i++) { const o = this.spawn(E.calls[0], e); this.emit({ k: 'summon', x: o.x, y: o.y, col: E.calls[0] === 'imp' ? '#ff8a3a' : '#7dffb0' }); } }
    }
    if (near.length) { e.cool = E.every; e.lunge = D.FOLLOW; this.emit({ k: 'stomp', x: e.x, y: e.y + E.r * 0.7, r: E.stomp, hot: !!E.calls }); for (const b of near) this.damageBuilding(b, e.dmg * D.STOMP_HIT); }
  }
  raise(e, dt) { // a bone caller stands up some of those who fell near it
    const T = D.TRAITS.caller; if ((e.cool = (e.cool ?? 2) - dt) > 0) return; e.cool = 0.5;
    const n = Math.min(T.raise, D.CALLED_MAX - this.enemies.filter(o => o.raised && !o.dead).length), near = (this.bones || []).filter(b => this.time - b.at < 10 && dist(b, e) < T.range).slice(0, Math.max(0, n)); if (!near.length) return;
    e.cool = T.every; e.lunge = D.FOLLOW;
    for (const b of near) { this.bones.splice(this.bones.indexOf(b), 1); const o = this.spawn(b.type, e); o.x = b.x; o.y = b.y; o.hp *= 0.6; o.raised = true; this.emit({ k: 'summon', x: o.x, y: o.y, col: '#b6ff8a' }); }
  }
  explode(e) { // an imp reaches its goal: everything close by suffers
    this.emit({ k: 'boom', x: e.x, y: e.y, r: D.BLAST }); const d = e.dmg * e.E.bomb; e.spent = true;
    for (const b of this.grid) if (b && b.B.kind !== 'trap' && dist(b, e) < D.BLAST) this.damageBuilding(b, d);
    for (const f of this.folk) if (!f.in && dist(f, e) < D.BLAST) this.wound(f, e.dmg);
    if (dist(e, WIZ) < KEEP_R + 14) this.hurt(e, d * 0.6);
    if (!e.dead) this.kill(e);
  }

  // Shortest way to the tower from every cell; solid cells can be crossed at a price (by breaking them).
  route() { this.dirty = false; this.flow = { normal: this.dijkstra(false), smash: this.dijkstra(true) }; }
  dijkstra(smash) {
    const cost = new Float64Array(N).fill(Infinity), next = new Int16Array(N).fill(-1), done = new Uint8Array(N), heap = [];
    const push = (k, c) => { let i = heap.length; heap.push([k, c]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop(); if (!heap.length) return top;
      heap[0] = last; let i = 0;
      for (;;) { let m = i, l = 2 * i + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (++l < heap.length && heap[l][0] < heap[m][0]) m = l; if (m === i) return top; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
    };
    for (let c = 0; c < N; c++) if (D.ring(c) < 2) { cost[c] = 0; push(0, c); }
    while (heap.length) {
      const u = pop()[1]; if (done[u]) continue; done[u] = 1;
      const base = cost[u] + (this.solid(u) ? (smash ? 0.8 : this.grid[u].B.path) : 0), p = D.cellPos(u);
      for (const v of D.NEAR[u]) if (!done[v]) {
        const k = base + (u ? dist(p, D.cellPos(v)) / CS : 1);
        if (k < cost[v]) { cost[v] = k; next[v] = u; push(k, v); }
      }
    }
    return next;
  }

  note(k, id, v) { const t = this.tally[k]; t[id] = (t[id] || 0) + v; }
  // How much of one kind of damage gets through (D.TRAITS), and what it does to the trait.
  takes(e, kind) {
    const T = D.TRAITS[e.trait];
    if (e.E.flies && (kind === 'steel' || kind === 'arcane')) return 0;
    let m = e.E.spirit && (kind === 'pierce' || kind === 'steel') ? 0.2 : (e.E.flies || e.E.wings) && kind === 'storm' ? 2 : 1; if (kind === 'fire') e.burnt = this.time; if (!T) return m;
    if (e.guard > 0 && T.breaks?.includes(kind)) { e.guard -= e.shield * T.chip; if (e.guard <= 0) { e.guard = 0; if (!e.E.boss) e.stun = Math.max(e.stun || 0, T.stagger); this.emit({ k: 'shatter', x: e.x, y: e.y }); } }
    if (e.trait === 'ember' && kind === 'frost') { e.trait = null; this.emit({ k: 'douse', x: e.x, y: e.y }); }
    if (T.take && (e.trait !== 'shield' || e.guard > 0)) m *= T.take[kind] ?? 1;
    return m;
  }
  hit(e, dmg, by, crit) { // by: what dealt it, for the recap
    if (e.dead) return;
    let m; const kind = D.kindOf(by); m = by === 'colossus' && e.E.flies ? 0 : this.takes(e, kind) * D.wardOf(this.tier, this.wave, D.sideOf(by)); if (!m) return;
    dmg *= m * (1 + e.weak) * (1 + (e.frail || 0)) * (e.under ? 0.5 : 1);
    if (e.trait === 'crystal') { // it hardens against a source that has already dealt half its health
      const T = D.TRAITS.crystal, side = D.sideOf(by), took = (e.took ||= {}), room = Math.max(0, e.max * T.half - (took[side] || 0)), full = dmg;
      if (dmg > room) dmg = room + (dmg - room) * T.after; took[side] = (took[side] || 0) + dmg; m *= dmg / full;
    }
    if (e.guard > 0) { // the shield goes first; what is left over goes through at its usual strength
      const s = Math.min(dmg, e.guard); e.guard -= s; this.note('dealt', by, s); e.flash = 0.1; if (e.guard > 0) { this.emit({ k: 'dmg', x: e.x, y: e.y - e.E.r, v: s, m }); return; }
      this.emit({ k: 'shatter', x: e.x, y: e.y }); dmg = (dmg - s) / m;
    }
    this.note('dealt', by, Math.min(dmg, e.hp));
    e.hp -= dmg; e.flash = 0.1;
    this.emit({ k: 'dmg', x: e.x, y: e.y - e.E.r, v: dmg, crit, m });
    if (e.hp <= 0) this.kill(e, kind);
  }
  kill(e, kind) {
    if (e.trait === 'husk' && !e.risen && kind && !(this.time - e.burnt < D.TRAITS.husk.burnt) && !(e.frozen > 0)) { e.risen = true; e.hp = e.max * D.TRAITS.husk.back; e.stun = 1; e.under = false; this.emit({ k: 'summon', x: e.x, y: e.y, col: '#b6ff8a' }); return; }
    if (this.tier >= 6 && D.RULES[this.tier - 1].traits?.includes('caller') && !e.raised && !e.E.boss && !e.E.mend && !e.E.bomb && !e.E.ghost) { (this.bones ||= []).push({ x: e.x, y: e.y, type: e.type, at: this.time }); if (this.bones.length > 24) this.bones.shift(); }
    e.dead = true; this.kills++; this.note('slain', e.type, 1);
    if (e.frozen > 0 && e.shatter) { this.emit({ k: 'shatter', x: e.x, y: e.y }); this.splash(e.x, e.y, 40, e.shatter, 'winterheart'); }
    const v = (e.raised ? 0 : 1) * e.E.mana * D.waveMana(e.wave) * this.S.manaMult * (this.goldenT > 0 ? 1 + this.of('shrine').reduce((a, b) => a + b.B.bounty, 0) : 1), near = this.drops.find(d => !d.by && Math.abs(d.x - e.x) < 22 && Math.abs(d.y - e.y) < 22);
    if (near) near.v += v; else if (v) this.drops.push({ x: e.x, y: e.y + 6, v });
    if (e.lamp) { this.earn.flames += D.FEST.thief; this.emit({ k: 'loot', x: e.x, y: e.y, img: 'ember' }); }
    const gold = this.gold((e.raised ? 0 : 1) * e.E.gold * (1 + e.wave * 0.02));
    if (e.E.boss) {
      this.earn.gems += 1 + Math.floor(this.tier / 2);
      if (Math.random() < 0.15 + 0.1 * this.tier) { this.earn.runes += 1; this.emit({ k: 'loot', x: e.x, y: e.y, img: 'rune' }); }
      this.emit({ k: 'loot', x: e.x, y: e.y - 14, img: 'gem' });
    }
    this.emit({ k: 'die', x: e.x, y: e.y, type: e.type, gold, flip: e.flip, dir: e.dir });
    if (e.E.bomb && !e.spent) { this.emit({ k: 'boom', x: e.x, y: e.y, r: D.BLAST }); this.splash(e.x, e.y, D.BLAST, e.max, 'imp'); }
  }
  shove(e, from, far) { // thrown back, but never through a wall
    const d = dist(e, from) || 1, k = (e.E.boss ? 0.25 : 1) * far, x = e.x + (e.x - from.x) / d * k, y = e.y + (e.y - from.y) / d * k, c = D.cellAt(x, y);
    if (c < 0 || !this.solid(c)) { e.x = x; e.y = y; }
  }
  gold(v) {
    v *= this.S.goldMult * (this.goldenT > 0 ? this.weapon('golden', 'power') : 1);
    this.earn.gold += v; return v;
  }
  thorn(e) { if (this.S.thorns > 0 && !e.dead) this.hit(e, e.max * this.S.thorns * (e.E.boss ? 0.25 : 1), 'thorns'); }

  hurt(e, dmg) {
    if (this.rebornT > 0) { if (!e.dead && !e.E.shoot) this.thorn(e); return; }
    dmg *= D.castleHit(this.tier) * (1 - this.S.armor); this.note('tower', e.type, Math.min(dmg, this.hp)); this.note('last', e.type, Math.min(dmg, this.hp)); this.hp -= dmg;
    this.emit({ k: 'hurt' });
    if (!e.dead && !e.E.shoot) this.thorn(e);
    if (this.hp > 0 || this.over) return;
    const p = this.card('phoenix');
    if (p && !this.usedPhoenix) {
      this.usedPhoenix = true; this.hp = this.S.health; this.rebornT = D.PHOENIX.safe(p); this.recalc(); this.tally.phoenix = { wave: this.wave, kills: this.kills, by: e.type };
      this.emit({ k: 'phoenix' });
    } else { this.hp = 0; this.over = true; this.killer = e.type; this.emit({ k: 'over' }); }
  }

  nearest(from, range, n = 1, not) {
    const c = [];
    for (const e of this.enemies) if (!e.dead && !(not && not.has(e))) { const d = dist(e, from) - e.E.r; if (d <= range) c.push([d, e]); }
    if (n === 1) { let b = null; for (const x of c) if (!b || x[0] < b[0]) b = x; return b ? [b[1]] : []; }
    return c.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  }
  crowd(from = WIZ, range = 999, not = []) { // enemy with the most neighbours, from a small sample. not: spots to keep away from
    let best = null, bn = -1;
    const inR = this.enemies.filter(e => !e.dead && dist(e, from) < range && !not.some(p => dist(p, e) < 80));
    for (let i = 0; i < Math.min(8, inR.length); i++) {
      const e = inR[Math.floor(Math.random() * inR.length)]; let n = 0;
      for (const o of inR) if (dist(o, e) < 36) n++;
      if (n > bn) { bn = n; best = e; }
    }
    return best;
  }
  splash(x, y, r, dmg, by) { for (const e of this.enemies) if (!e.dead && dist(e, { x, y }) < r + e.E.r * 0.5) this.hit(e, dmg, by); }
  chain(from, first, n, dmg, by, leap = 60, stun = 0) {
    const seen = new Set(), used = new Set([from]), run = (pts, e, n, stun) => {
      while (e && n-- > 0) {
        seen.add(e); pts.push({ x: e.x, y: e.y }); this.hit(e, dmg, by); if (stun) e.stun = stun;
        e = this.nearest(e, leap, 1, seen)[0];
      }
      this.emit({ k: 'zap', pts, sky: by === 'chain' && !all.length }); all.push(...pts);
    }, all = [], obelisks = this.of('obelisk');
    run([from.B ? this.top(from) : { x: from.x, y: from.y }], first, n, stun);
    for (const b of obelisks) if (!used.has(b)) { // obelisks catch lightning that passes near and send it on
      const at = all.find(p => dist(p, b) < b.B.range), e = at && this.nearest(b, b.B.range, 1, seen)[0];
      if (e) { used.add(b); b.kick = 0.15; run([at, this.top(b)], e, b.B.relay, b.B.stun || stun); }
    }
  }
  top(b) { return { x: b.x, y: b.y - (b.evo ? 22 : 10) }; } // where a tower's magic comes from
  storm(e) { // Stormcall (chain), from one of the wizard's bolts
    const o = this.of('obelisk'), sum = k => o.reduce((a, b) => a + b.B[k], 0);
    this.chain(this.tip(), this.nearest(e, 60, 1, new Set([e]))[0] || e, this.weapon('chain', 'count') + sum('more'), this.S.damage * this.S.magic * this.weapon('chain', 'power'), 'chain', 60 + Math.max(0, ...o.map(b => b.B.farther)));
  }
  stormChance() { return this.weapon('chain', 'chance') + this.of('obelisk').reduce((a, b) => a + b.B.chance, 0); }
  boltDamage() { return this.S.damage * this.S.aim * this.rage() * (1 + D.SETS.barrage.force * this.set('barrage')); }
  rage() { return 1 + this.card('fury') * Math.min(1, D.RELIC.calm + D.RELIC.loss * (this.wrath || 0)); } // Last Stand
  mourn(at) { // something of yours has fallen: Last Stand answers until the wave ends
    if (this.calm || !this.cfg.cards.fury) return;
    const was = this.rage(); this.wrath = (this.wrath || 0) + 1; if (this.rage() > was) this.emit({ k: 'wrath', x: at.x, y: at.y, v: this.rage() - 1 });
  }

  // --- main loop ------------------------------------------------------------
  step(dt) {
    if (this.over) return;
    const S = this.S;
    this.time += dt; this.newWave = false;
    if (this.autoRecruit && this.calm && this.lost) this.recruit(); // between waves, before rebuilding spends the supplies
    this.autoBuild(dt);
    this.people(dt);
    if (this.dirty) this.route();
    if (this.calm) {
      this.calmT += dt; this.fly(dt);
      for (const b of this.grid) if (b?.shake > 0) b.shake -= dt;
      if (this.autoHorn && this.started && this.calmT > 2 && (this.settled() || this.calmT > D.CALM_LIMIT)) this.horn();
      return;
    }
    this.waveT += dt;
    if (this.rebornT > 0) { // the blast carries everything outward for the first half second, warlords too
      this.rebornT -= dt; if (this.rebornT > D.PHOENIX.safe(this.card('phoenix')) - 0.5) for (const o of this.enemies) { const d = dist(o, WIZ) || 1; o.x += o.x / d * 160 * dt; o.y += o.y / d * 160 * dt; }
    }
    this.hp = Math.min(S.health, this.hp + S.regen * dt);
    if (this.knit) for (const b of this.grid) if (b?.max && b.prog >= 1 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + b.max * this.knit * dt);
    while (this.pending.length && this.pending[0].at <= this.waveT) { const p = this.pending.shift(), e = this.spawn(p.type); if (p.lamp) e.lamp = true; }
    if (!this.pending.length && !this.enemies.length) { this.endWave(); return; }
    if (this.waveT > D.WAVE_LIMIT) { this.endWave(); this.horn(); } // too slow: the next wave arrives on top

    this.atkT -= dt;
    if (this.atkT <= 0) {
      const t = this.nearest(WIZ, S.range, 1 + 2 * (Math.floor(S.multi) + (Math.random() < S.multi % 1 ? 1 : 0)));
      if (t.length) {
        for (const e of t) this.shots.push({ k: 'bolt', ...this.tip(), e, spd: 330, crit: Math.random() < S.crit, bounce: Math.random() < S.bounce ? 2 : 0 });
        this.atkT = Math.max(0, this.atkT + 1 / S.speed); this.emit({ k: 'shoot', x: t[0].x, y: t[0].y });
      } else this.atkT = 0;
    }

    const weak = Math.max(0, ...this.of('cauldron').map(b => b.B.weak));
    for (const e of this.enemies) { e.slow = 0; e.frail = 0; e.weak = weak && this.rifts.some(v => dist(e, v) < v.r + e.E.r) ? weak : 0; }
    if (this.cfg.cards.chill) { const c = this.card('chill'); for (const e of this.enemies) if (dist(e, WIZ) < S.range) { e.slow = c; e.frail = c * D.RELIC.frail; } }
    for (const b of this.grid) if (b) { if (b.shake > 0) b.shake -= dt; if (b.prog >= 1) this.tower(b, dt); }
    this.weapons(dt);
    this.fly(dt);
    for (const e of this.enemies) if (!e.dead) this.march(e, dt);
    this.enemies = this.enemies.filter(e => !e.dead);
  }

  fly(dt) {
    const S = this.S;
    for (const p of this.shots) {
      if (p.k === 'bolt' || p.k === 'bow') {
        if (p.e.dead) { p.e = this.nearest(p, 60)[0]; if (!p.e) { p.done = true; continue; } }
        const d = dist(p, p.e), m = p.spd * dt;
        p.a = Math.atan2(p.e.y - p.y, p.e.x - p.x);
        if (d > m + 4) { p.x += (p.e.x - p.x) / d * m; p.y += (p.e.y - p.y) / d * m; continue; }
        if (p.k === 'bow') { this.hit(p.e, p.dmg, p.by); p.done = true; continue; }
        const dmg = this.boltDamage() * (p.crit ? S.critMult : 1), e = p.e;
        this.hit(e, dmg, 'bolt', p.crit);
        if (S.steal) this.hp = Math.min(S.health, this.hp + dmg * S.steal);
        if (this.cfg.weapons.chain && Math.random() < this.stormChance()) this.storm(e);
        (p.seen ||= new Set()).add(e);
        const n = p.bounce-- > 0 && this.nearest(e, 80, 1, p.seen)[0];
        if (n) p.e = n; else p.done = true;
      } else if (p.k === 'shell' || p.k === 'meteor') {
        p.t += dt;
        if (p.t < p.dur) continue;
        p.done = true; for (const e of this.enemies) if (!e.dead && dist(e, { x: p.tx, y: p.ty }) < p.r + e.E.r * 0.5) this.hit(e, p.dmg * (p.giant && e.E.smash ? p.giant : 1), p.by);
        if (p.burn) this.fires.push({ x: p.tx, y: p.ty, r: p.r * 0.85, t: p.burnT, tick: 0.5, dmg: p.burn, by: p.by });
        this.emit({ k: 'boom', x: p.tx, y: p.ty, r: p.r });
      } else if (p.k === 'dragon') { // out over the crowd in a loop and home again
        p.t += dt; const u = Math.min(1, p.t / p.dur), o = Math.sin(u * Math.PI), q = Math.sin(u * Math.PI * 2) * 34, x = p.x0 + p.dx * o - p.dy / p.d * q, y = p.y0 + p.dy * o + p.dx / p.d * q;
        if (Math.abs(x - p.x) > 0.3) p.flip = x < p.x; p.x = x; p.y = y; p.hot = u > 0.22 && u < 0.78;
        if (p.hot && (p.tick -= dt) <= 0) { p.tick = 0.16; this.splash(x, y + 14, 38, p.dmg, 'roost'); }
        if (u >= 1) p.done = true;
      } else if (p.k === 'arrow') {
        const d = dist(p, p.to), m = 170 * dt;
        p.a = Math.atan2(p.to.y - p.y, p.to.x - p.x);
        if (d > m + (p.to.c === undefined && !p.to.job ? 24 : 5)) { p.x += (p.to.x - p.x) / d * m; p.y += (p.to.y - p.y) / d * m; continue; }
        p.done = true;
        if (p.flame) { // dragon fire washes over everything close to where it lands
          this.emit({ k: 'boom', x: p.x, y: p.y, r: p.flame });
          for (const b of this.grid) if (b && b !== p.to && b.B.kind !== 'trap' && dist(b, p) < p.flame) this.damageBuilding(b, p.dmg * 0.6);
          for (const f of this.folk) if (!f.in && f !== p.to && dist(f, p) < p.flame) this.wound(f, p.dmg * 0.6, true);
        }
        if (p.to.job) this.wound(p.to, p.dmg, true); else if (p.to.c === undefined) this.hurt(p.e, p.dmg); else if (this.grid[p.to.c] === p.to) this.damageBuilding(p.to, p.dmg);
      }
    }
    this.shots = this.shots.filter(p => !p.done);
  }

  prey(e, range) { // the nearest of your people caught outside
    let best = null, bd = range;
    for (const f of this.folk) if (!f.in) { const d = dist(e, f) * (f.job === 'guard' ? D.TAUNT : 1); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  clear(a, b, skip) { // no wall or tower in between
    if (a.E?.ghost) return true;
    const n = Math.ceil(dist(a, b) / 10);
    for (let i = 1; i <= n; i++) { const c = D.cellAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); if (c >= 0 && c !== skip && this.solid(c)) return false; }
    return true;
  }
  march(e, dt) {
    const E = e.E;
    e.flash -= dt; if (e.lunge > 0) e.lunge -= dt;
    if (e.stun > 0) { e.stun -= dt; if (!E.boss) return; }
    if (e.frozen > 0) { e.frozen -= dt; if (!E.boss) return; e.slow = Math.max(e.slow, 0.5); }
    this.tricks(e, dt); if (e.dead) return;
    const v = !E.flies && this.rifts.find(v => dist(e, v) < v.r + E.r);
    if (v) {
      const k = (E.boss ? 0.4 : v.hold ? 2.2 : 1.3) * dt; e.x += (v.x - e.x) * k; e.y += (v.y - e.y) * k;
      if (v.hold && !E.boss) return; e.slow = Math.max(e.slow, 0.5); // a well's small ones only hinder
    }
    let tx, ty, foe = null; // foe: a building, or 'castle'
    const far = dist(e, WIZ), prey = E.shoot || E.bomb || E.flies || e.under ? null : this.prey(e, Math.max(E.hunt || 0, 16 + E.r));
    if (prey) {
      if (dist(e, prey) < 14 + E.r * 0.6) foe = prey;
      else if (E.hunt && this.clear(e, prey)) { tx = prey.x; ty = prey.y; }
    }
    if (foe || tx !== undefined) { /* after one of your people */ }
    else if (far < KEEP_R + E.r * 0.5) foe = 'castle';
    else {
      if (E.shoot) {
        if (far < E.shoot + 10) foe = 'castle';
        else if ((e.t -= dt) <= 0) { // loose arrows at walls and towers without breaking stride
          let bd = E.shoot, b0 = this.prey(e, E.shoot); if (!b0) for (const b of this.grid) if (b && b.B.kind !== 'trap') { const d = dist(e, b); if (d < bd) { bd = d; b0 = b; } }
          e.t = b0 ? E.pace || 1.4 : 0.2; if (b0) { e.lunge = D.FOLLOW; turn(e, b0.x - e.x, b0.y - e.y); this.loose(e, b0); }
        }
      }
      if (!foe) {
        const c = D.cellAt(e.x, e.y), under = this.grid[c];
        if (under && under.B.kind === 'trap' && under.prog >= 1 && !E.ghost) e.slow = Math.max(e.slow, under.B.slow);
        const n = c < 0 ? -1 : (E.smash || E.dig ? this.flow.smash : this.flow.normal)[c];
        if (e.under) { if (c >= 0 && this.solid(c)) e.deep = true; else if (e.deep || n < 0 || !this.solid(n)) { e.under = e.deep = false; this.emit({ k: 'dirt', x: e.x, y: e.y }); } }
        if (E.flies) { // dives at the nearest tower or shelter
          if (!(e.aim && this.grid[e.aim.c] === e.aim)) { e.aim = null; let bd = 1e9; for (const b of this.grid) if (b && (b.B.kind === 'tower' || b.B.kind === 'post')) { const d = dist(e, b); if (d < bd) { bd = d; e.aim = b; } } }
          tx = e.aim ? e.aim.x : 0; ty = e.aim ? e.aim.y : 0; if (e.aim && dist(e, e.aim) < 16) foe = e.aim;
        } else if (n < 0 || E.ghost) { tx = 0; ty = 0; }
        else {
          const p = D.cellPos(n), b = this.solid(n) ? this.grid[n] : null;
          tx = p.x + e.ox; ty = p.y + e.oy;
          if (b) { // spread out along the wall instead of queueing for its middle
            const q = Math.hypot(p.x, p.y), out = D.ring(n) !== D.ring(c); tx = p.x + (out ? -p.y : p.x) / q * e.ox; ty = p.y + (out ? p.x : p.y) / q * e.ox;
            if (dist(e, p) < 25 + E.r * 0.3) { if (E.dig && b.B.kind === 'wall' && (e.under || under?.B.kind !== 'trap')) { if (!e.under) this.emit({ k: 'dirt', x: e.x, y: e.y }); e.under = true; tx = p.x; ty = p.y; } else foe = b; }
          }
        }
      }
    }
    if (!foe) {
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1, m = Math.min(d, E.spd * D.brisk(e.wave, this.tier) * (this.twist.spd || 1) * (1 - Math.min(0.75, e.slow)) * dt);
      e.x += dx / d * m; e.y += dy / d * m; e.ph += m; if (d > 2) turn(e, dx, dy);
      e.busy = false; return;
    }
    if (foe === 'castle') turn(e, -e.x, -e.y); else turn(e, foe.x - e.x, foe.y - e.y);
    e.busy = true;
    if ((e.t -= dt) > 0) return;
    e.t = E.pace || 1.2; e.lunge = D.FOLLOW;
    if (E.bomb) return this.explode(e);
    if (E.shoot) this.loose(e, foe === 'castle' ? { x: 0, y: -10 } : foe);
    else if (foe === 'castle') this.hurt(e, e.dmg);
    else if (foe.job) this.wound(foe, e.dmg);
    else this.damageBuilding(foe, e.dmg * E.siege * (D.TRAITS[e.trait]?.siege || 1) * D.siegeOf(this.tier, this.wave), e);
  }

  loose(e, to) { this.shots.push({ k: 'arrow', x: e.x, y: e.y - (e.E.flame ? 40 : 4), e, to, dmg: e.dmg, flame: e.E.flame, hex: !!e.E.mend }); }
  tower(b, dt) {
    const B = b.B, shop = this.cfg.towers[b.type] || 0;
    if (B.kind === 'wall' || !B.mult) return;
    if (B.kind === 'trap') {
      if ((b.tick -= dt) > 0) return;
      b.tick = 0.5; const d = this.forceOf(b) * 0.5;
      for (const e of this.enemies) if (!e.dead && !e.E.ghost && D.cellAt(e.x, e.y) === b.c) this.hit(e, d + (B.share ? e.max * B.share * 0.5 * (e.E.boss ? 0.25 : 1) : 0), b.evo ? B.img : b.type);
      return;
    }
    const dmg = this.forceOf(b), by = b.evo ? B.img : b.type; dt *= this.haste(b);
    if (b.type === 'frost') {
      const sl = Math.min(0.7, D.frostSlow(b.lvl, shop) * (1 + (b.boost || 0) / 2)); for (const e of this.enemies) if (dist(e, b) < B.range) e.slow = Math.max(e.slow, sl);
      if ((b.tick -= dt) <= 0 && this.nearest(b, B.range)[0]) { b.tick = B.every; this.freeze(b, B.range, B.freeze); }
    }
    if (b.type === 'shrine' && this.goldenT > 0) dt *= 2; // the dragon loves a Harvest Moon
    if ((b.t -= dt) > 0) return;
    const e = this.nearest(b, B.range)[0];
    if (!e) { b.t = 0; return; }
    b.t = B.cd; b.kick = 0.15;
    if (b.type === 'ballista') {
      this.throwFire(b, e.x, e.y, dmg, B.blast);
    } else if (b.type === 'frost') {
      this.splash(b.x, b.y, B.range, dmg, by); this.emit({ k: 'frost', x: b.x, y: b.y, r: B.range });
    } else if (b.type === 'bombard') {
      const c = this.crowd(b, B.range) || e; this.callMeteor(b, c.x, c.y, dmg, B.blast);
    } else if (b.type === 'cauldron') {
      const c = this.crowd(b, B.range) || e; this.openRift(b, c, B.blast, B.lasts, dmg);
    } else if (b.type === 'obelisk') this.chain(b, e, B.leaps, dmg, by, B.leap, B.stun);
    else if (b.type === 'shrine') {
      const c = this.crowd(b, B.range) || e, dx = (c.x - b.x) * 1.15, dy = (c.y - b.y) * 1.15;
      this.shots.push({ k: 'dragon', c: b.c, x: b.x, y: b.y - 24, x0: b.x, y0: b.y - 24, dx, dy, d: Math.hypot(dx, dy) || 1, t: 0, dur: 3, tick: 0, dmg }); this.emit({ k: 'roar' });
    } else if (b.type === 'colossus') {
      this.slam(b, dmg, B.range);
    }
  }
  slam(b, dmg, r) {
    b.slam = 0.45; this.emit({ k: 'slam', x: b.x, y: b.y + 10, r });
    for (const o of this.enemies) if (!o.dead && !o.E.flies && dist(o, b) < r + o.E.r) { this.hit(o, dmg, b.type); if (!o.dead) { o.stun = 0.5; this.shove(o, WIZ, 14); } }
  }
  freeze(b, r, secs, dmg = 0) {
    const by = b.evo ? b.B.img : b.type, sh = b.B.shatter && this.forceOf(b) * b.B.shatter;
    for (const e of this.enemies) if (!e.dead && dist(e, b) < r + e.E.r) { e.frozen = Math.max(e.frozen || 0, secs); if (sh) e.shatter = sh; if (dmg) this.hit(e, dmg, by); }
    this.emit({ k: 'freeze', x: b.x, y: b.y, r });
  }
  lob(b, k, x, y, dmg, r, more) { const B = b.B; this.shots.push({ k, ...this.top(b), tx: x, ty: y, t: 0, r, dmg, by: b.evo ? B.img : b.type, giant: B.giant, burn: dmg * (B.fire || 0), burnT: B.fireT, ...more }); }
  throwFire(b, x, y, dmg, r) { this.lob(b, 'shell', x, y, dmg, r, { dur: 0.4, size: b.evo ? 26 : 19 }); }
  callMeteor(b, x, y, dmg, r, wait = 0) { this.lob(b, 'meteor', x, y, dmg, r, { t: -wait, dur: 0.85, size: b.evo ? 38 : 27 }); }
  openRift(b, at, r, t, dmg, hold) { this.rifts.push({ x: at.x, y: at.y, r, t, tick: 0, dmg, hold, collapse: b.B.collapse, by: b.evo ? b.B.img : b.type, from: this.top(b) }); }

  // --- the wizard's specials ---
  tip() { return D.keepFor(this.tier).tip; } // the tower's crystal
  focus() { return 1 + this.folk.reduce((a, f) => a + (f.job === 'apprentice' && f.at?.B.kind === 'tower' ? D.FOCUS * this.skill(f) : 0), 0); } // stationed apprentices help the wizard's specials recharge
  reach() { return this.S.range * D.SPELL_REACH; }
  ready(id) { return !!this.cfg.weapons[id] && !D.WEAPONS[id].passive && !this.calm && !this.over && !(this.timers[id] > 0); }
  cast(id, x, y) { // aimed specials without a spot go for the thickest group
    if (!this.ready(id)) return false;
    const W = D.WEAPONS[id], w = k => this.weapon(id, k), S = this.S;
    if (W.aim) {
      if (x === undefined) { const c = this.crowd(WIZ, this.reach()); if (!c) return false; x = c.x; y = c.y; }
      if (Math.hypot(x, y) > this.reach()) return false;
    }
    if (id === 'fireball') this.shots.push({ k: 'shell', by: id, size: 34, ...this.tip(), tx: x, ty: y, t: 0, dur: 0.45, r: w('size'), dmg: S.spell * this.rage() * w('power') });
    else if (id === 'nova') {
      if (!this.nearest(WIZ, S.range)[0] && !this.of('frost').some(b => this.nearest(b, b.B.range * b.B.burst)[0])) return false;
      for (const e of this.enemies) if (!e.dead && dist(e, WIZ) < S.range + e.E.r) { e.frozen = w('dur'); this.hit(e, S.spell * this.rage() * w('power'), 'nova'); }
      this.emit({ k: 'nova', r: S.range });
    } else if (id === 'ward') this.wardT = w('dur');
    else if (id === 'golden') this.goldenT = w('dur');
    else if (id === 'vortex') this.rifts.push({ x, y, r: 55, t: w('dur'), tick: 0, dmg: S.spell * this.rage() * w('power'), hold: true, by: id, from: this.tip() });
    else if (id === 'meteor') for (let i = 0; i < w('count'); i++) {
      const a = Math.random() * 6.3, d = i ? Math.sqrt(Math.random()) * 50 : 0;
      this.shots.push({ k: 'meteor', by: id, size: 36, ...this.tip(), tx: x + Math.cos(a) * d, ty: y + Math.sin(a) * d, t: -i * 0.22, dur: 0.85, r: 40, dmg: S.spell * this.rage() * w('power') });
    }
    this.timers[id] = w('cd'); this.tally.casts = (this.tally.casts || 0) + 1; this.emit({ k: 'cast', id, x, y }); this.join(id, x, y); return true;
  }
  join(id, x, y) { // towers paired with this special take part
    const spots = [{ x, y }], w = k => this.weapon(id, k);
    for (const b of this.towers) if (b.B.with === id || b.B.with === '*') {
      const B = b.B, dmg = this.S.damage * this.S.magic * w('power') * this.echo(b); this.emit({ k: 'join', id, x: b.x, y: this.top(b).y });
      if (b.type === 'ballista') this.throwFire(b, x, y, dmg, w('size') * (b.evo ? 1.1 : 0.8));
      else if (b.type === 'frost') this.freeze(b, B.range * B.burst, w('dur'), dmg);
      else if (b.type === 'bombard') for (let i = 0; i < B.extra; i++) { const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * 60; this.callMeteor(b, x + Math.cos(a) * d, y + Math.sin(a) * d, dmg, 40, 0.1 + i * 0.22); }
      else if (b.type === 'cauldron') { const c = this.crowd(WIZ, this.reach(), spots) || { x, y }; spots.push({ x: c.x, y: c.y }); this.openRift(b, c, 50, w('dur'), dmg, true); }
      else if (b.type === 'shrine') { this.goldenT += B.longer; b.t = 0; }
      else if (b.type === 'banner') this.wardT += B.longer;
      else if (b.type === 'colossus') { this.slam(b, this.forceOf(b) * 2, B.range * 1.7); b.t = B.cd; }
    }
  }
  weapons(dt) {
    if (this.goldenT > 0) this.goldenT -= dt;
    if (this.wardT > 0) this.wardT -= dt;
    for (const f of this.fires) { f.t -= dt; if ((f.tick -= dt) <= 0) { f.tick = 0.5; this.splash(f.x, f.y, f.r, f.dmg * 0.5, f.by); } }
    if (this.fires.length) this.fires = this.fires.filter(f => f.t > 0);
    for (const v of this.rifts) {
      v.t -= dt; v.tick -= dt;
      if (v.tick <= 0) { v.tick = 0.5; this.splash(v.x, v.y, v.r, v.dmg * 0.5, v.by); }
      if (v.t <= 0 && v.collapse) { this.splash(v.x, v.y, v.r * 1.2, v.dmg * v.collapse, v.by); this.emit({ k: 'implode', x: v.x, y: v.y, r: v.r * 1.2 }); }
    }
    if (this.rifts.length) this.rifts = this.rifts.filter(v => v.t > 0);
    const quick = dt * this.focus() * (1 + this.card('hourglass')); for (const id in this.cfg.weapons) if (this.timers[id] > 0) this.timers[id] -= quick;
    if (this.autoCast && (this.castT = (this.castT || 0) - dt) <= 0) {
      this.castT = 0.5;
      for (const id in this.cfg.weapons) if (this.ready(id)) {
        const n = this.enemies.filter(e => dist(e, WIZ) < (D.WEAPONS[id].aim ? this.reach() : this.S.range)).length;
        if (n >= (id === 'nova' || id === 'ward' || id === 'meteor' ? 5 : id === 'golden' ? 3 : 2) || this.enemies.some(e => e.E.boss && dist(e, WIZ) < this.S.range)) { this.cast(id); break; }
      }
    }
  }
}
