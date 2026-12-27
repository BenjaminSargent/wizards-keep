// The starter plan: what to do in, and after, a new player's first five sieges. Following it should beat wave 10 by the fifth.
// The hints (coach.js), the Siege page, the Keep and the recap all read it from here, and tools/starter.mjs plays it to check that it works.
import * as D from './data.js';

const names = l => l.map(([id, n]) => D.STATS[id].name + (n > 1 ? ` ×${n}` : '')).join(', ').replace(/, ([^,]*)$/, ' and $1');

export const GOAL = 10; // the wave to beat
// say: what to try in that siege. buy: what to raise in the Keep once it is over; the first five sieges always pay enough for all of it.
export const PLAN = [
  { say: 'Build a wall to the north and raise Bolt Power.', buy: ['damage', 'damage'] },
  { say: 'Save for a Flame Tower, and put it behind your wall.', buy: ['damage', 'health', 'health'] },
  { say: 'At wave 8 they come from the east too. Wall that side as well.', buy: ['damage', 'speed', 'damage'] },
  { say: 'Add an Archer Tower, and keep raising Bolt Power.', buy: ['damage', 'health', 'speed'] },
  { say: 'Use everything you have learned, and beat the Orc Warlord at wave 10.', buy: ['damage', 'damage', 'health'] },
];
export const step = d => PLAN[Math.min(d.start.n, PLAN.length - 1)];
export const active = d => !d.vet && !d.start.off && (d.start.n < PLAN.length || (d.best[1] || 0) <= GOAL) && d.tier === 1;

// What the levels in a list cost from here.
export function price(d, list) { const l = { ...d.shop }; let c = 0; for (const id of list) { c += D.cost(D.STATS[id].shop, l[id] || 0); l[id] = (l[id] || 0) + 1; } return c; }
// Closes a siege: what to buy now, and what is missing from the purse to buy it. A siege that never beat a wave does not count.
export function settle(d, wave, open = () => true) {
  if (!active(d) || wave < 2) return 0;
  const list = step(d).buy.filter(id => open(D.STATS[id].lock)), gift = d.start.n < PLAN.length ? Math.max(0, price(d, list) - Math.floor(d.gold)) : 0;
  d.start.n++; d.start.todo = list; d.gold += gift; return gift;
}
export const next = d => d.vet || d.start.off ? null : d.start.todo[0] || null; // the upgrade to raise in the Keep now
export const listed = d => names(Object.entries(d.start.todo.reduce((o, id) => ({ ...o, [id]: (o[id] || 0) + 1 }), {}))); // "Bolt Power ×2 and Castle Health"
export function bought(d, id) { const i = d.start.todo.indexOf(id); if (i >= 0) d.start.todo.splice(i, 1); }

// The best next move between waves: { wall: side }, { build: type, at: cell }, { buy: id }, or null to sound the horn.
const arc = (run, f, n) => { const k = 3, m = D.SLOTS[k] / 4 * (f.y < 0 ? 0 : f.x > 0 ? 1 : f.y > 0 ? 2 : 3); return Array.from({ length: n * 2 + 1 }, (_, i) => D.slot(k, m + i - n)); };
export const front = run => D.fronts(run.wave).find(f => run.count(b => b.B.kind === 'wall' && b.x * f.x + b.y * f.y > 0.6 * Math.hypot(b.x, b.y)) < 5);
export const cells = (run, f, n = 3) => arc(run, f, n);
const WANT = { damage: 3, speed: 1.8, health: 1.4, masonry: 1.2, folk: 5 };
export function advice(run) {
  const f = front(run), m = run.mana, has = t => run.count(b => b.type === t) > 0, can = t => run.unlocked(t) && !has(t);
  if (f && m >= run.placeCost('palisade')) return { wall: f };
  if (!run.lv.damage && m >= run.runCost('damage')) return { buy: 'damage' };
  if (can('ballista')) return m >= run.placeCost('ballista') ? { build: 'ballista', at: D.slot(2, 0) } : { save: 'ballista' };
  if (can('watch')) return m >= run.placeCost('watch') ? { build: 'watch', at: D.slot(2, 2) } : { save: 'watch' };
  const id = Object.keys(WANT).filter(k => run.available(k)).sort((a, b) => run.runCost(a) / WANT[a] - run.runCost(b) / WANT[b])[0];
  return m >= run.runCost(id) ? { buy: id } : null;
}
