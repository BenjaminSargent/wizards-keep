// Hints for a new player: one at a time, each pointing at the thing it is about, gone for good once that thing is done.
// at: what to point at (a selector, or a function giving one). when: is it time? done: has the player got it? ttl: a remark that leaves by itself.
import * as D from './data.js';

const inSiege = c => c.run && !c.run.planner && !c.run.over, calm = c => inSiege(c) && c.run.calm, fight = c => inSiege(c) && !c.run.calm;
const built = (c, kind) => c.run ? c.run.grid.filter(b => b?.B.kind === kind).length : 0;
const has = (c, id) => c.run && c.run.unlocked(id);
const viaTab = (tab, sel) => c => c.tab === tab ? sel : `[data-act=tab][data-v=${tab}]`; // first the tab, then the button in it
const viaPage = (page, sel) => c => c.page === page ? sel : `[data-act=page][data-v=${page}]`;
const place = id => c => c.view.placing === id ? '' : c.tab !== 'build' ? '[data-act=tab][data-v=build]' : c.pal(id) || `[data-act=place][data-v=${id}]`;

export const STEPS = [
  { id: 'start', when: c => !c.run, at: () => '[data-act=start]', text: 'Goblins are marching on your tower. Tap here to defend it!', done: c => c.meta.d.runs > 0 },
  { id: 'wall', when: c => calm(c) && c.view.placing !== 'palisade', at: place('palisade'), text: 'You have a few supplies. Tap the wall to start building.', done: c => built(c, 'wall') > 2 },
  { id: 'wall2', of: 'wall', when: c => calm(c) && c.view.placing === 'palisade', draw: true, text: 'Drag your finger across the map, between your tower and the red arrow.', done: c => built(c, 'wall') > 2 },
  { id: 'horn', when: c => calm(c) && built(c, 'wall') > 2, at: () => '[data-act=horn]', text: 'Nothing attacks until you are ready. Sound the horn to begin the wave.', done: c => c.run && (c.run.wave > 1 || !c.run.calm) },
  { id: 'watch', when: c => fight(c) && c.run.kills > 0, at: () => '#hud .cur', ttl: 9, text: 'Your wizard shoots by himself. Enemies drop supplies, and your people carry them home.' },
  { id: 'upgrade', when: c => calm(c) && c.run.wave > 1 && c.run.mana >= c.run.runCost('damage'), at: viaTab('spire', '[data-act=buy][data-v=damage]'), text: 'Spend supplies to make your bolts hit harder. These upgrades last for this siege.', done: c => c.run && c.run.lv.damage > 0 },
  { id: 'cast', when: c => fight(c) && !c.view.aiming && c.run.ready('fireball') && c.run.enemies.some(e => Math.hypot(e.x, e.y) < c.run.S.range), at: () => '[data-act=cast][data-v=fireball]', text: 'Your first special! Tap Fireball, then tap a group of enemies.', done: c => c.run && c.run.timers.fireball > 0 },
  { id: 'tower', when: c => calm(c) && has(c, 'ballista') && c.run.mana >= c.run.placeCost('ballista'), at: place('ballista'), text: c => c.view.placing === 'ballista' ? 'Tap a spot to see how far it reaches. Tap the same spot again to build.' : 'You can afford a Flame Tower. It fights beside your wizard.', done: c => built(c, 'tower') > 0 },
  { id: 'spikes', when: c => calm(c) && has(c, 'spikes') && c.run.mana >= c.run.placeCost('spikes'), at: place('spikes'), text: c => c.view.placing === 'spikes' ? 'Tap a spot on the path, just outside your wall.' : 'Spike pits hurt everything that walks over them.', done: c => built(c, 'trap') > 0 },
  { id: 'people', when: c => calm(c) && c.run.cfg.unlocks.has('up-folk'), at: () => '[data-act=tab][data-v=folk]', text: 'You now command your people. In battle, builders repair, archers shoot and gatherers bring in supplies. Choose who does what.', done: c => c.tab === 'folk' },
  { id: 'east', when: c => calm(c) && c.run.wave === 8, at: () => '#foes', ttl: 12, text: 'From now on they attack from the east as well. Stretch your wall around that side.' },
  { id: 'boss', when: c => calm(c) && c.run.wave === 10, at: () => '#foes', ttl: 12, text: 'An Orc Warlord leads this wave. Spend what you have before you sound the horn!' },
  { id: 'breach', when: c => fight(c) && c.run.hp < c.run.S.health * 0.6, at: () => '#hp', ttl: 9, text: 'They have reached your tower! More walls, and Castle Health under Walls, will help you hold on.' },
  { id: 'shop', when: c => !c.run && c.meta.d.kills > 0 && c.meta.d.gold >= c.meta.shopCost('damage'), at: c => c.page !== 'shop' ? '[data-act=page][data-v=shop]' : c.room ? '[data-act=buyShop]' : '[data-act=room][data-v=spire]', text: c => c.page === 'shop' && !c.room ? 'Each floor of your tower makes something stronger. Start with your wizard.' : 'Every siege earns gold, win or lose. Spend it here on upgrades you keep forever.', done: c => Object.keys(c.meta.d.shop).length > 0 },
  { id: 'cards', when: c => !c.run && c.meta.d.gems >= D.CARD_COST && c.meta.past(5), at: viaPage('cards', '[data-act=draw]'), text: 'You have enough gems to search the ruins for a relic. Relics give you a bonus in every siege.', done: c => Object.keys(c.meta.d.cards).length > 0 },
  { id: 'runes', when: c => !c.run && c.meta.specials().fireball && c.meta.d.runes >= D.weaponCost(0), at: viaPage('arcana', '[data-act=track][data-v=fireball]'), text: 'Runes make your specials stronger for good.', done: c => Object.values(c.meta.d.weapons).some(w => Object.keys(w).length) },
  { id: 'plan', when: c => !c.run && c.page === 'siege' && c.meta.past(10), at: () => '[data-act=plan]', ttl: 14, text: 'Tired of rebuilding? Lay out your walls here, and your people will build them for you next time.', done: c => c.meta.d.plan.length > 0 || c.run?.planner },
];

export class Coach {
  constructor(root, say = s => s) {
    this.root = root; this.say = say; this.el = document.createElement('div'); this.el.id = 'coach'; this.el.hidden = true;
    this.el.innerHTML = '<div class="ring"></div><div class="hand"></div><div class="tip" role="status"><span></span><button data-act="hintOk">Got it</button></div>'; root.append(this.el);
    [this.ring, this.hand, this.tip] = this.el.children; this.now = null; this.t = 0;
  }
  // c: { meta, run, page, tab, view, pal, blocked }
  tick(c, dt) {
    const d = c.meta.d; if (d.hintsOff) { this.now = null; this.el.hidden = true; return; }
    for (const s of STEPS) if (!d.hints[s.id] && s.done?.(c)) d.hints[s.id] = 1;
    const s = c.blocked ? null : STEPS.find(s => !d.hints[s.id] && s.when(c));
    if (s !== this.now) { this.now = s; this.t = 0; }
    if (!s) { this.el.hidden = true; return; }
    this.t += dt; if (s.ttl && this.t > s.ttl) { d.hints[s.id] = 1; this.el.hidden = true; return; }
    const sel = s.at?.(c), t = sel ? this.root.querySelector(sel) : null, base = this.root.getBoundingClientRect(); if (sel && !t) { this.el.hidden = true; return; }
    const text = this.say(typeof s.text === 'function' ? s.text(c) : s.text), span = this.tip.firstChild; if (span.textContent !== text) span.textContent = text; this.el.hidden = false;
    this.hand.hidden = !s.draw; this.ring.hidden = !t;
    let r = t && t.getBoundingClientRect();
    if (r) Object.assign(this.ring.style, { left: r.left - base.left - 4 + 'px', top: r.top - base.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
    if (s.draw) { const k = 3, [a, b] = [-2, 2].map(i => c.view.toScreen(D.cellPos(D.slot(k, i)))); this.hand.style.cssText = `left:${a.x - base.left}px;top:${a.y - base.top}px;--dx:${b.x - a.x}px`; }
    r ||= this.root.querySelector('#hp').getBoundingClientRect(); // hints about the map keep clear of it
    const h = this.tip.offsetHeight, w = this.tip.offsetWidth, below = r.bottom - base.top + 12, up = below + h > base.height - 6;
    this.tip.classList.toggle('up', up); this.tip.style.top = (up ? Math.max(6, r.top - base.top - 12 - h) : below) + 'px';
    const mid = r.left - base.left + r.width / 2, left = Math.max(8, Math.min(base.width - w - 8, mid - w / 2)); this.tip.style.left = left + 'px'; this.tip.style.setProperty('--ax', Math.max(14, Math.min(w - 14, mid - left)) + 'px'); this.tip.classList.toggle('bare', !t);
  }
  ok(d) { const s = this.now; if (s) { d.hints[s.id] = 1; if (s.of) d.hints[s.of] = 1; if (s.id === 'wall') d.hints.wall2 = 1; } this.now = null; this.el.hidden = true; }
}
