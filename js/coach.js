// Hints for a new player: one at a time, each pointing at the thing it is about, gone for good once that thing is done.
// at: what to point at (a selector, or a function giving one). when: is it time? done: has the player got it? ttl: a remark that leaves by itself.
import * as D from './data.js';
import * as G from './starter.js';

const inSiege = c => c.run && !c.run.planner && !c.run.over, calm = c => inSiege(c) && c.run.calm, fight = c => inSiege(c) && !c.run.calm;
const built = (c, kind) => c.run ? c.run.grid.filter(b => b?.B.kind === kind).length : 0;
const has = (c, id) => c.run && c.run.unlocked(id);
const viaTab = (tab, sel) => c => c.tab === tab ? sel : `[data-act=tab][data-v=${tab}]`; // first the tab, then the button in it
const viaPage = (page, sel) => c => c.page === page ? sel : `[data-act=page][data-v=${page}]`;
const place = id => c => c.view.placing === id ? '' : c.tab !== 'build' ? '[data-act=tab][data-v=build]' : c.pal(id) || `[data-act=place][data-v=${id}]`;

const shaky = c => c.run.hp < c.run.S.health; // someone has reached the tower
const tip = c => calm(c) && !c.run.daily && G.active(c.meta.d) ? G.advice(c.run) : null; // the starter plan's next move
const BUILT = { ballista: 'Flame Tower', watch: 'Archer Tower' };

// keep: closing the hint only puts it away for a while, because the game stands still without it. each: comes back every wave.
export const STEPS = [
  { id: 'start', when: c => !c.run, at: () => '[data-act=start]', text: 'Goblins are marching on your tower. Tap here to defend it!', done: c => c.meta.d.runs > 0 },
  { id: 'wall', when: c => calm(c) && c.view.placing !== 'palisade', keep: true, at: place('palisade'), text: c => shaky(c) ? 'They reached your tower! Tap the wall and block their way.' : 'You have a few supplies. Tap the wall to start building.', done: c => built(c, 'wall') > 2 },
  { id: 'wall2', keep: true, when: c => calm(c) && c.view.placing === 'palisade', draw: true, text: 'Drag your finger across the map, between your tower and the red arrow.', done: c => built(c, 'wall') > 2 },
  { id: 'horn', keep: true, when: c => calm(c) && (built(c, 'wall') > 2 || c.put('wall') || c.put('wall2')), at: () => '[data-act=horn]', text: 'Nothing attacks until you are ready. Sound the horn to begin the wave.', done: c => c.run && (c.run.wave > 1 || !c.run.calm) },
  { id: 'cast', ttl: 10, when: c => fight(c) && !c.view.aiming && c.run.ready('fireball') && c.run.enemies.some(e => Math.hypot(e.x, e.y) < c.run.S.range), at: () => '[data-act=cast][data-v=fireball]', text: 'Your first special! Tap Fireball, then tap a group of enemies.', done: c => c.run && c.run.timers.fireball > 0 },
  { id: 'watch', when: c => fight(c) && c.run.kills > 0, ttl: 6, text: 'Your wizard shoots by himself. Enemies drop supplies, and your people carry them home.' },
  { id: 'upgrade', when: c => calm(c) && c.run.wave > 1 && c.run.mana >= c.run.runCost('damage'), at: viaTab('spire', '[data-act=buy][data-v=damage]'), text: 'Spend supplies to make your bolts hit harder. These upgrades last for this siege.', done: c => c.run && c.run.lv.damage > 0 },
  { id: 'more', each: true, side: c => tip(c)?.wall, when: c => tip(c)?.wall, at: place('palisade'), text: c => { const n = tip(c).wall.name; return c.view.placing === 'palisade' ? `Drag a line across the ${n} side.` : built(c, 'wall') ? `Wall off more of the ${n} side.` : `Start with a wall on the ${n} side.`; }, draw: true },
  { id: 'tower', when: c => calm(c) && has(c, 'ballista') && c.run.mana >= c.run.placeCost('ballista'), at: place('ballista'), text: c => c.view.placing === 'ballista' ? 'Tap a spot to see how far it reaches. Tap the same spot again to build.' : 'You can afford a Flame Tower. It fights beside your wizard.', done: c => built(c, 'tower') > 0 },
  { id: 'spikes', when: c => calm(c) && has(c, 'spikes') && built(c, 'wall') > 2 && !tip(c)?.save && c.run.mana >= c.run.placeCost('spikes'), at: place('spikes'), text: c => c.view.placing === 'spikes' ? 'Tap a spot at either end of your wall, where they walk around it.' : 'Spike pits hurt everything that walks over them.', done: c => built(c, 'trap') > 0 },
  { id: 'people', when: c => calm(c) && c.run.cfg.unlocks.has('up-folk'), at: () => '[data-act=tab][data-v=folk]', text: 'You now command your people. In battle, builders repair, archers shoot and gatherers bring in supplies. Choose who does what.', done: c => c.tab === 'folk' },
  { id: 'east', when: c => calm(c) && c.run.wave === 8, at: () => '#foes', ttl: 12, text: 'From now on they attack from the east as well. Stretch your wall around that side.' },
  { id: 'boss', when: c => calm(c) && c.run.wave === 10, at: () => '#foes', ttl: 12, text: 'An Orc Warlord leads this wave. Spend what you have before you sound the horn!' },
  { id: 'breach', when: c => fight(c) && c.run.hp < c.run.S.health * 0.6, at: () => '#hp', ttl: 9, text: 'They have reached your tower! More walls, and Castle Health under Walls, will help you hold on.' },
  { id: 'plan5', each: true, when: c => !c.run && G.next(c.meta.d) && c.meta.d.gold >= c.meta.shopCost(G.next(c.meta.d)), at: c => { const id = G.next(c.meta.d), k = D.STATS[id].tab; return c.page !== 'shop' ? '[data-act=page][data-v=shop]' : c.room !== k ? `[data-act=room][data-v=${k}]` : `[data-act=buyShop][data-v=${id}][data-n="1"]`; },
    text: c => `Raise ${D.STATS[G.next(c.meta.d)].name} next. It lasts forever, in every siege.` },
  { id: 'shop', when: c => !c.run && c.meta.d.kills > 0 && c.meta.d.gold >= c.meta.shopCost('damage'), at: c => c.page !== 'shop' ? '[data-act=page][data-v=shop]' : c.room ? '[data-act=buyShop]' : '[data-act=room][data-v=spire]', text: c => c.page === 'shop' && !c.room ? 'Each floor of your tower makes something stronger. Start with your wizard.' : 'Every siege earns gold, win or lose. Use it here to upgrade your tower. You keep these upgrades forever.', done: c => Object.keys(c.meta.d.shop).length > 0 },
  { id: 'cards', when: c => !c.run && c.meta.d.gems >= D.CARD_COST && c.meta.past(5), at: viaPage('cards', '[data-act=draw]'), text: 'You have enough gems to search the ruins for a relic. Relics give you a bonus in every siege.', done: c => Object.keys(c.meta.d.cards).length > 0 },
  { id: 'runes', when: c => !c.run && c.meta.specials().fireball && c.meta.d.runes >= D.weaponCost(0), at: viaPage('arcana', '[data-act=track][data-v=fireball]'), text: 'Runes make your specials stronger for good.', done: c => Object.values(c.meta.d.weapons).some(w => Object.keys(w).length) },
  { id: 'plan', when: c => !c.run && c.page === 'siege' && c.meta.past(10) && !G.active(c.meta.d), at: () => '[data-act=plan]', ttl: 14, text: 'Tired of rebuilding? Lay out your walls here, and your people will build them for you next time.', done: c => c.meta.d.plan.length > 0 || c.run?.planner },
  // The starter plan, one move at a time.
  { id: 'raise', each: true, when: c => tip(c)?.build, at: c => place(tip(c).build)(c), text: c => { const id = tip(c).build; return c.view.placing === id ? 'Tap a spot behind your wall. Tap the same spot again to build.' : `You can afford ${/^[AEIOU]/.test(BUILT[id]) ? 'an' : 'a'} ${BUILT[id]}. Put it behind your wall.`; } },
  { id: 'spend', each: true, when: c => tip(c)?.buy, at: c => { const id = tip(c).buy; return viaTab(D.STATS[id].tab, `[data-act=buy][data-v=${id}]`)(c); }, text: c => `Raise ${D.STATS[tip(c).buy].name} next.` },
  { id: 'save', each: true, when: c => tip(c)?.save, at: () => '[data-act=horn]', text: c => { const id = tip(c).save; return `Save up for ${/^[AEIOU]/.test(BUILT[id]) ? 'an' : 'a'} ${BUILT[id]}: ${c.run.placeCost(id)} supplies. Sound the horn when you are ready.`; } },
  { id: 'ready', each: true, when: c => calm(c) && !c.run.daily && G.active(c.meta.d) && !c.meta.d.start.n && c.run.wave < 4, at: () => '[data-act=horn]', text: 'All set. Sound the horn for the next wave.' },
];

export class Coach {
  constructor(root, say = s => s) {
    this.root = root; this.say = say; this.el = document.createElement('div'); this.el.id = 'coach'; this.el.hidden = true;
    this.el.innerHTML = '<div class="ring"></div><div class="hand"></div><div class="tip" role="status"><span></span><button data-act="hintOk">Got it</button></div>'; root.append(this.el);
    [this.ring, this.hand, this.tip] = this.el.children; this.now = null; this.t = 0; this.clock = 0; this.away = {}; this.seen = {}; // hints put away: until when, or for which wave
  }
  // c: { meta, run, page, tab, view, pal, blocked }
  tick(c, dt) {
    const d = c.meta.d; this.clock += dt; this.wave = c.run ? c.run.wave + (c.run.calm ? 0 : 0.5) : 'home' + d.start.todo.length; c.put = id => this.away[id] > this.clock || this.away[id] === this.wave; if (d.hintsOff) { this.now = null; this.el.hidden = true; return; }
    for (const s of STEPS) if (!d.hints[s.id] && s.done?.(c)) d.hints[s.id] = 1;
    const s = c.blocked ? null : STEPS.find(s => !d.hints[s.id] && !c.put(s.id) && s.when(c));
    if (s !== this.now) { this.now = s; this.t = 0; }
    if (!s) { this.el.hidden = true; return; }
    this.t += dt; if (s.ttl && (this.seen[s.id] = (this.seen[s.id] || 0) + dt) > s.ttl) { d.hints[s.id] = 1; this.el.hidden = true; return; }
    const sel = s.at?.(c), t = sel ? this.root.querySelector(sel) : null, base = this.root.getBoundingClientRect(); if (sel && !t) { this.el.hidden = true; return; }
    if (t && this.shown !== sel) { const b = t.getBoundingClientRect(), box = t.closest('#panel, #page')?.getBoundingClientRect(); if (box && (b.bottom > box.bottom || b.top < box.top)) t.scrollIntoView({ block: 'center' }); } this.shown = sel; // bring it into view, once
    const text = this.say(typeof s.text === 'function' ? s.text(c) : s.text), span = this.tip.firstChild; if (span.textContent !== text) span.textContent = text; this.el.hidden = false;
    const draw = s.draw && c.view.placing === 'palisade'; this.hand.hidden = !draw; this.ring.hidden = !t;
    let r = t && t.getBoundingClientRect();
    if (r) Object.assign(this.ring.style, { left: r.left - base.left - 4 + 'px', top: r.top - base.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
    if (draw) { const side = G.cells(c.run, s.side?.(c) || D.FRONTS[0]), [a, b, m] = [side[0], side.at(-1), side[side.length >> 1]].map(x => c.view.toScreen(D.cellPos(x))); this.hand.style.cssText = `left:${a.x - base.left}px;top:${a.y - base.top}px;--dx:${b.x - a.x}px;--dy:${b.y - a.y}px;--mx:${m.x - a.x}px;--my:${m.y - a.y}px`; }
    r ||= this.root.querySelector('#hp').getBoundingClientRect(); // hints about the map keep clear of it
    const h = this.tip.offsetHeight, w = this.tip.offsetWidth, below = r.bottom - base.top + 12, up = below + h > base.height - 6;
    this.tip.classList.toggle('up', up); this.tip.style.top = (up ? Math.max(6, r.top - base.top - 12 - h) : below) + 'px';
    const mid = r.left - base.left + r.width / 2, left = Math.max(8, Math.min(base.width - w - 8, mid - w / 2)); this.tip.style.left = left + 'px'; this.tip.style.setProperty('--ax', Math.max(14, Math.min(w - 14, mid - left)) + 'px'); this.tip.classList.toggle('bare', !t);
  }
  ok(d) { const s = this.now; if (s) { if (s.keep) this.away[s.id] = this.clock + 12; else if (s.each) this.away[s.id] = this.wave; else d.hints[s.id] = 1; if (s.id === 'wall') this.away.wall2 = this.away.wall; } this.now = null; this.el.hidden = true; }
}
