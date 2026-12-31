// All tunable game numbers live here. No drawing, no saving.
export const SAVE_EVERY = 3; // seconds between saves during a siege
export const VERSION = '1.78'; // shown in the game; tools/publish.sh raises it
export const RELEASE = 78; // counts every update ever: cloud saves and file addresses compare this one

// The world is a set of rings around the wizard's tower at (0, 0). Each ring is cut into slots about CS wide.
// Slot 0 of a ring points north and they run clockwise. Cell 0 is the castle itself; buildable rings start at 2.
export const CS = 32, MAXLAND = 8, MID = MAXLAND + 6;
export const KEEP_R = 42;                    // enemies this close to the middle attack the castle
export const WIZ = { x: 0, y: 0 };
export const SLOTS = [1, 0], START = [0, 1]; // per ring: how many slots, and the number of its first cell
const RING = [0], SPOT = [{ x: 0, y: 0, a: 0 }];
for (let k = 2; k <= MID; k++) {
  const n = SLOTS[k] = 4 * Math.round(Math.PI * k / 2); START[k] = RING.length; // a multiple of 4, so every side has a middle slot
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; RING.push(k); SPOT.push({ x: Math.sin(a) * k * CS, y: -Math.cos(a) * k * CS, a }); }
}
export const CELLS = RING.length;
export const ring = c => RING[c];
export const cellPos = c => ({ x: SPOT[c].x, y: SPOT[c].y });
export const cellAngle = c => SPOT[c].a;     // clockwise from north
export const slot = (k, i) => START[k] + ((i % SLOTS[k]) + SLOTS[k]) % SLOTS[k];
export const cellAt = (x, y) => {
  const k = Math.round(Math.hypot(x, y) / CS);
  return k < 2 ? 0 : k > MID ? -1 : slot(k, Math.round(Math.atan2(x, -y) / (Math.PI * 2) * SLOTS[k]));
};
// Cells that share an edge: both neighbours in the ring, and whatever lies in front and behind.
export const NEAR = RING.map((k, c) => {
  if (!c) return Array.from({ length: SLOTS[2] }, (_, i) => slot(2, i));
  const i = c - START[k], out = [slot(k, i - 1), slot(k, i + 1)];
  if (k === 2) out.push(0);
  for (const q of [k - 1, k + 1]) if (q >= 2 && q <= MID) {
    const at = i / SLOTS[k] * SLOTS[q], half = (SLOTS[q] / SLOTS[k] + 1) / 2;
    for (let j = Math.ceil(at - half); j <= at + half; j++) if ((half - Math.abs(j - at)) / SLOTS[q] > 0.29 / Math.max(SLOTS[k], SLOTS[q])) out.push(slot(q, j)); // skip slivers too thin to walk through
  }
  return out;
});
// Saves from before the rings used square tiles, 29 to a row.
export const fromSquare = c => {
  const x = c % 29 - 14, y = Math.floor(c / 29) - 14, k = Math.max(Math.abs(x), Math.abs(y));
  return k < 2 ? 0 : slot(k, Math.round(Math.atan2(x, -y) / (Math.PI * 2) * SLOTS[k]));
};

// Sides the enemy attacks from, and the wave each one opens.
export const FRONTS = [{ name: 'north', x: 0, y: -1, w: 1 }, { name: 'east', x: 1, y: 0, w: 8 }, { name: 'west', x: -1, y: 0, w: 16 }, { name: 'south', x: 0, y: 1, w: 26 }];
export const fronts = w => FRONTS.filter(f => f.w <= w);
// The wizard's tower grows with the tier. tip: its crystal, where bolts and specials come from.
// Each is one open platform with a magic circle, where the wizard stands (mage), and claws that hold the crystal over his head.
// From the picture: its height, the middle of the circle, and where the crystal hovers.
const AURA = [null, null, '#6cc4f5', '#ff8a4a', '#b45cff', '#ffe9a0']; // the light around the wizard, who looks mightier in each tower
export const KEEPS = [[125, 48, 11, 0.85, 'crystal'], [161, 55, 15, 0.8], [160, 55, 15, 0.83], [162, 55, 15, 0.86], [161, 55, 15, 0.9], [161, 55, 15, 0.94]].map(([h, floor, gem, size, crystal = 'crystal2'], i) => {
  const at = y => 42 - (h - y) * size; return { img: i ? 'keep' + (i + 1) : 'keep', who: i ? 'mage' + (i + 1) : 'mage', aura: AURA[i], size, h, floor, gem, crystal, tip: { x: 0, y: at(gem) }, circle: at(floor), mage: at(floor + 3) };
});
const LOOK = [0, 1, 2, 3, 3, 4, 4, 5, 5, 5]; // which tower each tier gets
export const keepFor = tier => KEEPS[LOOK[Math.max(1, Math.min(LOOK.length, tier)) - 1]];
// The Phoenix card, by level: seconds nothing can hurt the tower once it is back, then extra damage from everything for the rest of the siege.
export const PHOENIX = { safe: l => 4 + l, might: l => +(0.3 + 0.2 * l).toFixed(2) };
export const spawnDist = land => (land + 5) * CS;

export const pct = v => (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%';
const fine = v => +(v * 100).toFixed(1) + '%'; // relics grow in small steps
const num = v => fmt(v);

export function fmt(v) {
  if (!isFinite(v)) return '∞';
  if (v < 0) return '-' + fmt(-v);
  if (v < 10) return (Math.round(v * 10) / 10).toString();
  if (v < 1000) return Math.floor(v).toString();
  const u = ['K', 'M', 'B', 'T', 'q', 'Q', 's', 'S', 'O', 'N'];
  let i = -1;
  while (v >= 999.5 && i < u.length - 1) { v /= 1000; i++; }
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + u[i];
}

// run: [first supply cost, growth] while playing. shop: [first gold cost, growth] in the Keep.
// The value depends on the Keep level + levels bought in the run.
// The rooms of the Keep, top to bottom. A room's upgrades are the STATS with its name as their tab; the Loft holds the buildings.
export const endless = id => STATS[id].max >= 999; // in practice these have no last level
// Thanks for written feedback: more the first time, then once a week. The same whether it is praise or not.
export const NOTE_PAY = { first: 50, again: 20, days: 7, min: 15 };
export const siphon = l => 0.004 * l, aim = l => 1 + 0.015 * l; // Mending Stone: share of bolt damage that heals the castle. Far Sight: how much harder bolts hit
export const ROOMS = {
  spire: { name: 'The Spire', sub: "Your wizard's bolts", say: 'Your wizard studies here. Pick something to teach him.', verb: 'Study' },
  stone: { name: 'The Stoneworks', sub: 'The tower, walls and land', say: 'The masons plan stronger stone. Pick what they work on.', verb: 'Build', who: 'builder' },
  loft: { name: "The Builders' Loft", sub: 'Towers and shelters', say: 'Every building you own, and what makes it stronger for good.', who: 'apprentice' },
  hall: { name: 'The Great Hall', sub: 'Your people', say: 'Your people eat and train here. Pick how to look after them.', verb: 'Train', who: 'guard' },
  vault: { name: 'The Vault', sub: 'Supplies and gold', say: 'Everything you carry home ends up here. Pick how to make it grow.', verb: 'Invest', who: 'gatherer' },
};
export const STATS = {
  damage:   { tab: 'spire', name: 'Bolt Power', desc: 'Damage of each of the wizard\'s bolts. Archers, towers and specials all scale from it too.', max: 999, val: l => 3 * (1 + 0.3 * l) * Math.pow(1.015, l), f: num, run: [5, 1.085], shop: [10, 1.085] },
  speed:    { tab: 'spire', name: 'Quick Casting', desc: 'Bolts fired per second.', max: 80, val: l => 1 + 0.05 * l, f: v => v.toFixed(2) + '/s', run: [8, 1.12], shop: [15, 1.115], lock: 'up-speed' },
  crit:     { tab: 'spire', name: 'Focus', desc: 'Chance for a bolt to overcharge and hit much harder. Specials grow stronger with it too.', max: 60, val: l => 0.02 + 0.01 * l, f: pct, run: [8, 1.11], shop: [20, 1.11], lock: 'up-crit' },
  critMult: { tab: 'spire', name: 'Overcharge', desc: 'How hard an overcharged bolt hits. Specials grow stronger with it too.', max: 150, val: l => 1.5 + 0.07 * l, f: v => '×' + v.toFixed(2), run: [8, 1.09], shop: [20, 1.09], lock: 'up-crit' },
  range:    { tab: 'spire', name: 'Far Sight', desc: 'How far the wizard can shoot, and how true: bolts and specials hit harder too.', max: 50, val: l => 150 + 1.8 * l, f: v => v.toFixed(0), run: [10, 1.1], shop: [25, 1.12], lock: 'up-drill' },
  multi:    { tab: 'spire', name: 'Split Bolt', desc: 'Chance for a bolt to split and strike 3 targets.', max: 50, val: l => 0.01 * l, f: pct, run: [25, 1.12], shop: [80, 1.12], lock: 'multi' },
  bounce:   { tab: 'spire', name: 'Leaping Bolt', desc: 'Chance for a bolt to leap on to 2 more enemies.', max: 50, val: l => 0.02 * l, f: pct, run: [40, 1.12], shop: [150, 1.12], lock: 'bounce' },

  drill:    { tab: 'hall', name: 'Combat Training', desc: 'Damage of your archers, guards, alchemists and apprentices, as a share of the wizard\'s.', max: 60, val: l => 0.4 + 0.02 * l, f: pct, run: [10, 1.1], shop: [20, 1.11], lock: 'up-drill' },

  health:   { tab: 'stone', name: 'Castle Health', desc: 'How much punishment the castle can take once the enemy reaches the tower.', max: 999, val: l => 25 * (1 + 0.6 * l) * Math.pow(1.025, l), f: num, run: [5, 1.085], shop: [10, 1.085] },
  masonry:  { tab: 'stone', name: 'Masonry', desc: 'Strength of every wall and tower you place.', max: 999, val: l => (1 + 0.3 * l) * Math.pow(1.015, l), f: v => '×' + v.toFixed(2), run: [6, 1.085], shop: [10, 1.085], lock: 'up-mason' },
  grit:     { tab: 'hall', name: 'Villager Health', desc: 'How many blows your people can take. Wounds last until someone mends them.', max: 999, val: l => 8 * (1 + 0.25 * l), f: num, run: [5, 1.085], shop: [10, 1.085], lock: 'up-folk' },
  regen:    { tab: 'stone', name: 'Mending Stone', desc: 'Mends the castle every second, and a little more with every bolt that hits.', max: 999, val: l => 0.3 * l * Math.pow(1.03, l), f: v => num(v) + '/s', run: [6, 1.09], shop: [12, 1.09], lock: 'up-mason' },
  armor:    { tab: 'stone', name: 'Runed Stone', desc: 'Runes that block a share of the damage to the castle, walls and towers.', max: 100, val: l => 0.006 * l, f: pct, run: [12, 1.08], shop: [30, 1.08], lock: 'up-armor' },
  thorns:   { tab: 'stone', name: 'Briar Walls', desc: 'Thorns grow over the stone: attackers lose this much of their full health per hit. Bosses take a quarter.', max: 50, val: l => 0.004 * l, f: pct, run: [30, 1.12], shop: [80, 1.12], lock: 'thorns' },

  hands:    { tab: 'hall', name: 'Swift Hands', desc: 'How fast your people walk, carry, build and repair.', max: 60, val: l => 1 + 0.03 * l, f: v => '×' + v.toFixed(2), run: [12, 1.1], shop: [25, 1.1], lock: 'hands' },
  folk:     { tab: 'hall', name: 'Villagers', desc: 'People you can put to work, as builders, archers, guards and more.', max: 17, val: l => 3 + l, f: v => v, run: [50, 1.75], shop: [120, 1.9], lock: 'up-folk' },
  land:     { tab: 'stone', name: 'Land', desc: 'How far from the tower you can build. The view widens with it.', max: MAXLAND - 3, val: l => 3 + l, f: v => v - 1 + ' rings', run: [45, 2], shop: [250, 3.2], lock: 'up-land' },
  manaKill: { tab: 'vault', name: 'Plunder', desc: 'How much every enemy drops.', max: 150, val: l => 1 + 0.03 * l, f: v => '×' + v.toFixed(2), run: [8, 1.1], shop: [15, 1.1], lock: 'up-supply' },
  manaWave: { tab: 'vault', name: 'Wave Supplies', desc: 'Supplies when a wave is beaten.', max: 150, val: l => 6 + 5 * l, f: num, run: [10, 1.1], shop: [15, 1.1], lock: 'up-supply' },
  goldKill: { tab: 'vault', name: 'Tribute', desc: 'Multiplies all gold you earn.', max: 150, val: l => 1 + 0.02 * l, f: v => '×' + v.toFixed(2), run: [15, 1.12], shop: [25, 1.1], lock: 'up-gold' },
};

export const cost = ([b, g], n) => Math.ceil(b * Math.pow(g, n));

// Everything you can place. kind wall: blocks the way. trap: enemies walk over it. tower: fights, and needs a tower permit.
// hp is multiplied by Masonry. Damage (mult) is a share of the wizard's own damage, so nothing goes stale.
// path: how strongly ordinary enemies prefer walking around it. work: seconds for one builder.
export const BUILD = {
  // One wall, four stages (see WALLS). The later ones are upgrades, never bought on their own, and share the first one's Workshop bonus.
  palisade: { kind: 'wall', name: 'Wall', stage: 'Logs', desc: 'Starts as logs, then goes up to iron-bound wood, stone and runes. Leave a gap and most of the horde will squeeze through it.', build: 2, grow: 1.03, shop: [60, 1.3], hp: 36, path: 4, work: 2 },
  timber:   { kind: 'wall', stageOf: 'palisade', name: 'Reinforced Wall', stage: 'Reinforced', desc: 'Logs bound in iron. Twice as tough as plain ones.', build: 4, grow: 1.03, shop: [45, 1.3], hp: 72, path: 5, work: 3, lock: 'timber' },
  stone:    { kind: 'wall', stageOf: 'palisade', name: 'Stone Wall', stage: 'Stone', desc: 'Four times as tough as logs.', build: 9, grow: 1.03, shop: [60, 1.3], hp: 145, path: 7, work: 4, lock: 'stone' },
  runewall: { kind: 'wall', stageOf: 'palisade', name: 'Rune Wall', stage: 'Runes', desc: 'Eight times as tough as logs, and burns whatever strikes it.', build: 25, grow: 1.03, shop: [400, 1.3], hp: 290, path: 9, work: 6, lock: 'runewall', burn: 0.6 },
  spikes:   { kind: 'trap', name: 'Spike Pit', img: 'spikes', desc: 'Hurts and slows everything standing on it. Best in a gap, or right outside a wall, where enemies stop to hack at it.', build: 9, grow: 1.06, shop: [40, 1.35], mult: 0.55, slow: 0.3, work: 3, lock: 'spikes' },
  // Shelters for your people. They need no tower permit. room: how many fit at level 1. cap: how many you can have.
  watch:    { kind: 'post', name: 'Archer Tower', img: 'watch', desc: 'Archers, alchemists and spare apprentices climb up by themselves. Up there they see farther, hit harder and cannot be touched until the tower falls.', build: 14, grow: 1.45, shop: [60, 1.35], hp: 90, path: 6, work: 5, room: 2, cap: 4, far: 1.3, lock: 'watch' },
  bunker:   { kind: 'post', name: 'Bunker', img: 'bunker', desc: 'Anyone but a guard runs inside when an enemy gets close, and goes back to work once it is clear. Fighters shoot out through the slits. Supplies can be dropped off here too.', build: 18, grow: 1.6, shop: [80, 1.35], hp: 190, path: 7, work: 6, room: 3, cap: 3, lock: 'bunker' },
  // Workplaces: each makes one job better at what it does (crew), from safety.
  tent:     { kind: 'post', name: "Medic's Tent", img: 'tent', crew: 'healer', desc: 'Healers inside mend everyone within range without leaving it, and never run out of salve there. The badly hurt come here to recover.', build: 24, grow: 1.6, shop: [120, 1.35], hp: 120, path: 6, work: 6, room: 3, cap: 2, range: 130, lock: 'tent' },
  den:      { kind: 'post', name: "Alchemist's Den", img: 'den', crew: 'bomber', desc: 'Alchemists throw from here: farther, harder and wider, and their flasks leave the ground burning.', build: 32, grow: 1.6, shop: [150, 1.35], hp: 120, path: 6, work: 7, room: 2, cap: 2, far: 1.35, wide: 1.35, fire: 0.3, fireT: 3, lock: 'den' },
  yard:     { kind: 'post', name: "Mason's Yard", img: 'yard', crew: 'builder', desc: 'In battle, builders inside repair everything within range without going near the fighting, and faster.', build: 28, grow: 1.6, shop: [140, 1.35], hp: 140, path: 6, work: 7, room: 2, cap: 2, range: 130, lock: 'yard' },
  barracks: { kind: 'post', name: 'Barracks', img: 'barracks', crew: 'guard', desc: 'Guards within range hit harder and take a third less damage. Badly hurt guards rest inside, recover quickly and go back out.', build: 30, grow: 1.6, shop: [150, 1.35], hp: 220, path: 7, work: 7, room: 3, cap: 2, range: 150, lock: 'barracks' },
  // Every tower is paired with one of the wizard's specials (with): it does a small version of it on its own, and joins in when you cast it (joins).
  // The ids are older than the pairing, and saves use them, so they stay.
  ballista: { kind: 'tower', name: 'Flame Tower', img: 'flame', lock: 'ballista', with: 'fireball', desc: 'Throws small fireballs.', joins: 'It hurls one of its own at your target too, from any distance.', build: 30, shop: [50, 1.35], range: 130, cd: 1.9, mult: 1.5, blast: 26 },
  frost:    { kind: 'tower', name: 'Frost Crystal', img: 'frost', with: 'nova', desc: 'Chills and slows everything near it, and now and then freezes it solid for a moment.', joins: 'It bursts with a nova of its own, so the freeze reaches farther than the wizard can.', build: 50, shop: [80, 1.35], range: 80, cd: 1, mult: 0.25, freeze: 0.6, every: 7, burst: 1.5, lock: 'frost' },
  bombard:  { kind: 'tower', name: 'Meteor Spire', img: 'meteorspire', with: 'meteor', desc: 'Calls down a meteor on the thickest crowd it can reach.', joins: 'It adds 2 meteors to the storm.', build: 80, shop: [150, 1.35], range: 150, cd: 3.2, mult: 2.0, blast: 36, extra: 2, lock: 'bombard' },
  cauldron: { kind: 'tower', name: 'Rift Well', img: 'well', with: 'vortex', desc: 'Opens small rifts that drag enemies together. Anything caught in a rift takes 15% more damage.', joins: 'It opens a second full rift on another group.', build: 110, shop: [300, 1.35], range: 115, cd: 5, mult: 1.1, blast: 36, lasts: 2.5, weak: 0.15, lock: 'cauldron' },
  shrine:   { kind: 'tower', name: 'Dragon Shrine', img: 'shrine', with: 'golden', desc: 'Never attacks. Raises all gold and supplies earned.', joins: 'Harvest Moon lasts 3s longer, and enemies drop 50% more supplies during it.', build: 100, shop: [500, 1.35], range: 0, cd: 0, mult: 0, longer: 3, bounty: 0.5, lock: 'shrine', one: true },
  obelisk:  { kind: 'tower', name: 'Storm Obelisk', img: 'obelisk', with: 'chain', desc: 'Strikes with leaping lightning. Any lightning passing within its range jumps through it and leaps on.', joins: 'It makes Stormcall strike more often, leap farther and hit one more enemy.', build: 160, shop: [600, 1.35], range: 130, cd: 1.9, mult: 1.2, leaps: 4, relay: 3, chance: 0.05, more: 1, farther: 20, lock: 'obelisk' },
  banner:   { kind: 'tower', name: 'Guardian Banner', img: 'banner', with: 'ward', desc: 'Never attacks. Shields the walls, towers and people near it, and makes towers and archers there attack faster.', joins: 'The ward lasts 2s longer, and attacks near the banner speed up even more until it ends.', build: 120, shop: [900, 1.35], range: 140, cd: 0, mult: 0, longer: 2, lock: 'banner' },
  colossus: { kind: 'tower', name: 'Arcane Colossus', img: 'colossus', with: '*', desc: 'A stone guardian as tough as a wall. Its fists smash, stun and throw back everything close by. Place it where the fighting is.', joins: 'It slams the ground at once, twice as hard and much wider.', build: 260, shop: [2500, 1.35], range: 66, cd: 2, mult: 7, hp: 1200, work: 10, lock: 'colossus', one: true },
};
for (const id in BUILD) if (BUILD[id].kind === 'tower') BUILD[id] = { hp: 60, path: 6, work: 5, ...BUILD[id] };
// What a tower can turn into, once a tier has taught it: a one-time payment on a tower of EVOLVE_LV, lasting until the siege ends.
// Anything not listed here stays as it was in BUILD. by: its name in the recap.
export const EVOLVE_LV = 5, EVOLVE_HP = 3;
export const EVOLVE = {
  ballista: { name: 'Inferno Spire', img: 'inferno', desc: 'Bigger, white-hot fireballs that leave the ground burning and do triple damage to trolls, rams and warlords.', joins: 'It hurls a huge fireball of its own at your target, and the ground there burns.', range: 160, mult: 2, blast: 36, giant: 3, fire: 0.25, fireT: 3 },
  frost:    { name: 'Winter Heart', img: 'winterheart', desc: 'Freezes everything near it every few seconds. Enemies killed while frozen shatter and hurt those around them.', joins: 'It bursts with a great nova of its own, and everything it freezes can shatter.', range: 100, mult: 0.6, freeze: 1.3, every: 5, shatter: 4 },
  bombard:  { name: 'Starfall Spire', img: 'starfall', desc: 'Far bigger meteors that leave the ground burning.', joins: 'It adds 4 meteors to the storm.', range: 165, mult: 2.8, blast: 52, fire: 0.3, fireT: 4, extra: 4 },
  cauldron: { name: 'Void Maw', img: 'maw', desc: 'Wider rifts that slam shut with a blast. Anything caught in a rift takes 30% more damage.', joins: 'It opens a second full rift on another group, and that one slams shut too.', range: 135, cd: 4.5, mult: 1.5, blast: 48, lasts: 3, weak: 0.3, collapse: 3 },
  obelisk:  { name: 'Tempest Spire', img: 'tempest', desc: 'Lightning that leaps farther and stuns. Any lightning passing within its range jumps through it, stuns, and leaps on for longer.', joins: 'It makes Stormcall strike much more often, leap farther and hit 2 more enemies.', range: 150, mult: 2, leaps: 7, leap: 90, stun: 0.6, relay: 5, chance: 0.08, more: 2, farther: 30 },
  shrine:   { name: 'Dragon Roost', img: 'roost', desc: 'A dragon flies out to breathe fire on the thickest crowd. Raises gold and supplies even more.', joins: 'Harvest Moon lasts 5s longer, enemies drop twice the supplies, and the dragon hunts twice as often.', range: 230, cd: 7, mult: 2, income: 1.5, longer: 5, bounty: 1 },
};
EVOLVE.watch = { name: 'Stone Turret', img: 'turret', desc: 'A turret of the same dark stone as your keep. It is three times as tough and has room for two more, who shoot farther and hit half as hard again from up there.', room: 4, far: 1.5, strong: 1.5 };
EVOLVE.spikes = { name: 'Molten Pit', img: 'lava', desc: 'Spikes in molten rock. Twice the damage, slows more, and burns away a share of whatever health an enemy started with, so it hurts trolls and warlords as well as goblins.', mult: 1.1, slow: 0.4, share: 0.02 };
for (const id in EVOLVE) EVOLVE[id] = { ...BUILD[id], ...EVOLVE[id] };
export const formOf = (type, evo) => evo ? EVOLVE[type] : BUILD[type];
export const evolveCost = t => BUILD[t].build * 5;
// How much of the special's power a tower brings when it joins in, and what the special's own Damage upgrades add to the tower's attacks.
export const echoShare = (lvl, shop, evo) => Math.min(1.5, 0.5 + 0.04 * (lvl - 1) + 0.01 * shop) * (evo ? 1.5 : 1);
export const LINK = 0.06;
export const helper = special => Object.keys(BUILD).find(id => BUILD[id].with === special);
export const bannerGuard = (lvl, shop) => Math.min(0.5, 0.2 + 0.01 * (lvl - 1) + 0.005 * shop), WARD_HASTE = 1.5;
export const bannerHaste = (lvl, shop) => Math.min(1.5, 0.5 + 0.03 * (lvl - 1) + 0.01 * shop);
export const WAS = { giantslayer: 'inferno', dragonfire: 'starfall', plague: 'maw' }; // in sieges saved before version 13, by the names their damage was recorded under
export const sourceName = k => k === 'imp' ? 'Their own bombs' : (BUILD[k] || WEAPONS[k] || JOBS[k] || Object.values(EVOLVE).find(f => f.img === k)).name;
export const shopPower = shop => 1 + 0.12 * shop;
export const towerPower = (lvl, shop) => (1 + 0.3 * (lvl - 1)) * shopPower(shop);
export const upgradeCost = (t, lvl) => Math.ceil(BUILD[t].kind === 'post' ? BUILD[t].build * 1.5 * Math.pow(1.7, lvl) : BUILD[t].build * 0.6 * Math.pow(1.32, lvl));
export const frostSlow = (lvl, shop) => Math.min(0.6, 0.25 + 0.015 * (lvl - 1) + 0.01 * shop);
export const shrineBonus = (lvl, shop) => 0.12 + 0.03 * (lvl - 1) + 0.02 * shop;
export const WALLS = ['palisade', 'timber', 'stone', 'runewall'], nextWall = t => WALLS[WALLS.indexOf(t) + 1];
export const isWall = t => BUILD[t].kind === 'wall', sameKind = (a, b) => a === b || !!a && !!b && isWall(a) && isWall(b);
export const CHOICES = Object.keys(BUILD).filter(id => !BUILD[id].stageOf); // what the player can place
export const GUARD_COVER = 0.67, BARRACKS_MEND = 0.06; // damage guards near a barracks still take; health mended a second inside one
export const TOWER_MAX = 25;
export const maxLv = t => BUILD[t].kind === 'post' ? POST_MAX : BUILD[t].kind === 'wall' ? 1 : TOWER_MAX;

// Jobs for the castle folk. tough: share of Villager Health. carry: drops per trip. shoots: can use an archer tower.
export const JOBS = {
  builder:    { name: 'Builders', one: 'Builder', img: 'builder', tough: 1, carry: 2, desc: 'Raise walls, and repair them mid-battle' },
  bowman:     { name: 'Archers', one: 'Archer', img: 'bowman', tough: 1, carry: 2, shoots: true, range: 125, cd: 1, mult: 1, desc: 'Shoot from behind the outer walls, or from an archer tower' },
  gatherer:   { name: 'Gatherers', one: 'Gatherer', img: 'gatherer', tough: 1, carry: 5, desc: 'Get 50% more out of everything they carry home, and bring in supplies during battle' },
  guard:      { name: 'Guards', one: 'Guard', img: 'guard', tough: 3.5, carry: 2, range: 40, cd: 1, mult: 1.6, lock: 'job-guard', desc: 'Hold the gaps and draw enemies away from the others. Their spears reach over a wall' },
  apprentice: { name: 'Apprentices', one: 'Apprentice', img: 'apprentice', tough: 0.8, carry: 2, shoots: true, range: 120, cd: 1.4, mult: 0.8, lock: 'job-apprentice', desc: 'Stationed in your magic towers to make them stronger. With no tower free, they fight with sparks' },
  healer:     { name: 'Healers', one: 'Healer', img: 'healer', tough: 1, carry: 2, lock: 'job-healer', desc: 'Mend wounded people, in battle and between waves, until their salve runs out' },
  bomber:     { name: 'Alchemists', one: 'Alchemist', img: 'bomber', tough: 1, carry: 2, shoots: true, range: 110, cd: 2.4, mult: 1.3, blast: 28, lock: 'job-bomber', desc: 'Throw fire flasks into crowds, from behind the walls or from an archer tower' },
};
// People who live through enough waves of a siege rise in rank: sturdier, and better at whatever they do.
export const RANKS = [['Recruit', 0], ['Veteran', 5], ['Elite', 12], ['Champion', 22]], RANK_GAIN = 0.2;
export const rankOf = f => RANKS.findLastIndex(r => (f.waves || 0) >= r[1]);
export const CREW = 0.35, FOCUS = 0.04;      // an apprentice in a tower: how much stronger it gets, and how much faster every special recharges
export const HEAL = 0.12, SALVE = 1.2;       // a healer: share of someone's health mended a second, and how much per wave in all
export const TAUNT = 0.55;                   // enemies see guards as this much closer than they are
export const FEAR = 58;                      // with a bunker nearby, people run for it when an enemy with a clear path is this close
export const FALL = 0.25;                    // health lost when the building around someone collapses
export const POST_MAX = 5, postRoom = b => b.B.room + (b.lvl >> 1), postHp = lvl => 1 + 0.35 * (lvl - 1), postPower = lvl => 1.2 + 0.1 * (lvl - 1);
export const HAUL = 0.5;       // how much more a gatherer gets out of what they carry home (the text in JOBS says so too)
export const WARY = 60;         // gatherers leave a drop alone if an enemy is this close to it
// How hard an enemy of strength 1 hits a person. This climbs far more slowly than the blows on walls and the tower,
// so that people never fall to a single scratch and every level of Villager Health counts.
export const peopleHit = (w, t) => 3.5 * (1 + 0.15 * w) * Math.pow(1.005, w) * Math.pow(1.7, t - 1);
export const COVER = 0.5;        // share of arrow damage that reaches someone standing right behind a wall
export const REST_TO = 0.5;       // and with a healer around, they wait until they are back to this
export const BADLY_HURT = 0.2;  // below this share of health, people stay inside during battle
export const FREE_RETURN = 1; // fallen villagers who come back free after each wave
export const recruitCost = (wave, n) => Math.ceil(12 * waveMana(wave) * Math.pow(1.3, n));
export const REPAIR = 0.1, CALM_WORK = 4;
export const SPELL_REACH = 1.5; // aimed specials reach this many times the wizard's range

// The wizard's specials. Unlocked by reaching waves, upgraded with runes, cast by the player (or by Auto-cast).
// aim: the player picks a spot. passive: always on. Lock ids are 'sp-' + id, see MILESTONES.
export const WEAPONS = {
  fireball: { name: 'Fireball', img: 'fireball', aim: 45, desc: 'A blast wherever you point.', tracks: {
    power: { name: 'Damage', val: l => 6 + 2.5 * l, f: v => '×' + v }, size: { name: 'Size', val: l => 45 + 4 * l, f: v => v }, cd: { name: 'Cooldown', val: l => 16 - 0.8 * l, f: v => +v.toFixed(1) + 's' } } },
  nova: { name: 'Frost Nova', img: 'snow', desc: 'Freezes every enemy in the wizard\'s range. Bosses only slow.', tracks: {
    dur: { name: 'Freeze', val: l => 2.5 + 0.3 * l, f: v => +v.toFixed(1) + 's' }, power: { name: 'Damage', val: l => 1 + 0.8 * l, f: v => '×' + v.toFixed(1) }, cd: { name: 'Cooldown', val: l => 40 - 2 * l, f: v => v + 's' } } },
  ward: { name: 'Guardian Ward', img: 'ward', desc: 'Shields every villager, wall and tower. It cannot mend wounds.', tracks: {
    dur: { name: 'Duration', val: l => 5 + 0.5 * l, f: v => v + 's' }, power: { name: 'Blocked', val: l => 0.7 + 0.03 * l, f: pct }, cd: { name: 'Cooldown', val: l => 50 - 2.5 * l, f: v => v + 's' } } },
  meteor: { name: 'Meteor Storm', img: 'meteor', aim: 60, desc: 'Meteors rain down around the spot you choose.', tracks: {
    power: { name: 'Damage', val: l => 8 + 3 * l, f: v => '×' + v }, count: { name: 'Meteors', val: l => 3 + l, f: v => v }, cd: { name: 'Cooldown', val: l => 40 - 2 * l, f: v => v + 's' } } },
  chain: { name: 'Stormcall', img: 'storm', passive: true, desc: 'The wizard\'s bolts can call a storm over the tower. Lightning strikes from the cloud and leaps between enemies.', tracks: {
    power: { name: 'Damage', val: l => 1.5 + 0.6 * l, f: v => '×' + v.toFixed(1) }, count: { name: 'Leaps', val: l => 3 + l, f: v => v }, chance: { name: 'Chance', val: l => 0.08 + 0.015 * l, f: pct } } },
  vortex: { name: 'Hungry Rift', img: 'rift', aim: 55, desc: 'Tears the ground open. It drags enemies in and grinds them down.', tracks: {
    power: { name: 'Damage/s', val: l => 1 + 0.6 * l, f: v => '×' + v.toFixed(1) }, dur: { name: 'Duration', val: l => 5 + 0.5 * l, f: v => v + 's' }, cd: { name: 'Cooldown', val: l => 45 - 2 * l, f: v => v + 's' } } },
  golden: { name: 'Harvest Moon', img: 'moon', desc: 'A great golden moon rises over the field. All gold is multiplied while it shines.', tracks: {
    power: { name: 'Gold', val: l => 2 + 0.3 * l, f: v => '×' + v.toFixed(1) }, dur: { name: 'Duration', val: l => 10 + l, f: v => v + 's' }, cd: { name: 'Cooldown', val: l => 70 - 3 * l, f: v => v + 's' } } },
};
export const WEAPON_MAX = 10;
export const weaponCost = l => 2 + l * 2 + Math.floor(l * l / 3);

// Cards: v(level) with level 1..7.
// What some relics add besides their main number, as a share of it.
export const RELIC = { stone: 0.5, tough: 1, might: 0.7, crit: 2, aim: 1.8, frail: 0.7, calm: 0.5, loss: 0.1, sand: 0.6, march: 0.25 };
export const CARDS = {
  haste:   { name: 'Winged Boots', img: 'boots', rar: 0, v: l => 0.12 + 0.08 * l, d: v => `+${fine(v)} casting speed` },
  heart:   { name: 'Iron Heart', img: 'heart', rar: 0, v: l => 0.2 + 0.15 * l, d: v => `+${fine(v)} castle health, and buildings are ${fine(v * RELIC.stone)} stronger` },
  draught: { name: 'Healing Draught', img: 'potion', rar: 0, v: l => 0.25 + 0.2 * l, d: v => `Your people have ${fine(v * RELIC.tough)} more health and hit ${fine(v * RELIC.might)} harder, and +${fine(v)} Mending Stone` },
  eye:     { name: 'Keen Eye', img: 'target', rar: 0, v: l => 0.05 + 0.025 * l, d: v => `+${fine(v)} Focus, and overcharged bolts hit for ×${(v * RELIC.crit).toFixed(2)} more` },
  glass:   { name: 'Spyglass', img: 'spyglass', rar: 0, v: l => 0.05 + 0.04 * l, d: v => `+${fine(v)} range, and bolts and aimed specials hit ${fine(v * RELIC.aim)} harder` },
  hourglass: { name: 'Hourglass', img: 'hourglass', rar: 0, v: l => 0.1 + 0.05 * l, d: v => `Specials recharge ${fine(v)} faster, and towers strike ${fine(v * RELIC.sand)} faster` },
  blades:  { name: 'Sharp Blades', img: 'sword', rar: 1, v: l => 0.15 + 0.1 * l, d: v => `+${fine(v)} damage` },
  volley:  { name: 'Volley', img: 'arrows', rar: 1, v: l => 0.2 + 0.16 * l, d: v => `+${fine(v)} Split Bolt chance. Past 100%, bolts can split again` },
  chill:   { name: 'Frost Aura', img: 'snow', rar: 1, v: l => Math.min(0.6, 0.08 + 0.04 * l), d: v => `Enemies in range move ${fine(v)} slower and take ${fine(v * RELIC.frail)} more damage from everything` },
  prism:   { name: 'Prism', img: 'prism', rar: 1, v: l => 0.3 + 0.25 * l, d: v => `Towers and specials hit ${fine(v)} harder` },
  warhorn: { name: 'War Horn', img: 'warhorn', rar: 1, v: l => 0.4 + 0.3 * l, d: v => `Your people hit ${fine(v)} harder and strike ${fine(v * RELIC.march)} faster` },
  sack:    { name: 'Coin Sack', img: 'sack', rar: 1, v: l => 0.15 + 0.1 * l, d: v => `+${fine(v)} gold` },
  tome:    { name: "Steward's Ledger", img: 'book', rar: 2, v: l => 0.15 + 0.1 * l, d: v => `+${fine(v)} supplies` },
  fury:    { name: 'Last Stand', img: 'bolt', rar: 2, v: l => 0.7 + 0.45 * l, d: v => `Your wizard hits ${fine(v * RELIC.calm)} harder, and ${fine(v * RELIC.loss)} more each time a wall, building or villager falls, up to ${fine(v)}, until the wave ends` },
  phoenix: { name: 'Phoenix', img: 'phoenix', rar: 2, v: l => l, d: l => `The first time the tower falls: back at full health, safe for ${+PHOENIX.safe(l).toFixed(1)}s, then +${pct(PHOENIX.might(l))} damage all siege` },
};
// Sets: three relics worn together wake a bonus, as strong as the weakest of the three (p is 1 when all are full). No relic is in two sets, so six places hold two sets; the Epics belong to none.
export const SETS = {
  barrage: { name: 'The Barrage', img: 'arrows', of: ['volley', 'haste', 'eye'], force: 0.3, say: p => `Your wizard's bolts hit another ${pct(0.3 * p)} harder.` },
  bulwark: { name: 'The Bulwark', img: 'up-thorns', of: ['heart', 'draught', 'chill'], thorns: 2, stone: 1, mend: 0.015, say: p => `Briar Walls bite ${pct(2 * p)} harder, walls and buildings are ${pct(p)} stronger, and they mend ${(1.5 * p).toFixed(1)}% of their strength a second.` },
  elements: { name: 'The Elements', img: 'prism', of: ['prism', 'hourglass', 'glass'], force: 1.4, say: p => `Towers and specials hit another ${pct(1.4 * p)} harder.` },
  warband: { name: 'The Warband', img: 'warhorn', of: ['warhorn', 'blades', 'sack'], force: 0.2, tough: 0.5, say: p => `Your people hit another ${pct(0.2 * p)} harder, can overcharge like your wizard's bolts, and have ${pct(p / 2)} more health.` },
};
export const UNION = 0.6; // two sets awake at once: everything hits this much harder, and the castle, buildings and people are as much tougher
export const unionPower = cards => Object.keys(SETS).map(k => setPower(k, cards)).sort((a, b) => b - a)[1] || 0;
export const setPower = (id, cards) => Math.min(...SETS[id].of.map(r => (cards[r] || 0) / 7)); // cards: the level of each relic being worn
export const RARITY = ['Common', 'Rare', 'Epic'];
export const RARITY_ODDS = [0.72, 0.23, 0.05];
export const CARD_COPIES = [1, 2, 4, 7, 11, 16, 22]; // total copies needed for level 1..7
export const CARD_COST = 20;
export const BUILDS = { from: 4, n: 3 }; // presets and refunds open with this age
export const cardLevel = n => CARD_COPIES.filter(c => n >= c).length;
// Mastery: once a relic is full, gems keep it growing, a tenth of a level at a time. Each step costs more, and there is no end to it.
export const MASTERY = { step: 0.1, cost: n => 100 + 25 * n };
export const CARD_SLOT_COST = [0, 40, 100, 200, 350, 600]; // the first slot is free

// hunt: how far it will leave its path to chase one of your people.
// siege: damage multiplier against walls and towers. smash: heads straight for the walls instead of looking for a gap.
// Animation timing in seconds: raising the weapon, following through after a blow, picking something up.
export const WINDUP = 0.45, FOLLOW = 0.4, STOOP = 0.3;
export const ENEMIES = {
  goblin: { name: 'Goblin', img: 'goblin', hp: 1, dmg: 1, spd: 25, hunt: 65, r: 9, mana: 1, gold: 0.35, siege: 1 },
  wolf:   { name: 'Warg', img: 'wolf', hp: 0.7, dmg: 0.8, spd: 50, hunt: 170, r: 10, mana: 1, gold: 0.4, siege: 0.5 },
  orc:    { name: 'Orc', img: 'orc', hp: 2.2, dmg: 1.7, spd: 21, hunt: 60, r: 11, mana: 2, gold: 0.8, siege: 1.2 },
  archer: { name: 'Goblin Archer', img: 'gobarcher', hp: 0.9, dmg: 0.8, spd: 22, r: 9, mana: 2, gold: 0.7, siege: 1, shoot: 68 },
  troll:  { name: 'Troll', img: 'troll', hp: 8, dmg: 4, spd: 15, r: 18, mana: 6, gold: 2.5, siege: 2, smash: true },
  ram:    { name: 'Battering Ram', img: 'ram', hp: 7, dmg: 2, spd: 13, r: 18, mana: 7, gold: 3, siege: 9, smash: true },
  boss:   { name: 'Orc Warlord', img: 'boss', hp: 22, dmg: 6, spd: 11, r: 24, mana: 20, gold: 8, siege: 3, smash: true, boss: true },
  // Newcomers of the higher tiers. t, w: the tier and wave they first appear in. tell: how a player should think about them.
  shaman: { name: 'Goblin Shaman', img: 'shaman', hp: 1.8, dmg: 0.8, spd: 20, r: 10, mana: 3, gold: 1, siege: 1, shoot: 62, mend: 0.12, t: 2, w: 8, share: 0.045, home2: [6, 0.13], short: 'heals the enemies around it', tell: 'Heals wounded enemies around it. Aim your specials at the crowd it follows.' },
  digger: { name: 'Goblin Digger', img: 'digger', hp: 1.6, dmg: 1.3, spd: 22, hunt: 60, r: 9, mana: 2, gold: 1, siege: 1.5, dig: true, t: 3, w: 4, share: 0.055, home: 0.24, short: 'tunnels under your walls', tell: 'Tunnels under walls and comes up on the other side. Only half as easy to hurt while underground. It cannot start a tunnel from a pit, so pits outside the wall stop it, and guards and towers inside catch the rest.' },
  wraith: { name: 'Wraith', img: 'wraith', hp: 1.3, dmg: 1.2, spd: 19, hunt: 90, r: 10, mana: 2, gold: 1, siege: 1, ghost: true, t: 5, w: 4, share: 0.055, home: 0.22, spirit: true, short: 'drifts through walls, and bolts and blades barely hurt it', tell: 'Drifts straight through walls and buildings, and over pits. Bolts, arrows, blades and briars do only a fifth of their damage. Magic works in full: fire, frost, blasts, lightning and arcane.' },
  gargoyle: { name: 'Gargoyle', img: 'gargoyle', hp: 1.5, dmg: 1.6, spd: 30, r: 11, mana: 2, gold: 1, siege: 2.2, ghost: true, flies: true, t: 7, w: 4, share: 0.06, home: 0.22, short: 'flies over walls and dives at your towers', tell: 'Flies over walls and pits, and dives at your towers and shelters. Guards, pits, briars, rifts and the Colossus cannot reach it. Bolts and arrows bring it down, and lightning does double damage.' },
  imp:    { name: 'Blast Imp', img: 'imp', hp: 0.8, dmg: 1, spd: 40, r: 9, mana: 2, gold: 1, siege: 1, bomb: 5, t: 7, w: 6, share: 0.055, short: 'blows itself up on your walls', tell: 'Runs at the nearest wall and blows up. Kill it early and the bomb hurts its friends instead.' },
  king:   { name: 'Troll King', img: 'king', hp: 23, dmg: 6, spd: 11, r: 26, mana: 22, gold: 10, siege: 3, smash: true, boss: true, every: 8, stomp: 78, t: 3, w: 10, short: 'shakes every building near it', tell: 'Stomps the ground every few seconds, which damages every building nearby at once.' },
  lich:   { name: 'Lich', img: 'lich', hp: 21, dmg: 6, spd: 11, r: 24, mana: 24, gold: 11, siege: 2.5, smash: true, boss: true, every: 8, calls: ['wraith', 2], t: 5, w: 10, short: 'summons wraiths until it falls', tell: 'Summons two wraiths every few seconds until it falls. Go for the Lich first.' },
  dragon: { name: 'Dragon', img: 'drake', hp: 11, dmg: 3, spd: 10, r: 26, mana: 26, gold: 12, siege: 1.6, boss: true, ghost: true, wings: true, shoot: 96, flame: 30, pace: 2.8, t: 7, w: 10, short: 'flies over walls and breathes fire', tell: 'Flies over your walls and breathes fire on whatever is near. Repairs matter more than walls here, and lightning does double damage.' },
  demon:  { name: 'Demon Lord', img: 'demon', hp: 26, dmg: 6.5, spd: 11, r: 28, mana: 30, gold: 14, siege: 3.5, smash: true, boss: true, every: 7, calls: ['imp', 2], stomp: 60, t: 9, w: 10, short: 'burns the ground and calls blast imps', tell: 'Scorches every building near it and calls blast imps to its side.' },
};
// --- the challenge of each age -------------------------------------------------------
// What kind of damage each source deals (by the names Run.hit records). Traits below care about it.
export const KINDS = { pierce: 'Bolts and arrows', steel: 'Blades and spikes', fire: 'Fire', frost: 'Frost', blast: 'Blast', storm: 'Lightning', arcane: 'Arcane' };
const DEALS = { pierce: ['bolt', 'bow'], fire: ['fireball', 'ballista', 'inferno', 'bomber', 'roost', 'shrine', 'runewall', 'lava'], frost: ['nova', 'frost', 'winterheart'], blast: ['meteor', 'bombard', 'starfall', 'colossus', 'imp'], storm: ['chain', 'obelisk', 'tempest'], arcane: ['vortex', 'cauldron', 'maw', 'apprentice'] };
const KIND_OF = Object.fromEntries(Object.entries(DEALS).flatMap(([k, l]) => l.map(x => [x, k])));
export const kindOf = by => KIND_OF[by] || 'steel';
// Where damage comes from, one per build. From the fourth age on, an age shrugs off some of these (ward in RULES: the share that still gets through).
export const SIDES = { wizard: "your wizard's bolts", walls: 'thorns and pits', magic: 'towers and specials', people: 'your people' };
const SIDE_OF = Object.fromEntries(Object.entries({ wizard: ['bolt'], walls: ['thorns', 'spikes', 'lava', 'runewall'], people: ['bow', 'guard', 'bomber', 'apprentice'] }).flatMap(([k, l]) => l.map(x => [x, k])));
export const sideOf = by => SIDE_OF[by] || 'magic';
export const wardText = t => { const w = RULES[t - 1].ward; if (!w) return ''; const of = f => Object.keys(w).filter(k => f(w[k])).map(k => SIDES[k]).join(', '), yes = of(v => v > 1); return `Shrugs off ${of(v => v < 0.5)}.${yes ? ` Weak to ${yes}.` : ''}`; };
export const siegeOf = (tier, wave) => wave < WARD[0] ? 1 : RULES[tier - 1].siege || 1;
export const setNames = t => RULES[t - 1].best.map(k => SETS[k].name).join(' or ');
export const WARD = [4, 20]; // the waves over which an age's resistance sets in
export const wardOf = (tier, wave, side) => { const v = RULES[tier - 1].ward?.[side] ?? 1; return 1 - (1 - v) * Math.max(0, Math.min(1, (wave - WARD[0] + 1) / (WARD[1] - WARD[0]))); };
// Traits: what makes some of an age's enemies need a different answer. who: enemy types that can have it; share: how many of them do.
export const TRAITS = {
  shield: { name: 'Shielded', who: ['goblin', 'orc', 'troll', 'boss'], share: 0.75, guard: 2.5, chip: 0.4, take: { pierce: 0.35, steel: 0.35 }, breaks: ['fire', 'blast'], stagger: 1.5, tell: 'The shield stops most of what bolts, arrows and blades do. Three hits of fire or blast break it, whatever their strength, and stun the bearer.' },
  husk:   { name: 'Restless', who: ['goblin', 'orc', 'wolf', 'archer', 'troll'], share: 0.8, back: 1, burnt: 4, tell: 'Gets up again once after it falls, unless fire touched it in its last few seconds or it falls frozen.' },
  caller: { name: 'Bone Caller', who: ['shaman'], share: 1, every: 3, range: 130, raise: 3, tell: 'Raises the fallen around it instead of healing. Slay it first: aim your specials at it, or keep them from dying near it.' },
  ember:  { name: 'Burning', who: ['goblin', 'orc', 'troll', 'archer', 'ram'], share: 0.75, siege: 2, take: { fire: 0, pierce: 0.45, steel: 0.45, blast: 0.45, storm: 0.45, arcane: 0.45 }, tell: 'Fire cannot hurt it, everything else does less than half, and it does twice the damage to walls and towers. Any frost puts the flames out for good.' },
  crystal: { name: 'Crystal-skinned', who: ['goblin', 'orc', 'wolf', 'archer', 'troll', 'ram', 'demon'], share: 0.9, half: 0.5, after: 0.06, tell: 'Once one source has dealt half its health, it hardens and that source does almost nothing more. The four sources are your wizard, thorns and pits, towers and specials, and your people.' },
};
// One per age, from wave `w`. answer: what to bring. The Last Age mixes them all.
export const RULES = [
  { name: 'Hold the line', say: 'No tricks yet. Learn your walls, your people and your specials.', answer: 'Anything you like.' },
  { name: 'Shield wall', w: 4, traits: ['shield'], img: 'orc', say: 'Many goblins and orcs carry shields that stop bolts, arrows and blades.', answer: 'Fire and blasts: Flame Tower, Meteor Spire, Alchemists.' },
  { name: 'Under the walls', w: 4, foe: 'digger', img: 'digger', say: 'Digger bands tunnel under your walls.', answer: 'Pits outside the wall stop them. Guards and towers inside catch the rest.' },
  { name: 'They get up again', w: 4, traits: ['husk'], ward: { wizard: 0.12, people: 0.12 }, best: ['bulwark', 'elements'], img: 'goblin', say: 'Most of the fallen rise once more.', answer: 'Strong walls with Briar Walls, or fire and frost.' },
  { name: 'Nothing to strike', w: 4, foe: 'wraith', ward: { wizard: 0.09, walls: 0.09, people: 0.9 }, best: ['elements', 'warband'], img: 'wraith', say: 'Wraith packs drift through walls, and bolts and blades barely hurt them.', answer: 'Magic: any attacking tower, your specials, Apprentices.' },
  { name: 'The bone callers', w: 4, traits: ['caller'], siege: 3, ward: { walls: 0.05, people: 0.12, wizard: 1.8 }, best: ['barrage', 'elements'], foe: 'shaman', img: 'shaman', say: 'Shamans raise the fallen around them, again and again, and the dead tear walls down three times as fast.', answer: 'Far-reaching bolts, and specials aimed at the shamans.' },
  { name: 'From above', w: 4, foe: 'gargoyle', ward: { walls: 0.12, magic: 0.12, wizard: 1.8 }, best: ['warband', 'barrage'], img: 'gargoyle', say: 'Gargoyles fly over walls and pits, and dive at your towers.', answer: 'Bolts and arrows: many archers in Archer Towers, Far Sight.' },
  { name: 'Walking fires', w: 4, traits: ['ember'], ward: { wizard: 0.12, walls: 0.06, people: 0.9, magic: 4 }, best: ['elements', 'warband'], img: 'orc', say: 'Many enemies burn. Fire cannot hurt them, little else does, and they burn walls down faster.', answer: 'Frost puts them out: Frost Crystal, Frost Nova.' },
  { name: 'Crystal skin', w: 4, traits: ['crystal'], best: [], img: 'goblin', say: 'Once one source has dealt half their health, most enemies harden against it.', answer: 'Two builds at once: wear two relic sets.' },
  { name: 'Every age at once', w: 4, traits: ['shield', 'husk', 'ember', 'crystal', 'crystal', 'caller'], best: [], img: 'demon', say: 'Shields, restless dead, walking fires, crystal skin and wings, all together.', answer: 'Two builds at once: wear two relic sets.' },
];
export const traitFor = (tier, wave, type) => { const R = RULES[tier - 1]; if (!R.traits || wave < R.w) return null; const l = R.traits.filter(k => TRAITS[k].who.includes(type)), k = l[Math.floor(Math.random() * l.length)]; return k && Math.random() < TRAITS[k].share ? k : null; };
export const shareOf = (E, tier) => E.home && tier === E.t ? E.home : E.home2?.[0] === tier ? E.home2[1] : E.share; // more of them in the age that is about them
export const bossOf = tier => ['boss', 'boss', 'king', 'king', 'lich', 'lich', 'dragon', 'dragon', 'demon', 'demon'][tier - 1];
export const bossEase = (tier, wave) => tier === 2 && wave === 20 ? 0.6 : 1; // the first shielded boss worth the name stopped new players for hours
export const NEWCOMERS = Object.keys(ENEMIES).filter(k => ENEMIES[k].share);
export const CALLED_MAX = 10, BLAST = 32, STOMP_HIT = 0.6; // helpers a boss may have on the field, an imp's bomb, a stomp as a share of the blow
export const MAX_SPEED = 5, EASE_TO = 2; // the speed button, and the speed for waves you have not reached before
export const WAVE_LIMIT = 75, CALM_LIMIT = 45, BURSTS = 3, BURST_GAP = 6;
export const waveCount = w => Math.min(40, Math.floor(6 + w * 0.45));
export const waveHp = w => 4.5 * (1 + 0.22 * w) * Math.pow(1.055, w);
export const waveDmg = w => 1.6 * (1 + 0.15 * w) * Math.pow(1.045, w);
// Tier 1 starts softly, since a newcomer has only walls and two upgrades: 1 from wave 10 on.
// The first waves of the first age: they come on quickly, so nobody waits around, and wave RUSH is a crowd that hurts a tower with no wall in front of it.
export const RUSH = 3, brisk = (w, tier) => tier === 1 && w < 5 ? 1.5 : 1, crowd = (w, tier) => tier === 1 && w === RUSH ? 1.2 : 1;
export const soft = (w, tier) => tier > 1 || w >= 10 ? 1 : 0.5 + 0.05 * w;
export const waveMana = w => 1.3 + 0.04 * w;
export const START_SUPPLIES = 45;

export const castleHit = t => [3, 1.6, 0.9, 0.45][Math.min(t, 4) - 1]; // enemies at the tower do real damage, so stop them at the walls; later, when every blow is huge, the castle has to be able to take a few
export const TIERS = 10;
// What the horde wears in each age. set: the armour (sheets named goblin-iron and so on; enemies without one keep their own). dye: colour changes on top, first match wins:
// [hue from, hue to, least colour, most colour, new hue, colour ×, light ×, never less colour than], hues in degrees; "least" and "most" are how strong the colour is, 0 to 1. kin: the same, but only for enemies that have no such armour.
const PALE = [[62, 170, 0.18, 1, 90, 0.22, 1.25]], RED = [[62, 170, 0.18, 1, 2, 1, 0.72], [170, 260, 0.12, 1, 18, 1.2, 0.95]], VIOLET = [[62, 170, 0.18, 1, 278, 0.6, 0.8], [170, 260, 0.12, 1, 288, 1.3, 1], [8, 60, 0.45, 1, 300, 1, 1.05]];
export const LOOKS = [
  {}, { set: 'iron' },
  { set: 'iron', dye: [[200, 290, 0, 0.3, 34, 2.6, 1.05], [320, 360, 0.3, 1, 205, 0.7, 0.9]], kin: [] }, // bronze and faded blue
  { set: 'bone', dye: [[90, 180, 0.3, 1, 38, 1, 1.05], [20, 70, 0.08, 1, 28, 1.15, 0.78], [0, 360, 0, 0.08, 26, 1, 0.82, 0.16]], kin: [] }, // dry and brown
  { set: 'bone', kin: PALE },
  { set: 'bone', dye: [[90, 180, 0.3, 1, 18, 1.3, 1], [0, 360, 0, 0.1, 250, 1, 0.55]], kin: PALE }, // sooty, with ember eyes
  { set: 'dragon', kin: RED },
  { set: 'dragon', dye: [[340, 360, 0.25, 1, 22, 1.15, 1.3], [0, 14, 0.25, 1, 22, 1.15, 1.3], [14, 60, 0.6, 1, 46, 1, 1.12]], kin: RED }, // molten
  { set: 'crystal', kin: VIOLET },
  { set: 'crystal', dye: [[270, 340, 0.45, 1, 352, 1, 1.05], [220, 330, 0.05, 0.45, 235, 0.45, 0.85]], kin: VIOLET }, // blood-red crystal
];
// Each tier is an age: the same valley and the same tower, later in time. tale: what the cutscene tells when it begins (before, meanwhile, now).
export const LANDS = [
  [1, 'Green Age', 'A quiet valley, until the goblins came.', ['There was a quiet valley, and a wizard who wanted to read in peace.', 'He raised a tower of plain stone, and people settled at its foot.', 'Then the goblins came.']],
  [25, 'Age of War', 'The harvest is gone. The warbands are not.', ['The goblins broke against your walls, and the valley slept again.', 'But word of the tower spread, and old enemies remembered it.', 'Now warbands burn the harvest, and they are coming for you.']],
  [60, 'Age of Siege', 'Broken siege engines, and the trolls who broke them.', ['For a generation the warbands came, and for a generation they fell.', 'So they built engines, and dug tunnels, and waited for a king.', 'The Troll King has come.']],
  [110, 'Withered Age', 'Nothing grows here, but plenty moves.', ['The siege engines rotted where they stood.', 'The wells ran dry, and the trees forgot how to grow.', 'Nothing is left to fight over but the tower. Still they come.']],
  [180, 'Age of Ash', 'The ground is warm, and the dead walk on it.', ['Then the mountains woke.', 'Ash fell for many winters, and the dead did not stay buried.', 'A Lich walks the valley now, and it knows your name.']],
  [270, 'Age of Bones', 'Every year is hotter than the last.', ['Great beasts came to the fires for warmth, and died where they lay.', 'Children grew old telling of a wizard who never did.', 'The fires are rising, and the dead still march.']],
  [390, 'Age of Wings', 'Something with wings made these marks.', ['The fires called to something older than the valley.', 'One night the stars went out, and wings had covered them.', 'The dragons have come, and no wall will stop them.']],
  [540, 'Age of Fire', 'It rains ash. Watch the sky.', ['You drove the dragons back into the smoke.', 'Then the ground split, and the rivers ran red.', 'The whole valley burns. Still the tower stands.']],
  [720, 'Violet Age', 'The stones hum. The demons listen.', ['At last the fires burned out, and the valley was silent.', 'Then the stones began to hum, and violet light rose through the cracks.', 'Something below has noticed you.']],
  [1000, 'Last Age', 'The end of all the ages. Hold it.', ['For nearly a thousand years you have held this tower.', 'The light below became a door, and the door began to open.', 'This is the last age. Hold it.']],
].map(([year, name, say, tale]) => ({ year, name, say, tale }));
export const landName = t => LANDS[t - 1].name;
// Tiers 1 to 3 climb steeply, because upgrades are still cheap. After that each tier asks for about 2 to 2.5 times the strength and pays about
// 2.8 times the gold, which is what keeps every tier roughly as long as the one before. Check with FROM=<tier> SHOP=<levels> in tools/balance.mjs.
export const tierHp = t => [0, 1, 9, 81, 350, 1320, 3100, 8700, 33000, 34000, 54000][t]; // steeper from the fourth age, where the right build starts to matter
export const tierDmg = t => [0, 1, 6, 36, 110, 305, 640, 1420, 3300, 4400, 6700][t];
export const tierGold = t => [0, 1, 1.9, 3.2, 8, 22, 60, 165, 450, 1250, 3500][t];
export const tierWave = t => t === 1 ? 40 : 60; // reach this wave to open the next tier. Tier 1 is the way in, so it is shorter

// Rewards for reaching a wave. unlock ids: stats/towers use their `lock` id; 'slot' adds a tower permit.
export const MILESTONES = (() => {
  const m = [
    // Tier 1 teaches the game: a siege starts with walls, Damage and Castle Health, and nearly every wave adds one more thing. `why` says what it is for.
    { t: 1, w: 3, unlock: 'up-speed', name: 'Quick Casting upgrade', why: 'Fire more often. Look under Wizard.' },
    { t: 1, w: 4, unlock: 'ballista', name: 'Flame Tower', why: 'A tower that throws fire. Look under Build.' },
    { t: 1, w: 6, unlock: 'up-folk', name: 'Command your people', why: 'Give them jobs under People, or train more.' },
    { t: 1, w: 9, unlock: 'up-mason', name: 'Masonry and Mending Stone upgrades', why: 'Stronger walls, and a tower that mends itself. Look under Walls.' },
    { t: 1, w: 11, unlock: 'up-supply', name: 'Plunder and Wave Supplies upgrades', why: 'More supplies from every wave. Look under Stores.' },
    { t: 1, w: 13, unlock: 'up-crit', name: 'Focus and Overcharge upgrades', why: 'Some bolts hit much harder. Look under Wizard.' },
    { t: 1, w: 17, unlock: 'up-land', name: 'Land upgrade', why: 'Build farther out. Look under Walls.' },
    { t: 1, w: 19, unlock: 'up-drill', name: 'Far Sight and Combat Training upgrades', why: 'Shoot farther, and train your fighters.' },
    { t: 1, w: 21, unlock: 'up-gold', name: 'Tribute upgrade', why: 'Take more gold home from every siege. Look under Stores.' },
    { t: 1, w: 23, unlock: 'up-armor', name: 'Armor upgrade', why: 'Blocks part of every blow. Look under Walls.' },
    { t: 1, w: 2, unlock: 'sp-fireball', name: 'Fireball special', runes: 2, why: 'Tap its button in battle, then a target.' },
    { t: 1, w: 18, unlock: 'sp-nova', name: 'Frost Nova special', runes: 2, why: 'Freezes everyone near your tower.' },
    { t: 1, w: 28, unlock: 'sp-ward', name: 'Guardian Ward special', runes: 3, why: 'Shields your walls and people.' },
    { t: 1, w: 36, unlock: 'sp-meteor', name: 'Meteor Storm special', runes: 3 },
    { t: 1, w: 70, unlock: 'sp-chain', name: 'Stormcall', runes: 5 },
    { t: 2, w: 15, unlock: 'sp-vortex', name: 'Hungry Rift special', runes: 5 },
    { t: 2, w: 35, unlock: 'sp-golden', name: 'Harvest Moon special', runes: 5 },
    { t: 1, w: 5, unlock: 'spikes', name: 'Spike Pit', gems: 20, why: 'Place it where the enemy walks.' },
    { t: 1, w: 7, unlock: 'watch', name: 'Archer Tower', why: 'Your archers climb up and shoot from safety.', info: 'build:watch' },
    { t: 1, w: 8, unlock: 'job-guard', name: 'New job: Guards', why: 'Tough spearmen who hold the gaps.', info: 'job:guard' },
    { t: 1, w: 14, unlock: 'job-apprentice', name: 'New job: Apprentices, who power up your towers', info: 'job:apprentice' },
    { t: 1, w: 16, unlock: 'bunker', name: 'Bunker', why: 'People run inside when danger is near.', info: 'build:bunker' },
    { t: 1, w: 22, unlock: 'job-healer', name: 'New job: Healers', why: 'The only ones who can mend wounds.', info: 'job:healer' },
    { t: 1, w: 38, unlock: 'job-bomber', name: 'New job: Alchemists', info: 'job:bomber' },
    { t: 2, w: 25, unlock: 'vets', name: 'Everyone starts each siege as a Veteran' },
    { t: 5, w: 25, unlock: 'elite', name: 'Everyone starts each siege as an Elite' },
    { t: 1, w: 12, unlock: 'timber', name: 'Wall upgrade: Reinforced', why: 'Your people upgrade walls by themselves.', info: 'build:timber' },
    { t: 1, w: 32, unlock: 'stone', name: 'Wall upgrade: Stone', info: 'build:stone' },
    { t: 1, w: 10, unlock: 'frost', name: 'Frost Crystal tower', why: 'Chills and slows whoever comes near.' },
    { t: 1, w: 15, unlock: 'multi', name: 'Split Bolt upgrade', why: 'A chance to shoot three targets at once.' },
    { t: 1, w: 20, unlock: 'slot', name: 'Third tower permit', runes: 5, why: 'You can now have three towers.' },
    { t: 1, w: 25, unlock: 'thorns', name: 'Briar Walls upgrade' },
    { t: 1, w: 24, unlock: 'bombard', name: 'Meteor Spire tower', gems: 20 },
    { t: 1, w: 35, unlock: 'hands', name: 'Swift Hands upgrade' },
    { t: 1, w: 30, unlock: 'cauldron', name: 'Rift Well tower', gems: 30 },
    { t: 1, w: 34, unlock: 'tent', name: "Medic's Tent", info: 'build:tent' },
    { t: 1, w: 50, unlock: 'yard', name: "Mason's Yard", info: 'build:yard' },
    { t: 2, w: 5, unlock: 'barracks', name: 'Barracks', info: 'build:barracks' },
    { t: 2, w: 28, unlock: 'den', name: "Alchemist's Den", info: 'build:den' },
    { t: 2, w: 45, unlock: 'evo-spikes', name: 'Spike Pit evolves: Molten Pit', info: 'evo:spikes' },
    { t: 1, w: 40, unlock: 'tier2', name: landName(2), gems: 40, runes: 10 },
    { t: 1, w: 60, gems: 20, runes: 5 },
    { t: 1, w: 80, unlock: 'bounce', name: 'Leaping Bolt upgrade', runes: 10 },
    { t: 1, w: 100, gems: 60, runes: 15 },
    { t: 2, w: 10, unlock: 'runewall', name: 'Wall upgrade: Runes', gems: 20, info: 'build:runewall' },
    { t: 2, w: 15, unlock: 'evo-watch', name: 'Archer Tower evolves: Stone Turret', gems: 10, info: 'evo:watch' },
    { t: 2, w: 20, unlock: 'shrine', name: 'Dragon Shrine tower', runes: 5 },
    { t: 2, w: 30, unlock: 'slot', name: 'Fourth tower permit', gems: 30 },
    { t: 2, w: 40, gems: 20, runes: 10 },
    { t: 2, w: 50, unlock: 'obelisk', name: 'Storm Obelisk tower', gems: 30 },
    { t: 2, w: 60, unlock: 'tier3', name: landName(3), gems: 50, runes: 15 },
    { t: 2, w: 80, gems: 40, runes: 15 }, { t: 2, w: 100, gems: 60, runes: 20 },
    { t: 3, w: 10, gems: 25 },
    { t: 3, w: 25, unlock: 'slot', name: 'Fifth tower permit', runes: 10 },
    { t: 3, w: 40, gems: 40, runes: 10 },
    { t: 3, w: 60, unlock: 'tier4', name: landName(4), gems: 50, runes: 20 },
    { t: 3, w: 80, gems: 50, runes: 20 }, { t: 3, w: 100, gems: 80, runes: 25 },
    { t: 4, w: 25, unlock: 'slot', name: 'Sixth tower permit', runes: 15 },
  ];
  // The headline of each tier from 3 up, handed out the moment it opens.
  const HEAD = { 3: 'ballista', 4: 'frost', 5: 'banner', 6: 'bombard', 7: 'cauldron', 8: 'obelisk', 9: 'shrine', 10: 'colossus' };
  for (let t = 4; t <= TIERS; t++) {
    m.push({ t, w: 10, gems: 25 + t * 5 }, { t, w: 40, gems: 30 + t * 5, runes: 5 + t * 3 });
    m.push(t < TIERS ? { t, w: 60, unlock: 'tier' + (t + 1), name: landName(t + 1), gems: 50, runes: 15 + t * 3 } : { t, w: 60, gems: 300, runes: 100 });
    m.push({ t, w: 100, gems: 100, runes: 20 + t * 5 });
  }
  for (const x of m) { const id = x.unlock?.startsWith('tier') && HEAD[x.unlock.slice(4)]; if (id) Object.assign(x, EVOLVE[id] ? { also: 'evo-' + id, alsoName: `${BUILD[id].name} evolves: ${EVOLVE[id].name}`, info: 'evo:' + id } : { also: id, alsoName: BUILD[id].name + ' tower', info: 'build:' + id }); }
  return m.sort((a, b) => a.t - b.t || a.w - b.w).map(x => ({ ...x, id: x.t + ':' + x.w }));
})();
// What Tier 1 hands out that older saves (before 1.31) always had.
export const STARTERS = ['ballista', ...new Set(Object.values(STATS).map(S => S.lock).filter(l => l?.startsWith('up-')))];
// Where something is unlocked, in words.
export const lockText = l => { const m = MILESTONES.find(m => m.unlock === l || m.also === l); return !m ? '' : m.also === l ? `reach the ${m.name}` : `reach wave ${m.w} in the ${landName(m.t)}`; };
export const lockShort = l => { const m = MILESTONES.find(m => m.unlock === l || m.also === l); return !m ? '' : m.also === l ? m.name : m.t === 1 ? `Wave ${m.w}` : `${landName(m.t)}, wave ${m.w}`; }; // where there is little room

// --- goals ----------------------------------------------------------------------------
// Achievements: each has several steps; a step pays once, when you collect it.
export const DEED_PAY = [{ gems: 5 }, { gems: 10, runes: 1 }, { gems: 20, runes: 2 }, { gems: 35, runes: 4 }, { gems: 60, runes: 8 }];
// Looks bought with gems, one worn from each shelf. They never change the battle (js/looks.js draws them). won: not for sale, how to get it.
export const WARDROBE = {
  crystal: { name: 'Crystal', none: 'Sky blue', items: { ruby: ['Ruby', 250], jade: ['Jade', 250], amethyst: ['Amethyst', 350], sunstone: ['Sunstone', 500], prism: ['Prism', 1200] } },
  robe: { name: 'Robe', none: 'His own', items: { forest: ['Forest', 300], ocean: ['Ocean', 300], ember: ['Ember', 400], rose: ['Rose', 600], sun: ['Sun', 1000] } },
  round: { name: 'Company', none: 'Nobody', items: { lanterns: ['Lanterns', 0, 'Light every lantern in the Lantern Festival'], fireflies: ['Fireflies', 200], runes: ['Rune ring', 350], ravens: ['Ravens', 500], hatchling: ['Dragon', 900], firebird: ['Firebird', 1500] } },
  sky: { name: 'Air', none: 'As it is', items: { petals: ['Petals', 300], snow: ['Snowfall', 400], stars: ['Falling stars', 700], aurora: ['Northern lights', 1200] } },
};
export const LOOKS_AT = 20; // the wave in the first age that opens the shop
export const DEEDS = {
  slayer: { name: 'Goblin Bane', img: 'goblin', say: n => `Slay ${n} enemies`, at: [100, 1000, 10000, 50000, 250000] },
  boss: { name: 'Kingbreaker', img: 'boss', say: n => `Defeat ${n} boss${n === '1' ? '' : 'es'}`, at: [1, 10, 50, 200, 1000] },
  waves: { name: 'Unbroken', img: 'keep', say: n => `Beat ${n} waves`, at: [25, 250, 1000, 5000, 20000] },
  tiers: { name: 'Ageless', img: 'orc', say: n => `Reach the ${landName(n)}`, at: [2, 3, 5, 7, 10] },
  caster: { name: 'Spellslinger', img: 'fireball', say: n => `Cast ${n} specials`, at: [10, 100, 1000, 5000, 20000] },
  shepherd: { name: 'Shepherd', img: 'gatherer', say: n => `Reach wave ${n} without losing anyone`, at: [10, 20, 30, 45, 60] },
  supplies: { name: 'Full Stores', img: 'sack', say: n => `Carry home ${n} supplies`, at: [500, 10000, 100000, 1e6, 1e7] },
  smith: { name: 'Master Smith', img: 'builder', say: n => `Study ${n} levels in the Keep`, at: [10, 100, 400, 1000, 2000] },
  evolver: { name: 'Greater Works', img: 'tempest', say: n => `Evolve ${n} building${n === '1' ? '' : 's'}`, at: [1, 10, 50, 200, 1000] },
  cards: { name: 'Collector', img: 'relic', say: n => `Find ${n} different relics`, at: [3, 6, 9, 12] },
  dragon: { name: 'Dragonslayer', img: 'drake', say: n => `Defeat ${n} dragon${n === '1' ? '' : 's'}`, at: [1, 10, 50] },
  daily: { name: 'Every Morning', img: 'bowman', say: n => `Win every reward in ${n} daily siege${n === '1' ? '' : 's'}`, at: [1, 7, 30, 100, 365] },
};
// The daily siege: one twist a day, the same for everybody, at the highest tier you can handle.
export const TWISTS = {
  flood: { name: 'Goblin Flood', img: 'goblin', say: 'Twice as many enemies, but each has 40% less health and hits 40% softer. Bosses stay the same.', count: 2, hp: 0.6, dmg: 0.6 },
  kings: { name: 'Night of Kings', img: 'boss', say: 'A boss comes every 5 waves instead of every 10.', kings: 5 },
  storm: { name: 'Arcane Storm', img: 'storm', say: 'Your specials recharge in less than half the time, but your wizard, people and towers all hit 35% softer.', cd: 0.4, damage: 0.65 },
  march: { name: 'Forced March', img: 'wolf', say: 'Enemies move 40% faster, but drop 50% more supplies.', spd: 1.4, mana: 1.5 },
  giants: { name: 'Giants Walk', img: 'troll', say: 'Half as many enemies, but each has more than twice the health and hits 60% harder. Bosses stay the same.', count: 0.5, hp: 2.2, dmg: 1.6 },
  fog: { name: 'Thick Fog', img: 'wraith', say: 'Your wizard\'s range is 25% shorter, but your wizard, people and towers all hit 50% harder.', range: 0.75, damage: 1.5 },
  stores: { name: 'Last Stores', img: 'sack', say: 'You start with 220 supplies, but enemies drop 45% fewer.', start: 220, mana: 0.55 },
};
export const DAILY = [{ w: 10, gems: 10 }, { w: 20, gems: 15, runes: 1 }, { w: 30, gems: 25, runes: 2 }], DAILY_AFTER = 20;
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const twistOf = day => { const k = Object.keys(TWISTS), n = Math.round(Date.parse(day + 'T00:00:00Z') / 864e5); return k[(n % 7 + 2 * Math.floor(n / 7)) % k.length]; };
// Each upgrade's picture; a card that raises the same thing shares its picture.
export const STAT_IMG = { damage: 'up-damage', speed: 'boots', crit: 'target', critMult: 'up-critMult', range: 'spyglass', multi: 'arrows', bounce: 'up-bounce', drill: 'up-drill', health: 'heart', masonry: 'up-masonry', grit: 'up-grit', regen: 'potion', armor: 'up-armor', thorns: 'up-thorns',
  folk: 'up-folk', land: 'up-land', manaKill: 'up-plunder', manaWave: 'book', goldKill: 'sack', hands: 'up-hands' };
// Gifts for coming back: a chest that refills, and rewards for the days played in a week and in a month (no streak to lose).
export const CHEST = { hours: 4, gems: 5, share: 0.1 }; // share: gold, as a part of your best siege's
export const VISITS = { week: { days: 5, gems: 40, runes: 5, img: 'sack', name: 'Weekly reward' }, month: { days: 20, gems: 150, runes: 20, img: 'crystal2', name: 'Monthly reward' } };

// --- the Lantern Festival: two weeks on, two weeks off, free for everyone ---
// Goblins have carried off the castle's lights. Every wave beaten wins back a flame, and so do the lamp thieves; enough flames light the next of 14 lanterns.
export const FEST = { name: 'Lantern Festival', from: '2026-12-26', days: 14, every: 28, cap: 120, thief: 5, steps: [20, 30, 40, 50, 60, 60, 70, 70, 80, 80, 90, 100, 120, 130],
  pay: [{ gems: 10 }, { chests: 3 }, { runes: 3 }, { gems: 15 }, { chests: 3 }, { runes: 4 }, { gems: 25 }, { chests: 3 }, { runes: 5 }, { gems: 30 }, { chests: 3 }, { runes: 8 }, { gems: 40 }, { look: 'lanterns', gems: 0 }], again: { gems: 60 } }; // again: for someone who already has the lanterns
const dayNo = day => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5);
export const festOn = (day = today()) => { const n = dayNo(day) - dayNo(FEST.from), k = n % FEST.every; return n < 0 || k >= FEST.days ? null : { id: 'lanterns-' + (Math.floor(n / FEST.every) + 1), left: FEST.days - k }; };
