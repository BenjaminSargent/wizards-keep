// The press-and-hold details: what a thing does, with the numbers it has right now. No DOM here.
// r is the current siege, or a stand-in built from the permanent upgrades when on the home screens.
import * as D from './data.js';

const { fmt } = D, pct = v => +(v * 100).toFixed(v < 0.1 ? 1 : 0) + '%', secs = v => +v.toFixed(1) + 's', rings = v => +(v / D.CS).toFixed(1) + ' rings';
const blow = (r, type) => D.ENEMIES[type].dmg * D.waveDmg(r.wave) * D.tierDmg(r.tier);
const hitsOnWall = (r, hp, type) => Math.ceil(hp / (blow(r, type) * D.ENEMIES[type].siege * (1 - r.S.armor)));
const hitsOnFolk = (r, type, tough = 1) => Math.ceil(r.S.grit * tough / (D.ENEMIES[type].dmg * D.peopleHit(r.wave, r.tier)));
const critAvg = S => 1 + Math.min(1, S.crit) * (S.critMult - 1);
const shopLv = (r, id) => r.cfg.towers[id] || 0;
const open = (r, kind) => Object.keys(D.BUILD).filter(id => D.BUILD[id].kind === kind && r.unlocked(id));
const { lockText, lockShort } = D;

// What each upgrade changes in practice.
const EFFECTS = {
  damage: r => [['Bolt', fmt(r.S.damage * r.S.aim)], ['Overcharged bolt', fmt(r.S.damage * r.S.aim * r.S.critMult)], ...Object.values(D.JOBS).filter(J => J.mult && (!J.lock || r.cfg.unlocks.has(J.lock))).map(J => [J.one, fmt(r.S.damage * r.S.drill * J.mult)]), ...open(r, 'tower').filter(id => D.BUILD[id].mult).map(id => [D.BUILD[id].name + ' Lv 1', fmt(r.force(id, D.BUILD[id], 1))])],
  speed: r => [['One bolt every', secs(1 / r.S.speed)], ['Bolt damage per second', fmt(r.S.damage * r.S.aim * r.S.speed * critAvg(r.S))]],
  crit: r => [['Overcharged bolts hit for', '×' + r.S.critMult.toFixed(2)], ['Average damage gain', '+' + pct(critAvg(r.S) - 1)]],
  critMult: r => [['Focus', pct(r.S.crit)], ['Average damage gain', '+' + pct(critAvg(r.S) - 1)]],
  range: r => [['Bolts reach', rings(r.S.range)], ['Bolts hit harder by', '+' + pct(r.S.aim - 1)], ['Aimed specials reach', rings(r.reach())]],
  multi: r => [['Targets when it triggers', r.S.multi > 1 ? `${1 + 2 * Math.floor(r.S.multi)} or ${3 + 2 * Math.floor(r.S.multi)}` : 3]],
  bounce: () => [['Extra enemies hit', 'up to 2']],
  drill: r => Object.values(D.JOBS).filter(J => J.mult && (!J.lock || r.cfg.unlocks.has(J.lock))).map(J => [J.one, `${fmt(r.S.damage * r.S.drill * J.mult)} every ${J.cd === 1 ? 'second' : J.cd + 's'}`]),
  health: r => ['goblin', 'orc', 'troll'].map(t => [D.ENEMIES[t].name + ' hits to fall', fmt(Math.ceil(r.S.health / (blow(r, t) * D.castleHit(r.tier) * (1 - r.S.armor))))]),
  masonry: r => open(r, 'wall').map(id => [D.BUILD[id].name + ' strength', fmt(r.maxHp(id))]),
  grit: r => ['goblin', 'wolf', 'orc', 'archer'].map(t => [`${D.ENEMIES[t].name} hits, wave ${r.wave}`, hitsOnFolk(r, t)]),
  regen: r => [['Each bolt that hits mends', fmt(r.S.damage * r.S.aim * r.S.steal)], ['Full repair takes', r.S.regen > 0 ? fmt(r.S.health / r.S.regen) + 's of battle' : 'never']],
  armor: r => [['A blow of 100 becomes', fmt(100 * (1 - r.S.armor))]],
  thorns: r => [['Bosses lose', pct(r.S.thorns / 4)]],
  folk: r => [['People now', r.folk.length], ['Lost this siege', r.lost]],
  land: r => [['Building spots', D.SLOTS.slice(2, r.S.land + 1).reduce((a, b) => a + b, 0)]],
  manaKill: r => [['With relics and shrines', '×' + r.S.manaMult.toFixed(2)], ['A goblin drops', fmt(D.waveMana(r.wave) * r.S.manaMult)], ['A troll drops', fmt(D.ENEMIES.troll.mana * D.waveMana(r.wave) * r.S.manaMult)]],
  manaWave: r => [['With relics', fmt(r.S.manaWave * (1 + r.card('tome')))]],
  goldKill: r => [['With the land, relics and shrines', '×' + r.S.goldMult.toFixed(2)]],
  hands: r => [['A repair takes', secs(1 / (D.REPAIR * r.S.hands)) + ' per wall in battle']],
};
const NOTES = {
  damage: 'Specials and spike pits scale from it too.', range: 'Archers and towers have their own range, which this does not change.',
  health: 'Only used up by enemies who reach the tower, or by goblin archers in range.', masonry: 'Towers get stronger too, not only walls.',
  grit: 'Someone right behind a wall takes half damage from arrows. Raising this also gives wounded people the extra health.',
  regen: 'Works only during battle, and only on the castle. Builders mend walls and towers.', armor: 'Protects the castle, walls and towers, but not your people.', thorns: 'Triggers when enemies strike the castle, walls or towers in melee.',
  folk: 'New people join whichever job you use that has the fewest hands.', land: 'More room means a longer wall to pay for and defend.', manaKill: 'Your people still have to carry the drops home.', manaWave: 'Paid at once, with no carrying.', hands: 'Healers and guards walk faster too. It does not make anyone fight or heal faster.',
};

function stat(r, id, home) {
  const T = D.STATS[id], l = r.level(id), v = n => T.f(T.val(n)), rows = [['Now', v(l)]];
  if (l < T.max) rows.push(['Next level', v(l + 1)], ['Ten levels on', v(Math.min(T.max, l + 10))]);
  rows.push(['Level', D.endless(id) ? `${l}, with no last level` : `${l} of ${T.max}`]);
  if (!home) rows.push(['From the Keep', r.cfg.shop[id] || 0], ['Bought this siege', r.lv[id]]);
  return { title: T.name, img: D.STAT_IMG[id], desc: T.desc, rows, more: r.available(id) ? EFFECTS[id]?.(r) : null, note: r.available(id) ? NOTES[id] : 'Unlock: ' + lockText(T.lock) };
}

// What a tower does in a fight, in either form, and with its special.
function fights(r, id, B, lvl, shop) {
  const d = r.force(id, B, lvl), o = [], W = D.WEAPONS[B.with], own = r.cfg.weapons[B.with], share = D.echoShare(lvl, shop, B === D.EVOLVE[id]), sp = k => W.tracks[k].val(own?.[k] || 0);
  const big = B.with !== '*' && W.tracks.power && fmt(r.S.damage * sp('power') * share);
  if (id === 'banner') o.push(['Damage blocked nearby', pct(D.bannerGuard(lvl, shop))], ['Casting and firing speed nearby', '+' + pct(D.bannerHaste(lvl, shop))], ['Range', rings(B.range)]);
  if (id === 'shrine') o.push(['Extra gold and supplies', '+' + pct(D.shrineBonus(lvl, shop) * (B.income || 1))]);
  if (B.mult) o.push(['Kind of damage', D.KINDS[D.kindOf(id)]]);
  if (B.mult) o.push([{ cauldron: 'Rift damage per second', obelisk: `Damage per leap, ${B.leaps} leaps`, shrine: 'Dragon fire, each breath', bombard: 'Damage per meteor', ballista: 'Damage per fireball' }[id] || 'Damage per hit', fmt(d)], [id === 'shrine' ? 'Dragon flies every' : id === 'cauldron' ? 'Opens one every' : 'Fires every', secs(B.cd)], ['Range', rings(B.range)]);
  if (id === 'frost') o.push(['Slows by', pct(D.frostSlow(lvl, shop))], ['Freezes for', `${secs(B.freeze)}, every ${B.every}s`]);
  if (id === 'cauldron') o.push(['Each rift lasts', secs(B.lasts)], ['Enemies in a rift take', '+' + pct(B.weak) + ' damage']);
  if (id === 'obelisk') o.push(['Passing lightning gains', B.relay + ' leaps']);
  if (B.giant) o.push(['Trolls, rams, warlords', fmt(d * B.giant)]);
  if (B.shatter) o.push(['Shatter damage', fmt(d * B.shatter)]);
  if (B.fire) o.push(['Burning ground', `${fmt(d * B.fire)} a second for ${B.fireT}s`]);
  if (B.collapse) o.push(['Collapse blast', fmt(d * B.collapse)]);
  if (B.stun) o.push(['Stuns for', secs(B.stun)]);
  // with its special
  o.push(['Works with', W ? W.name + (own ? '' : ' (locked)') : 'every special you cast']);
  if (id === 'ballista') o.push(['Its extra fireball', big]);
  if (id === 'frost') o.push(['Its own nova', `${big}, reaches ${rings(B.range * B.burst)}`]);
  if (id === 'bombard') o.push([`Extra meteors, ${B.extra}`, `${big} each`]);
  if (id === 'cauldron') o.push(['Its full rift', big + ' a second']);
  if (id === 'obelisk') o.push(['Stormcall chance', '+' + pct(B.chance)], ['Stormcall leaps', '+' + B.more]);
  if (id === 'colossus') o.push(['Slam when you cast', `${fmt(d * 2)}, reaches ${rings(B.range * 1.7)}`]);
  if (B.mult && own?.power) o.push([`From ${W.name} runes`, '+' + pct(r.link(id) - 1) + ' damage']);
  return o;
}
const joins = B => B.joins ? ` ${B.with === '*' ? 'Whenever you cast a special' : `With ${D.WEAPONS[B.with].name}`}: ${B.joins}` : '';
const pit = (r, id, B, lvl) => [['Damage per second', fmt(r.force(id, B, lvl))], ...(B.share ? [['Also burns away', pct(B.share) + ' of full health a second']] : []), ['Slows by', pct(B.slow)]];
const perch = (B, lvl, shop) => [['Damage from up there', '+' + pct(D.postPower(lvl) * (B.strong || 1) * D.shopPower(shop) - 1)], ['Range from up there', '+' + pct(B.far - 1)]];
function evo(r, id) { // a look ahead at the evolved form
  const F = D.EVOLVE[id], b = r.grid.find(b => b?.type === id), lvl = Math.max(D.EVOLVE_LV, b?.lvl || 0);
  return { title: F.name, img: F.img, desc: F.desc + joins(F), rows: [['Evolves from', D.BUILD[id].name], ['Needs', `level ${D.EVOLVE_LV}`], ['Cost', fmt(D.evolveCost(id)) + ' supplies'], ...(F.hp ? [['Strength', fmt(r.maxHp(id, true))]] : [])],
    more: (F.kind === 'trap' ? pit(r, id, F, lvl) : F.kind === 'post' ? [['Room for', D.postRoom({ B: F, lvl }) + ' people'], ...perch(F, lvl, shopLv(r, id))] : fights(r, id, F, lvl, shopLv(r, id))).map(([k, v], i) => i ? [k, v] : [`${k} (Lv ${lvl})`, v]), note: r.knows(id) ? `Raise it to level ${D.EVOLVE_LV}, then evolve it from the Upgrade list or by tapping it. It lasts until the siege ends.` : 'Unlock: ' + lockText('evo-' + id) };
}

// The Loft's share of each number: the same facts worked out with and without it, so nothing here can drift from the rules.
const withLoft = (r, id, n) => { const o = Object.create(r); o.cfg = { ...r.cfg, towers: { ...r.cfg.towers, ...Object.fromEntries((D.isWall(id) ? D.WALLS : [id]).map(k => [k, n])) } }; return o; };
const PART = /^([^\d]*)([\d.]+)([KMBT]?)([\s\S]*)$/;
function split(now, base) { // '132' and '105' become '105 + 27'
  const a = PART.exec(now), b = PART.exec(base); if (!a || !b) return null;
  const unit = x => x[3] + (x[4][0] === '%' ? '%' : ''), dec = Math.max(...[a, b].map(x => (x[2].split('.')[1] || '').length)), size = x => x[2] * { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[x[3]];
  return `${b[2]}${unit(b)} + ${a[3] ? fmt(size(a) - (b[3] ? size(b) : +b[2])) : +(a[2] - b[2]).toFixed(dec) + unit(a)}`;
}
const PLAIN = { 'Damage from up there': 'damage of those up there', 'Each healer mends': 'healing', 'Repairs from inside': 'repair speed', 'Resting guards recover': "resting guards' recovery", 'Slam when you cast': 'slam damage', 'Its extra fireball': 'extra fireball', 'Its own nova': 'nova damage', 'Its full rift': 'full rift damage', 'Slows by': 'slowing', 'Damage blocked nearby': 'protection nearby', 'Casting and firing speed nearby': 'attack speed nearby' };
const SAME = /hits to break|^Next level|^Logs|^Reinforced|^Stone|^Runes/;
export function loftRaises(r, id) { // what more levels in the Loft make better
  const n = shopLv(r, id), a = facts(r, id), b = facts(withLoft(r, id, n + 8), id), old = new Map([...a.rows, ...a.more]);
  return [...b.rows, ...b.more].filter(([k, v]) => old.has(k) && old.get(k) !== v && !SAME.test(k)).map(([k]) => PLAIN[k] || k.replace(/, \d+( leaps)?$/, '').replace(/^./, c => c.toLowerCase()));
}
function build(r, id, b) {
  const f = facts(r, id, b), n = shopLv(r, id);
  if (n) {
    const bare = withLoft(r, id, 0), m = b?.max && bare.maxHp(b.type, b.evo, b.lvl), z = facts(bare, id, b && { ...b, max: m, hp: b.hp / b.max * m }), old = new Map([...z.rows, ...z.more]);
    for (const row of [...f.rows, ...f.more]) if (!SAME.test(row[0]) && old.has(row[0]) && old.get(row[0]) !== row[1]) { const s = split(String(row[1]), String(old.get(row[0]))); if (s) row[2] = s + ' Loft'; }
  }
  const up = loftRaises(r, id);
  f.more.push(['Loft level', n]); if (up.length) f.note = `Each Loft level raises its ${up.length > 1 ? up.slice(0, -1).join(', ') + ' and ' + up.at(-1) : up[0]}. ` + f.note;
  return f;
}
function facts(r, id, b) { // b: the one standing on the map, if any
  const B = b ? b.B : D.BUILD[id], shop = shopLv(r, id), lvl = b ? b.lvl : 1, rows = [], more = [];
  const max = r.maxHp(id);
  if (b) {
    rows.push(['State', b.prog < 1 ? `Being built, ${Math.floor(b.prog * 100)}%` : b.max && b.hp < b.max ? `Damaged, ${pct(b.hp / b.max)} left` : 'Good']);
    if (D.maxLv(id) > 1) rows.push(['Level', `${b.lvl} of ${D.maxLv(id)}`]); if (B.kind === 'tower' && r.hasJob('apprentice')) rows.push(['Apprentices on duty', b.boost ? '+' + pct(b.boost) + ' power' : 'none']);
    if (b.max) rows.push(['Strength', fmt(b.max)]);
    rows.push(['Removing returns', fmt(r.refund(b.c)) + ' supplies']);
  } else {
    rows.push(['Cost', fmt(r.placeCost(id)) + ' supplies']); if (max) rows.push(['Strength', fmt(max)]);
    rows.push(['One builder needs', `${secs(B.work / D.CALM_WORK)}, or ${B.work}s in battle`]);
  }
  if (B.kind === 'wall') { D.WALLS.forEach(k => more.push([`${D.BUILD[k].stage}${k === (b ? b.type : id) && b ? ' (now)' : ''}`, r.unlocked(k) ? fmt(r.maxHp(k)) + ' strength' : lockShort(D.BUILD[k].lock)])); for (const t of ['goblin', 'orc', 'troll', 'ram']) more.push([D.ENEMIES[t].name + ' hits to break', hitsOnWall(r, b ? b.hp : max, t)]); if (B.burn) more.push(['Burns attackers for', fmt(r.S.damage * B.burn * D.shopPower(shop))]); }
  if (B.kind === 'trap') { more.push(...pit(r, id, B, lvl)); if (b && lvl < D.TOWER_MAX) more.push(['Next level', fmt(r.force(id, B, lvl + 1)) + ' a second'], ['Upgrade cost', fmt(D.upgradeCost(id, lvl)) + ' supplies']); }
  if (B.kind === 'post') {
    const at = l => D.postRoom({ B, lvl: l }); more.push(['Room for', at(lvl) + (lvl < D.POST_MAX ? ` people (${at(D.POST_MAX)} at level ${D.POST_MAX})` : ' people')]);
    if (id === 'watch') more.push(...perch(B, lvl, shop));
    const mt = D.postPower(lvl) * D.shopPower(shop); if (B.range) more.push(['Reaches', rings(B.range)]);
    if (id === 'tent') more.push(['Each healer mends', pct(D.HEAL * mt) + ' of full health a second']);
    if (id === 'den') more.push(['Flask damage', '+' + pct(mt - 1)], ['Range', '+' + pct(B.far - 1)], ['Blast size', '+' + pct(B.wide - 1)], ['Burning ground', `${fmt(r.S.damage * r.S.drill * D.JOBS.bomber.mult * mt * B.fire)} a second for ${B.fireT}s`]);
    if (id === 'yard') more.push(['Repairs from inside', '+' + pct(mt - 1) + ' faster']);
    if (id === 'barracks') more.push(['Guard damage nearby', '+' + pct(mt - 1)], ['Damage guards take nearby', '-' + pct(1 - D.GUARD_COVER)], ['Resting guards recover', pct(D.BARRACKS_MEND * mt) + ' a second']);
    more.push(['If it falls, those inside lose', pct(D.FALL) + ' of their health']); for (const t of ['goblin', 'orc', 'troll', 'ram']) more.push([D.ENEMIES[t].name + ' hits to break', hitsOnWall(r, b ? b.hp : max, t)]);
    if (b && b.lvl < D.POST_MAX) more.push(['Upgrade cost', fmt(D.upgradeCost(id, lvl)) + ' supplies']);
  }
  if (B.kind === 'tower') more.push(...fights(r, id, B, lvl, shop));
  if (b && B.kind === 'tower' && b.lvl < D.TOWER_MAX) more.push(['Next level', id === 'shrine' ? '+' + pct(D.shrineBonus(lvl + 1, shop) * (B.income || 1)) + ' income' : id === 'banner' ? '+' + pct(D.bannerHaste(lvl + 1, shop)) + ' speed' : fmt(r.force(id, B, lvl + 1)) + ' damage'], ['Upgrade cost', fmt(D.upgradeCost(id, lvl)) + ' supplies']);
  if (D.EVOLVE[id] && !b?.evo) more.push(['Evolves into', D.EVOLVE[id].name], ['Needs', (r.knows(id) ? '' : lockShort('evo-' + id) + ', then ') + `level ${D.EVOLVE_LV} and ${fmt(D.evolveCost(id))} supplies`]);
  const note = !r.unlocked(id) ? 'Unlock: ' + lockText(B.lock) : B.kind === 'wall' ? 'Trolls, rams and warlords break straight through walls. The rest look for a gap first. An upgraded wall keeps standing while builders bring it up to its new strength. New and rebuilt walls start at the best level you have reached this siege, or as high as supplies allow.'
    : B.kind === 'post' ? `${B.crew ? D.JOBS[B.crew].name + ' go there by themselves in battle' + (r.hasJob(B.crew) ? r.jobs[B.crew] ? '. ' : ', but you have none yet: add one under People. ' : ', once you unlock that job. ') : ''}Needs no tower permit. You can have ${B.cap}.` : B.kind === 'trap' ? 'Enemies cannot damage it, and it needs no tower permit.' : `Uses a tower permit. ${B.one ? 'You can have one' : 'You can have two'} of these.`;
  return { title: B.name, img: B.img || id, desc: B.desc + joins(B), rows, more, note };
}

function spec(r, id, home) {
  const W = D.WEAPONS[id], own = r.cfg.weapons[id], d = id === 'chain' ? r.S.damage * r.S.magic : r.S.spell, w = k => W.tracks[k].val(own?.[k] || 0), more = [];
  const rows = Object.entries(W.tracks).map(([k, T]) => { const l = own?.[k] || 0; return [`${T.name} · Lv ${l}`, T.f(T.val(l)) + (l < D.WEAPON_MAX ? ` → ${T.f(T.val(l + 1))}` : ' (max)')]; });
  if (['fireball', 'nova', 'meteor', 'vortex', 'chain'].includes(id)) more.push(['Kind of damage', D.KINDS[D.kindOf(id)]]);
  if (id === 'fireball') more.push(['Damage to each enemy', fmt(d * w('power'))]);
  if (id === 'nova') more.push(['Damage to each enemy', fmt(d * w('power'))], ['Reach', rings(r.S.range)]);
  if (id === 'meteor') more.push(['Damage per meteor', fmt(d * w('power'))], ['All meteors', fmt(d * w('power') * w('count'))]);
  if (id === 'vortex') more.push(['Damage per second', fmt(d * w('power'))], ['Whole cast', fmt(d * w('power') * w('dur'))]);
  if (id === 'chain') more.push(['Damage per leap', fmt(d * w('power'))]);
  if (W.aim) more.push(['Can be aimed up to', rings(r.reach())]);
  if (W.tracks.dur) more.push(['Active', pct(Math.min(1, w('dur') / w('cd'))) + ' of the time at best']);
  if (!home && r.timers[id] > 0) more.push(['Ready in', Math.ceil(r.timers[id]) + 's']);
  const h = D.helper(id); if (h) { const b = r.grid.find(b => b?.type === h), B = b?.B || D.BUILD[h]; more.push(['Tower that joins in', B.name]); if (id === 'chain') more.push(['Chance with your obelisks', pct(r.stormChance())]); }
  return { title: W.name, img: W.img, desc: W.desc + (h ? ` With a ${D.BUILD[h].name}: ${D.BUILD[h].joins}` : ''), rows, more, note: own ? 'Upgraded with runes between sieges, up to level 10.' + (W.passive ? '' : ' Cooldowns only run down during battle.') : 'Unlock: ' + lockText('sp-' + id) };
}

function card(r, id, home, copies, grown = 0, found = {}) {
  const C = D.CARDS[id], l = D.cardLevel(copies), top = D.CARD_COPIES.length, rows = [['Level', `${l} of ${top}`], ['Found', copies + (copies === 1 ? ' time' : ' times')]];
  if (l < top) rows.push(['Next level at', D.CARD_COPIES[l] + ' found']);
  else rows.push(['Mastery', grown || 'None yet']);
  return { title: C.name, img: C.img, desc: C.d(C.v(l + grown * D.MASTERY.step)), rows, more: Array.from({ length: top }, (_, i) => [`Level ${i + 1}${i + 1 === l && !grown ? ' (now)' : ''}`, C.d(C.v(i + 1))]), note: `${D.RARITY[C.rar]} relic.${Object.values(D.SETS).filter(s => s.of.includes(id)).map(s => ` Part of ${s.name}, with ${s.of.filter(r => r !== id).map(r => found[r] ? D.CARDS[r].name : 'a relic you have not found yet').join(' and ').replace('a relic you have not found yet and a relic you have not found yet', 'two relics you have not found yet')}.`).join('')} Works only while it is set by the crystal, from the start of your next siege.` };
}

function job(r, id) {
  const J = D.JOBS[id], pc = v => '+' + pct(v), rows = [['Working', r.jobs[id]], ['Lost this siege', r.fell[id]], ['Health of a recruit', fmt(r.S.grit * J.tough)], ['Drops carried per trip', J.carry]], more = [];
  if (J.mult) more.push(['Kind of damage', D.KINDS[D.kindOf(id === 'bowman' ? 'bow' : id)]], [J.blast ? 'Damage per flask, to a group' : 'Damage per hit', fmt(r.S.damage * r.S.drill * J.mult)], ['Strikes every', secs(J.cd)], ['Range', rings(J.range)]);
  if (id === 'builder') more.push(['Repairs in battle', pct(D.REPAIR) + ' of strength a second'], ['Between waves', D.CALM_WORK + '× faster']);
  if (id === 'gatherer') more.push(['Supplies from what they carry', pc(D.HAUL)], ['Stays away from enemies', 'within ' + rings(D.WARY)]);
  if (id === 'apprentice') more.push(['Tower they are stationed in', pc(D.CREW) + ' power'], ['Room per tower', '1, or 2 once evolved'], ['All specials recharge', pc(D.FOCUS) + ' faster each']);
  if (id === 'healer') more.push(['Mends each second', pct(D.HEAL) + ' of full health'], ['Salve per wave', pct(D.SALVE) + ' of one person\'s health']);
  for (const [n, w] of D.RANKS.slice(1)) more.push([`${n}, after ${w} waves`, `${pc(D.RANK_GAIN * D.rankOf({ waves: w }))} health and skill`]);
  const hits = t => hitsOnFolk(r, t, J.tough); for (const t of ['goblin', 'wolf', 'orc', 'archer']) more.push([D.ENEMIES[t].name + ' hits to kill', hits(t)]);
  return { title: J.name, img: J.img, desc: J.desc + '.', rows, more, note: r.hasJob(id) ? `Anyone below ${pct(D.BADLY_HURT)} health takes shelter on their own. ${id === 'gatherer' ? 'After a wave everyone collects what is left on the ground, but only gatherers get the extra 50%.' : 'Between waves, everyone helps collect drops.'}` : 'Unlock: ' + lockText(J.lock) };
}

function enemy(r, e) {
  const E = e.E, rows = [['Health', `${fmt(e.hp)} of ${fmt(e.max)}`], ['Hits the castle for', fmt(e.dmg * D.castleHit(r.tier) * (1 - r.S.armor))], ['Hits walls for', fmt(e.dmg * E.siege * D.siegeOf(r.tier, r.wave) * (1 - r.S.armor))], ['Hits people for', fmt(e.E.dmg * D.peopleHit(r.wave, r.tier))]];
  const T = D.TRAITS[e.trait]; if (e.guard > 0) rows.splice(1, 0, ['Shield', `${fmt(e.guard)} of ${fmt(e.shield)}`]);
  const speed = E.spd > 40 ? 'Very fast' : E.spd > 22 ? 'Quick' : E.spd > 16 ? 'Steady' : 'Slow';
  return { title: e.lamp ? 'Lamp Thief' : T && e.trait !== 'caller' && !(e.trait === 'shield' && !(e.guard > 0)) ? `${T.name} ${E.name}` : T ? (e.trait === 'caller' ? T.name : E.name) : E.name, img: E.img, foe: true, desc: e.lamp ? `A goblin with one of the castle's lights. Defeat it to win back ${D.FEST.thief} flames.` : T && !(e.trait === 'shield' && !(e.guard > 0)) && !e.risen ? T.tell : E.tell || E.smash && 'Heads straight for the tower and breaks whatever is in the way.' || (E.shoot ? 'Shoots people, walls and towers as it advances, and the castle once close.' : 'Looks for a gap in your walls, and chases people caught outside.'),
    rows, note: D.wardText(r.tier) && r.wave >= D.WARD[0] ? D.landName(r.tier) + ': every enemy here ' + D.wardText(r.tier).replace('Shrugs', 'shrugs').replace('. Weak', ', but is weak') + (r.wave < D.WARD[1] ? ` This grows until wave ${D.WARD[1]}.` : '') : undefined, more: [['Speed', speed], ...(E.hunt ? [['Spots people from', rings(E.hunt)]] : []), ['Drops', fmt(E.mana * D.waveMana(e.wave) * r.S.manaMult) + ' supplies']] };
}

function castle(r) {
  const S = r.S;
  return { title: "The Wizard's Tower", img: D.keepFor(r.tier).img, desc: 'If it falls, the siege is over. The wizard shoots at the nearest enemy in range.',
    rows: [['Health', `${fmt(r.hp)} of ${fmt(S.health)}`], ['Repair', S.regen.toFixed(1) + '/s in battle'], ['Damage blocked', pct(S.armor)]],
    more: [['Bolt damage', fmt(S.damage * S.aim)], ['Bolts per second', S.speed.toFixed(2)], ['Overcharge', `${pct(S.crit)} for ×${S.critMult.toFixed(2)}`], ['Damage per second', fmt(S.damage * S.aim * S.speed * critAvg(S))], ['Range', rings(S.range)]] };
}

function phoenix(r) {
  const p = r.tally.phoenix, l = r.card('phoenix'), used = r.usedPhoenix;
  return { title: 'Phoenix', img: 'phoenix', desc: used ? 'The phoenix brought your tower back, and its fire still burns: everything you have hits harder until this siege ends.' : 'Ready. The first time your tower falls, the phoenix brings it back at full health and throws every enemy outward.',
    rows: [[used ? 'Damage now' : 'Damage after that, all siege', '+' + pct(D.PHOENIX.might(l))], ['Nothing can hurt the tower for', secs(D.PHOENIX.safe(l))], ...(p ? [['Rose at', 'wave ' + p.wave]] : [])], note: 'Works once per siege. Higher relic levels make both stronger.' };
}

export const info = { stat, build, evo, spec, card, job, enemy, castle, phoenix };
