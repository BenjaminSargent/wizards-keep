// Screens, buttons, saving and the game loop.
import * as D from './data.js';
import { Run } from './sim.js';
import { Meta } from './meta.js';
import { View, loadArt, icon, portrait, face, dress } from './render.js';
import { Scene } from './scene.js';
import { robed, setLook, tile } from './looks.js';
import { Passage } from './passage.js';
import { Planner, planCost, samePlan } from './planner.js';
import { info, loftRaises } from './info.js';
import { Coach } from './coach.js';
import * as G from './starter.js';
import { sound, wake, setMuted } from './audio.js';
import { Stats } from './stats.js';
import { Notes, MOODS, NOTE_MAX } from './notes.js';
import { Cloud, tidy, pretty } from './cloud.js';
import { offline, start as startOffline, lookForUpdate } from './offline.js';

// Two games can be kept on a device: the main one, and a second one for seeing the game from the start again. Each has its own save; only the main one uses the cloud and the play stats.
const SLOT = 'wizards-keep-slot', MAIN = 'wizards-keep-save2', SECOND = MAIN + '-second';
let second = false; try { second = localStorage.getItem(SLOT) === 'second'; } catch { /* the main game */ }
const KEY = second ? SECOND : MAIN, $ = s => document.querySelector(s), fmt = D.fmt;
const BAK = KEY + '-bak', OWN = MAIN + '-owner', me = `${Date.now()}-${Math.random()}`;
const read = k => { try { const d = JSON.parse(localStorage.getItem(k)); return d && typeof d === 'object' ? d : null; } catch { return null; } };
const load = (k = KEY) => read(k) || read(k + '-bak'); // the backup is the last save that opened properly
const meta = new Meta(load());
let stale = false, warned = false;
try { if (read(KEY)) localStorage.setItem(BAK, localStorage.getItem(KEY)); localStorage.setItem(OWN, me); } catch { /* save() will say so */ }
navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear the save
// Only the copy of the game opened last may save, so an old tab can never write over newer progress.
function save() {
  if (stale) return;
  try {
    if (localStorage.getItem(OWN) !== me) return retire();
    localStorage.setItem(KEY, JSON.stringify(meta.d));
  } catch { if (!warned) { warned = true; toast('<b>Your progress is not being saved.</b> This browser is blocking storage, or it is full.'); } }
}
const stats = new Stats(meta, second ? false : undefined), notes = new Notes();
const cloud = new Cloud(() => JSON.stringify(meta.d), !second); cloud.tidied(localStorage.getItem(KEY));
function retire() { stale = true; paused = true; modal('<h2>Open somewhere else</h2><p>The game was opened in another tab, and your newest progress is there.</p><button class="btn gold big" data-act="reload">Play here instead</button>'); }
setMuted(meta.d.mute);

let run = null, banked = null, paused = false, page = 'siege', mapOpen = false, room = null, picks = {}, msTier = 0, tab = 'build', goalTab = 'waves', bulk = 1, view, acc = 0, lastT = 0, uiT = 0, erasing = false, cleared = null;

const cur = (k, v) => `<span class="cur"><img src="assets/${k}.png" alt="${{ gold: 'Gold', gem: 'Gems', rune: 'Runes', supply: 'Supplies', ember: 'Flames' }[k]}">${v}</span>`;
const reward = m => [m.name && `<b>${m.name}</b>`, m.also && `<b class="head">${m.alsoName}</b>`, m.gems && cur('gem', m.gems), m.runes && cur('rune', m.runes)].filter(Boolean).join(' ');

// A computer screen gets the wide layout, with the controls beside the map, and words for a mouse.
let pc = false;
const isWide = () => innerWidth >= 960 && innerHeight >= 540 && innerWidth > innerHeight * 1.2;
const say = s => !pc ? s : s.replace(/Tap to see its range, tap again to (build|place)\./g, 'Click a spot to $1 it.').replace(/Tap a spot to see how far it reaches\. Tap the same spot again to build\./, 'Point at a spot to see how far it reaches, then click to build.').replace(/\bDrag your finger across\b/g, 'Hold the mouse button and drag across').replace(/\bHold anything\b/g, 'Point at anything').replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');

// Update only what changed, so a tap is never lost to a redraw and scrolling stays put.
function paint(el, html) {
  html = say(html);
  if (el._h === html) return; el._h = html;
  const t = document.createElement('template'); t.innerHTML = html; morph(el, t.content);
}
function morph(a, b) {
  const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => {
    const o = x[i];
    if (!o) return a.appendChild(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return o.replaceWith(n);
    if (n.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
    if (n.nodeType !== 1) return;
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    morph(o, n);
  });
  x.slice(y.length).forEach(n => n.remove());
}
function toast(html, slow) { const d = document.createElement('div'); d.className = 'toast' + (slow ? ' slow' : ''); d.innerHTML = say(html); $('#toasts').append(d); setTimeout(() => d.remove(), slow ? 5600 : 3400); }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="box">${say(html)}</div>`; m.hidden = false; hideTip(); }
const closeModal = () => { $('#modal').hidden = true; };

// --- home screens -------------------------------------------------------------
// Which special a tower works with, and the other way round.
const pair = B => B.with && B.with !== '*' ? `<img class="pair" src="assets/${D.WEAPONS[B.with].img}.png" alt="Works with ${D.WEAPONS[B.with].name}">` : '';
const helps = id => { const h = D.helper(id), open = h && (!D.BUILD[h].lock || meta.unlocks().has(D.BUILD[h].lock)); return h ? `<p class="evo" data-info="build:${h}" data-act="info" data-v="build:${h}"><img src="${icon(h)}" alt=""><span>Joined by <b>${D.BUILD[h].name}</b>${open ? '' : ' (locked)'}</span></p>` : ''; };
const PAGES = { siege: ['Siege', 'sword'], shop: ['The Keep', 'keep3'], cards: ['Relics', 'relic'], arcana: ['Specials', 'fireball'], rewards: ['Rewards', 'sack'] };
const bulkSeg = () => firstSiege() ? '' : !meta.past(10) ? `<div class="seg"><button class="on" data-act="bulk" data-v="1">Buy ×1</button><button class="shutseg" ${gate('Buying in bulk', 10)}>×5 and ×25 · wave 10</button></div>` : `<div class="seg">${[1, 5, 25].map(n => `<button data-act="bulk" data-v="${n}" class="${bulk === n ? 'on' : ''}">Buy ×${n}</button>`).join('')}</div>`;
// price of the next n levels
const total = (price, have, max, n) => { let c = 0, k = 0; while (k < n && have + k < max) c += D.cost(price, have + k++); return [c, k]; };

const infoDot = (id, name) => `<span class="i" role="button" data-act="info" data-v="${id}" aria-label="What ${name} does">i</span>`;
// An upgrade as a medallion: its rim shows how far it is to its last level, and stays plain if it has none.
const medal = (id, lvl, tag, max, body, cls = '') => `<${tag} data-info="stat:${id}"><span class="rim ${max ? 'full' : D.endless(id) ? 'plain' : ''}" style="--p:${max ? 100 : Math.ceil(lvl / D.STATS[id].max * 100)}%"><img src="assets/${D.STAT_IMG[id]}.png" alt=""></span><b>${D.STATS[id].name}</b>${body}</${tag.split(' ')[0]}>`;
function siegeMedal(id) { // during a siege one tap buys
  const S = D.STATS[id], lvl = run.level(id), base = S.val(lvl) || 1, now = id === 'manaKill' || id === 'goldKill' ? S.val(lvl) : run.S[id], scale = ['crit', 'multi'].includes(id) ? 1 : now / base || 1;
  const [c, k] = total(S.run, run.lv[id], run.lv[id] + S.max - lvl, bulk), max = lvl >= S.max;
  return medal(id, lvl, `button class="med ${max ? 'max' : run.mana >= c ? 'can' : 'no'}" data-act="buy" data-v="${id}"`, max, `<small>${S.f(now)}${max ? '' : ` → ${S.f(S.val(lvl + k) * scale)}`}</small>${max ? '<span class="cur">MAX</span>' : cur('supply', fmt(c))}${isNew(S.lock) ? NEW : ''}`);
}
const medals = key => `<div class="meds">${Object.keys(D.STATS).filter(id => D.STATS[id].tab === key && run.available(id)).map(siegeMedal).join('')}${later(roomStats(key), id => D.STATS[id].lock).map(id => medal(id, run.level(id), `button class="med lock" data-act="info" data-v="stat:${id}"`, false, `<small class="when">${KEY_IMG}${lockShort(D.STATS[id].lock)}</small>`)).join('')}</div>`;
const lockName = D.lockText, lockShort = D.lockShort, cap = s => s.replace(/^./, c => c.toUpperCase());
// Everything that can be unlocked is on show from the start, grayed out, with what opens it. `gate` is for screens and extras, which wait for a wave in the first age.
const gate = (name, w) => `data-act="locked" data-v="<b>${name}</b><br>Reach wave ${w} in the ${D.landName(1)} to unlock this."`, KEY_IMG = '<svg class="pad" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M6 10V8a6 6 0 0 1 12 0v2h1v11H5V10zm3 0h6V8a3 3 0 0 0-6 0z"/></svg>';
const gated = (name, w, img) => `<button class="daily shutrow" ${gate(name, w)}><img src="assets/${img}.png" alt=""><span><b>${name}</b><small>Reach wave ${w} in the ${D.landName(1)}</small></span>${KEY_IMG}</button>`;
const order = l => D.MILESTONES.findIndex(m => m.unlock === l || m.also === l), later = (list, lockOf) => { const u = meta.unlocks(), shut = list.filter(x => lockOf(x) && !u.has(lockOf(x))).sort((a, b) => order(lockOf(a)) - order(lockOf(b))); return shut; };
const NEW = '<em class="new">New</em>', isNew = l => l && meta.d.fresh.includes(l), used = (...l) => { meta.d.fresh = meta.d.fresh.filter(x => !l.includes(x)); };
const tabLocks = { build: () => Object.values(D.BUILD).map(B => B.lock), folk: () => [...Object.values(D.JOBS).map(J => J.lock), ...locksIn('hall')] }, locksIn = k => tabLocks[k]?.() || Object.values(D.STATS).filter(S => S.tab === k).map(S => S.lock);
const shut = { shop: () => !meta.d.vet && !meta.d.kills && meta.d.gold < 10 && !Object.keys(meta.d.shop).length && 'after your first siege', cards: () => !meta.past(5) && 'at wave 5', arcana: () => !meta.past(2) && 'at wave 2' };

// The very first siege leaves out the extras, so there is less to read. Everything else that is locked still shows.
const firstSiege = () => !meta.d.vet && meta.d.runs <= 1 && !meta.past(5);
const starterCard = () => { const d = meta.d, id = G.next(d); if (d.hintsOff || !G.active(d)) return ''; const n = Math.min(d.start.n, G.PLAN.length - 1) + 1, won = (d.best[1] || 0) > G.GOAL;
  return `<div class="rule starter"><img src="assets/book.png" alt=""><span><b>Starter plan · siege ${n} of ${G.PLAN.length}</b><small>${G.step(d).say}</small><small><i>Goal:</i> beat wave ${G.GOAL}${won ? ' · done!' : ''}</small></span>${id && d.gold >= meta.shopCost(id) ? `<button class="btn gold" data-act="page" data-v="shop">First, raise ${G.listed(d)}</button>` : ''}<button class="tell" data-act="starterOff">Hide the plan</button></div>`; };

const pages = {
  siege() {
    if (mapOpen) return agesPage();
    const d = meta.d, t = d.tier, best = d.best[t] || 0, next = D.MILESTONES.find(m => m.t === t && !d.claimed.includes(m.id)), s = d.snap;
    return `<div class="hero"><canvas id="scene" aria-label="Your tower in the ${D.landName(t)}"></canvas><h1>Wizard's Keep</h1>${meta.past(5) ? giftBtn() : `<button class="gift shutgift" ${gate('Your supply chest', 5)}><img src="assets/up-plunder.png" alt=""><span>Wave 5</span></button>`}</div>
    <button class="place" data-act="map"><span class="pic" style="background-image:url(assets/scene${t}.png)"></span><span><b>${D.landName(t)}</b><small>Year ${D.LANDS[t - 1].year} · ${best ? `Best wave ${best}` : 'Not defended yet'} · Gold ×${D.tierGold(t)}</small></span><em>Ages</em></button>
    ${ruleCard(t)}
    ${s ? `<button class="btn gold big" data-act="resume">Continue siege · wave ${s.wave}</button><div style="height:8px"></div><button class="btn big" data-act="start">Start a new siege</button>` : `<button class="btn gold big" data-act="start">Defend the castle</button>`}${d.runs ? starterCard() : ''}
    ${meta.past(5) ? festBtn() : D.festOn() ? gated(D.FEST.name, 5, 'lantern') : ''}${meta.past(D.DAILY_AFTER) ? dailyBtn() : gated('Daily siege', D.DAILY_AFTER, 'moon')}${!meta.past(10) ? gated('Plan your defenses', 10, 'up-land') : `<button class="btn big" style="margin-top:8px;font-size:15px" data-act="plan">Plan your defenses${d.plan.length ? ` · ${d.plan.length} piece${d.plan.length > 1 ? 's' : ''}` : ''}</button>`}${buildsBtn()}
    ${d.log.length ? `<button class="daily" data-act="sieges"><img src="assets/book.png" alt=""><span><b>Recent sieges</b><small>Last: ${siegeName(d.log[0])}. See what beat you and what did the damage.</small></span><em>See</em></button>` : ''}
    ${next ? `<div style="margin-top:14px"><small>Next reward at wave ${next.w}: ${reward(next)}</small><div class="meter"><i style="width:${Math.min(100, best / next.w * 100)}%"></i></div></div>` : ''}
    ${t === meta.maxTier() && t < D.TIERS ? `<p style="margin-top:10px">Hold out to wave ${D.tierWave(t)} and the next age begins: the ${D.landName(t + 1)}${D.keepFor(t + 1) !== D.keepFor(t) ? ', with a mightier wizard and tower' : ''}.</p>` : ''}${second ? '<button class="btn" style="margin:16px auto 0;display:block;font-size:13.5px" data-act="games">Second game · Switch back</button>' : cloud.on || meta.past(10) ? `<button class="btn" style="margin:16px auto 0;display:block;font-size:13.5px" data-act="cloud">Cloud save: ${cloudState()}</button>` : ''}${offline.fresh ? `<button class="btn gold" style="margin:16px auto 0;display:block" data-act="update">A new version is ready: load it</button>` : ''}<p class="ver">Version ${D.VERSION} · Pocket Change Games</p><button class="tell" data-act="note">Send feedback${meta.notePay() ? cur('gem', '+' + meta.notePay()) : ''}</button>`;
  },
  shop() { if (pc) { room ||= 'spire'; return `<div>${keepPage()}</div><div>${roomPage()}</div>`; } return room ? roomPage() : keepPage(); },
  cards() {
    const d = meta.d, sc = D.CARD_SLOT_COST[d.cardSlots], done = Object.keys(D.CARDS).every(id => meta.relicFull(id));
    const ring = Array.from({ length: D.CARD_SLOT_COST.length }, (_, i) => { const a = i / D.CARD_SLOT_COST.length * Math.PI * 2 - Math.PI / 2, at = `style="left:calc(50% + ${Math.round(Math.cos(a) * 112)}px);top:${Math.round(136 + Math.sin(a) * 92)}px"`, id = d.equip[i], C = D.CARDS[id];
      return C ? `<button class="sock full r${C.rar}" ${at} data-act="equip" data-v="${id}" data-info="card:${id}" aria-label="Put ${C.name} back on the shelf"><img src="assets/${C.img}.png" alt=""></button>` : i < d.cardSlots ? `<span class="sock" ${at}></span>` : i === d.cardSlots ? `<button class="sock shut" ${at} data-act="cardSlot" aria-label="Open another place" ${d.gems < sc ? 'disabled' : ''}>${cur('gem', sc)}</button>` : `<span class="sock shut" ${at}></span>`; }).join('');
    return `<div class="altar"><h2>Relics</h2><img class="heart" src="assets/crystal.png" alt="">${ring}</div>
    <p class="foot">${d.equip.length ? '' : 'Tap a relic to set it by the crystal. '}Only relics around the crystal work. Finding one again makes it stronger.</p>
    <button class="dig" data-act="draw" ${d.gems < D.CARD_COST || done ? 'disabled' : ''}><img src="assets/ruins.png" alt=""><span><b>${done ? 'Every relic is full' : 'Search the ruins'}</b><small>${done ? 'Relic mastery keeps them growing' : D.RARITY.map((r, i) => `${r} ${Math.round(D.RARITY_ODDS[i] * 100)}%`).join(' · ')}</small></span>${done ? '' : cur('gem', D.CARD_COST)}</button>
    ${masteryBtn()}${looksBtn()}
    <div class="shelves">${Object.entries(D.CARDS).map(([id, C]) => relicHtml(id, C)).join('')}</div>
    <h3>Relic sets</h3><p>Wear all three relics of a set together to wake its bonus. It is as strong as the weakest of the three.</p>${unionRow()}${Object.keys(D.SETS).map(setRow).join('')}`;
  },
  arcana() {
    const d = meta.d, have = meta.specials(), all = Object.keys(D.WEAPONS), ids = [...all.filter(id => have[id]), ...later(all.filter(id => !have[id]), id => 'sp-' + id)];
    return `<h2>Specials</h2><p>Your wizard's own spells. Tap one in battle to cast it, then wait for it to recharge. Runes come from rewards and bosses.</p>` + ids.map(id => {
      const w = D.WEAPONS[id], own = have[id];
      return `<div class="item ${own ? '' : 'lock'}" data-info="spec:${id}"><img src="assets/${w.img}.png" alt=""><div><b>${w.name}${w.passive ? ' · always on' : ''}</b><p>${w.desc}</p>${helps(id)}${own ? '' : `<p>Unlock: ${lockName('sp-' + id)}</p>`}</div></div>` +
        (own ? `<div class="track">${Object.entries(w.tracks).map(([k, T]) => { const l = own[k] || 0, m = l >= D.WEAPON_MAX, p = D.weaponCost(l); return `<button class="up ${m ? 'max' : d.runes >= p ? 'can' : 'no'}" data-act="track" data-v="${id}" data-k="${k}" data-info="spec:${id}"><b>${T.name}</b><small>${T.f(T.val(l))}${m ? '' : ' → ' + T.f(T.val(l + 1))}</small>${m ? '<span class="cur">MAX</span>' : cur('rune', p)}</button>`; }).join('')}</div>` : '');
    }).join('');
  },
  rewards() {
    const d = meta.d, t = msTier || d.tier;
    const seg = meta.past(5) ? `<div class="seg"><button data-act="goals" data-v="waves" class="${goalTab === 'waves' ? 'on' : ''}">Waves</button><button data-act="goals" data-v="deeds" class="${goalTab === 'deeds' ? 'on' : ''}">Achievements</button></div>` : `<div class="seg"><button class="on" data-act="goals" data-v="waves">Waves</button><button class="shutseg" ${gate('Achievements', 5)}>Achievements · wave 5</button></div>`;
    if (goalTab === 'deeds' && meta.past(5)) return `<h2>Rewards</h2>${seg}` + Object.keys(D.DEEDS).filter(deedOpen).sort((a, b) => meta.deedReady(b) - meta.deedReady(a)).map(deedRow).join('') + Object.keys(D.DEEDS).filter(id => !deedOpen(id)).map(id => `<div class="item deed lock"><img src="assets/${D.DEEDS[id].img}.png" alt=""><div><b>${D.DEEDS[id].name}</b><p>Unlock: ${deedNeed(id)}</p></div>${KEY_IMG}</div>`).join('');
    return `<h2>Rewards</h2>${seg}<p>Collected the moment you reach the wave.</p><div class="lands">${D.LANDS.map((L, i) => `<button data-act="msTier" data-v="${i + 1}" class="${t === i + 1 ? 'on' : ''} ${i + 1 > meta.maxTier() ? 'far' : ''}" aria-label="${L.name}"><span class="pic" style="background-image:url(assets/scene${i + 1}.png)"></span></button>`).join('')}</div><h3>${D.landName(t)}</h3>` +
      D.MILESTONES.filter(m => m.t === t).map(m => `<div class="ms ${d.claimed.includes(m.id) ? 'got' : ''}" ${m.info ? `data-info="${m.info}" data-act="info" data-v="${m.info}"` : ''}><small>Wave ${m.w}</small><span>${reward(m)}</span><span>${d.claimed.includes(m.id) ? '✓' : ''}</span></div>`).join('');
  },
};
const roomStats = k => Object.keys(D.STATS).filter(id => D.STATS[id].tab === k), openStat = id => !D.STATS[id].lock || meta.unlocks().has(D.STATS[id].lock), openB = id => !D.BUILD[id].lock || meta.unlocks().has(D.BUILD[id].lock);
const canStudy = id => openStat(id) && (meta.d.shop[id] || 0) < D.STATS[id].max && meta.d.gold >= meta.shopCost(id);
const faceOf = k => face(D.ROOMS[k].who || robed(D.keepFor(meta.maxTier()).who));
// The tower cut open: one floor for each kind of upgrade.
function keepPage() {
  const K = D.keepFor(meta.maxTier());
  return `<div class="keep"><div class="crown"><img src="${portrait(K.img)}" alt=""></div><div class="floors">${Object.entries(D.ROOMS).map(([k, R]) => {
    const loft = k === 'loft', ids = loft ? D.CHOICES.filter(openB) : roomStats(k).filter(openStat), n = loft ? ids.filter(id => meta.d.gold >= meta.towerShopCost(id)).length : ids.filter(canStudy).length;
    const first = ids.length ? '' : (loft ? D.CHOICES.map(id => D.BUILD[id].lock) : roomStats(k).map(id => D.STATS[id].lock)).filter(Boolean).sort((a, b) => order(a) - order(b))[0];
    return `<button class="floor ${k} ${ids.length ? '' : 'shut'} ${pc && room === k ? 'here' : ''}" data-act="room" data-v="${k}"><span class="who"><img src="${faceOf(k)}" alt=""></span><span class="what"><b>${R.name}</b><small>${ids.length ? R.sub : 'Unlock: ' + lockName(first)}</small><span class="ics">${ids.slice(0, 8).map(id => `<img src="${loft ? icon(id) : `assets/${D.STAT_IMG[id]}.png`}" alt="">`).join('')}</span></span>${n ? `<em>${n} ready</em>` : ''}</button>`;
  }).join('')}</div></div>${buildsBtn()}<p class="foot">What you learn here lasts forever: every siege starts with it.</p>`;
}
function roomPage() {
  const d = meta.d, u = meta.unlocks(), R = D.ROOMS[room], head = `<div class="roomhead ${room}"><button class="sq" data-act="room" data-v="" aria-label="Back to the tower">‹</button><img src="${faceOf(room)}" alt=""><div><h2>${R.name}</h2><p>${R.say}</p></div></div>`;
  const R0 = room === 'loft' && new Run({ ...meta.config(), quiet: true });
  if (room === 'loft') return head + [...D.CHOICES.filter(openB), ...later(D.CHOICES, id => D.BUILD[id].lock)].map(id => { const B = D.BUILD[id];
    const open = openB(id), l = d.towers[id] || 0, c = meta.towerShopCost(id);
    return `<div class="item ${open ? '' : 'lock'}" data-info="build:${id}"><img src="${icon(id)}" alt=""><div><b>${B.name}</b>${infoDot('build:' + id, B.name)}${pair(B)}${l ? ` <small>Loft level ${l}</small>` : ''}<p>${open ? B.desc : 'Unlock: ' + lockName(B.lock)}</p>${open ? `<p class="raise">Each level raises: ${loftRaises(R0, id).join(', ')}</p>` : ''}${open && D.EVOLVE[id] ? `<p class="evo" data-info="evo:${id}" data-act="info" data-v="evo:${id}"><img src="${icon(id, true)}" alt=""><span>${u.has('evo-' + id) ? 'Evolves into' : 'Evolution:'} <b>${D.EVOLVE[id].name}</b></span></p>` : ''}</div>${open ? `<button class="btn" data-act="buyTower" data-v="${id}" ${d.gold < c ? 'disabled' : ''}>${cur('gold', fmt(c))}</button>` : ''}</div>`;
  }).join('');
  const here = roomStats(room), list = [...here.filter(openStat), ...later(here, id => D.STATS[id].lock)], id = list.includes(picks[room]) ? picks[room] : list[0], S = D.STATS[id], l = d.shop[id] || 0;
  const steps = meta.past(10) ? [1, 5, 25] : [1], buy = n => { const [c, k] = total(S.shop, l, S.max, n); return `<button class="btn ${n === 1 ? 'gold' : ''}" data-act="buyShop" data-v="${id}" data-n="${n}" ${d.gold < c ? 'disabled' : ''}>${n === 1 ? `${R.verb} once` : `×${k}`}${cur('gold', fmt(c))}</button>`; };
  return head + `<div class="meds four">${list.map(x => { const lv = d.shop[x] || 0, top = lv >= D.STATS[x].max, open = openStat(x); return medal(x, lv, `button class="med ${x === id ? 'sel' : ''} ${open ? '' : 'lock'} ${canStudy(x) ? 'can' : ''}" data-act="pick" data-v="${x}"`, top, `<small>${open ? top ? 'MAX' : `Level ${lv}${D.endless(x) ? '' : ' of ' + D.STATS[x].max}` : KEY_IMG + lockShort(D.STATS[x].lock)}</small>`); }).join('')}</div>
    <div class="desk" data-info="stat:${id}"><div class="top"><img src="assets/${D.STAT_IMG[id]}.png" alt=""><div><b>${S.name}</b>${infoDot('stat:' + id, S.name)}<p>${S.desc}</p></div></div>${!openStat(id) ? `<p class="mid">Unlock: ${lockName(S.lock)}</p>` : `<p class="mid">${S.f(S.val(l))}${l < S.max ? ` <i>→</i> <b>${S.f(S.val(l + 1))}</b>` : ' · as good as it gets'}</p>${l < S.max ? `<div class="buys">${steps.map(buy).join('')}</div>` : ''}`}</div>`;
}
// Builds: presets of gold and rune upgrades, relics, plan and jobs.
function buildsBtn() {
  const T = D.BUILDS.from; if (!meta.buildsOpen()) return `<button class="daily shutrow" data-act="locked" data-v="<b>Builds</b><br>Reach the ${D.landName(T)} to save several builds and switch between them."><img src="assets/up-masonry.png" alt=""><span><b>Builds</b><small>Reach the ${D.landName(T)}</small></span>${KEY_IMG}</button>`;
  return `<button class="daily" data-act="builds"><img src="assets/up-masonry.png" alt=""><span><small>Build in use</small><b>${meta.builds()[meta.d.build].name}</b></span><em>${meta.d.sawBuilds ? 'Change' : 'New!'}</em></button>`;
}
function buildsCard() {
  const d = meta.d, all = meta.builds(); d.sawBuilds = true;
  modal(`<h2>Builds</h2><p>Each build keeps its own gold upgrades, rune upgrades, relics, plan and jobs. Switching is free, and gold you have earned since is left for you to spend.</p>
    ${all.map((b, i) => { const on = i === d.build, x = on ? d : b.shop ? b : null, n = x?.plan.length;
      return `<div class="preset ${on ? 'on' : ''}"><div class="ptop"><b>${b.name}</b><button class="tell" data-act="buildName" data-v="${i}">Rename</button></div>${x ? `<span class="ics">${x.equip.map(id => `<img src="assets/${D.CARDS[id].img}.png" alt="${D.CARDS[id].name}">`).join('') || '<small>No relics set</small>'}</span><small>${cur('gold', fmt(meta.goldIn(x)))} in upgrades · ${cur('rune', meta.runesIn(x))} in specials · ${n ? `${n} piece${n > 1 ? 's' : ''} planned` : 'no plan'}</small>` : '<small>Empty</small>'}${on ? '<em>In use</em>' : `<button class="btn ${x ? 'gold' : ''}" data-act="${x ? 'buildUse' : 'buildAsk'}" data-v="${i}">${x ? 'Use this build' : 'Set it up'}</button>`}</div>`; }).join('')}
    ${d.snap ? '<p><small>The siege you have under way keeps the build it began with.</small></p>' : ''}<button class="btn" data-act="resetAsk">Take back gold or runes</button><button class="btn" data-act="close">Done</button>`);
}
// The Ages: one valley and one tower, from the oldest age at the top to the last at the bottom.
function agesPage() {
  const top = meta.maxTier(), t = meta.d.tier;
  return `<div class="ages">${D.LANDS.map((L, i) => { const n = i + 1, best = meta.d.best[n] || 0, far = n > top;
    return `<div class="era ${n === t ? 'now' : ''} ${far ? 'far' : ''}"><button data-act="tier" data-v="${n}" style="background-image:url(assets/scene${n}.png)"><img src="${portrait(D.keepFor(n).img)}" alt=""><span><small class="yr">Year ${L.year}</small><b>${L.name}</b><small>${!far ? best ? `Best wave ${best}` : 'Not defended yet' : `Reach wave ${D.tierWave(i)} in the ${D.landName(i)}`}</small>${!far && D.RULES[i].w ? `<small class="twist">${D.RULES[i].name}</small>` : ''}</span></button>${far ? '' : `<button class="again" data-act="watch" data-v="${n}" aria-label="Watch the ${L.name} begin">▶ Watch</button>`}</div>`; }).join('')}</div>
    <div class="maphead"><button class="sq" data-act="map" aria-label="Back">‹</button><div><h2>The Ages</h2><p>One tower, a thousand years. Pick an age to defend it in.</p></div></div>`;
}
let passage = null;
function playAge(t, then) { passage?.end(); hideTip(); passage = new Passage($('#passage'), t, { sound, verb: pc ? 'Click' : 'Tap', done: () => { passage = null; then?.(); } }); }
// Goals that cannot be met yet are shown locked.
const DEED_AGE = { evolver: 3, dragon: 7 }, deedOpen = id => (DEED_AGE[id] || 1) <= meta.maxTier() && (id !== 'daily' || meta.past(D.DAILY_AFTER));
const deedNeed = id => id === 'daily' ? `reach wave ${D.DAILY_AFTER} in the ${D.landName(1)}` : `reach the ${D.landName(DEED_AGE[id])}`;
const whole = n => n < 1e6 ? Math.floor(n).toLocaleString('en-US') : fmt(n);
function deedRow(id) {
  const A = D.DEEDS[id], l = meta.d.deeds[id] || 0, n = meta.count(id), all = l >= A.at.length, goal = A.at[Math.min(l, A.at.length - 1)], ready = meta.deedReady(id);
  return `<div class="item deed ${ready ? 'ready' : ''}"><img src="assets/${A.img}.png" alt=""><div><b>${A.name}</b> <span class="steps" aria-label="${l} of ${A.at.length} steps">${A.at.map((_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span><p>${A.say(whole(goal))}</p><div class="meter"><i style="width:${Math.min(100, n / goal * 100)}%"></i></div><small>${all ? 'Complete' : `${whole(Math.min(n, goal))} of ${whole(goal)}`}</small></div>${all ? '<b class="ok">✓</b>' : ready ? `<button class="btn gold" data-act="collect" data-v="${id}">Collect<br>${reward(D.DEED_PAY[l])}</button>` : `<span class="pay">${reward(D.DEED_PAY[l])}</span>`}</div>`;
}
function dailyBtn() {
  const y = meta.daily(), T = D.TWISTS[y.twist];
  return `<button class="daily" data-act="daily"><img src="assets/${T.img}.png" alt=""><span><small>Daily siege</small><b>${T.name}</b></span><span class="steps">${D.DAILY.map((_, i) => `<i class="${i < y.got ? 'on' : ''}"></i>`).join('')}</span></button>`;
}
const wait4 = ms => { const m = Math.ceil(ms / 6e4); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const flames = f => { let had = f.got, i = 0; while (i < D.FEST.steps.length && had >= D.FEST.steps[i]) had -= D.FEST.steps[i++]; return { had, need: D.FEST.steps[i] || 0 }; }; // towards the next lantern
const festPrize = p => p.look ? '<b>Lanterns for your tower</b>' : p.gold ? cur('gold', fmt(p.gold)) : reward(p);
const toGo = n => `${n} more flame${n > 1 ? 's' : ''}`, wonToday = f => (f.day === D.today() ? f.n : 0);
function festBtn() {
  const f = meta.fest(), on = D.festOn(), n = meta.festReady(f); if (!f) return ''; const { had, need } = flames(f);
  return `<button class="daily fest ${n ? 'on' : ''}" data-act="fest"><img src="assets/lantern.png" alt=""><span><small>${on ? `${D.FEST.name} · ${on.left} day${on.left > 1 ? 's' : ''} left` : `${D.FEST.name} · over`}</small><b>${n ? `${n} lantern${n > 1 ? 's' : ''} to light!` : !need ? 'Every lantern is lit' : wonToday(f) >= D.FEST.cap ? 'More flames tomorrow' : `${toGo(need - had)} to lantern ${f.lit + 1}`}</b></span><span class="lit">${f.lit} of ${D.FEST.steps.length}<small>lit</small></span></button>`;
}
function festCard() {
  const f = meta.fest(), on = D.festOn(); if (!f) return closeModal(); const n = meta.festReady(f), all = D.FEST.steps.length, p = meta.festPay(f.lit), { had, need } = flames(f), today = wonToday(f), full = today >= D.FEST.cap;
  modal(`<h2>${D.FEST.name}</h2><p>Goblins stole the castle's lights. Win flames in your sieges to light the lanterns again. Every lantern you light gives you a reward.</p>
    <div class="lanterns" aria-hidden="true">${D.FEST.steps.map((_, i) => `<i class="${i < f.lit ? 'on' : i < f.lit + n ? 'ready' : ''}"><img src="assets/lantern.png" alt=""></i>`).join('')}</div><p class="count">${f.lit >= all ? `<b>Every lantern is lit.</b>${on ? ' The castle thanks you!' : ''}` : `${f.lit} of ${all} lanterns lit`}</p>
    ${f.lit >= all ? '' : `<div class="prize"><small>Reward for lantern ${f.lit + 1}</small>${festPrize(p)}</div>${n ? '<button class="btn gold big" data-act="light">Light it</button>' : `<p class="count"><b>${toGo(need - had)} to light it</b></p><div class="meter"><i style="width:${had / need * 100}%"></i></div>`}`}
    ${on ? `${f.lit + n >= all ? '' : `<h3>How to win flames</h3><dl><div><dt>Beat a wave</dt><dd>${cur('ember', '1')}</dd></div><div><dt>Slay the lamp thief, who comes every fifth wave</dt><dd>${cur('ember', D.FEST.thief)}</dd></div></dl><p>${full ? `<b>You have won all ${D.FEST.cap} flames for today.</b> You can win more tomorrow.` : `You can win up to ${D.FEST.cap} flames a day. Today you have won ${today}.`}</p>`}<p><small>The festival ends ${on.left > 1 ? `in ${on.left} days` : 'today'}.</small></p>` : '<p><small>The festival is over, but what you earned is still yours.</small></p>'}<button class="btn" data-act="close">Done</button>`);
}
const giftBtn = () => { const on = meta.giftReady(); return `<button class="gift ${on ? 'on' : ''}" data-act="gifts" aria-label="Gifts"><img src="assets/up-plunder.png" alt=""><span>${on ? 'Open!' : wait4(meta.chestIn())}</span></button>`; };
function giftCard() {
  const left = meta.chestIn(), g = meta.d.gifts, row = (img, name, text, pay, btn, bar = '') => `<div class="item deed ${btn ? 'ready' : ''}"><img src="assets/${img}.png" alt=""><div><b>${name}</b><p>${text}</p>${bar}</div>${btn ? `<button class="btn gold" data-act="gift" data-v="${btn}">Collect<br>${pay}</button>` : `<span class="pay">${pay}</span>`}</div>`;
  modal(`<h2>Gifts</h2><div class="gifts">${row('up-plunder', 'Supply chest', left ? `Refills in ${wait4(left)}` : 'Ready to open', `${cur('gold', fmt(meta.chestGold()))} ${cur('gem', D.CHEST.gems)}`, left ? '' : 'chest')}
    ${Object.entries(D.VISITS).map(([k, V]) => { const n = Math.min(V.days, meta.visited(k)), owed = g.owed.includes(k), got = g[k] === meta.spans(Date.now())[k] && !owed; return row(V.img, V.name, owed ? 'Earned and ready to collect' : got ? `Collected. A new one starts next ${k}` : `Play on any ${V.days} days this ${k}. ${n} of ${V.days} so far`, reward(V).replace(/<b>.*?<\/b>/, ''), owed ? k : '', `<div class="meter"><i style="width:${owed || got ? 100 : n / V.days * 100}%"></i></div>`); }).join('')}</div>
    <p>The days don't have to be in a row. Once opened, the chest refills in ${D.CHEST.hours} hours.</p><button class="btn" data-act="close">Done</button>`);
}
function dailyCard() {
  const y = meta.daily(), T = D.TWISTS[y.twist], end = new Date(); end.setHours(24, 0, 0, 0); const h = Math.ceil((end - Date.now()) / 36e5);
  modal(`<h2>${T.name}</h2><div class="felled"><img src="assets/${T.img}.png" alt=""><span>${T.say}</span></div><p>Today you fight in the ${D.landName(y.tier)}, with all your upgrades, relics and plan. You keep the gold you earn. Play it as often as you like, but each reward below can be won once. A new siege starts in ${h > 1 ? h + ' hours' : 'less than an hour'}.</p>
    ${D.DAILY.map((p, i) => `<div class="ms ${i < y.got ? 'got' : ''}"><small>Wave ${p.w}</small><span>${reward(p)}</span><span>${i < y.got ? '✓' : ''}</span></div>`).join('')}${y.best ? `<p><small>Best today: wave ${y.best}</small></p>` : ''}
    ${y.snap ? `<button class="btn gold big" data-act="dailyOn">Continue · wave ${y.snap.wave}</button><button class="btn" data-act="dailyGo">Start it again</button>` : '<button class="btn gold big" data-act="dailyGo">Begin</button>'}<button class="btn" data-act="close">Not now</button>`);
}
function unionRow() { // two sets at once
  const p = D.unionPower(Object.fromEntries(meta.d.equip.map(id => [id, meta.relicPower(id)]))), v = D.pct(D.UNION * (p || 1));
  return `<div class="rset ${p ? 'on' : ''}"><div class="ptop"><b>Two sets together</b><small>${p ? 'Awake' : 'Needs 6 relic places'}</small></div><p>With two sets awake, everything hits ${v} harder, and your castle, buildings and people are ${v} tougher. ${p ? '' : 'Mix them to suit the age.'}</p></div>`;
}
function setRow(k) {
  const B = D.SETS[k], d = meta.d, p = D.setPower(k, Object.fromEntries(d.equip.map(id => [id, meta.relicPower(id)]))), could = D.setPower(k, Object.fromEntries(B.of.map(id => [id, meta.relicPower(id)])));
  return `<div class="rset ${p ? 'on' : ''}"><div class="ptop"><b>${B.name}</b><small>${p ? 'Awake' : `${B.of.filter(id => d.equip.includes(id)).length} of 3 worn`}</small></div><span class="ics">${B.of.map(id => `<span ${d.cards[id] ? `class="${d.equip.includes(id) ? 'on' : ''}" data-info="card:${id}"` : 'class="unk"'}><img src="assets/${D.CARDS[id].img}.png" alt=""><small>${d.cards[id] ? D.CARDS[id].name : 'Not found yet'}</small></span>`).join('')}</span><p>${B.say(p || could || 1)}</p>${p || could ? '' : '<small>With every relic at level 7</small>'}</div>`;
}
function relicHtml(id, C) {
  const n = meta.d.cards[id] || 0, l = D.cardLevel(n), need = D.CARD_COPIES[l];
  if (!n) return `<div class="relic unk r${C.rar}"><img src="assets/${C.img}.png" alt=""><b>Not found yet</b><small>${D.RARITY[C.rar]} · search the ruins to find it</small></div>`;
  return `<button class="relic r${C.rar} ${meta.d.equip.includes(id) ? 'on' : ''}" data-act="equip" data-v="${id}" data-info="card:${id}"><img src="assets/${C.img}.png" alt=""><b>${C.name}</b><small>${C.d(C.v(meta.relicPower(id)))}</small><small class="lv">Level ${l}${need ? ` · ${n} of ${need}` : meta.d.mastery[id] ? ` · mastery ${meta.d.mastery[id]}` : ' · full'}</small></button>`;
}
function home() {
  meta.visit();
  const d = meta.d;
  paint($('#purse'), cur('gold', fmt(Math.floor(d.gold))) + cur('gem', d.gems) + cur('rune', d.runes) + `<span class="sp"></span><button class="sq" data-act="settings" aria-label="Settings"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5.5" stroke-width="3.5"/><circle cx="12" cy="12" r="9" stroke-width="3.5" stroke-dasharray="3.53 3.54"/></svg></button>`);
  const dots = { rewards: Object.keys(D.DEEDS).some(id => meta.deedReady(id)), shop: Object.keys(D.STATS).some(id => (!D.STATS[id].lock || meta.unlocks().has(D.STATS[id].lock)) && (d.shop[id] || 0) < D.STATS[id].max && d.gold >= meta.shopCost(id)), cards: d.gems >= D.CARD_COST && !Object.keys(D.CARDS).every(id => meta.relicFull(id)), arcana: Object.entries(meta.specials()).some(([id, o]) => Object.keys(D.WEAPONS[id].tracks).some(k => (o[k] || 0) < D.WEAPON_MAX && d.runes >= D.weaponCost(o[k] || 0))) };
  paint($('#nav'), Object.entries(PAGES).map(([k, [n, i]]) => `<button data-act="page" data-v="${k}" class="${page === k ? 'on' : ''} ${shut[k]?.() ? 'shut' : dots[k] ? 'dot' : ''}"><img src="assets/${i}.png" alt="">${shut[k]?.() ? `<i class="till">${shut[k]().replace('at wave', 'Wave').replace('after your first siege', '1 siege')}</i>` : ''}${n}</button>`).join(''));
  $('#page').className = page === 'siege' && mapOpen ? 'map' : page; paint($('#page'), pages[page]());
}

// --- battle screen --------------------------------------------------------------
const TABS = { build: 'Build', folk: 'People', spire: 'Wizard', stone: 'Walls', vault: 'Stores' };
// What still keeps a tab shut, if anything.
const tabNeed = k => { if (k === 'build') return ''; if (k === 'folk') return run.cfg.unlocks.has('up-folk') ? '' : 'up-folk'; const ids = roomStats(k); return ids.some(id => run.available(id)) ? '' : later(ids, id => D.STATS[id].lock).map(id => D.STATS[id].lock)[0]; };
const homeBtn = '<button class="sq" data-act="goHome" aria-label="Save and go to the home screen"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 3 2 12h3v9h5v-6h4v6h5v-9h3z"/></svg></button>';
function hud() {
  if (run.planner) return planHud();
  const d = meta.d, left = run.enemies.length + run.pending.length;
  paint($('#hud'), `${homeBtn}<div class="wv">Wave ${run.wave}<br><small>${run.calm ? run.daily ? 'Daily siege' : D.landName(run.tier) : left + ' left'}</small></div>${cur('supply', fmt(run.mana))}${cur('gold', fmt(Math.floor(run.earn.gold)))}<span class="sp"></span><button class="sq" data-act="speed">×${d.speed}</button><button class="sq" data-act="pause" aria-label="Pause">❚❚</button>`);
  $('#hp i').style.transform = `scaleX(${Math.max(0, run.hp / run.S.health)})`;
  const ph = run.card('phoenix'); paint($('#hp b'), ph ? `<em data-info="phoenix" class="${run.usedPhoenix ? 'burning' : ''}" aria-label="Phoenix ${run.usedPhoenix ? 'burning' : 'ready'}">${run.usedPhoenix ? `<u>+${Math.round(run.fervor() * 100)}%</u>` : ''}<img src="assets/phoenix.png" alt=""></em>` : ''); $('#hp').classList.toggle('reborn', run.rebornT > 0);
  $('#hp span').textContent = run.rebornT > 0 ? `Reborn! Safe for ${Math.ceil(run.rebornT)}s` : `Castle ${fmt(Math.min(run.S.health, Math.ceil(Math.max(0, run.hp))))} / ${fmt(run.S.health)}`;
  const lead = run.cfg.unlocks.has('up-folk'); $('#horn').hidden = !run.calm; $('#spells').hidden = run.calm && !pc; $('#bell').hidden = run.calm || !lead;
  const out = run.folk.filter(f => !f.in).length;
  paint($('#bell'), allIn() ? `<button class="chip on" data-act="bell"><img src="assets/up-folk.png" alt=""><span>Send out</span></button>` : `<button class="chip" data-act="bell" aria-label="Everyone inside: ${out} of ${run.folk.length} people are outside"><img src="assets/up-folk.png" alt=""><span>All inside!</span>${out ? `<b>${out}</b>` : ''}</button>`);
  const w = run.wave, F = D.fronts(w), nf = w > 1 && F.find(f => f.w === w);
  paint($('#horn'), `<button class="btn gold" data-act="horn">Sound the horn${pc ? `<small>Wave ${w}</small>` : ` · wave ${w}`}</button>${meta.past(5) ? `<button class="chip ${run.autoHorn ? 'on' : ''}" data-act="autoHorn">Auto ${run.autoHorn ? 'on' : 'off'}</button>` : firstSiege() ? '' : `<button class="chip shutchip" ${gate('Sounding the horn by itself', 5)}>${KEY_IMG}Auto · wave 5</button>`}`);
  $('#foes').hidden = !run.calm; $('#foes').textContent = nf ? `New attack from the ${nf.name}!` : `Attack from the ${F.map(f => f.name).join(', ')}`;
  if (run.calm && view.aiming) view.aiming = null;
  const sp = Object.keys(run.cfg.weapons).filter(id => !D.WEAPONS[id].passive);
  paint($('#spells'), sp.map((id, i) => { const t = Math.max(0, run.timers[id] || 0), W = D.WEAPONS[id]; return `<button data-act="cast" data-v="${id}" data-info="spec:${id}" aria-label="${W.name}" class="${view.aiming === id ? 'aim' : ''} ${t > 0 || run.calm ? 'wait' : ''}" style="--f:${(t / run.weapon(id, 'cd') * 100).toFixed(0)}%"><img src="assets/${W.img}.png" alt="">${t > 0 ? `<b>${Math.ceil(t)}</b>` : ''}${pc ? `<span>${W.name}</span><kbd>${i + 1}</kbd>` : ''}</button>`; }).join('') + (sp.length ? `<button class="auto ${run.autoCast ? 'on' : ''}" data-act="autoCast">${pc ? `Cast by themselves: ${run.autoCast ? 'on' : 'off'}` : 'Auto'}</button>` : `<small>Your first special: ${lockName('sp-fireball')}</small>`));
  $('#aimhint').hidden = !view.aiming; if (view.aiming) $('#aimhint').textContent = say(`Tap a target for ${D.WEAPONS[view.aiming].name}, or tap the spell again for the thickest group`);
  paint($('#tabs'), Object.entries(TABS).map(([k, n]) => `<button data-act="tab" data-v="${k}" class="${tabNeed(k) ? 'shut' : ''} ${tab === k ? 'on' : locksIn(k).some(isNew) ? 'dot' : ''}">${tabNeed(k) ? KEY_IMG : ''}${n}</button>`).join(''));
  const need = tabNeed(tab);
  paint($('#panel'), need ? `<div class="opens">${KEY_IMG}<b>${TABS[tab]} is locked</b><span>${cap(lockName(need))} to open it.</span></div>${medals(tab === 'folk' ? 'hall' : tab)}` : tab === 'build' ? buildPanel() : tab === 'folk' ? folkPanel() : bulkSeg() + medals(tab));
}
function evoBtn(type) { // evolve all of a kind at once, or say what is still missing
  const F = D.EVOLVE[type], all = run.grid.filter(b => b?.type === type), left = all.filter(b => !b.evo); if (!F || !left.length) return '';
  const know = run.knows(type), n = run.ripe(type), c = D.evolveCost(type), can = Math.min(n, Math.floor(run.mana / c));
  return `<button class="btn evolve ${can ? 'gold' : ''}" data-act="${can ? 'evolveAll' : 'info'}" data-v="${can ? type : 'evo:' + type}" data-info="evo:${type}"><img src="${icon(type, true)}" alt=""><span>${!know ? `Evolution: ${F.name}. Unlock: ${lockName('evo-' + type)}` : !n ? `At level ${D.EVOLVE_LV}, evolves into ${F.name}` : `Evolve ${can > 1 || n > 1 ? (can && can < n ? `${can} of ${n}` : n > 1 ? `all ${n}` : '') + ' ' : ''}into ${F.name}`}</span>${know ? cur('supply', fmt(c * Math.max(1, can || n))) : ''}</button>`;
}
// The plan editor's controls, in the places the battle's normally sit.
function planHud() {
  const n = run.plan.length, last = meta.d.last;
  paint($('#hud'), `${homeBtn}<div class="wv">Your plan<br><small>${n} piece${n === 1 ? '' : 's'}</small></div>${cur('supply', fmt(planCost(run.plan)))}<span class="sp"></span><button class="btn gold" data-act="planDone">Done</button>`);
  $('#horn').hidden = false; $('#bell').hidden = $('#spells').hidden = $('#aimhint').hidden = true;
  paint($('#horn'), `<button class="sq" data-act="planView" data-v="-1" aria-label="Show less land" ${run.view <= 3 ? 'disabled' : ''}>−</button><small>${run.view - 1} rings</small><button class="sq" data-act="planView" data-v="1" aria-label="Show more land" ${run.view >= D.MAXLAND ? 'disabled' : ''}>+</button><button class="chip ${erasing ? 'on' : ''}" data-act="erase">Eraser</button>${cleared ? '<button class="chip" data-act="undoClear">Undo clear</button>' : `<button class="chip" data-act="clearPlan" ${n ? '' : 'disabled'}>Clear all</button>`}`);
  $('#foes').hidden = run.view <= run.startLand; $('#foes').textContent = 'Outside the green circle waits until you buy that land';
  const b = run.grid[view.sel], P = view.placing && D.BUILD[view.placing], towers = run.count(b => b.B.kind === 'tower');
  if (b && !view.placing && !erasing) return paint($('#panel'), `<div class="hint"><span>${b.B.desc}</span><button class="chip" data-act="deselect">Back</button></div><div class="item" data-info="build:${b.type}"><img src="${icon(b.type)}" alt=""><div><b>${b.B.name}</b><p>Number ${run.plan.findIndex(p => p.c === b.c) + 1} of ${n} to be built</p></div></div><div class="grid"><button class="btn" data-act="order" data-v="1">Build first</button><button class="btn" data-act="order" data-v="">Build last</button><button class="btn red wide" data-act="remove">Take out of the plan</button></div>`);
  const hint = erasing ? 'Tap or drag over pieces to take them out.' : P ? `<b>${P.name}.</b> ${P.kind === 'wall' ? 'Tap or drag a line. ' : P.kind === 'tower' ? 'Tap to see its range, tap again to place.' : 'Tap to place.'}` : `Planning is free. In a siege your people build this in number order as supplies allow. Tap a piece to change its turn. Towers ${towers}/${run.cfg.permits}.`;
  paint($('#panel'), `<div class="hint"><span>${hint}</span></div>${palette(towers)}${last.length && !samePlan(last, run.plan) ? `<button class="btn" style="width:100%;margin-top:8px" data-act="useLast">Use last siege's layout (${last.length} pieces)</button>` : ''}`);
}
function openPlan() {
  run = new Planner(meta.config(), meta.d.plan); paused = false; erasing = false; cleared = null; view.fx = []; view.sel = view.hover = -1; view.placing = view.aiming = null; view.showGrid = true; view.user = { z: 1, x: 0, y: 0 };
  $('#battle').classList.add('planning'); $('#home').hidden = true; $('#battle').hidden = false; $('#banner').classList.remove('show'); closeModal(); layout(); hud(); $('#panel').scrollTop = 0;
}
const GROUPS = [['Defenses', ['wall', 'trap']], ['Shelters', ['post']], ['Towers', ['tower']]], UP = 3; let palTab = 0;
const kinds = () => D.CHOICES.filter(id => run.grid.some(b => b && D.sameKind(b.type, id))); // what is standing, all walls as one
function palette(n) { // what can be placed, one group at a time, and a list for upgrading what stands
  const all = [...D.CHOICES.filter(id => run.unlocked(id)), ...later(D.CHOICES, id => D.BUILD[id].lock)], G = GROUPS.map((g, i) => [i, g[0], all.filter(id => g[1].includes(D.BUILD[id].kind))]); if (!run.planner && kinds().length) G.push([UP, 'Upgrade']);
  const at = G.find(g => g[0] === palTab) || G[0], seg = G.length > 1 ? `<div class="seg">${G.map(g => `<button data-act="palTab" data-v="${g[0]}" class="${at === g ? 'on' : ''}">${g[1]}</button>`).join('')}</div>` : '';
  if (at[0] === UP) return seg + upList();
  return seg + `<div class="pal">${at[2].map(id => { const B = D.BUILD[id], c = run.placeCost(id); if (!run.unlocked(id)) return `<button class="shut" data-act="info" data-v="build:${id}" data-info="build:${id}" aria-label="${B.name}, locked"><img src="${icon(id)}" alt=""><small>${KEY_IMG}${lockShort(B.lock)}</small></button>`; return `<button data-act="place" data-v="${id}" data-info="build:${id}" aria-label="${B.name}" class="${view.placing === id ? 'sel' : ''} ${run.mana < c || B.kind === 'tower' && n >= run.cfg.permits ? 'no' : ''}"><img src="${icon(D.isWall(id) ? run.wallNow().type : id)}" alt="">${pair(B)}${cur('supply', fmt(c))}${isNew(B.lock) ? NEW : ''}</button>`; }).join('')}</div>${at[0] === 2 && permitNext() ? `<p class="permit">Another tower permit: ${permitNext()}</p>` : ''}`;
}
const permitNext = () => { const m = D.MILESTONES.filter(m => m.unlock === 'slot' && !meta.d.claimed.includes(m.id)).sort((a, b) => a.t - b.t || a.w - b.w)[0]; return m && `reach wave ${m.w} in the ${D.landName(m.t)}`; };
const stageName = b => b.B.kind === 'wall' ? D.BUILD[D.nextWall(b.type)].stage : 'Lv ' + (b.lvl + 1);
function groupBtn(type, cls = '') { // one step up for every piece of this kind that is furthest behind
  const a = run.allCost(type), all = run.grid.filter(b => b && D.sameKind(b.type, type));
  if (!a.n) { const nx = D.isWall(type) && all.map(b => D.nextWall(b.type)).find(t => t && !run.unlocked(t)); return `<button class="btn ${cls}" disabled>${all.some(b => b.prog < 1) ? 'Being built' : nx ? `${D.BUILD[nx].stage}: ${lockShort(D.BUILD[nx].lock)}` : 'Max level'}</button>`; }
  const some = a.can && a.can < a.n; return `<button class="btn gold ${cls}" data-act="upAll" data-v="${type}" ${a.can ? '' : 'disabled'}>${some ? `${a.can} of ${a.n}` : a.n > 1 ? `All ${a.n}` : 'Upgrade'} to ${stageName(a.first)} ${cur('supply', fmt(some ? a.canCost : a.cost))}</button>`;
}
function upList() {
  return kinds().map(id => {
    const all = run.grid.filter(b => b && D.sameKind(b.type, id)), wall = D.isWall(id), lv = all.map(b => b.lvl), lo = Math.min(...lv), hi = Math.max(...lv), evo = all.some(b => b.evo), b0 = all.reduce((a, b) => run.rank(b) < run.rank(a) ? b : a);
    const what = wall ? D.WALLS.map(k => [all.filter(b => b.type === k).length, D.BUILD[k].stage]).filter(x => x[0]).map(x => x.join(' ')).join(', ') : lo === hi ? 'Lv ' + lo : `Lv ${lo} to ${hi}`;
    return `<div class="item kind" data-info="spot:${b0.c}"><img src="${icon(b0.type, evo)}" alt=""><div><b>${D.formOf(id, evo && all.every(b => b.evo)).name}${all.length > 1 ? ' ×' + all.length : ''}</b><p>${what}</p></div>${groupBtn(id)}${run.knows(id) && run.ripe(id) ? evoBtn(id) : ''}</div>`;
  }).join('');
}
function keepPlan() { if (run?.planner) { meta.d.plan = run.plan.map(p => ({ ...p })); save(); } } // every change is saved at once
function crewLine(b) { // who is stationed here
  if (b.prog < 1 || b.B.kind !== 'tower' && b.B.kind !== 'post') return ''; const here = run.folk.filter(f => f.at === b);
  if (b.B.kind === 'post') return `<p>Room for ${D.postRoom(b)}${b.lvl < D.POST_MAX ? ', more as it levels up' : ''}. Inside now: ${here.length || 'no one'}</p>`;
  return run.hasJob('apprentice') ? `<p>${here.length ? `<b>${here.length > 1 ? here.length + ' apprentices' : 'An apprentice'} on duty: +${Math.round(b.boost * 100)}% power</b>` : `No apprentice on duty${run.jobs.apprentice ? run.calm ? '. They take their places when the wave begins' : '' : '. Put someone to work as one under People'}`}</p>` : '';
}
const wallAuto = () => `<button class="chip ${run.auto && run.autoWall ? 'on' : ''}" data-act="autoWall">Auto-upgrade walls ${run.auto && run.autoWall ? 'on' : 'off'}</button>`;
function buildPanel() {
  const b = run.grid[view.sel];
  const auto = firstSiege() ? '' : !meta.past(10) ? `<button class="chip shutchip" ${gate('Auto-build', 10)}>${KEY_IMG}Auto-build · wave 10</button>` : `<button class="chip ${run.auto ? 'on' : ''}" data-act="auto">Auto-build ${run.auto ? 'on' : 'off'}</button>`;
  if (b && !view.placing) {
    const wall = b.B.kind === 'wall', t = !wall;
    return `<div class="hint"><span>${b.B.desc}</span><button class="chip" data-act="deselect">Done</button></div><div class="item" data-info="spot:${b.c}"><img src="${icon(b.type, b.evo)}" alt=""><div><b>${b.B.name}${t ? ` · Lv ${b.lvl}` : ''}</b><p>${b.prog < 1 ? 'Under construction' : b.max ? `Strength ${fmt(b.hp)} / ${fmt(b.max)}` : 'Cannot be destroyed'}</p>${crewLine(b)}</div></div>
    <div class="grid">${evoBtn(b.type)}${groupBtn(b.type, 'wide')}${b.B.kind === 'tower' && run.hasJob('apprentice') ? `<button class="btn wide" data-act="first">${b.first ? '★ Apprentices come here first' : '☆ Send apprentices here first'}</button>` : ''}<button class="btn red wide" data-act="remove">Remove this one ${cur('supply', '+' + fmt(run.refund(b.c)))}</button></div>${wall ? `<div class="hint"><span>Your people can upgrade walls by themselves, weakest first.</span>${wallAuto()}</div>` : ''}`;
  }
  const q = !b && !view.placing && run.planned(view.sel);
  if (q) { // a faint piece: planned, not built yet
    const B = D.BUILD[q.type], why = run.why(q.c, q.type), c = run.placeCost(q.type);
    return `<div class="hint"><span>Planned here, not built yet. Changes here last for this siege only.</span><button class="chip" data-act="deselect">Done</button></div><div class="item" data-info="build:${q.type}"><img src="${icon(q.type)}" alt=""><div><b>${B.name}</b><p>${why || (run.auto ? 'Your people will build it when its turn comes' : 'Auto-build is off')}</p></div></div>
    <div class="grid"><button class="btn gold" data-act="buildNow" ${why ? 'disabled' : ''}>Build now ${cur('supply', fmt(c))}</button><button class="btn" data-act="order" data-v="1">Build first</button><button class="btn red wide" data-act="remove">Skip it this siege</button></div>`;
  }
  const n = run.count(b => b.B.kind === 'tower'), P = view.placing && D.BUILD[view.placing], left = run.left();
  const rest = left.length && !P ? `<div class="hint"><span><b>Your plan:</b> ${left.length} left to build, shown faintly. Tap one to change it.</span><button class="chip" data-act="dropRest">Skip the rest</button></div>` : '';
  const hint = P && P.kind === 'wall' && !meta.past(5) ? '<b>Wall.</b> Tap or drag a line to build it.' : P ? `<b>${P.name}.</b> ${P.desc} ${P.with ? `<b>${P.with === '*' ? 'Any special' : D.WEAPONS[P.with].name}:</b> ${P.joins} ` : ''}${P.kind === 'wall' ? 'Tap or drag a line. New walls go straight to your best level so far, or as far as supplies allow.' : P.kind === 'tower' ? 'Tap to see its range, tap again to build.' : 'Tap to place.'}` : `Pick something to build, or tap a building. Hold anything for details.${run.unlocked('ballista') ? ` Towers ${n}/${run.cfg.permits}.` : ''}`;
  if (palTab === UP && !P && kinds().length) return `<div class="hint"><span>Upgrades the whole kind, weakest first.</span>${kinds().some(D.isWall) ? wallAuto() : ''}</div>${palette(n)}`;
  return `<div class="hint"><span>${hint}</span>${auto}</div>${rest}${palette(n)}`;
}
function folkPanel() {
  const c = run.recruitCost();
  const open = Object.entries(D.JOBS).filter(([k]) => run.hasJob(k)), shut = later(Object.keys(D.JOBS), k => D.JOBS[k].lock);
  return `<div class="hint"><span>${run.jobs.healer ? 'Only healers can mend wounds' : 'Wounds never heal on their own'}. One fallen villager returns free after each wave. Anyone inside the tower is safe.</span><button class="chip ${run.autoRecruit ? 'on' : ''}" data-act="autoRecruit">Auto-replace ${run.autoRecruit ? 'on' : 'off'}</button></div>${medals('hall')}` + open.map(([k, J]) => {
    const extra = J.mult ? ` · ${fmt(run.S.damage * run.S.drill * J.mult)} damage each` : k === 'healer' && run.jobs.healer ? ` · salve left ${Math.round(run.folk.reduce((a, f) => a + (f.job === k ? f.salve : 0), 0) * 100)}%` : '';
    const pips = run.folk.filter(f => f.job === k).map(f => { const h = Math.max(0, Math.min(1, f.hp / run.maxOf(f))), rk = D.rankOf(f); return `<i class="${h < D.BADLY_HURT ? 'bad' : ''} ${rk ? 'r' + rk : ''}"><u style="width:${Math.round(h * 100)}%"></u></i>`; }).join('');
    return `<div class="item" data-info="job:${k}"><img src="assets/${J.img}.png" alt=""><div><b>${J.name}: ${run.jobs[k]}${isNew(J.lock) ? NEW : ''}</b><div class="pips">${pips}</div><p>${J.desc}${extra}</p></div><div class="two"><button class="btn gold" data-act="job" data-v="${k}" aria-label="One more to ${J.name}" ${run.jobs[k] >= run.folk.length ? 'disabled' : ''}>+1</button><button class="chip ${run.inside[k] ? 'on' : ''}" data-act="inside" data-v="${k}">${run.inside[k] ? 'Stay inside' : 'Go out'}</button></div></div>`;
  }).join('') + shut.map(k => `<div class="item lock" data-info="job:${k}" data-act="info" data-v="job:${k}"><img src="assets/${D.JOBS[k].img}.png" alt=""><div><b>${D.JOBS[k].name}</b><p>Unlock: ${lockName(D.JOBS[k].lock)}</p></div>${KEY_IMG}</div>`).join('') + (run.lost ? `<button class="btn" style="width:100%" data-act="recruit" ${run.mana < c ? 'disabled' : ''}>Replace a fallen villager (${run.lost} lost) ${cur('supply', fmt(c))}</button>` : '') + '<button class="btn" style="width:100%;margin-top:8px" data-act="folkHelp">How your people work</button>';
}
const allIn = () => Object.values(run.inside).every(Boolean);
// What makes this age different, and what to bring for it.
const ruleCard = t => { const R = D.RULES[t - 1]; return !R.w ? '' : `<div class="rule"><img src="${face(dress(D.ENEMIES[R.img].img, t))}" alt=""><span><b>${R.name}</b><small>${R.say}</small>${R.ward ? `<small><b class="wd">${D.wardText(t)}</b></small>` : ''}<small><i>Bring:</i> ${R.answer}</small>${R.best?.length ? `<small><i>Relic sets:</i> ${D.setNames(t)}</small>` : ''}</span></div>`; };
// After a fall in the ages before that: the wall, and in the Age of War something that breaks shields.
function basics(R) {
  const T = run.tally; if (run.hp > 0 || run.wave < R.w || run.wave >= D.tierWave(run.tier) || T.shut === undefined) return '';
  const war = R.traits?.includes('shield'), open = !T.shut, cold = war && !T.fire;
  const fire = 'Build a Flame Tower or Meteor Spire: three hits of fire or a blast break a shield.';
  const [title, say, img] = open ? ['Close your wall', `Your wall had an opening when the last wave began, and the horde pours through a gap. Close it all the way around.${cold ? ' ' + fire : ''}`, 'palisade'] : cold ? ['Break their shields', `You had no fire or blasts. ${fire}`, 'ballista'] : ['Grow stronger', 'Your wall was closed. Raise Bolt Power first, then Masonry and Castle Health.', 'up-damage'];
  return `<div class="rule advice"><img src="${D.BUILD[img] ? icon(img) : `assets/${img}.png`}" alt=""><span><b>${title}</b><small>${say}</small></span></div>`;
}
// After a fall in an age that asks for a certain build: what held, and what to try.
function advice(e) {
  const R = D.RULES[run.tier - 1]; if (!R.best && R.w) return basics(R); if (!R.best || run.hp > 0 || run.wave < D.WARD[0] || run.wave >= D.tierWave(run.tier)) return '';
  const by = {}; let all = 0; for (const [k, v] of Object.entries(e.dealt || {})) { const s = D.sideOf(k); by[s] = (by[s] || 0) + v; all += v; } if (!all) return '';
  const [top, v] = Object.entries(by).sort((a, b) => b[1] - a[1])[0], share = Math.round(v / all * 100), who = D.SIDES[top], bad = R.ward?.[top] < 0.5, lone = !R.best.length && share > 60;
  const say = bad ? `${share}% of your damage came from ${who}, and this age shrugs most of that off. Try a build around ${D.setNames(run.tier)}.` : lone ? `${share}% of your damage came from ${who}. Enemies here harden against a single source, so build around two.` : R.best.length ? `Builds around ${D.setNames(run.tier)} do best in this age.` : 'Two relic sets worn together do best in this age.';
  return `<div class="rule advice"><img src="${face(dress(D.ENEMIES[R.img].img, run.tier))}" alt=""><span><b>${R.name}</b><small>${say}</small>${meta.buildsOpen ? '<button class="btn" data-act="builds">See your builds</button>' : ''}</span></div>`;
}
function warn() { const R = D.RULES[run.tier - 1], h = meta.d.hints; if (!R.w || h['rule-' + run.tier]) return; h['rule-' + run.tier] = 1; toast(`<img src="${face(dress(D.ENEMIES[R.img].img, run.tier))}"><span><b>${D.landName(run.tier)}: ${R.name}</b><br>${R.say} It starts at wave ${R.w}.${R.ward ? '<br>' + D.wardText(run.tier) : ''}<br><b>Bring:</b> ${R.answer}</span>`, true); }
// The first time a new kind of enemy turns up, say who it is and what it does.
function meet() {
  for (const k of new Set([...run.pending, ...run.enemies].map(p => p.type))) { const E = D.ENEMIES[k], h = meta.d.hints; if (!E.tell || h['met-' + k]) continue; h['met-' + k] = 1; toast(`<img src="${face(dress(E.img, run.tier))}"><span><b>New enemy: ${E.name}</b><br>It ${E.short}.</span>`, true); }
}
function banner(t, sub = '') { const b = $('#banner'); b.innerHTML = `<b>${t}</b>${sub ? `<small>${sub}</small>` : ''}`; b.classList.toggle('won', !!sub); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// A home-screen icon keeps the settings it was added with. Old icons (before version 19) draw behind the clock: iOS then blurs the top and leaves
// a dead strip at the bottom. New ones open ?app=2 (manifest.json) and start below the clock, though some iPhones still ask for a gap there.
// FIT holds a choice made by hand ('up' or 'down') for this device only.
const FIT = 'wizards-keep-fit2', newIcon = new URLSearchParams(location.search).get('app') === '2';
function sizes() {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)'; document.body.append(p); const gap = p.offsetHeight; p.remove();
  const app = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches, tall = Math.max(screen.height, screen.width), high = Math.round(Math.max(innerHeight, visualViewport?.height || 0));
  return { app, gap, tall, high, upright: innerHeight > innerWidth };
}
let raised = false, sideways = false;
function fit() {
  if (document.activeElement?.tagName === 'INPUT') return; // the keyboard makes the page short too
  const z = sizes(); let by = null; try { by = localStorage.getItem(FIT); } catch { /* fine */ }
  raised = z.app && z.upright && z.gap > 0 && (by ? by === 'up' : newIcon);
  const st = document.documentElement.style; st.setProperty('--fade', navigator.standalone && z.upright ? '22px' : '0px'); // iOS blurs the first 28 points or so below the clock in home-screen apps: keep text out of it
  st.setProperty('--top', raised ? '0px' : 'env(safe-area-inset-top)'); st.setProperty('--h', raised ? `${Math.min(z.high, z.tall - z.gap)}px` : '100dvh');
}
function layout() {
  const was = pc; pc = isWide(); if (pc !== was) { document.documentElement.classList.toggle('pc', pc); (pc ? $('#actions') : $('#stage')).append($('#bell')); hideTip(); if (view) run ? hud() : home(); }
  fit(); if (!run) return; if (pc) { const s = $('#stage'); view.resize(s.clientWidth, s.clientHeight); acc = 0; return; } const a = $('#app'), H = a.clientHeight - parseFloat(getComputedStyle($('#battle')).paddingTop);
  view.resize(a.clientWidth, Math.round(Math.min(H * 0.6, a.clientWidth * (navigator.standalone ? 0.92 : 0.97) + 60)) - $('#actions').offsetHeight); acc = 0; // a square map is plenty: the rest goes to the upgrades
}
// The first time a siege goes past your best wave, drop to a speed you can react at. Once per siege; the button still works after.
function easeOff(best) {
  if (run.eased || run.wave <= best) return; run.eased = true;
  if (meta.d.speed > D.EASE_TO) { meta.d.fast = meta.d.speed; meta.d.speed = D.EASE_TO; toast(`<b>Wave ${run.wave} is new to you.</b> Slowed to ×${D.EASE_TO}.`); }
}
// What the achievements count, read from the siege so far.
const sums = r => { const n = k => r.tally.slain[k] || 0; return { boss: Object.keys(D.ENEMIES).filter(k => D.ENEMIES[k].boss).reduce((a, k) => a + n(k), 0), dragon: n('dragon'), waves: r.wave - 1, casts: r.tally.casts || 0, supplies: r.tally.supplies, evolved: r.tally.evolved || 0, safe: r.lost + r.recruits + (r.tally.back || 0) ? 0 : r.wave }; };
let flamed = 0, flamesWon = 0, waveFrom = { gold: 0, kills: 0 }, ending = null, counted = null, waiting = new Set();
function beginDaily(snap) {
  if (!snap) { meta.d.runs++; meta.d.day.snap = null; }
  begin(snap, true); if (!snap) toast(`<img src="assets/${run.twist.img}.png"><span><b>${run.twist.name}</b><br>${run.twist.say}</span>`, true);
}
function begin(snap, daily) {
  endShown = false;
  if (!snap && !daily) { if (meta.d.snap?.wave > 1) record(meta.d.snap); meta.d.kills += meta.d.snap?.kills || 0; if (meta.d.snap) meta.d.last = meta.d.snap.plan; meta.d.snap = null; meta.d.runs++; if (meta.d.fast) { meta.d.speed = meta.d.fast; meta.d.fast = 0; } } // back to the grinding speed
  run = new Run(meta.config(snap, daily)); run.daily = daily ? meta.d.day.on : null; counted = sums(run); waiting = new Set(Object.keys(D.DEEDS).filter(id => meta.deedReady(id))); banked = { ...run.earn }; flamed = run.earn.flames; flamesWon = 0; paused = erasing = false; view.fx = []; view.fallT = 0; waveFrom = { gold: run.earn.gold, kills: run.kills }; run.eased = !!snap && !!meta.d.fast; view.sel = -1; view.placing = view.aiming = null; tab = 'build'; view.showGrid = true; view.user = { z: 1, x: 0, y: 0 };
  $('#battle').classList.remove('planning'); $('#home').hidden = true; $('#battle').hidden = false; $('#banner').classList.remove('show'); closeModal(); layout(); easeOff(meta.d.best[run.tier] || 0); hud(); warn(); save();
  if (!snap && !daily && !meta.d.hintsOff && G.active(meta.d) && meta.d.start.n) toast(`<img src="assets/book.png"><span><b>Siege ${Math.min(meta.d.start.n + 1, G.PLAN.length)} of ${G.PLAN.length}</b><br>${G.step(meta.d).say}</span>`, true);
  navigator.wakeLock?.request('screen').catch(() => {});
}
// Move earnings into the purse, then record where we are. Both go in one save, so nothing is lost or paid twice.
function bank(ended) {
  const d = meta.d;
  d.gold += run.earn.gold - banked.gold; d.gems += run.earn.gems - banked.gems; d.runes += run.earn.runes - banked.runes; banked = { ...run.earn };
  if (ended) d.last = run.plan.map(p => ({ ...p })); if (!run.cfg.build) d.jobs = Object.fromEntries(Object.keys(run.jobs).map(k => [k, run.jobs[k] + run.fell[k]])); d.auto = run.auto;
  const c = sums(run); meta.addUp(c, counted); counted = c;
  if (run.earn.flames > flamed) { const was = meta.festReady(); flamesWon += meta.addFlames(run.earn.flames - flamed); if (meta.festReady() > was) { toast('<img src="assets/lantern.png"><span><b>A lantern is ready to light!</b><br>Find it on the Siege page.</span>', true); sound('loot'); } } flamed = run.earn.flames;
  if (run.daily) for (const p of meta.reachDaily(run.wave)) { toast(`<b>Daily siege, wave ${p.w}!</b> ${reward(p)}`); sound('loot'); }
  const got = run.daily ? [] : meta.reach(run.tier, run.wave);
  if (got.length) {
    run.cfg.unlocks = meta.unlocks(); run.cfg.permits = meta.permits(); run.cfg.weapons = meta.specials(); run.recalc();
    for (const m of got) { meta.d.fresh.push(...[m.unlock, m.also].filter(Boolean)); toast(`Wave ${m.w}! ${reward(m)}${m.why && !meta.d.vet ? `<br><small>${m.why}</small>` : ''}`, !!m.why); } sound('loot');
    stats.add('reach', { t: run.tier, w: run.wave });
    const up = got.find(m => m.unlock?.startsWith('tier')); if (up && !ended) tierOpen(+up.unlock.slice(4), up);
  }
  if (ended) d.kills += run.kills; d.tot.gold = Math.max(d.tot.gold || 0, run.earn.gold);
  if (ended) record(run, flamesWon);
  const snap = ended ? null : run.snapshot(); if (run.daily) d.day.snap = snap; else d.snap = snap;
  for (const id in D.DEEDS) if (!waiting.has(id) && meta.deedReady(id)) { waiting.add(id); toast(`<img src="assets/${D.DEEDS[id].img}.png"><span><b>Achievement: ${D.DEEDS[id].name}</b><br>Collect it under Rewards.</span>`, true); }
  savedAt = performance.now(); save(); if (ended) sync(); return got;
}
function tierOpen(t, m) { // the years go by, then what the new age brings
  paused = true; playAge(t, () => modal(`<h2>The ${D.landName(t)} begins</h2><div class="felled"><img src="${portrait(D.keepFor(t).img)}" alt=""><span>${t === 2 ? 'You know how to hold a siege. Now the real war begins.' : 'Your tower stands, but a harder war is here.'}</span></div><p class="won">${reward({ ...m, name: '' })}</p>
    <p>Enemies are far tougher in this age, but gold is worth ×${D.tierGold(t)} and there are new rewards to win. What you learned in the Keep, your relics and specials come with you. Start it from the Siege page whenever you like.</p><button class="btn gold big" data-act="unpause">Finish this siege</button><button class="btn" data-act="goHome">Save and go home</button>`));
}
let endShown = false, savedAt = 0;
const keep = () => { if (run && !run.over && !run.planner && !stale) bank(false); }; // between waves and mid-battle alike
// The end-of-siege recap: each source's amount and its share, biggest first; small ones are added up.
function shares(o, name, n) {
  const all = Object.entries(o).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]), sum = all.reduce((t, e) => t + e[1], 0), rest = all.slice(n).reduce((t, e) => t + e[1], 0);
  return [...all.slice(0, n).map(([k, v]) => [name(k), v]), ...(rest ? [['Everything else', rest]] : [])].map(([k, v]) => [k, `${fmt(v)} <small>${v / sum < 0.01 ? '<1' : Math.round(v / sum * 100)}%</small>`]);
}
// One plain tip after each of a new player's sieges: what went wrong, what to raise now, and what to try next.
function starterNote(gift, fell) {
  const d = meta.d, bare = fell && run.count(b => b.B.kind === 'wall') < 3, won = run.wave > G.GOAL, last = !G.active(d);
  const why = won ? `You beat wave ${G.GOAL}!` : run.wave < 2 ? 'Build a wall, then sound the horn when you are ready.' : bare ? 'Nothing stood in their way. Build a wall before you sound the horn.' : fell ? 'Every tower falls in the end, and your gold is yours to keep.' : 'Your gold is yours to keep.';
  return `<div class="note"><p>${why}</p>${d.start.todo.length ? `<p><b>Now raise ${G.listed(d)}.</b></p>` : ''}${gift ? `<small>We added ${gift} gold so you can afford it.</small>` : ''}${last ? '<small>That was the starter plan. The castle is in your hands now!</small>' : run.wave > 1 ? `<small><i>Next siege:</i> ${G.step(d).say}</small>` : ''}</div>`;
}
// A finished siege, kept small so the last few can be looked at again. r: a run, or the snapshot of one that was dropped for a new siege.
const LOG_MAX = 15, ints = o => Object.fromEntries(Object.entries(o || {}).filter(e => e[1] > 0).map(([k, v]) => [k, Math.ceil(v)]));
function record(r, flames = 0) {
  const T = r.tally || {}, fell = r.hp <= 0 && D.ENEMIES[r.killer], P = r.usedPhoenix && T.phoenix;
  meta.d.log.unshift({ at: Date.now(), t: r.tier, w: r.wave, by: fell ? r.killer : null, tw: r.daily ? r.cfg.twist : null, top: r.wave >= ((r.daily ? meta.d.day.best : meta.d.best[r.tier]) || 0), gold: Math.floor(r.earn?.gold || 0), gems: r.earn?.gems || 0, runes: r.earn?.runes || 0, flames, kills: r.kills || 0,
    hurt: ints(fell ? T.last : T.tower), dealt: ints(T.dealt), slain: ints(T.slain), lost: (r.lost || 0) + (r.recruits || 0) + (T.back || 0), mended: Math.floor(T.healed || 0), ruined: T.ruined || 0, carried: Math.floor(T.supplies || 0),
    phx: r.card?.('phoenix') ? P ? { w: P.wave, by: P.by, might: Math.round(r.fervor() * 100), since: r.kills - P.kills } : r.usedPhoenix ? 'used' : 'idle' : null });
  meta.d.log.length = Math.min(meta.d.log.length, LOG_MAX); return meta.d.log[0];
}
const an = n => (/^[AEIOU]/.test(n) ? 'an ' : 'a ') + n, felled = e => e.by ? `<div class="felled"><img src="${face(dress(D.ENEMIES[e.by].img, e.t))}" alt=""><span>The final blow came from <b>${an(D.ENEMIES[e.by].name)}</b></span></div>` : '';
const won = e => `<div class="won">${cur('gold', '+' + fmt(e.gold))}${e.gems ? cur('gem', '+' + e.gems) : ''}${e.runes ? cur('rune', '+' + e.runes) : ''}${e.flames ? cur('ember', '+' + e.flames) : ''}</div>`;
const siegeName = e => `${e.tw ? `${D.TWISTS[e.tw]?.name || 'Daily siege'}, ` : ''}${D.landName(e.t)}, wave ${e.w}`;
function details(e) { // the tables, on the end screen and in the list of recent sieges
  const P = e.phx, more = P?.w ? e.w - P.w : 0;
  return recap(e.by ? 'What brought it down (last wave)' : 'Damage to your tower', shares(e.hurt, k => D.ENEMIES[k]?.name || k, 3))
    + (P ? recap('Phoenix', P === 'idle' ? [['Not needed', 'Still waiting']] : P === 'used' ? [['Brought your tower back', 'Earlier this siege']] : [['Brought your tower back', `Wave ${P.w}`], ['After a blow from', an(D.ENEMIES[P.by].name)], ['Kept you going for', more ? `${more} more wave${more > 1 ? 's' : ''}` : 'The same wave'], ['Extra damage it left you', `+${P.might}%`], ['Enemies slain since', fmt(P.since)]]) : '')
    + recap('Your damage', shares(e.dealt, k => ({ bolt: "Wizard's bolts", bow: 'Archers', thorns: 'Briar Walls' })[k] || D.sourceName(k), 5))
    + recap('Enemies slain', [['Total', fmt(e.kills)], ...Object.entries(e.slain).sort((a, b) => b[1] - a[1]).map(([k, n]) => [D.ENEMIES[k]?.name || k, fmt(n)])])
    + recap('Your side', [['People lost', e.lost], ...(e.mended ? [['Health mended', fmt(e.mended)]] : []), ['Buildings destroyed', e.ruined], ['Supplies carried home', fmt(e.carried)]]);
}
// The last few sieges, from the Siege page. n: the one being looked at.
function sieges(n) {
  const L = meta.d.log, e = L[n];
  if (e) modal(`<h2>${e.by ? 'The tower fell' : 'You left this siege'}</h2>${felled(e)}<div>${siegeName(e)}${e.top ? ' · best at the time' : ''}<br><small>${when(e.at)}</small></div>${won(e)}${details(e)}<div class="ends two"><button class="btn gold big" data-act="sieges">All recent sieges</button><button class="btn" data-act="close">Done</button></div>`);
  else modal(`<h2>Recent sieges</h2><p>Your last ${LOG_MAX} sieges, newest first. Tap one for its full recap.</p><div class="log">${L.map((e, i) => `<button data-act="sieges" data-v="${i}"><img src="${e.by ? face(dress(D.ENEMIES[e.by].img, e.t)) : portrait(D.keepFor(e.t).img)}" alt=""><span><b>${siegeName(e)}</b><small>${e.by ? `Fell to ${an(D.ENEMIES[e.by].name)}` : 'You left'} · ${when(e.at)}</small></span>${cur('gold', fmt(e.gold))}</button>`).join('')}</div><div class="ends"><button class="btn" data-act="close">Done</button></div>`);
  $('#modal .box').scrollTop = 0;
}
const recap = (title, rows) => rows.length ? `<section><h3>${title}</h3><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>` : '';
function finish() {
  if (endShown) return; endShown = true; const guided = !run.daily && !meta.d.hintsOff && G.active(meta.d);
  stats.add('end', { t: run.tier, w: run.wave, by: run.hp <= 0 ? run.killer : null, ...(run.daily ? { daily: run.cfg.twist } : {}) }); stats.send();
  const before = (run.daily ? meta.d.day.best : meta.d.best[run.tier]) || 0; bank(true); const e = meta.d.log[0], top = run.daily ? meta.d.day.best : meta.d.best[run.tier];
  const r = run.wave > before || run.wave === top;
  const gift = guided ? G.settle(meta.d, run.wave, l => !l || meta.unlocks().has(l)) : 0; if (guided) save();
  const nx = run.daily ? D.DAILY[meta.d.day.got] : D.MILESTONES.find(m => m.t === run.tier && !meta.d.claimed.includes(m.id));
  const fell = run.hp <= 0 && D.ENEMIES[run.killer];
  modal(`<h2>${run.hp <= 0 ? 'The tower has fallen' : 'You retreat'}</h2>${felled(e)}
    <div>${run.daily ? `${run.twist.name}, ` : ''}${D.landName(run.tier)}, wave ${run.wave}${r ? ' · best yet' : ` · best ${before}`}</div>${won(e)}${run.daily ? '' : advice(e)}
    ${guided ? starterNote(gift, fell) : ''}${nx ? `<p><small>Next reward at wave ${nx.w}: ${reward(nx)}</small></p>` : ''}
    ${guided ? '<details><summary>See the full recap</summary>' : ''}${details(e)}${guided ? '</details>' : ''}
    ${run.plan.length && !samePlan(run.plan, meta.d.plan) ? `<button class="btn" data-act="keepLayout">${meta.d.plan.length ? 'Replace my plan with this layout' : 'Save this layout as my plan'}</button>` : ''}
    ${!meta.d.vet && meta.d.runs >= 2 && meta.d.runs <= 6 ? '<button class="btn ask" data-act="note"><b>How is the game so far?</b><small>Tell the maker what you like, or what got in your way</small>' + (meta.notePay() ? cur('gem', '+' + meta.notePay()) : '') + '</button>' : '<button class="tell" data-act="note">Send feedback</button>'}
    <div class="ends"><button class="btn gold big" data-act="home" data-v="shop">Upgrade your tower</button><button class="btn" data-act="again">Defend again</button></div>`);
  $('#modal .box').scrollTop = 0;
}
const cloudState = () => !cloud.on ? 'off' : clash ? 'needs you' : cloud.error ? 'waiting for a connection' : 'on';
const looks = () => setLook(meta.d.looks.on);
// Mastery: where gems go once relics are full.
const fullRelics = () => Object.keys(D.CARDS).filter(id => meta.relicFull(id));
const masteryBtn = () => fullRelics().length ? `<button class="daily" data-act="mastery"><img src="assets/up-critMult.png" alt=""><span><b>Relic mastery</b><small>Keep strengthening a relic after level ${D.CARD_COPIES.length}.</small></span><em>See</em></button>` : `<button class="daily shutrow" data-act="locked" data-v="<b>Relic mastery</b><br>Bring any relic to level ${D.CARD_COPIES.length} to unlock this."><img src="assets/up-critMult.png" alt=""><span><b>Relic mastery</b><small>Bring any relic to level ${D.CARD_COPIES.length}</small></span>${KEY_IMG}</button>`;
function mastery() {
  const d = meta.d, ids = fullRelics().sort((a, b) => d.equip.includes(b) - d.equip.includes(a)), rest = Object.keys(D.CARDS).length - ids.length;
  modal(`<div class="lookhead"><h2>Relic mastery</h2>${cur('gem', full(d.gems))}</div><p>Each step makes a relic a little stronger, for good, and the next one costs more.</p>
    ${ids.map(id => { const C = D.CARDS[id], n = d.mastery[id] || 0, p = meta.masterCost(id), top = meta.relicPeak(id), poor = top || d.gems < p; return `<div class="grow r${C.rar}"><img src="assets/${C.img}.png" alt=""><div><b>${C.name}${n ? ` · ${n}` : ''}</b><small>${id === 'phoenix' ? `Safe ${+D.PHOENIX.safe(meta.relicPower(id)).toFixed(1)}s → ${+D.PHOENIX.safe(meta.relicPower(id, 1)).toFixed(1)}s, damage +${Math.round(D.PHOENIX.might(meta.relicPower(id)) * 100)}% → +${Math.round(D.PHOENIX.might(meta.relicPower(id, 1)) * 100)}%` : `${C.d(C.v(meta.relicPower(id)))}<br>Next: ${C.d(C.v(meta.relicPower(id, 1))).match(/[\d.]+%/)[0]}`}</small>${d.equip.includes(id) ? '' : '<small class="off">Not set by the crystal</small>'}</div><button class="btn gold" data-act="master" data-v="${id}" ${poor ? 'disabled' : ''} aria-label="Strengthen ${C.name}">${top ? 'As strong as it gets' : cur('gem', full(p))}</button></div>`; }).join('')}
    ${rest ? `<p><small>${rest === 1 ? '1 more relic joins' : rest + ' more relics join'} at level ${D.CARD_COPIES.length}.</small></p>` : ''}<div class="ends"><button class="btn" data-act="masteryDone">Done</button></div>`);
}
// The looks shop. Tapping a look tries it on in the picture above; nothing is spent until Buy.
let shelf = 'crystal', trying = null; const mirror = new Scene();
const looksBtn = () => !meta.past(D.LOOKS_AT) ? gated('Tower looks', D.LOOKS_AT, 'crystal2') : `<button class="daily" data-act="looks"><img src="${tile('crystal', meta.d.looks.on.crystal || null, '')}" alt=""><span><b>Tower looks</b><small>New colors, robes and company for your tower. For show only.</small></span><em>See</em></button>`;
const full = n => Math.floor(n).toLocaleString('en-US');
function wardrobe() {
  const S = D.WARDROBE[shelf], d = meta.d, on = d.looks.on[shelf] || null, it = S.items[trying], who = D.keepFor(meta.maxTier()).who, own = !trying || meta.ownsLook(trying);
  const say = trying === on ? '<button class="btn" disabled>In use</button>' : own ? '<button class="btn gold big" data-act="lookWear">Use this</button>' : it[2] ? `<p class="how">${it[2]} to win this.</p>` : `<button class="btn gold big" data-act="lookBuy" ${d.gems < it[1] ? 'disabled' : ''}>${d.gems < it[1] ? `${full(it[1] - d.gems)} more gems needed` : `Buy ${cur('gem', full(it[1]))}`}</button>`;
  modal(`<div class="lookhead"><h2>Tower looks</h2>${cur('gem', full(d.gems))}</div><canvas id="mirror" aria-label="Your tower with this look"></canvas>
    <div class="seg">${Object.entries(D.WARDROBE).map(([k, s]) => `<button data-act="shelf" data-v="${k}" class="${k === shelf ? 'on' : ''}">${s.name}</button>`).join('')}</div>
    <div class="tiles">${[[null, [S.none]], ...Object.entries(S.items)].map(([id, [name, cost, won]]) => { const mine = !id || meta.ownsLook(id); return `<button class="${id === trying ? 'on' : ''}" data-act="lookTry" data-v="${id || ''}"><img src="${tile(shelf, id, who)}" alt=""><b>${name}</b><small>${id === on ? 'In use' : mine ? 'Yours' : won ? 'Festival' : cur('gem', full(cost))}</small></button>`; }).join('')}</div><div class="ends two">${say}<button class="btn" data-act="looksDone">Done</button></div>`);
  setLook({ ...d.looks.on, [shelf]: trying }); mirrorT = 1;
}
let mirrorT = 1;
function settings() {
  const d = meta.d, row = (n, on, a) => `<button class="set" data-act="${a}"><span>${n}</span><b class="${on === true ? 'on' : ''}">${on === true ? 'On' : on === false ? 'Off' : on}</b></button>`;
  modal(`<h2>Settings</h2><div class="sets">${row('Sound', !d.mute, 'muteSet')}${row('Hints', !d.hintsOff, 'hints')}${pc ? row('Mouse and keyboard', 'Show', 'keys') : ''}${row('Playing', second ? 'Second game' : 'Main game', 'games')}${second ? '' : row('Cloud save', cloudState().replace(/^./, c => c.toUpperCase()), 'cloud')}${row('Plays offline', offline.ready ? 'Ready' : offline.failed || !navigator.serviceWorker ? 'Not here' : 'Not yet', 'offlineInfo')}${pc ? '' : row('Screen fit', 'Check', 'fit')}${second ? '' : row('Share play stats', stats.on, 'statsInfo')}</div><button class="btn gold" data-act="close">Done</button><button class="btn red" data-act="erase1">Start from the beginning</button><div class="pairb"><button class="btn" data-act="note">Send feedback</button><button class="btn" data-act="credits">Credits</button></div><p class="ver">Wizard's Keep ${D.VERSION}</p>`);
}
// Feedback from the player. It opens over another panel at times, and goes back to it.
let mood = -1, noteFrom = null;
function notePanel() {
  mood = -1; modal(`<h2>How is it so far?</h2><div class="moods">${MOODS.map((m, i) => `<button data-act="mood" data-v="${i}" aria-pressed="false"><img src="assets/${['heart', 'moon', 'bones'][i]}.png" alt="">${m}</button>`).join('')}</div>
    <textarea id="note" maxlength="${NOTE_MAX}" rows="5" placeholder="What did you like? Where were you stuck, bored or confused?" aria-label="Your feedback"></textarea>${meta.notePay() ? `<p class="paynote">Write a sentence or more and get ${cur('gem', meta.notePay())}<br><small>Praise or complaints earn the same.</small></p>` : ''}<p id="notesay"></p>
    <button class="btn gold" data-act="noteSend">Send</button><button class="btn" data-act="noteBack">Not now</button><p><small>Sent without your name, along with the wave you reached, the game's version and your screen size. Please leave out personal details.</small></p>`);
}
function noteDone() { if (noteFrom) { const m = $('#modal'); m.innerHTML = noteFrom; m.hidden = false; } else closeModal(); noteFrom = null; }
function leave(p) { run = null; endShown = false; page = p; $('#battle').hidden = true; $('#home').hidden = false; closeModal(); home(); $('#page').scrollTop = 0; }

// --- two games ---------------------------------------------------------------------
function gamesPanel() {
  const other = load(second ? MAIN : SECOND), d = other && new Meta(other).d;
  modal(second ? `<h2>Your games</h2>${recap('Main game', d ? about(d) : [])}<button class="btn gold" data-act="swap">Back to the main game</button>
      ${recap('Second game, playing now', about(meta.d))}<button class="btn red" data-act="erase1">Start the second game over</button><p><small>The second game is kept only on this device, and stays here when you switch back.</small></p><button class="btn" data-act="close">Close</button>`
    : `<h2>Your games</h2>${recap('Main game, playing now', about(meta.d))}${d ? recap('Second game', about(d)) : '<p>Start a second game to see everything from the beginning again.</p>'}<button class="btn gold" data-act="swap">${d ? 'Play the second game' : 'Start a second game'}</button>
      <p><small>Your main game stays exactly as it is while you play the other one, and you can switch back at any time. The second game is kept only on this device.</small></p><button class="btn" data-act="close">Close</button>`);
}
async function swapGame() {
  run ? keep() : save(); if (stale) return;
  if (cloud.on) { modal('<h2>Your games</h2><p>Saving your main game...</p>'); await Promise.race([sync(), new Promise(r => setTimeout(r, 2500))]); if (stale) return; if (clash) return askClash(); save(); if (stale) return; }
  try {
    const to = second ? MAIN : SECOND; if (!second && !load(to)) localStorage.setItem(to, JSON.stringify({ ...new Meta().d, mute: meta.d.mute }));
    second ? localStorage.removeItem(SLOT) : localStorage.setItem(SLOT, 'second');
  } catch { modal('<h2>Your games</h2><p>This browser could not store a second game. Your main game is safe.</p><button class="btn" data-act="close">Close</button>'); return; }
  stale = true; location.reload();
}

// --- cloud saves ---------------------------------------------------------------------
// clash: { remote, code? } when this device and the cloud both have progress and you have to choose.
let clash = null, told = false;
const about = d => { const t = Math.max(1, ...Object.keys(d.best || {}).map(Number)); return [['Furthest', `${D.landName(t)}, wave ${d.best?.[t] || 1}`], ['Gold', fmt(d.gold)], ['Gems and runes', `${fmt(d.gems)} and ${fmt(d.runes)}`], ['Levels in the Keep', fmt(Object.values(d.shop || {}).reduce((a, b) => a + b, 0))], ['Siege under way', d.snap ? `Wave ${d.snap.wave}` : 'None']]; };
const when = at => at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
function takeCloud(r, code) { // play on from the cloud's save
  try { localStorage.setItem(KEY + '-before', JSON.stringify(meta.d)); const s = r.data.save; if (s.gifts) s.gifts.days = [...new Set([...s.gifts.days, ...meta.d.gifts.days])].sort().slice(-60); /* days played on either device count */ localStorage.setItem(KEY, JSON.stringify(s)); cloud.use(code, r, true); } catch { toast('This browser could not store the cloud save.'); return; }
  stale = true; location.reload();
}
function heard(a) {
  if (stale) return; const m = $('#modal');
  if (a.state === 'newer') return takeCloud(a.remote, cloud.link.code);
  if (a.state === 'conflict') clash = { remote: a.remote };
  if (a.state === 'update' && !told) { told = true; toast('<b>Your cloud save is from a newer version.</b> Close the game completely and reopen it to update.'); }
  if (clash && m.hidden) askClash(); if (!run && !$('#home').hidden) home();
}
function askClash() {
  paused = true; modal(`<h2>Which progress?</h2><p>${clash.code ? 'This device already has progress of its own.' : 'You played on two devices, and both have new progress.'} The one you don't pick is replaced.</p>
    ${recap(`Cloud save${clash.remote.at ? ', ' + when(clash.remote.at) : ''}`, about(clash.remote.data.save))}<button class="btn gold" data-act="pickCloud">Use the cloud save</button>
    ${recap('This device', about(meta.d))}<button class="btn gold" data-act="pickHere">Use this device</button><button class="btn" data-act="later">Decide later</button>`);
}
const sync = async hide => { if (cloud.on && !stale && !clash) heard(await cloud.push(hide)); };
const look = async () => { if (cloud.on && !stale && !clash) heard(await cloud.check()); };
const failed = () => cloud.error === 'setup' ? 'Cloud saves are not switched on yet.' : 'Could not reach the cloud. Check your connection and try again.';
function cloudPanel(note = '') {
  modal(cloud.on ? `<h2>Cloud save</h2><p>Your save code. Enter it once on each device you play on.</p><div class="code">${pretty(cloud.link.code)}</div><button class="btn gold" data-act="copyCode">Copy the code</button>
    <p>Keep it somewhere safe, and private: anyone who has it can load or change your progress.</p><p><small>${note || (cloud.error ? failed() + ' Your progress is safe on this device.' : `Last saved ${when(cloud.link.at)}`)}</small></p>${clash ? '<button class="btn gold" data-act="askClash">Choose which progress to keep</button>' : ''}
    <button class="btn" data-act="close">Done</button><button class="btn" data-act="cloudOff">Stop using it on this device</button>`
  : `<h2>Cloud save</h2><p>Share your progress between devices with a private code. No account needed.</p><button class="btn gold" data-act="cloudNew">Get a save code</button>
    <p>Already have one?</p><input id="code" class="code" placeholder="XXXX-XXXX-XXXX" maxlength="20" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Save code"><button class="btn" data-act="cloudUse">Use this code</button>${note ? `<p><b>${note}</b></p>` : ''}<button class="btn" data-act="close">Close</button>`);
}
const wait = t => modal(`<h2>Cloud save</h2><p>${t}</p>`);
const fitActs = {
  fit() { const z = sizes(); modal(`<h2>Version ${D.VERSION}</h2>${z.app && z.gap ? `<p>${raised ? 'Is the top bar hidden behind the clock?' : 'Is there a big empty gap at the top?'}</p><button class="btn gold" data-act="fitFlip">${raised ? 'Move the game down' : 'Move the game up'}</button>` : ''}${z.app && !newIcon ? '<p><b>Empty strip at the bottom, or a blurry top?</b> This icon was added before that was fixed. Get your code from Cloud save, open the game in Safari, add it to the home screen again, and enter the code there. Delete this icon only once your progress shows in the new one.</p>' : ''}<p><small>Screen ${z.tall}, page ${z.high}, clock ${z.gap}, ${z.app ? (newIcon ? 'new' : 'old') + ' home-screen icon' : 'browser'}${raised ? ', moved up' : ''}</small></p><button class="btn" data-act="close">Close</button>`); },
  fitFlip() { try { localStorage.setItem(FIT, raised ? 'down' : 'up'); } catch { /* fine */ } layout(); fitActs.fit(); },
};
const cloudActs = {
  cloud() { clash ? askClash() : cloudPanel(); }, askClash() { askClash(); },
  async cloudNew() { save(); wait('Saving to the cloud...'); const ok = await cloud.create(); cloudPanel(ok ? 'Your progress is in the cloud.' : failed()); home(); },
  async cloudUse() {
    const code = tidy($('#code').value); wait('Looking for your save...'); const a = await cloud.find(code);
    if (a.state === 'none') return cloudPanel('No save has that code. Check it and try again.');
    if (a.state === 'update') return cloudPanel('That save is from a newer version. Close the game completely, reopen it, and try again.');
    if (a.state === 'error') return cloudPanel(failed());
    if (!meta.d.runs && !meta.d.claimed.length) return takeCloud(a.remote, code);
    clash = { remote: a.remote, code }; askClash();
  },
  async copyCode() { try { await navigator.clipboard.writeText(pretty(cloud.link.code)); cloudPanel('Copied.'); } catch { cloudPanel('Could not copy. Write the code down instead.'); } },
  cloudOff() { modal(`<h2>Stop here?</h2><p>This device keeps its progress but stops sharing it. The cloud save stays, and you need the code to use it again:</p><div class="code">${pretty(cloud.link.code)}</div><button class="btn red" data-act="cloudOffYes">Stop using it here</button><button class="btn" data-act="cloud">Cancel</button>`); },
  cloudOffYes() { cloud.off(); clash = null; cloudPanel(); },
  pickCloud() { takeCloud(clash.remote, clash.code || cloud.link.code); },
  pickHere() { cloud.use(clash.code || cloud.link.code, clash.remote, false); clash = null; closeModal(); save(); sync(); if (run) act.pause(); else toast('This device\'s progress is now the cloud save.'); },
  later() { if (clash.code) clash = null; closeModal(); if (run) act.pause(); }, // a clash on a linked device waits under the Cloud save button
};
setInterval(() => { if (!document.hidden) sync(); }, 20000);

// --- input ------------------------------------------------------------------------
const many = (n, f) => { let ok = false; for (let i = 0; i < n && f(); i++) ok = true; sound(ok ? 'buy' : 'no'); };
const act = {
  hintOk() { coach.ok(meta.d); }, folkHelp() { wasPaused = paused; paused = infoOpen = true; modal(`<h2>Your people</h2>${[['In battle', 'Everyone does their own job. Builders repair, archers shoot, and gatherers bring in supplies you can spend right away.'], ['After a wave', 'Builders repair and build, and everyone helps collect what is left on the ground. Nothing is lost without gatherers, but they get 50% more out of what they carry.'], ['Who to pick', 'Builders if your walls keep falling, archers for more damage, gatherers for more supplies to spend. Tap +1 to move someone over from the busiest other job.'], ['Orders', 'Go out or Stay inside applies during battle. Anyone inside the tower is safe.'], ['Wounds', 'Wounds last until a healer mends them. The badly hurt take shelter by themselves.'], ['The fallen', 'One comes back free after each wave. Auto-replace pays for the rest between waves, before anything is built. Each one costs more than the last.'], ['Ranks', 'People who last enough waves rise to Veteran, Elite and Champion: tougher, and better at their work.'], ['More people', 'Train more people, and make them tougher, with the upgrades at the top of the People tab.']].map(([a, b]) => `<p style="text-align:left"><b>${a}.</b> ${b}</p>`).join('')}<button class="btn gold" data-act="closeInfo">Got it</button>`); },
  note() { const m = $('#modal'); noteFrom = m.hidden ? null : m.innerHTML; notePanel(); }, mood(v, b) { mood = +v; $('#notesay').textContent = ''; for (const o of b.parentNode.children) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b); } }, noteBack() { noteDone(); },
  async noteSend() {
    const text = $('#note').value; if (mood < 0 && !text.trim()) { $('#notesay').textContent = 'Pick one above, or write a few words.'; return; }
    const at = { v: D.VERSION, ...(run && !run.planner ? { t: run.tier, w: run.wave } : { t: meta.d.tier }), best: stats.far(), runs: meta.d.runs, app: sizes().app, size: `${innerWidth}x${innerHeight}` };
    modal('<h2>Thank you!</h2><p>Sending...</p>'); const r = await notes.add(mood < 0 ? 1 : mood, text, at, D.today()), won = r === 'enough' ? 0 : meta.payNote(text); if (won) { save(); noteFrom = noteFrom?.replace(/<button class="btn ask"[^]*?<\/button>/, '');  sound('loot'); if (!run) home(); }
    modal(`<h2>Thank you!</h2><p>${{ sent: 'Your feedback is on its way to the maker of the game.', waiting: 'It is saved on this device and will be sent once a connection gets through.', enough: 'That is a lot of feedback for one day! Please send more tomorrow.' }[r]}</p>${won ? `<div class="won">${cur('gem', '+' + won)}</div>` : ''}<button class="btn gold" data-act="noteBack">Done</button>`);
  },
  keys() { modal(`<h2>Mouse and keyboard</h2>${recap('', KEYS)}<p>Point at anything to see what it does.</p><button class="btn gold" data-act="settings">Back</button>`); },
  settings() { settings(); }, credits() { modal(`<h2>Credits</h2><img class="studio" src="assets/brand/logo.png" alt="Pocket Change Games"><p><b>Wizard's Keep</b><br>A Pocket Change Games game</p><p><small>Pixel art made with PixelLab</small></p><a class="btn" href="privacy.html" target="_blank" rel="noopener">Privacy</a><button class="btn gold" data-act="settings">Back</button><p class="ver">Version ${D.VERSION}</p>`); },
  offlineInfo() { modal(`<h2>Playing offline</h2><p>${offline.ready ? 'The whole game is stored on this device. It opens and plays without a connection.' : 'The game is not stored on this device yet. Keep it open for a minute with a good connection, then look here again.'}</p><p>Your progress is always saved on this device first.${cloud.on ? ' Your cloud save catches up when you are back online.' : ''}</p><button class="btn gold" data-act="settings">Back</button>`); },
  statsInfo() { modal(`<h2>Play stats</h2><p>To see where the game gets too hard or dull, it sends how far you got, how long you played and how sieges ended.</p><p>It uses a random number for this device. It never sends your name, your save code or anything else about you. Turning this off also deletes what this device sent.</p><button class="btn gold" data-act="statsSet">${stats.on ? 'Turn it off' : 'Turn it on'}</button><a class="btn" href="privacy.html" target="_blank" rel="noopener">Privacy</a><button class="btn" data-act="settings">Back</button>`); }, statsSet() { stats.toggle(); settings(); },
  update() { run ? keep() : save(); location.reload(); }, hints() { const d = meta.d; d.hintsOff = !d.hintsOff; if (!d.hintsOff) { d.hints = {}; d.start.off = false; } settings(); }, muteSet() { act.mute(); settings(); },
  games() { gamesPanel(); }, swap() { return swapGame(); },
  erase1() { if (second) return modal('<h2>Start the second game over?</h2><p>This erases only the second game. Your main game is not touched.</p><button class="btn gold" data-act="games">Keep it</button><button class="btn red" data-act="erase2">Start it over</button>'); modal(`<h2>Start from the beginning?</h2><p>This erases your gold, upgrades, relics, specials and progress through the ages on this device. It cannot be undone.</p>${cloud.on ? `<p>Your cloud save stays as it is. Keep its code to get it back:</p><div class="code">${pretty(cloud.link.code)}</div>` : ''}<p>Only want to see the beginning again? Start a second game instead, and keep this one.</p><button class="btn gold" data-act="games">Start a second game instead</button><button class="btn" data-act="close">Keep my progress</button><button class="btn red" data-act="erase2">Erase everything</button>`); },
  erase2() { if (cloud.on) cloud.off(); stale = true; try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* nothing to erase */ } location.reload(); },
  page(v) { const why = shut[v]?.(); if (why) return act.locked(`<b>${PAGES[v][0]}</b><br>${why.startsWith('at') ? `Reach ${why.slice(3)} in the ${D.landName(1)}` : 'Finish your first siege'} to unlock this.`); page = v; room = null; mapOpen = false; $('#page').scrollTop = 0; }, locked(v) { sound('no'); document.querySelectorAll('.toast.lockt').forEach(t => t.remove()); toast(v); $('#toasts').lastChild.classList.add('lockt'); }, room(v) { room = v || null; const id = G.next(meta.d); if (room && id && D.STATS[id].tab === room) picks[room] = id; $('#page').scrollTop = 0; }, pick(v) { picks[room] = v; }, bulk(v) { bulk = +v; },
  watch(v) { playAge(+v); },
  map() { mapOpen = !mapOpen; home(); $('#page').scrollTop = mapOpen ? $('.era.now').offsetTop - $('#page').clientHeight / 2 + 60 : 0; },
  tier(v) { if (+v > meta.maxTier()) { sound('no'); toast(`Reach wave ${D.tierWave(v - 1)} in the ${D.landName(v - 1)} to begin this age.`); return; } meta.d.tier = +v; msTier = 0; mapOpen = false; $('#page').scrollTop = 0; }, msTier(v) { msTier = +v; },
  mute() { meta.d.mute = !meta.d.mute; setMuted(meta.d.mute); },
  start() { if (meta.d.snap) modal(`<h2>Start over?</h2><p>Your siege at wave ${meta.d.snap.wave} will end. Gold earned so far is already yours.</p><button class="btn gold big" data-act="startNew">Start a new siege</button><button class="btn" data-act="close">Cancel</button>`); else begin(); },
  gifts() { meta.visit(); giftCard(); }, gift(k) { const p = meta.openGift(k); if (p) { toast(`${p.gold ? cur('gold', fmt(p.gold)) + ' ' : ''}${reward(p)}`); sound('loot'); } giftCard(); },
  fest() { festCard(); }, light() { const f = meta.fest(), p = meta.light(); if (p) { toast(`<img src="assets/lantern.png"><span>${festPrize(p)}${p.look ? '<br>Four lanterns now drift around it.' : ''}</span>`); sound('loot'); stats.add('event', { id: f.id, lit: f.lit }); looks(); save(); } festCard(); },
  sieges(v) { sieges(v); }, mastery() { mastery(); }, master(v) { if (!meta.master(v)) return; const y = $('#modal .box').scrollTop; sound('buy'); save(); mastery(); $('#modal .box').scrollTop = y; }, masteryDone() { closeModal(); home(); },
  looks() { trying = meta.d.looks.on[shelf] || null; wardrobe(); }, shelf(v) { shelf = v; act.looks(); }, lookTry(v) { trying = v || null; const y = $('#modal .box').scrollTop; wardrobe(); $('#modal .box').scrollTop = y; },
  lookBuy() { if (meta.buyLook(shelf, trying)) { sound('loot'); save(); wardrobe(); } }, lookWear() { if (meta.wearLook(shelf, trying)) { sound('cast'); save(); wardrobe(); } }, looksDone() { closeModal(); looks(); home(); },
  daily() { if (page === 'siege' && !run) dailyCard(); }, dailyGo() { meta.daily(); beginDaily(); }, dailyOn() { const y = meta.daily(); beginDaily(y.snap); if (!run.calm) act.pause(); },
  goals(v) { goalTab = v; $('#page').scrollTop = 0; }, collect(id) { const p = meta.collect(id); if (p) { toast(`${D.DEEDS[id].name}: ${reward(p)}`); sound('loot'); } },
  startNew() { begin(); }, resume() { begin(meta.d.snap); if (!run.calm) act.pause(); }, reload() { location.reload(); },
  buyShop(v, e) { many(+e.dataset.n || 1, () => { const ok = meta.buyShop(v); if (ok) G.bought(meta.d, v); return ok; }); const id = G.next(meta.d); if (id && D.STATS[id].tab === room) picks[room] = id; }, buyTower(v) { many(1, () => meta.buyTowerShop(v)); },
  draw() { const c = meta.drawCard(); if (!c) return; dug = performance.now(); const C = D.CARDS[c.id], left = meta.d.gems >= D.CARD_COST;
    modal(`<div class="reveal r${C.rar}"><h2>${c.isNew ? 'A new relic!' : c.leveled ? `Level ${D.cardLevel(meta.d.cards[c.id])}!` : 'Found another'}</h2><div class="flip"><i class="shine"></i><div class="find">${relicHtml(c.id, C).replace(/data-act="equip"/, 'data-act="close"')}</div><img class="mound" src="assets/ruins.png" alt=""></div>
      <p class="rar">${D.RARITY[C.rar]}</p><div class="after">${left ? `<button class="btn gold" data-act="draw">Search again ${cur('gem', D.CARD_COST)}</button>` : ''}<button class="btn ${left ? '' : 'gold'}" data-act="close">${left ? 'Done' : 'Nice'}</button></div></div>`);
    sound('cast'); clearTimeout(chime); chime = setTimeout(() => sound('loot'), still ? 0 : 750); },
  cardSlot() { many(1, () => meta.buyCardSlot()); }, equip(v) { if (!meta.toggleCard(v)) toast('Every place by the crystal is taken. Tap a relic there to put it back.'); else sound('buy'); },
  track(v, e) { many(1, () => meta.upgradeWeapon(v, e.dataset.k)); },
  builds() { buildsCard(); save(); home(); },
  buildUse(v) { if (meta.useBuild(+v)) { save(); home(); sound('build'); buildsCard(); } },
  buildAsk(v) { modal(`<h2>${meta.builds()[v].name}</h2><p>How should it begin?</p><button class="btn gold" data-act="buildNew" data-v="${v}" data-k="copy">Copy the build in use</button><button class="btn" data-act="buildNew" data-v="${v}" data-k="new">Start empty, with all gold and runes back</button><p><small>The build in use is saved either way, and you can switch back whenever you like.</small></p><button class="btn" data-act="builds">Back</button>`); },
  buildNew(v, b) { if (meta.useBuild(+v, b.dataset.k)) { save(); home(); sound('build'); buildsCard(); } },
  buildName(v) { modal(`<h2>Name this build</h2><input id="bname" class="code plain" maxlength="18" value="${meta.builds()[v].name}" autocomplete="off" aria-label="Build name"><button class="btn gold" data-act="buildNamed" data-v="${v}">Save name</button><button class="btn" data-act="builds">Back</button>`); $('#bname').select(); },
  buildNamed(v) { meta.nameBuild(+v, $('#bname').value); save(); home(); buildsCard(); },
  resetAsk() { const g = meta.goldIn(meta.d), r = meta.runesIn(meta.d); modal(`<h2>Take back upgrades</h2><p>This empties the upgrades of <b>${meta.builds()[meta.d.build].name}</b> and gives back everything you spent on them. Your relics, plan and other builds stay as they are.</p><button class="btn gold" data-act="resetGo" data-v="gold" ${g ? '' : 'disabled'}>Take back ${cur('gold', fmt(g))}</button><button class="btn gold" data-act="resetGo" data-v="runes" ${r ? '' : 'disabled'}>Take back ${cur('rune', r)}</button><button class="btn" data-act="builds">Back</button>`); },
  resetGo(v) { const got = meta.refund(v === 'gold', v === 'runes'); save(); home(); sound('loot'); buildsCard(); toast(`<b>You have ${v === 'gold' ? cur('gold', fmt(got.gold)) : cur('rune', got.runes)} back to spend.</b>`); },
  close() { closeModal(); }, closeInfo() { hideInfo(); }, info(v) { showInfo(...v.split(':')); },
  // the plan
  goHome() { if (run.over) return; if (run.planner) keepPlan(); else { keep(); sync(); toast('Siege saved. Continue whenever you like.'); } leave('siege'); },
  plan() { openPlan(); }, planDone() { keepPlan(); leave('siege'); }, planView(v) { run.setView(run.view + +v); },
  erase() { erasing = !erasing; view.placing = null; view.sel = view.hover = -1; },
  clearPlan() { cleared = run.plan; run.load([]); view.sel = view.hover = -1; erasing = false; keepPlan(); sound('crumble'); },
  undoClear() { run.load(cleared); cleared = null; keepPlan(); sound('build'); },
  useLast() { cleared = null; run.load(meta.d.last); run.setView(Math.max(run.view, ...run.plan.map(p => D.ring(p.c)))); keepPlan(); sound('build'); },
  order(v) { run.reorder(view.sel, !!v); keepPlan(); sound('buy'); },
  starterOff() { meta.d.start.off = true; save(); toast('Hidden. Turn Hints off and on in Settings to see it again.'); },
  buildNow() { many(1, () => run.build(view.sel, run.planned(view.sel).type, true)); }, dropRest() { run.dropRest(); toast('Skipped for this siege. Your saved plan is unchanged.'); },
  keepLayout(v, b) { meta.d.plan = run.plan.map(p => ({ ...p })); save(); b.disabled = true; b.textContent = 'Saved as your plan'; sound('buy'); },
  // battle
  horn() { bank(false); run.horn(); },
  cast(v) {
    if (!run.ready(v)) { sound('no'); return; }
    if (D.WEAPONS[v].aim && view.aiming !== v) { view.aiming = v; return; }
    if (!run.cast(v)) { sound('no'); toast('No enemies in reach'); } view.aiming = null;
  },
  autoCast() { run.autoCast = meta.d.autoCast = !run.autoCast; save(); },
  autoRecruit() { run.autoRecruit = meta.d.autoRecruit = !run.autoRecruit; save(); },
  autoHorn() { run.autoHorn = meta.d.autoHorn = !run.autoHorn; },
  tab(v) { if (v !== tab) used(...locksIn(tab)); tab = v; view.showGrid = v === 'build'; if (v !== 'build') { view.placing = null; view.sel = -1; } $('#panel').scrollTop = 0; },
  place(v) { used(D.BUILD[v].lock); erasing = false; view.placing = view.placing === v ? null : v; view.sel = view.hover = -1; }, deselect() { view.sel = -1; },
  auto() { run.auto = !run.auto; }, inside(v) { run.inside[v] = !run.inside[v]; }, bell() { const v = !allIn(); for (const k in run.inside) run.inside[k] = v; sound('horn'); },
  recruit() { many(1, () => run.recruit()); }, job(v) { sound(run.assign(v) ? 'buy' : 'no'); },
  buy(v) { used(D.STATS[v].lock); many(bulk, () => run.buy(v)); }, upAll(v) { const n = run.upgradeAll(v); sound(n ? 'buy' : 'no'); }, evolveAll(v) { sound(run.evolveAll(v) ? 'buy' : 'no'); }, palTab(v) { palTab = +v; view.placing = null; view.hover = -1; },
  autoWall() { const on = !(run.auto && run.autoWall); run.autoWall = meta.d.autoWall = on; if (on) run.auto = meta.d.auto = true; },
  first() { const b = run.grid[view.sel], v = !b.first; for (const o of run.grid) if (o) o.first = false; b.first = v; sound('buy'); }, remove() { run.remove(view.sel); view.sel = -1; cleared = null; keepPlan(); sound('crumble'); },
  speed() { meta.d.speed = meta.d.speed % D.MAX_SPEED + 1; meta.d.fast = 0; },
  pause() { paused = true; modal(`<h2>Paused</h2><button class="btn gold big" data-act="unpause">Keep fighting</button><button class="btn" data-act="goHome">Save and go home</button><button class="btn" data-act="mute">Sound on or off</button><button class="btn" data-act="note">Send feedback</button><button class="btn red" data-act="retreat">End the siege, keep the gold</button><p class="ver">Version ${D.VERSION}</p>`); },
  unpause() { paused = false; closeModal(); }, retreat() { paused = false; run.over = true; finish(); }, home(v) { leave(v); }, again() { endShown = false; if (run.daily) { meta.daily(); beginDaily(); } else begin(); },
  ...cloudActs, ...fitActs,
};

// Press and hold: details for whatever is under the finger. The battle waits while they are open.
let hold = null, swallow = false, infoOpen = false, wasPaused = false;
function showInfo(kind, v) {
  const t = describe(kind, v); if (!t) return;
  wasPaused = paused; paused = true; infoOpen = true; sound('buy'); modal(`${t}<button class="btn gold" data-act="closeInfo">Got it</button>`);
}
function describe(kind, v) { // what a thing does, as a card
  const r = run || new Run({ ...meta.config(), quiet: true }), home = !run || run.planner;
  const i = kind === 'spot' ? r.grid[v] && info.build(r, r.grid[v].type, r.grid[v]) : kind === 'build' ? info.build(r, v) : info[kind](r, v, home, meta.d.cards[v] || 0, meta.d.mastery[v] || 0, meta.d.cards); if (!i) return;
  const table = rows => rows?.length ? `<dl>${rows.map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}${c ? `<small class="loft">${c}</small>` : ''}</dd></div>`).join('')}</dl>` : '';
  return `<div class="info">${i.img ? `<img src="${D.BUILD[i.img] ? icon(i.img) : i.foe ? face(dress(i.img, r.tier)) : i.img.startsWith('keep') ? portrait(i.img) : `assets/${i.img}.png`}" alt="">` : ''}<h2>${i.title}</h2></div><p>${i.desc}</p>${table(i.rows)}${table(i.more)}${i.note ? `<p>${i.note}</p>` : ''}`;
}
function hideInfo() { infoOpen = false; paused = wasPaused; closeModal(); }
function startHold(ev, find) {
  stopHold(); if (!ev.isPrimary || !$('#modal').hidden) return;
  hold = { x: ev.clientX, y: ev.clientY, id: setTimeout(() => { hold = null; const t = find(); if (!t) return; swallow = true; fingers.clear(); view.gesture = false; showInfo(...t); }, 380) };
}
function stopHold() { if (hold) clearTimeout(hold.id); hold = null; }
function mapTarget(ev) { // decided when the finger lands, since things move
  if (!run || run.over || view.aiming) return () => null;
  const w = view.toWorld(ev), c = D.cellAt(w.x, w.y), b = run.grid[c], near = e => Math.hypot(e.x - w.x, e.y - w.y);
  const e = !view.placing && run.enemies.filter(e => near(e) < e.E.r + 8).sort((p, q) => near(p) - near(q))[0];
  const f = !view.placing && !e && run.folk.filter(f => !f.in && near(f) < 12).sort((p, q) => near(p) - near(q))[0];
  return () => !run ? null : e && !e.dead ? ['enemy', e] : f ? ['job', f.job] : b && run.grid[c] === b ? (run.planner ? ['build', b.type] : ['spot', c]) : c === 0 ? ['castle'] : null;
}
document.addEventListener('pointerdown', ev => {
  swallow = false; if (ev.target.id === 'cv') return startHold(ev, mapTarget(ev));
  const t = ev.target.closest('[data-info]'); if (t) startHold(ev, () => t.isConnected ? t.dataset.info.split(':') : null);
}, true);
document.addEventListener('pointermove', ev => { if (hold && Math.hypot(ev.clientX - hold.x, ev.clientY - hold.y) > 14) stopHold(); }, true);
for (const e of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(e, stopHold, true);
document.addEventListener('contextmenu', ev => ev.preventDefault());

// With a mouse: point at something and its details appear beside it. The battle goes on.
let tipT = 0, tipFor = null;
function hideTip() { clearTimeout(tipT); tipFor = null; const el = $('#tip'); if (el) el.hidden = true; }
function tipSoon(key, box, find) { // box: what the card must not cover
  if (tipFor === key) return; hideTip(); tipFor = key;
  tipT = setTimeout(() => {
    const t = $('#modal').hidden && find(), html = t && describe(...t), el = $('#tip'); if (!html) return; el.innerHTML = say(html); el.hidden = false;
    const w = el.offsetWidth, h = el.offsetHeight, left = box.right + 12 + w < innerWidth ? box.right + 12 : box.left - 12 - w; el.style.left = Math.max(8, left) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - h - 8, box.top)) + 'px';
  }, 420);
}
document.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse' || !pc) return; if (ev.buttons || !$('#modal').hidden) return hideTip();
  if (ev.target.id === 'cv') {
    if (!run) return; const w = view.toWorld(ev), c = D.cellAt(w.x, w.y); if (view.placing) { view.hover = c; return hideTip(); } if (view.aiming) return hideTip();
    const find = mapTarget(ev), t = find(); return t ? tipSoon(t.join(':') + (t[0] === 'enemy' ? '' : c), { left: ev.clientX, right: ev.clientX, top: ev.clientY - 30 }, find) : hideTip();
  }
  const t = ev.target.closest?.('[data-info]'); if (!t) return hideTip(); tipSoon(t.dataset.info, t.getBoundingClientRect(), () => t.isConnected ? t.dataset.info.split(':') : null);
});
document.addEventListener('pointerdown', hideTip, true); document.addEventListener('wheel', hideTip, { capture: true, passive: true }); document.addEventListener('pointerleave', hideTip);

// Keys press the buttons on screen, so they can never do what a click could not.
const KEYS = [['Space', 'Sound the horn, or pause'], ['1 to 6', 'Cast a special. Press again to aim by itself'], ['Q and E', 'Previous and next tab'], ['F', 'Change the speed'], ['A', 'Everyone inside, or back out'], ['Esc or right-click', 'Cancel, or pause'], ['Wheel', 'Zoom. Drag with the right button to move']];
const hit = s => { const b = $(s); if (!b || b.disabled || !b.getClientRects().length) return false; b.click(); return true; };
function cancel() { if (!run || !(view.placing || view.aiming || view.sel >= 0 || erasing)) return false; view.placing = view.aiming = null; view.sel = view.hover = -1; erasing = false; hud(); return true; }
document.addEventListener('keydown', ev => {
  if (!pc || typing() || ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || stale) return; const k = ev.key.toLowerCase(), open = !$('#modal').hidden;
  if ((k === ' ' || k === 'enter') && document.activeElement?.matches?.('button:focus-visible')) return; // the keyboard is on a button: press that
  if (k === 'escape') { ev.preventDefault(); if (open) { if (infoOpen) hideInfo(); else hit('#modal [data-act=noteBack]') || hit('#modal [data-act=close]') || hit('#modal [data-act=unpause]'); } else if (!cancel()) { if (run) hit('[data-act=planDone]') || hit('#hud [data-act=pause]'); else if (mapOpen) hit('[data-act=map]'); } return; }
  if (k === ' ') { ev.preventDefault(); if (open) hit('#modal [data-act=unpause]'); else if (run) hit('[data-act=horn]') || hit('#hud [data-act=pause]'); return; }
  if (open || !run) return;
  if (k >= '1' && k <= '9') hit(`#spells button:nth-of-type(${k})[data-act=cast]`); else if (k === 'f') hit('[data-act=speed]'); else if (k === 'a') hit('[data-act=bell]');
  else if (k === 'q' || k === 'e') { const all = [...document.querySelectorAll('#tabs button')], i = all.findIndex(b => b.classList.contains('on')); all[(i + (k === 'e' ? 1 : all.length - 1)) % all.length]?.click(); }
});
document.addEventListener('click', ev => { if (pc && ev.detail) document.activeElement?.closest?.('button')?.blur(); }); // so Space does not press the last button again

// A tap while a relic is still being dug up only shows it at once; the next tap does what it says.
let dug = -1e9, shownAt = -1e9, chime = 0;
const DIG = 1400, LOOK = 350; // the animation in style.css (.reveal), and how long a hurried second tap is ignored
function unearth() {
  const R = $('#modal .reveal'), now = performance.now(); if (!R || $('#modal').hidden) return false; if (now - shownAt < LOOK) return true;
  if (now - dug > DIG || matchMedia('(prefers-reduced-motion:reduce)').matches) return false; if (now - dug < 750) { clearTimeout(chime); sound('loot'); } dug = -1e9; shownAt = now; R.classList.add('shown'); return true;
}
document.addEventListener('click', ev => {
  wake(); if (swallow) { swallow = false; return; } if (unearth()) return;
  if (infoOpen && ev.target.id === 'modal') return hideInfo(); const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  act[b.dataset.act]?.(b.dataset.v, b);
  if (stale) return; if (run) { hud(); keep(); } else { save(); home(); } guide(0);
});
document.addEventListener('pointerdown', wake);

let lastCell = -1, pan = null; const fingers = new Map();
function press(ev, first) {
  if (!run || run.over) return;
  const w = view.toWorld(ev), c = D.cellAt(w.x, w.y), P = view.placing && D.BUILD[view.placing];
  if (view.aiming) { if (!first) return; if (run.cast(view.aiming, w.x, w.y)) view.aiming = null; else { sound('no'); toast('Out of the wizard\'s reach'); } hud(); return; }
  if (erasing && run.planner) { if (c >= 0 && run.grid[c]) { run.remove(c); cleared = null; keepPlan(); sound('crumble'); } hud(); return; }
  if (P) {
    if (c === lastCell && !first) return; lastCell = c;
    if (first && c >= 0 && run.grid[c] && run.why(c, view.placing) === 'Already built here') { view.placing = null; view.sel = c; hud(); return; }
    if (P.kind === 'tower') { if (!first || view.hover !== c) { view.hover = c; hud(); return; } } // first tap shows the range, second builds
    const why = run.why(c, view.placing);
    if (!why) { run.build(c, view.placing); cleared = null; keepPlan(); if (P.kind === 'tower') { view.placing = null; view.hover = -1; } } else if (first) { sound('no'); toast(why); }
  } else if (first) { view.sel = c >= 0 && (run.grid[c] || run.planned(c)) ? c : -1; if (view.sel >= 0) { tab = 'build'; view.showGrid = true; } }
  hud();
}
function wireCanvas(cv) {
  const mid = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  const slide = (dx, dy) => { view.user.x -= dx / view.s; view.user.y -= dy / view.s; view.clampUser(run); };
  cv.addEventListener('pointerdown', ev => {
    if (!run) return; if (ev.button > 0) { slid = 0; right = { x: ev.clientX, y: ev.clientY }; cv.setPointerCapture(ev.pointerId); return; }
    fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); cv.setPointerCapture(ev.pointerId); lastCell = -1;
    if (fingers.size === 2) { pan = mid(); view.gesture = true; } else if (fingers.size === 1) press(ev, true); if (fingers.size > 1) stopHold();
  });
  let right = null, slid = 0; // the right mouse button moves the map, or cancels when it is only clicked
  cv.addEventListener('pointermove', ev => {
    if (right && run) { const dx = ev.clientX - right.x, dy = ev.clientY - right.y; slid += Math.abs(dx) + Math.abs(dy); right = { x: ev.clientX, y: ev.clientY }; if (view.user.z > 1.02) slide(dx, dy); return; }
    const f = fingers.get(ev.pointerId); if (!f || !run) return; const dx = ev.clientX - f.x, dy = ev.clientY - f.y; f.x = ev.clientX; f.y = ev.clientY;
    if (fingers.size === 2) { const m = mid(); view.user.z *= m.d / pan.d; slide(m.x - pan.x, m.y - pan.y); pan = m; }
    else if ((view.placing || erasing) && !view.gesture) press(ev, false);
    else if (view.user.z > 1.02) slide(dx, dy);
  });
  for (const e of ['pointerup', 'pointercancel']) cv.addEventListener(e, ev => { if (right) { right = null; if (slid < 6) cancel(); return; } fingers.delete(ev.pointerId); if (!fingers.size) view.gesture = false; });
  cv.addEventListener('pointerleave', () => { if (pc && view.placing) view.hover = -1; });
  cv.addEventListener('wheel', ev => { ev.preventDefault(); if (run) { view.user.z *= Math.exp(-ev.deltaY * 0.002); view.clampUser(run); } }, { passive: false });
}

// --- loop --------------------------------------------------------------------------
const DT = 1 / 60;
const scene = new Scene(); let sceneT = 1, coachT = 0;
const coach = new Coach($('#app'), s => say(s));
const guide = dt => coach.tick({ meta, run, page, room, tab, view, blocked: !$('#modal').hidden || !!view.aiming || view.gesture, pal: id => { const g = GROUPS.findIndex(g => g[1].includes(D.BUILD[id].kind)), b = document.querySelector(`[data-act=palTab][data-v="${g}"]`); return b && !b.classList.contains('on') ? `[data-act=palTab][data-v="${g}"]` : null; } }, dt);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function cheer() { // the wave just beaten, what it brought, and a bigger show after a boss
  const w = run.wave - 1, won = run.earn.gold - waveFrom.gold, n = run.kills - waveFrom.kills, boss = w % 10 === 0 || w % run.twist.kings === 0; waveFrom = { gold: run.earn.gold, kills: run.kills };
  banner(boss ? 'Boss beaten!' : `Wave ${w} beaten`, `${boss ? `Wave ${w} · ` : ''}${n} slain · ${fmt(Math.floor(won))} gold`); if (!still) run.fx.push({ k: 'cheer', big: boss });
}
addEventListener('pointerdown', () => { if (ending && view.fallT > 0.5) ending(); }, true); // tap to skip the fall
function frame(t) {
  requestAnimationFrame(frame);
  const el = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  if (sideways) return;
  if (passage) { passage.draw(el); return; }
  if ((coachT += el) > 0.1) { guide(coachT); coachT = 0; }
  const glass = !run && $('#mirror'); if (glass) { if ($('#modal').hidden) { glass.remove(); looks(); } else { if ((mirrorT += el) > 0.03) { mirror.draw(glass, meta.maxTier(), meta.maxTier(), mirrorT); mirrorT = 0; } return; } }
  if (!run) { sceneT += el; const cv = page === 'siege' && $('#scene'); if (cv && sceneT > 0.03) { scene.draw(cv, meta.d.tier, meta.maxTier(), sceneT); sceneT = 0; } return; } // the menu's picture, about 30 times a second
  if (!paused && !run.over && !run.planner && !view.rising()) {
    acc += el * meta.d.speed;
    while (acc >= DT && !run.over) {
      acc -= DT; run.step(DT); if (run.fx.some(f => f.k === 'phoenix')) { acc = 0; banner('The phoenix rises!'); break; }
      if (run.newWave) { const best = meta.d.best[run.tier] || 0; bank(false); easeOff(best); cheer(); view.showGrid = tab === 'build'; }
    }
  }
  if (run.fx.some(f => f.k === 'horn')) { banner(!run.pending.concat(run.enemies).some(e => D.ENEMIES[e.type].boss) ? 'They are coming!' : D.ENEMIES[D.bossOf(run.tier)].name + '!'); meet(); }
  view.absorb(run.fx, sound); run.fx.length = 0;
  view.draw(run, paused ? 0 : el);
  if (!paused && t - savedAt > D.SAVE_EVERY * 1000) keep();
  if ((uiT += el) > 0.12) { uiT = 0; hud(); unscroll(); }
  if (run.over && !endShown) { if (run.hp <= 0) { endShown = true; const r = run; ending = () => { ending = null; if (run === r && endShown) { endShown = false; finish(); } }; setTimeout(() => { if (run === r) ending?.(); }, still ? 900 : 3000); } else finish(); }
}
// iPhones ignore a web app's wish to stay upright, and turning one there and back leaves the page scrolled up by the height of the clock, more than once
// and only after the resize event. So the page is put back whenever it has moved, and on its side the game waits behind a cover.
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
function unscroll() { const d = document.scrollingElement; if (!typing() && (scrollY || d.scrollTop || document.body.scrollTop || $('#app').scrollTop)) { scrollTo(0, 0); d.scrollTop = document.body.scrollTop = $('#app').scrollTop = 0; } }
function settle() {
  if (!typing()) { sideways = innerWidth > innerHeight && innerHeight < 500 && matchMedia('(pointer:coarse)').matches; $('#turn').hidden = !sideways; }
  if (!sideways) { unscroll(); layout(); }
}
let settling = [];
function turned() { settling.forEach(clearTimeout); settle(); settling = [120, 400, 900, 1800].map(ms => setTimeout(settle, ms)); }
for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, turned);
visualViewport?.addEventListener('resize', turned); addEventListener('scroll', unscroll); addEventListener('focusout', () => setTimeout(turned, 300));
try { screen.orientation.lock('portrait').catch(() => {}); } catch { /* only some Android phones allow it */ }
fit(); settle();
const newer = () => { try { return !stale && localStorage.getItem(OWN) !== me; } catch { return false; } };
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { if (newer() || offline.fresh && !run) return location.reload(); lookForUpdate(); look(); stats.back(); return; } // another copy was played meanwhile: pick up its progress
  if (run) keep(); else save(); sync(true); stats.leave();
  if (run && !run.over && !run.planner && $('#modal').hidden) act.pause();
});
addEventListener('pagehide', () => { if (!newer()) run ? keep() : save(); stats.leave(); });

// A new version was stored while playing. Load it at once if the player has only just opened the game and touched nothing; otherwise offer it on the Siege page.
let touched = false; addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
setInterval(() => { if (stale || document.hidden) return; if (run) meta.visit(); else if (page === 'siege' && !$('#home').hidden && $('#modal').hidden) home(); }, 15000); // the chest's clock, and a day that starts mid-game
startOffline(() => { if (!touched && !run && !stale) return location.reload(); if (!run && page === 'siege' && $('#modal').hidden) home(); });
view = new View($('#cv')); wireCanvas($('#cv')); looks();
if (location.hostname === 'localhost') window.game = { meta, get run() { return run; }, get passage() { return passage; }, view, save, home };
// Wait a moment for a newer cloud save, but never hold the game up for long.
Promise.all([loadArt(n => window.keepLoading?.(n)), Promise.race([look(), new Promise(r => setTimeout(r, 2500))])]).then(() => { if (stale) return; notes.send(); stats.open(!meta.d.runs, matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'icon' : 'browser'); home(); requestAnimationFrame(t => { lastT = t; frame(t); }); dispatchEvent(new Event('keep-ready')); });
