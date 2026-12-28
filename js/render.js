// Draws a Run onto the canvas. Reads the battle, never changes it.
import * as D from './data.js';
import { landFor, GS } from './land.js';
import { aura, drawTower, flicker, wind } from './alive.js';
import { ANIMS } from './anims.js';
import { critTone, gem, look, orbit, robed, sky, tone } from './looks.js';

const names = [...D.KEEPS.map(k => k.img), 'crystal', 'crystal2', 'lantern', 'ember', 'pine', 'rock', 'deadtree', 'burnt', 'wreck', 'spears', 'bones', 'vent', 'corrupt', 'rise', 'rise2', 'fireball', 'wizard', 'colossus2', 'dragon', 'dragon2', ...Object.values(D.BUILD).map(f => f.img).filter(Boolean), ...Object.values(D.EVOLVE).map(f => f.img),
  'meteor', 'cloud', 'gold', 'gem', 'rune', 'supply'];
export const img = {};
export const sheets = {}; // the characters' walk and attack frames, built by tools/build_anims.py
const load = (into, n, src) => new Promise(ok => { const i = into[n] = new Image(); i.onload = i.onerror = ok; i.src = src; });
export const loadArt = tell => { const all = [...names.map(n => load(img, n, `assets/${n}.png`)), ...Object.keys(ANIMS).map(n => load(sheets, n, `assets/anim/${n}.png`))]; let n = 0; for (const p of all) p.then(() => tell?.(++n / all.length)); return Promise.all(all); };
// The harvest moon, in the same flat pixels and dark outline as everything else: four golds and a few craters.
let moonPic = null;
function moonArt() {
  if (moonPic) return moonPic; const n = 40, c = document.createElement('canvas'), g = c.getContext('2d'), R = n / 2 - 1, o = (n - 1) / 2; c.width = c.height = n;
  const pits = [[13, 13, 4.6], [25, 9, 2.6], [27, 22, 5.2], [15, 27, 3.4], [9, 20, 1.8], [21, 17, 1.6], [23, 31, 2.2]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - o, y - o); if (d > R + 0.5) continue; const shade = Math.hypot(x - o + 5, y - o + 5); // lit from the upper left
    let col = d > R - 0.6 ? '#2a1a10' : shade > R + 1.5 ? '#c07a22' : shade > R - 4 ? '#e0a035' : '#f6c753';
    if (d < R - 1.5) for (const [px, py, r] of pits) { const q = Math.hypot(x - px, y - py); if (q < r) col = Math.hypot(x - px - 1, y - py - 1) < r - 0.9 ? '#d08f2e' : '#a8651c'; else if (q < r + 1 && x > px && y > py) col = '#ffe08a'; }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return moonPic = c;
}
// Coloured copies for frozen, hit, stunned and slowed. Made once each: Safari has no canvas filters.
// What an enemy wears in this age (D.LOOKS): the name of its sheet, drawn once with the age's colours if it has any.
const worn = {};
export function dress(n, tier) {
  const key = n + '@' + tier; if (worn[key]) return worn[key]; const L = D.LOOKS[(tier || 1) - 1] || {}, [who, page] = n.split('_'), own = L.set && `${who}-${L.set}${page ? '_m' : ''}`, has = !!ANIMS[own], from = has ? own : n, dye = has ? L.dye : L.kin || (L.set === 'iron' ? L.dye : null), im = sheets[from];
  if (!ANIMS[from] || !im?.width) return n; // still loading
  if (from !== n) { STRIDE[from] = STRIDE[n]; SCALE[from] = SCALE[n] || 1; PACE[from] = PACE[n]; }
  if (!dye?.length || BOSSES.has(n)) return worn[key] = from;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = im.width; c.height = im.height; g.drawImage(im, 0, 0); const px = g.getImageData(0, 0, c.width, c.height), d = px.data, seen = new Map();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; let v = seen.get(k); if (v === undefined) seen.set(k, v = redye(d[i], d[i + 1], d[i + 2], dye)); d[i] = v >> 16; d[i + 1] = v >> 8 & 255; d[i + 2] = v & 255; }
  g.putImageData(px, 0, 0); sheets[key] = c; ANIMS[key] = ANIMS[from]; STRIDE[key] = STRIDE[n]; SCALE[key] = SCALE[n] || 1; PACE[key] = PACE[n]; return worn[key] = key;
}
const BOSSES = new Set(Object.values(D.ENEMIES).filter(E => E.boss).map(E => E.img)); // each has its own ages already
export function redye(r, g, b, dye) {
  const hi = Math.max(r, g, b) / 255, lo = Math.min(r, g, b) / 255, l = (hi + lo) / 2, c = hi - lo, s = c ? c / (1 - Math.abs(2 * l - 1)) : 0, R = r / 255, G = g / 255, B = b / 255; if (hi < 0.09) return r << 16 | g << 8 | b; // outlines stay black
  const h = !c ? 0 : 60 * (hi === R ? ((G - B) / c + 6) % 6 : hi === G ? (B - R) / c + 2 : (R - G) / c + 4), m = dye.find(([a, z, s0, s1]) => h >= a && h <= z && s >= s0 && s <= s1); if (!m) return r << 16 | g << 8 | b;
  const S = Math.min(1, Math.max(m[7] || 0, s * m[5])), L = Math.min(0.96, l * m[6]), a = S * Math.min(L, 1 - L), f = n => { const k = (n + m[4] / 30) % 12; return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return f(0) << 16 | f(8) << 8 | f(4);
}
export function copyScale(from, to) { ANIMS[to] = ANIMS[from]; SCALE[to] = SCALE[from]; PACE[to] = PACE[from]; }
const TINTS = { ice: '#a6e2ff90', hit: '#ffffff90', shock: '#ffe66a80', slow: '#7fb4e048', rim: '#fff0d8' }, tinted = {};
function sheet(n, tint) {
  if (!tint) return sheets[n];
  return tinted[n + tint] ||= (() => {
    const s = sheets[n], c = document.createElement('canvas'), g = c.getContext('2d'); c.width = s.width; c.height = s.height;
    g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = TINTS[tint]; g.fillRect(0, 0, c.width, c.height); return c;
  })();
}
// Pixels travelled per full walk cycle, and how much to scale each drawing.
export const STRIDE = { goblin: 20, wolf: 44, orc: 21, troll: 26, gobarcher: 18, ram: 24, boss: 26, builder: 38, bowman: 38, gatherer: 38, guard: 38, apprentice: 38, healer: 38, bomber: 38, shaman: 18, digger: 18, wraith: 22, imp: 24, gargoyle: 26, king: 28, lich: 26, drake: 16, demon: 28 }, SCALE = { shaman: 0.88, digger: 0.92, wraith: 0.92, imp: 0.95, gargoyle: 0.8, gatherer: 0.7, guard: 0.72, apprentice: 0.68, healer: 0.7, bomber: 0.7, mage: 0.75, mage2: 0.76, mage3: 0.78, mage4: 0.8, mage5: 0.82, mage6: 0.84 }, headOf = (n, k = 1) => ANIMS[n].tall * (SCALE[n] || 1) * k, FEET = 8, HIT = 5;
// Small signs over enemies that need a different answer (D.TRAITS).
const MARKS = {
  shield: ['.......', '.bbwbb.', '.bbwbb.', '.wwwww.', '.bbwbb.', '..bwb..', '...b...'], husk: ['.......', '.ggggg.', '.gkgkg.', '.ggggg.', '..gkg..', '..ggg..', '.......'],
  caller: ['.......', '.ggggg.', '.grgrg.', '.ggggg.', '..gkg..', '..ggg..', '.......'], ember: ['...o...', '..oo...', '..ooo..', '.ooyoo.', '.oyyyo.', '.oyyyo.', '..ooo..'], crystal: ['...p...', '..pwp..', '.ppwpp.', '.ppwpp.', '.pppvp.', '..pvp..', '...v...'],
}, INK = { b: '#4f7fd0', w: '#eef4ff', g: '#d8f0c0', k: '#26331f', r: '#ff5a4a', o: '#ff7a1a', y: '#ffe07a', p: '#c78bff', v: '#7a3fc0' }, marks = {};
export function markOf(k) {
  if (marks[k]) return marks[k]; const c = document.createElement('canvas'), g = c.getContext('2d'), M = MARKS[k]; c.width = c.height = 9;
  for (const out of [1, 0]) M.forEach((r, y) => [...r].forEach((q, x) => { if (q === '.') return; g.fillStyle = out ? '#120d1c' : INK[q]; if (out) g.fillRect(x, y, 3, 3); else g.fillRect(x + 1, y + 1, 1, 1); }));
  return marks[k] = c;
}
const walkCol = (n, ph) => Math.floor(ph / STRIDE[n] * 8) % 8;
// Which attack frame to show: the blow lands on HIT just as the simulation deals its damage.
const swing = (wait, since) => since > 0 ? Math.min(8, HIT + Math.floor((1 - since / D.FOLLOW) * 4)) : wait < D.WINDUP ? Math.max(0, Math.min(HIT - 1, Math.floor((1 - wait / D.WINDUP) * HIT))) : 0;
const waiting = (wait, since) => !(since > 0) && !(wait < D.WINDUP);
// Standing still: each character has drawn frames of its own (breathing, shifting weight), played forward and back at its own pace.
export const PACE = { goblin: 9, wolf: 8, orc: 5, troll: 3.6, gobarcher: 8, boss: 4, builder: 4, bowman: 4, gatherer: 4.5, guard: 3.6, apprentice: 5.5, healer: 4, bomber: 5.5, mage: 4, mage2: 4, mage3: 4, mage4: 4.4, mage5: 4.8, mage6: 4 };
export const idleCol = (n, dir, t) => { const N = ANIMS[n].idle?.[dir] || 1, i = Math.floor(t * PACE[n] * (N < 5 ? 0.6 : 1)) % Math.max(1, N * 2 - 2); return i < N ? i : N * 2 - 2 - i; };

// --- walls, drawn in code so that neighbours join up -------------------------
function wallArt(kind) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 46;
  const g = c.getContext('2d'), px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (kind === 'palisade' || kind === 'timber') {
    for (let i = 0; i < 5; i++) {
      const x = [0, 6, 13, 19, 26][i], w = [6, 7, 6, 7, 6][i], top = [5, 3, 6, 4, 5][i];
      px(x, top + 3, w, 43 - top, '#2a1a10'); px(x + 1, top + 1, w - 2, 3, '#2a1a10'); px(x + 2, top, w - 4, 1, '#2a1a10');
      px(x + 1, top + 4, w - 2, 40 - top, '#604331'); px(x + 2, top + 2, w - 4, 3, '#ab8558'); px(x + 1, top + 5, 1, 38 - top, '#86613f'); px(x + w - 2, top + 5, 1, 38 - top, '#553520');
      px(x + 2, 22 + i * 3 % 7, 2, 1, '#553520');
    }
    for (const y of [17, 33]) { px(0, y, 32, 4, '#2a1a10'); px(0, y + 1, 32, 2, '#745239'); px(0, y + 1, 32, 1, '#977149'); for (const x of [3, 16, 28]) px(x, y + 1, 2, 2, '#d8c79a'); }
    if (kind === 'timber') { // iron bands and a braced walkway
      px(0, 8, 32, 5, '#17151f'); px(0, 9, 32, 3, '#583c2a'); px(0, 9, 32, 1, '#7e5a3b');
      for (const y of [16, 32]) { px(0, y, 32, 6, '#17151f'); px(0, y + 1, 32, 4, '#5f6673'); px(0, y + 1, 32, 1, '#a3abb8'); for (const x of [2, 10, 18, 26]) px(x, y + 2, 2, 2, '#d5dbe4'); }
    }
  } else {
    const rune = kind === 'runewall', C = rune ? ['#10121d', '#2f3f5c', '#3f5578', '#5d779e', '#202b42'] : ['#11151f', '#3f5873', '#50708e', '#6d90ae', '#2c4059'];
    px(0, 6, 32, 40, C[0]); px(0, 7, 32, 7, C[2]); px(0, 7, 32, 1, C[3]); // walkway on top
    for (const x of [0, 11, 22]) { px(x, 0, 9, 9, C[0]); px(x + 1, 1, 7, 7, C[2]); px(x + 1, 1, 7, 2, C[3]); }
    for (let r = 0; r < 4; r++) for (let x = r % 2 ? -5 : 0; x < 32; x += 11) {
      const y = 15 + r * 7.5 | 0; px(x + 1, y, 10, 6, C[1]); px(x + 1, y, 10, 1, C[3]); px(x + 1, y + 5, 10, 1, C[4]);
    }
    if (rune) { px(0, 10, 32, 1, '#3fa9c9'); for (const [x, y, w, h] of [[16, 21, 1, 1], [15, 22, 1, 1], [17, 22, 1, 1], [14, 23, 1, 2], [18, 23, 1, 2], [15, 25, 1, 1], [17, 25, 1, 1], [16, 26, 1, 2], [15, 28, 1, 1], [17, 28, 1, 1], [14, 29, 1, 2], [18, 29, 1, 2]]) px(x, y, w, h, '#58d6ee'); px(16, 23, 1, 2, '#e2fdff'); } // one rune to a stretch of wall, so a full ring stays calm
  }
  return c;
}
export const walls = {};
for (const k of ['palisade', 'timber', 'stone', 'runewall']) walls[k] = wallArt(k);
// Damage shows on the wall itself: cracks first, then gaps along the top.
function wornArt(kind, bad) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 46; const g = c.getContext('2d'), wood = kind === 'palisade' || kind === 'timber'; g.drawImage(walls[kind], 0, 0);
  const bite = (x, w, h) => { g.clearRect(x, 0, w, h); g.fillStyle = wood ? '#d9b27c' : '#8fa9c4'; g.fillRect(x, h, w, 1); g.fillStyle = '#0b0d15'; g.fillRect(x, h + 1, w, 1); };
  if (bad) { for (const [x, w, h] of wood ? [[0, 6, 12], [6, 7, 18], [13, 6, 9], [19, 7, 15], [26, 6, 11]] : [[0, 11, 9], [11, 11, 16], [22, 10, 11]]) bite(x, w, h); } else for (const [x, w, h] of wood ? [[6, 4, 9], [26, 3, 10]] : [[12, 5, 6], [28, 4, 8]]) bite(x, w, h);
  g.fillStyle = '#07090f'; const crack = (x, y, n) => { for (let i = 0; i < n; i++) { g.fillRect(x, y + i * 2, 1 + (i % 3 === 0), 2); x += [1, 1, -1, 1, -1, -1, 1][(i + n) % 7]; } }; crack(5, 18, 9); crack(25, 22, 8); if (bad) { crack(15, 24, 9); g.fillRect(8, 30, 4, 3); g.fillRect(22, 35, 5, 3); }
  return c;
}
for (const k of ['palisade', 'timber', 'stone', 'runewall']) { walls[k + 1] = wornArt(k, false); walls[k + 2] = wornArt(k, true); }
export const icon = (t, evo) => walls[t] ? walls[t].toDataURL() : `assets/${D.formOf(t, evo).img}.png`;

// A wall is drawn as separate logs or stones standing along its curve, so rings look round from every side.
const CUTS = { palisade: [[0, 6], [6, 7], [13, 6], [19, 7], [26, 6]], stone: [[0, 11], [11, 11], [22, 10]] };
CUTS.timber = CUTS.palisade; CUTS.runewall = CUTS.stone;
const WALL_H = 34, posts = {};
function wallPosts(type, c) {
  const cuts = CUTS[type], n = cuts.length;
  return posts[n + ':' + c] ||= (() => {
    const k = D.ring(c), a0 = D.cellAngle(c), w = Math.PI * 2 / D.SLOTS[k], out = [];
    for (let i = 0; i < n; i++) { const a = a0 + w * ((i + 0.5) / n - 0.5); out.push({ x: Math.sin(a) * k * D.CS, y: -Math.cos(a) * k * D.CS }); }
    if (out[n - 1].x < out[0].x) out.reverse(); // keep the picture's left on the left
    return out.map((p, i) => ({ ...p, cut: cuts[i] })).sort((p, q) => p.y - q.y);
  })();
}


// How large each building is drawn: about the same pixel size as the wizard's tower, so nothing dwarfs it.
const BIG = { watch: 0.68, turret: 0.7, bunker: 0.8, tent: 0.85, den: 0.85, yard: 0.8, barracks: 0.85, inferno: 0.72, winterheart: 0.68, starfall: 0.72, maw: 0.68, tempest: 0.75, roost: 0.68, colossus: 0.75, colossus2: 0.75, spikes: 1, lava: 1 }, sizeOf = n => BIG[n] || 0.88;
const GLOW = { fireball: '#ff8a2b', nova: '#8fdcff', ward: '#ffe08a', meteor: '#ff5a3c', vortex: '#b57bff', golden: '#ffd13c', chain: '#7fb0ff' }; // each special's colour, at the crystal and on the tower paired with it

// The tower with its crystal and the wizard in place, as a picture for the menus.
const portraits = {};
export function portrait(name) {
  const key = `${name}|${look.crystal}|${look.robe}`; if (portraits[key]) return portraits[key]; const K = D.KEEPS.find(k => k.img === name), im = img[name], stone = gem(K?.crystal, 9), m = sheets[robed(K?.who)]; if (!K || !im?.width || !stone?.width || !m?.width) return `assets/${name}.png`;
  const c = document.createElement('canvas'), g = c.getContext('2d'), up = 2, A = ANIMS[K.who], k = SCALE[K.who] / K.size; c.width = im.width * up; c.height = (im.height + 6) * up; g.imageSmoothingEnabled = false; g.scale(up, up); g.translate(im.width / 2, 6);
  g.drawImage(im, -im.width / 2, 0); g.drawImage(stone, -Math.floor(stone.width / 2) , K.gem - stone.height / 2);
  g.drawImage(m, 0, 3 * A.h, A.w, A.h, -A.w * k / 2, K.floor + 3 + 3 / K.size + (FEET - A.h) * k, A.w * k, A.h * k);
  return portraits[key] = c.toDataURL();
}

const faces = {};
export function face(who) { // a character standing still, as a picture for the menus
  if (faces[who]) return faces[who]; const m = sheets[who], A = ANIMS[who]; if (!m?.width) return `assets/${who === 'mage' ? 'wizard' : who}.png`;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = A.w; c.height = A.h; g.drawImage(m, 0, (/^(wolf|ram)/.test(who) ? 4 : 3) * A.h, A.w, A.h, 0, 0, A.w, A.h); // wargs and rams from the side
  const d = g.getImageData(0, 0, A.w, A.h).data; let x0 = A.w, x1 = 0, y0 = A.h, y1 = 0; for (let p = 0; p < A.w * A.h; p++) if (d[p * 4 + 3] > 20) { const x = p % A.w, y = p / A.w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return faces[who] = o.toDataURL();
}

export class View {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.fx = []; this.gait = new WeakMap(); this.shake = 0; this.t = 0; 
    this.tip = D.KEEPS[0].tip; this.sel = -1; this.placing = null; this.hover = -1; this.showGrid = false;
    this.s = 0; this.mage = { t: 1, d: 0.4, dir: 0, flip: false, col: '#6cc4f5' }; this.user = { z: 1, x: 0, y: 0 }; // user: the player's own pinch zoom and pan
  }
  resize(w, h) {
    const d = Math.min(3, window.devicePixelRatio || 1); Object.assign(this, { w, h, d });
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.s = 0;
  }
  fit(run) { return Math.min(this.w, this.h) / ((run.S.land * 2 + 3.4) * D.CS); }
  clampUser(run) { const u = this.user, m = run.S.land * D.CS; u.z = Math.max(1, Math.min(4, u.z)); if (u.z < 1.02) u.x = u.y = 0; u.x = Math.max(-m, Math.min(m, u.x)); u.y = Math.max(-m, Math.min(m, u.y)); }
  toScreen(p) { const b = this.cv.getBoundingClientRect(); return { x: (p.x - this.user.x) * this.s + this.w / 2 + b.left, y: (p.y - this.user.y + 12) * this.s + this.h / 2 + b.top }; }
  toWorld(ev) { const b = this.cv.getBoundingClientRect(); return { x: (ev.clientX - b.left - this.w / 2) / this.s + this.user.x, y: (ev.clientY - b.top - this.h / 2) / this.s + this.user.y - 12 }; }

  // The wizard himself, on the battlements: he turns to his target, a quick flick for a bolt, a grand sweep for a special.
  conjure(e, d) {
    const m = this.mage; if (d < 0.5 && m.t < m.d) return; // never cut a spell short for a bolt
    m.t = 0; m.d = d; m.col = d < 0.5 ? tone(this.t) : GLOW[e.id];
    if (e.x === undefined) { m.dir = 0; return; } const y = e.y - this.keep?.mage; m.flip = e.x < 0; m.dir = Math.abs(e.x) > Math.abs(y) * 0.8 ? 1 : y < 0 ? 2 : 0;
  }
  wizard(dt) {
    const g = this.g, m = this.mage, K = this.keep, y = K.mage, busy = m.t < m.d; if (busy) m.t += dt;
    if (this.aiming) { m.dir = 0; m.col = GLOW[this.aiming]; }
    const big = m.d > 0.5, u = Math.min(1, m.t / m.d), flick = 2 + Math.floor(this.t * 10) % 2, col = this.aiming ? flick : !busy ? 0 : !big ? 2 + Math.floor(u * 3.9) : u < 0.12 ? 1 : u < 0.75 ? flick : 5, rest = !busy && !this.aiming, n = robed(K.who), power = D.KEEPS.indexOf(K);
    const lit = this.aiming ? 0.8 : busy ? Math.sin(u * Math.PI) * (big ? 0.9 : 0.5) : 0, sx = m.dir === 1 ? (m.flip ? -7 : 7) : -7;
    { // the circle under him wakes when he casts
      const rx = 19 * K.size, ry = 6.5 * K.size, a = 0.12 + 0.06 * Math.sin(this.t * 2) + lit * 0.7; g.save(); g.translate(0, K.circle); g.scale(1, ry / rx); g.fillStyle = g.strokeStyle = lit ? m.col : tone(this.t);
      g.globalAlpha = a * 0.55; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.globalAlpha = a; g.lineWidth = 2; g.stroke(); if (lit) { g.globalAlpha = lit * 0.5; g.beginPath(); g.arc(0, 0, rx * (1 + (this.t * 2) % 1 * 0.35), 0, 7); g.stroke(); } g.restore(); g.globalAlpha = 1;
    }
    if (lit) { this.glow(sx * 0.6, y - 14, big || this.aiming ? 17 : 10, m.col, lit); if (big || this.aiming) { this.beam(this.tip.x, this.tip.y, m.col, 2.5, lit * 0.6, { x: sx, y: y - 17 }); this.beam(this.tip.x, this.tip.y, '#fff', 0.8, lit, { x: sx, y: y - 17 }); } }
    this.shadow(0, y + 1, 9);
    const act = rest ? 'idle' : true, c = rest ? idleCol(n, m.dir, this.t) : col; aura(g, K.aura, power, this.t, 0, y + 3, 1, true);
    for (const [a, b] of [[-0.8, 0], [0.8, 0], [0, -0.8]]) this.actor(n, m.dir, act, c, a, y + 3 + b, { flip: m.flip, tint: 'rim', a: 0.4 }); // a faint pale edge, so he stands out from the stone
    this.actor(n, m.dir, act, c, 0, y + 3, { flip: m.flip }); aura(g, K.aura, power, this.t, 0, y + 3, 1, false);
  }

  absorb(events, sound) { this.sound = sound; // turn simulation events into visuals and sounds
    for (const e of events) {
      if (e.k === 'dmg') { if (this.fx.length < 70) this.fx.push({ k: 'num', x: e.x + (Math.random() - 0.5) * 10, y: e.y, t: 0, d: e.crit ? 0.8 : 0.5, s: D.fmt(e.v), crit: e.crit, m: e.m }); }
      else if (e.k === 'die') { this.fx.push({ ...e, t: 0, d: 0.55 }); this.burst(e.x, e.y, 5, '#7c1f1f'); sound('die'); }
      else if (e.k === 'boom') { this.fx.push({ ...e, t: 0, d: 0.35 }); this.burst(e.x, e.y, 8, '#ff9a3c'); this.shake = Math.max(this.shake, 2); sound('boom'); }
      else if (e.k === 'crumble') { this.burst(e.x, e.y, 14, e.type === 'palisade' ? '#8d6238' : '#888c96'); this.shake = 4; sound('crumble'); }
      else if (e.k === 'shoot') { this.conjure(e, 0.4); sound('shoot'); }
      else if (e.k === 'cast') { this.conjure(e, 0.9); const p = this.tip, c = GLOW[e.id]; this.fx.push({ k: 'flare', col: c, t: 0, d: 0.7 }); this.burst(p.x, p.y, 14, c); if (e.id === 'ward') this.fx.push({ k: e.id, t: 0, d: 0.8 }); this.shake = Math.max(this.shake, 1.5); sound('cast'); }
      else if (e.k === 'nova') this.fx.push({ ...e, t: 0, d: 0.8, spin: Math.random() * 6 });
      else if (e.k === 'zap') { if (e.sky) { this.cloudT = 1; e.pts[0] = { x: Math.max(-12, Math.min(12, e.pts[1].x * 0.2)), y: this.tip.y - 14 }; const [a, b] = e.pts, l = Math.hypot(b.x - a.x, b.y - a.y), bits = []; for (let i = 1; i < 5; i++) bits.push({ x: a.x + (b.x - a.x) * i / 5 + (Math.random() - 0.5) * l * 0.16, y: a.y + (b.y - a.y) * i / 5 + (Math.random() - 0.5) * l * 0.16 }); e.pts.splice(1, 0, ...bits); } this.fx.push({ ...e, t: 0, d: e.sky ? 0.26 : 0.18 }); sound('zap'); }
      else if (e.k === 'frost') this.fx.push({ ...e, t: 0, d: 0.5 });
      else if (e.k === 'freeze') { this.fx.push({ ...e, t: 0, d: 0.6 }); sound('zap'); }
      else if (e.k === 'shatter') { this.burst(e.x, e.y, 9, '#c9f1ff'); sound('crumble'); }
      else if (e.k === 'slam') { this.fx.push({ ...e, t: 0, d: 0.4 }); this.burst(e.x, e.y, 10, '#c9b48a'); this.shake = Math.max(this.shake, 3); sound('boom'); }
      else if (e.k === 'stomp') { this.fx.push({ ...e, t: 0, d: 0.6 }); this.burst(e.x, e.y, 16, e.hot ? '#ff8a3a' : '#c9b48a'); this.shake = Math.max(this.shake, 5); sound('boom'); }
      else if (e.k === 'hex') { this.fx.push({ ...e, t: 0, d: 0.7 }); this.fx.push({ k: 'plus', x: e.x, y: e.y - 6, t: 0, d: 0.8 }); }
      else if (e.k === 'summon') { this.fx.push({ ...e, t: 0, d: 0.7 }); this.burst(e.x, e.y, 8, e.col); }
      else if (e.k === 'douse') { this.burst(e.x, e.y, 9, '#d6e6ee'); }
      else if (e.k === 'dirt') this.burst(e.x, e.y + 4, 9, '#8a643d');
      else if (e.k === 'evolve') { for (const c of ['#ffd36c', '#fff', '#c79bff']) this.burst(e.x, e.y - 8, 14, c); this.fx.push({ k: 'bloom', x: e.x, y: e.y - 8, t: 0, d: 1 }); this.fx.push({ k: 'num', x: e.x, y: e.y - 34, t: 0, d: 2, s: e.name + '!', crit: true }); this.shake = 4; sound('loot'); sound('cast'); }
      else if (e.k === 'join') { this.fx.push({ ...e, t: 0, d: 0.6 }); }
      else if (e.k === 'implode') { this.fx.push({ ...e, t: 0, d: 0.4 }); this.burst(e.x, e.y, 10, '#c79bff'); this.shake = Math.max(this.shake, 2); sound('boom'); }
      else if (e.k === 'slain') { this.fx.push({ ...e, t: 0, d: 0.9 }); this.burst(e.x, e.y, 10, '#b3261e'); this.fx.push({ k: 'num', x: e.x, y: e.y - 16, t: 0, d: 1.6, s: 'Slain!', crit: true }); sound('slain'); }
      else if (e.k === 'ouch') { this.burst(e.x, e.y - 4, 2, '#b3261e'); sound('ouch'); }
      else if (e.k === 'mend') { this.fx.push({ k: 'plus', x: e.x + (Math.random() - 0.5) * 10, y: e.y - 14, t: 0, d: 0.8 }); }
      else if (e.k === 'rank') { this.burst(e.x, e.y - 10, 8, '#ffd36c'); this.fx.push({ k: 'num', x: e.x, y: e.y - 20, t: 0, d: 1.8, s: e.name + '!', crit: true }); }
      else if (e.k === 'jab') this.fx.push({ ...e, t: 0, d: 0.12 });
      else if (e.k === 'wrath') { this.burst(0, -30, 10, '#9fd8ff'); if (!this.fx.some(f => f.rage && f.t < 0.5)) this.fx.push({ k: 'num', rage: true, x: 0, y: -62, t: 0, d: 1.6, s: `Last Stand +${Math.round(e.v * 100)}%`, crit: true }); }
      else if (e.k === 'back') { this.fx.push({ k: 'num', x: 0, y: 58, t: 0, d: 2.2, s: 'A villager returns!', crit: true }); this.burst(0, 44, 10, '#74b85a'); }
      else if (e.k === 'loot') { this.fx.push({ ...e, t: 0, d: 1.3 }); sound('loot'); }
      else if (e.k === 'deposit') { this.fx.push({ k: 'num', x: e.x, y: e.y - 14, t: 0, d: 0.9, s: '+' + D.fmt(e.v), crit: true }); sound('buy'); }
      else if (e.k === 'build') { this.burst(e.x, e.y + 8, 6, '#c9b48a'); sound('build'); }
      else if (e.k === 'hurt') { this.shake = Math.max(this.shake, 3); this.flash = 0.2; sound('hurt'); }
      else if (e.k === 'over') { this.fallT = 0.001; this.shake = 5; sound('crumble'); }
      else if (e.k === 'cheer') { this.fx.push({ k: 'cheer', big: e.big, t: 0, d: e.big ? 2.2 : 1.3 }); sound('wave'); }
      else if (e.k === 'phoenix') { this.fx.push({ k: 'phoenix', t: 0, d: 2.9 }); this.flash = 0; this.shake = 6; sound('phoenix'); }
      else sound(e.k);
    }
  }
  burst(x, y, n, col) { if (this.fx.length < 160) for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 20 + Math.random() * 60; this.fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, d: 0.3 + Math.random() * 0.3, col }); } }

  sprite(im, x, y, o = {}) { // x,y = feet
    const g = this.g, w = im.width, h = im.height;
    g.save(); g.translate(x, y);
    if (o.flip) g.scale(-1, 1);
    if (o.rot) g.rotate(o.rot);
    if (o.sx || o.sy) g.scale(o.sx || 1, o.sy || 1);
    if (o.a !== undefined) g.globalAlpha = o.a;
    if (o.filter) g.filter = o.filter;
    g.drawImage(im, -w / 2, -h); g.restore();
  }
  actor(n, dir, attack, col, x, y, o = {}) { // one frame of a character, feet at x,y
    const g = this.g, A = ANIMS[n], im = sheet(n, o.tint), k = SCALE[n] || 1; if (!im.width) return;
    g.save(); g.translate(x, y); if (o.k) g.scale(o.k, o.k); if (o.flip && dir === 1) g.scale(-1, 1); if (o.rot) g.rotate(o.rot); if (o.a !== undefined) g.globalAlpha = o.a;
    g.drawImage(im, col * A.w, ((attack === 'idle' ? 6 : attack ? 3 : 0) + dir) * A.h, A.w, A.h, -A.w * k / 2, (FEET - A.h) * k, A.w * k, A.h * k); g.restore();
  }
  shadow(x, y, r) { const g = this.g; g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x, y - 1, r, r * 0.35, 0, 0, 7); g.fill(); }
  bar(x, y, w, f, col) { const g = this.g; g.fillStyle = '#000'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 4); g.fillStyle = col; g.fillRect(x - w / 2, y, w * Math.max(0, f), 2); }

  post(type, p, up = 1, dx = 0, worn = '') { // one log or stone; up: how far it has risen
    const [sx, w] = p.cut, h = WALL_H * up; this.g.drawImage(walls[type + worn], sx, 0, w, 46 * up, p.x + dx - w * 0.56, p.y + 9 - h, w * 1.12, h);
  }
  wall(type, c, alpha) { const g = this.g; g.globalAlpha = alpha; for (const p of wallPosts(type, c)) this.post(type, p); g.globalAlpha = 1; }
  slotPath(c, m = 1) { // the curved outline of a slot
    const g = this.g, k = D.ring(c), a = D.cellAngle(c) - Math.PI / 2, w = Math.PI / D.SLOTS[k] - m / (k * D.CS);
    g.beginPath(); g.arc(0, 0, (k + 0.5) * D.CS - m, a - w, a + w); g.arc(0, 0, (k - 0.5) * D.CS + m, a + w, a - w, true); g.closePath();
  }
  wallMarks(b) { // cracks, health and progress, over the finished wall
    const g = this.g, x = b.x, y = b.y;
    if (b.prog < 1) return this.bar(x, y + 6, 24, b.prog, '#f2c14e');
    if (b.hp < b.max * 0.35 || b.hp < b.max * 0.99 && b.c === this.sel) this.bar(x, y + 6, 24, b.hp / b.max, b.hp > b.max * 0.35 ? '#74b85a' : '#d8504a'); // only walls about to fall: the cracks tell the rest
  }
  building(b, run) {
    const x = b.x + (b.shake > 0 ? Math.sin(this.t * 90) * 1.5 : 0), foot = b.y + 16, done = b.prog >= 1, g = this.g;
    const n = b.type === 'colossus' && b.slam > 0 ? 'colossus2' : b.B.img, im = img[n], k = sizeOf(n), W = im.width * k, H = im.height * k;
    if (b.B.kind !== 'trap' && done) this.shadow(x, foot - 2, b.evo || b.B.kind === 'post' || b.type === 'colossus' ? 18 : 13);
    if (b.evo && b.B.kind !== 'post') this.glow(x, foot - 8, 26 + Math.sin(this.t * 3 + b.c) * 2, GLOW[b.B.with] || '#ff8a3c', 0.28);
    if (!done) {
      const h = H * b.prog;
      this.sprite(im, x, foot, { a: 0.25, sx: k, sy: k });
      g.save(); g.beginPath(); g.rect(x - W / 2, foot - h, W, h); g.clip(); this.sprite(im, x, foot, { sx: k, sy: k }); g.restore();
      this.bar(b.x, foot - 2, 24, b.prog, '#f2c14e'); return;
    }
    this.sprite(im, x, foot, { sy: b.kick > 0 ? k * 0.9 : k, sx: b.kick > 0 ? k * 1.06 : k });
    if (b.type === 'shrine' && b.evo && !run.shots.some(p => p.k === 'dragon' && p.c === b.c)) this.dragon(x, foot - 36, 30, false, 0); // home on its nest
    this.crew(b, run, x, foot);
    if (b.B.kind !== 'trap' && run.canEvolve(b)) { const y = foot - H - 6 + Math.sin(this.t * 5) * 2; g.fillStyle = '#000'; g.beginPath(); g.moveTo(b.x, y - 9); g.lineTo(b.x + 8, y + 1); g.lineTo(b.x - 8, y + 1); g.fill(); g.fillStyle = '#ffd36c'; g.beginPath(); g.moveTo(b.x, y - 7); g.lineTo(b.x + 5.5, y); g.lineTo(b.x - 5.5, y); g.fill(); }
    if (b.max && b.hp < b.max * (b.c === this.sel ? 0.99 : 0.8)) this.bar(b.x, foot - 3, 24, b.hp / b.max, b.hp > b.max * 0.4 ? '#74b85a' : '#d8504a');
    if (b.B.kind !== 'trap' && b.lvl > 1) this.text('Lv' + b.lvl, b.x, foot + 4, 7, '#ffe9a8');
  }
  crew(b, run, x, foot) { // whoever is on or in this building
    if (b.B.kind === 'trap' || !run.folk.length) return; const g = this.g, who = run.folk.filter(f => f.at === b), n = who.length; if (!n) return;
    if (b.type === 'watch') { // standing on the platform, behind its front rail
      who.forEach((f, i) => this.figure(f, x + (i - (n - 1) / 2) * (n > 3 ? 5.5 : 7.5), foot - 30 + (i % 2) * 2, 0.72));
      const im = img[b.B.img], k = sizeOf(b.B.img); g.drawImage(im, 0, 17, im.width, 9, x - im.width * k / 2, foot - (im.height - 17) * k, im.width * k, 9 * k);
    } else if (b.type === 'den') who.forEach((f, i) => this.figure(f, x + (i - (n - 1) / 2) * 13, foot + 1, 0.8));
    else if (b.B.kind === 'post') who.forEach((f, i) => { const up = foot - img[b.B.img].height * sizeOf(b.B.img) - 6; g.fillStyle = '#000'; g.fillRect(x - n * 3 + i * 6, up, 5, 5); g.fillStyle = D.JOBS[f.job].shoots ? '#f2c14e' : '#74b85a'; g.fillRect(x - n * 3 + i * 6 + 1, up + 1, 3, 3); });
    else { this.glow(x, foot - 14, 20 + Math.sin(this.t * 4 + b.c) * 2, GLOW[b.B.with] || '#c79bff', 0.3); who.forEach((f, i) => { f.dir = 0; this.figure(f, x + (i ? 15 : -15), foot + 2, 0.85, Math.floor(this.t * 9 + i * 4) % 9); }); }
  }
  dragon(x, y, w, flip, flap) { const g = this.g, im = img[flap ? 'dragon2' : 'dragon']; g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.drawImage(im, -w / 2, -w / 2, w, w * im.height / im.width); g.restore(); }
  text(s, x, y, size, col, a = 1) { const g = this.g; g.globalAlpha = a; g.font = `800 ${size}px "Avenir Next",system-ui`; g.textAlign = 'center'; g.lineWidth = 2; g.strokeStyle = '#000'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; }

  draw(run, dt) {
    const g = this.g, land = landFor(run.tier); this.t += dt;
    const S = run.S, k0 = this.fit(run) * this.user.z; this.s = this.s ? this.s + (k0 - this.s) * Math.min(1, dt * (this.gesture ? 30 : 3)) : k0; // glide out as the land grows
    this.shake = Math.max(0, this.shake - dt * 14); if (this.flash > 0) this.flash -= dt;
    const jx = (Math.random() - 0.5) * this.shake, jy = (Math.random() - 0.5) * this.shake, k = this.s * this.d;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = land.dark; g.fillRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(k, 0, 0, k, (this.w / 2 - (this.user.x - jx) * this.s) * this.d, (this.h / 2 - (this.user.y - 12 - jy) * this.s) * this.d); g.imageSmoothingEnabled = false;
    g.drawImage(land.ground, -GS / 2, -GS / 2); this.weather(land);

    const L = (S.land + 0.5) * D.CS;
    if (run.planner && run.startLand < S.land) { g.strokeStyle = '#74b85a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, (run.startLand + 0.5) * D.CS, 0, 7); g.stroke(); } // the land you start with
    g.fillStyle = '#e8d9a012'; g.beginPath(); g.arc(0, 0, L, 0, 7); g.fill(); g.strokeStyle = '#e8d9a066'; g.lineWidth = 1.5; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    if (this.showGrid) { // faint rings, with a dot on every free spot
      g.strokeStyle = '#ffffff14'; g.lineWidth = 1; for (let k = 2; k <= S.land; k++) { g.beginPath(); g.arc(0, 0, k * D.CS, 0, 7); g.stroke(); }
      g.fillStyle = this.placing ? '#ffffff80' : '#ffffff38'; for (let c = 1; c < D.CELLS && D.ring(c) <= S.land; c++) if (!run.grid[c]) { const p = D.cellPos(c); g.beginPath(); g.arc(p.x, p.y, 1.8, 0, 7); g.fill(); }
    }
    for (const p of run.plan) if (!run.grid[p.c]) { if (walls[p.type]) this.wall(p.type, p.c, 0.28); else { const q = D.cellPos(p.c); const n = D.BUILD[p.type].img; this.sprite(img[n], q.x, q.y + 16, { a: 0.28, sx: sizeOf(n), sy: sizeOf(n) }); } }
    for (const d of run.drops) { this.shadow(d.x, d.y + 5, 6); g.drawImage(img.supply, d.x - 7, d.y - 9 + Math.sin(this.t * 3 + d.x) * 0.8, 14, 14); }
    const circle = (x, y, r, col) => { g.strokeStyle = col; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]); };
    if (this.placing && this.hover > 0) {
      const p = D.cellPos(this.hover), B = D.BUILD[this.placing]; g.fillStyle = run.why(this.hover, this.placing) ? '#d8504a66' : '#74b85a77'; this.slotPath(this.hover); g.fill();
      if (walls[this.placing]) this.wall(this.placing, this.hover, 0.6); else this.sprite(img[B.img], p.x, p.y + 16, { a: 0.6, sx: sizeOf(B.img), sy: sizeOf(B.img) });
      if (B.range) { g.fillStyle = '#f2c14e18'; g.beginPath(); g.arc(p.x, p.y, B.range, 0, 7); g.fill(); circle(p.x, p.y, B.range, '#f2c14e'); }
    }
    if (this.showGrid) {
      circle(0, 0, S.range, '#c79bffaa');
      if (Object.keys(run.cfg.weapons).some(w => D.WEAPONS[w].aim)) circle(0, 0, run.reach(), '#ff9a3c88');
    }
    if (this.aiming) { g.fillStyle = '#ff9a3c1c'; g.beginPath(); g.arc(0, 0, run.reach(), 0, 7); g.fill(); circle(0, 0, run.reach(), '#ff9a3c'); }

    const sel = run.grid[this.sel];
    if (sel) { g.strokeStyle = '#f2c14e'; g.lineWidth = 1.5; this.slotPath(sel.c); g.stroke(); if (sel.B.range) circle(sel.x, sel.y, sel.B.range, '#f2c14e'); }

    else if (this.sel > 0 && run.planned(this.sel)) { const p = D.cellPos(this.sel), B = D.BUILD[run.planned(this.sel).type]; g.strokeStyle = '#6cc4f5'; g.lineWidth = 1.5; this.slotPath(this.sel); g.stroke(); if (B.range) circle(p.x, p.y, B.range, '#6cc4f5'); }

    for (const v of run.rifts) this.rift(v, dt);

    for (const f of run.fires) { // burning ground
      const a = Math.min(1, f.t), R = i => { const v = Math.sin(i * 127.1 + f.x) * 43758.5; return v - Math.floor(v); }; g.globalAlpha = 0.35 * a; g.fillStyle = '#3a1a0c'; g.beginPath(); g.ellipse(f.x, f.y, f.r, f.r * 0.8, 0, 0, 7); g.fill();
      for (let i = 0; i < 12; i++) { const q = R(i) * 6.3, d = Math.sqrt(R(i + 40)) * f.r * 0.9, h = (6 + R(i + 80) * 7) * (0.7 + 0.3 * Math.sin(this.t * 14 + i * 2)), x = f.x + Math.cos(q) * d, y = f.y + Math.sin(q) * d * 0.8; g.globalAlpha = 0.85 * a; for (const [k, c] of [[1, '#d8501e'], [0.55, '#ffc24a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 3.5 * k, y); g.lineTo(x, y - h * k); g.lineTo(x + 3.5 * k, y); g.fill(); } } g.globalAlpha = 1;
    }
    // everything that stands on the ground, back to front
    const items = [];
    for (const b of run.grid) if (b) { if (b.kick > 0) b.kick -= dt; if (b.slam > 0) b.slam -= dt;
      if (b.B.kind !== 'wall') { items.push([b.B.kind === 'trap' ? b.y - 20 : b.y + 15, () => this.building(b, run)]); continue; }
      const dx = b.shake > 0 ? Math.sin(this.t * 90) * 1.5 : 0, ps = wallPosts(b.type, b.c); if (b.prog < 1) this.wall(b.type, b.c, 0.25);
      for (const p of ps) items.push([p.y + 8, () => this.post(b.type, p, Math.max(0.05, b.prog), dx, b.prog < 1 || b.hp > b.max * 0.7 ? '' : b.hp > b.max * 0.35 ? 1 : 2)]);
      items.push([ps[ps.length - 1].y + 8.5, () => this.wallMarks(b)]);
    }
    for (const e of run.enemies) items.push([e.y + e.E.r * 0.6, () => this.enemy(e)]);
    this.run = run; for (const f of run.folk) items.push([f.y + 6, () => this.person(f)]);
    const K = D.keepFor(run.tier); this.tip = K.tip;
    this.keep = K; const pop = K.size;
    if (look.round && !(this.fallT > 0)) items.push([30, () => orbit(g, this.t, true)], [34, () => orbit(g, this.t, false)]);
    if (this.fallT > 0) items.push([32, () => this.collapse(K, dt)]); else
    items.push([32, () => { this.shadow(0, 34, 40); g.save(); g.translate(0, 42); drawTower(g, img[K.img], this.t, pop, D.KEEPS.indexOf(K) > 3); g.restore();
      const c = gem(K.crystal, this.t), cy = K.tip.y + Math.sin(this.t * 1.7) * 1.3; this.glow(0, cy, 13, tone(this.t), 0.3 + 0.1 * Math.sin(this.t * 1.7)); g.drawImage(c, -c.width * pop / 2, cy - c.height * pop / 2, c.width * pop, c.height * pop); }]);
    const edge = L + 14; for (const o of land.stands) if (Math.hypot(o.x, o.y) > edge) items.push([o.y, () => { this.stand(o, land); }]);
    this.moon(run, dt); this.cloud(dt); items.sort((a, b) => a[0] - b[0]); for (const i of items) i[1]();

    if (run.planner) run.plan.forEach((p, i) => { const q = D.cellPos(p.c); this.text(i + 1, q.x, q.y + 6, 10, '#ffe9a8'); }); // building order
    if (land.embers) this.embers(land); else if (!look.sky) this.leaves(land); if (look.sky) { const W = this.w / this.s, H = this.h / this.s; sky(g, this.t, this.user.x - W / 2, this.user.y - 12 - H / 2, W, H, 2.5 / this.s); } this.crystal(run);
    for (const p of run.shots) this.shot(p);
    if (run.calm && !run.planner) for (const f of D.fronts(run.wave)) { // where the next wave comes from
      const d = L + 6 + Math.sin(this.t * 5) * 4, fresh = f.w === run.wave && run.wave > 1; g.save(); g.translate(f.x * d, f.y * d); g.rotate(Math.atan2(-f.y, -f.x));
      g.fillStyle = '#000'; g.beginPath(); g.moveTo(16, 0); g.lineTo(-10, -14); g.lineTo(-10, 14); g.fill(); g.fillStyle = fresh ? '#ffd36c' : '#d8504a'; g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, -11); g.lineTo(-8, 11); g.fill(); g.restore();
    }
    this.shielded = run.wardT > 0 ? [...run.grid.filter(b => b?.max), ...run.folk.filter(f => !f.in)] : null;
    this.effects(dt);
    if (!run.planner && !(this.fallT > 0.45) && !this.fx.some(f => f.k === 'phoenix' && f.t > 0.35 && f.t < 2.3)) this.wizard(dt); // over the glow of his own spells
    if (run.wardT > 0) { g.strokeStyle = '#ffe08a'; g.fillStyle = `rgba(255,224,138,${0.3 + Math.sin(this.t * 6) * 0.08})`; g.lineWidth = 1.2; for (const b of run.grid) if (b?.max) { this.slotPath(b.c, 0); g.fill(); } for (const f of run.folk) if (!f.in) { g.beginPath(); g.arc(f.x, f.y - 4, 13, 0, 7); g.fill(); g.stroke(); } }
    this.moonlight();
    if (this.flash > 0) { g.fillStyle = `rgba(200,30,30,${this.flash})`; g.fillRect(-900, -900, 1800, 1800); }
  }
  enemy(e) {
    const kind = e.E.img, n = dress(kind, this.run.tier), foot = e.y + e.E.r * 0.8, hitting = e.busy || e.lunge > 0;
    const w = this.gait.get(e) || { ph: NaN, t: 0, n: this.gait.k = (this.gait.k || 0) + 1 }; if (w.ph !== e.ph) { w.ph = e.ph; w.t = this.t; } this.gait.set(e, w); // when it last took a step
    const held = e.frozen > 0 || e.stun > 0, rest = !held && ANIMS[n].idle && (hitting ? waiting(e.busy ? e.t : 9, e.lunge) : this.t - w.t > 0.2);
    const col = rest ? idleCol(n, e.dir, this.t + w.n * 0.37) : hitting ? swing(e.busy ? e.t : 9, e.lunge) : walkCol(n, e.ph);
    const push = hitting && e.lunge > 0 ? Math.sin(e.lunge / D.FOLLOW * Math.PI) * (kind === 'wolf' || kind === 'ram' ? 5 : 2) : 0; // lean into the blow
    if (e.under) { // only a moving heap of earth shows where a digger is
      const g = this.g, j = Math.sin(e.ph * 0.8) * 1.2; g.fillStyle = '#2a1c10'; g.beginPath(); g.ellipse(e.x, foot, 11, 5, 0, 0, 7); g.fill(); g.fillStyle = '#6b4a2b'; g.beginPath(); g.ellipse(e.x, foot - 3 + j * 0.4, 9, 5, 0, 0, 7); g.fill(); g.fillStyle = '#8a643d'; g.beginPath(); g.ellipse(e.x - 2, foot - 5 + j * 0.4, 5, 2.6, 0, 0, 7); g.fill();
      if (Math.random() < 0.15) this.burst(e.x, foot - 4, 1, '#8a643d'); if (e.hp < e.max) this.bar(e.x, foot - 16, e.E.r * 1.7, e.hp / e.max, '#d8504a'); return;
    }
    const up = kind === 'drake' ? 20 + Math.sin(this.t * 3) * 3 : kind === 'gargoyle' ? (e.busy ? 9 : 17) + Math.sin(this.t * 4 + w.n) * 2 : kind === 'wraith' ? 4 + Math.sin(this.t * 2.4 + w.n) * 2 : 0; // how high it floats
    if (kind === 'demon') this.glow(e.x, foot - 6, 34, '#ff6a1a', 0.35 + 0.1 * Math.sin(this.t * 5)); if (kind === 'lich') this.glow(e.x, foot - 6, 32, '#4dff9a', 0.28 + 0.08 * Math.sin(this.t * 3));
    const mark = e.trait === 'shield' ? e.guard > 0 && 'shield' : e.trait === 'husk' ? !e.risen && 'husk' : e.trait; if (mark === 'ember') this.glow(e.x, foot - 10, 20 + Math.sin(this.t * 9 + w.n) * 2, '#ff7a1a', 0.5); if (mark === 'caller') this.glow(e.x, foot - 8, 26, '#b6ff8a', 0.35);
    if (e.lamp) this.glow(e.x, foot - 12, 24 + Math.sin(this.t * 6) * 2, '#ffc04a', 0.5);
    this.shadow(e.x, foot, e.E.r * (up > 10 ? 0.9 : 1));
    this.actor(n, e.dir, rest ? 'idle' : hitting, col, e.x + (e.dir === 1 ? (e.flip ? -push : push) : 0), foot - up + (e.dir === 0 ? push : e.dir === 2 ? -push : 0), { flip: e.flip, ...(kind === 'wraith' ? { a: 0.82 } : {}), tint: e.frozen > 0 ? 'ice' : e.stun > 0 ? 'shock' : e.flash > 0 ? 'hit' : e.slow > 0.1 ? 'slow' : null });
    if (e.lamp) { const g = this.g, l = img.lantern; g.save(); g.translate(e.x + (e.flip ? 9 : -9), foot - 22); g.rotate(Math.sin(this.t * 5 + w.n) * 0.22); g.drawImage(l, -6, 0, 12, 15); g.restore(); }
    const wide = e.E.boss ? 44 : e.E.r * 1.7, top = foot - up - headOf(n) - 5; if (mark === 'shield' && e.guard < e.shield) this.bar(e.x, top - 4, wide, e.guard / e.shield, '#8fb4e8');
    if (e.hp < e.max) this.bar(e.x, top, wide, e.hp / e.max, '#d8504a');
    if (mark) { const g = this.g, m = markOf(mark); g.imageSmoothingEnabled = false; if (mark === 'crystal') g.globalAlpha = e.took && Object.values(e.took).some(v => v >= e.max * D.TRAITS.crystal.half) ? 0.5 : 1; g.drawImage(m, Math.round(e.x - 7), Math.round(top - (mark === 'shield' && e.guard < e.shield ? 20 : 16)), 14, 14); g.globalAlpha = 1; }
  }
  pose(f) { // [attacking?, frame]
    const n = D.JOBS[f.job].img, cd = D.JOBS[f.job].cd;
    if (f.stoop > 0) return [true, Math.min(8, Math.floor((1 - f.stoop / D.STOOP) * 9))];
    if (f.working) return [true, Math.floor(this.t * 12 + f.n * 3) % 9];
    if (f.moving) return [false, walkCol(n, f.ph)];
    if (cd && f.aim && (n === 'bowman' || !waiting(f.t, f.t - cd + D.FOLLOW))) return [true, swing(f.t, f.t - cd + D.FOLLOW)]; // archers keep the bow up
    return ['idle', idleCol(n, f.dir || 0, this.t + f.n * 0.61)];
  }
  figure(f, x, y, k = 1, col) { // someone standing on or beside a building
    const [act, c] = col === undefined ? this.pose(f) : [true, col]; this.actor(D.JOBS[f.job].img, f.dir || 0, act, c, x, y, { flip: f.flip, k, tint: f.flash > 0 ? 'hit' : null }); this.stripes(f, x, y - headOf(D.JOBS[f.job].img, k) - 4);
  }
  stripes(f, x, y) { const g = this.g, r = D.rankOf(f); for (let i = 0; i < r; i++) { const a = x - r * 2.5 + i * 5; g.fillStyle = '#000'; g.fillRect(a, y - 1, 5, 4); g.fillStyle = r === 3 ? '#ffd36c' : r === 2 ? '#e6ecf5' : '#d99a5b'; g.fillRect(a + 1, y, 3, 2); } } // rank
  person(f) {
    if (f.in) return; const [act, col] = this.pose(f), k = 1 + 0.05 * D.rankOf(f);
    this.shadow(f.x, f.y + 6, 6); this.actor(D.JOBS[f.job].img, f.dir || 0, act, col, f.x, f.y + 7, { flip: f.flip, k, tint: f.flash > 0 ? 'hit' : null });
    if (f.load) { const c = Math.min(3, f.n2); for (let i = 0; i < c; i++) this.g.drawImage(img.supply, f.x - 5, f.y - 27 - i * 6, 10, 10); }
    const top = f.y + 7 - headOf(D.JOBS[f.job].img, k); if (!f.load) this.stripes(f, f.x, top - 7);
    const h = f.hp / this.run.maxOf(f); if (h < 0.99) this.bar(f.x, top - 3, 14, h, h < D.BADLY_HURT ? '#d8504a' : '#74b85a');
  }
  glow(x, y, r, col, a) { // soft light
    const g = this.g, c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, '#fff'); c.addColorStop(0.25, col); c.addColorStop(1, col + '00');
    g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  rays(x, y, r, n, spin, col, a) { const g = this.g; g.globalAlpha = a; g.fillStyle = col; for (let i = 0; i < n; i++) { const b = spin + i * Math.PI * 2 / n, w = i % 2 ? 0.05 : 0.09; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b - w) * r, y + Math.sin(b - w) * r); g.lineTo(x + Math.cos(b + w) * r, y + Math.sin(b + w) * r); g.fill(); } g.globalAlpha = 1; }
  beam(x, y, col, w, a, p = this.tip) { // a wavering line of light, usually from the crystal
    const g = this.g, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1; g.strokeStyle = col; g.lineWidth = w; g.globalAlpha = a; g.beginPath(); g.moveTo(p.x, p.y);
    for (let i = 1; i <= 10; i++) { const u = i / 10, s = Math.sin(u * 9 - this.t * 14) * 4 * Math.sin(u * Math.PI); g.lineTo(p.x + dx * u - dy / d * s, p.y + dy * u + dx / d * s); } g.stroke(); g.globalAlpha = 1;
  }
  rift(v, dt) { // Hungry Rift: the ground torn open, with stone teeth, and everything loose sliding in. The wells' own rifts are smaller
    const g = this.g, R = i => { const n = Math.sin(i * 127.1 + v.x * 1.7 + v.y) * 43758.5; return n - Math.floor(n); }; v.age = (v.age || 0) + dt;
    const open = Math.min(1, v.age * 3.5) * Math.min(1, Math.max(0.05, v.t * 3)), n = 10, half = i => v.r * 0.36 * Math.sin((i + 0.35) / (n + 0.7) * Math.PI) * (0.7 + R(i) * 0.5) * open, X = i => (i / n * 2 - 1) * v.r * 0.95, mid = i => (R(i + 20) - 0.5) * v.r * 0.22;
    const lip = grow => { g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(X(i) * (1 + grow * 0.02), mid(i) - half(i) - grow); for (let i = n; i >= 0; i--) g.lineTo(X(i) * (1 + grow * 0.02), mid(i) + half(i) + grow); g.closePath(); g.fill(); };
    g.save(); g.translate(v.x, v.y); g.scale(1, 0.85); g.rotate(-0.35 + R(50) * 0.7);
    g.strokeStyle = '#1a1024'; g.lineCap = 'round'; for (let i = 1; i < n; i += 2) { const s = i % 4 === 1 ? -1 : 1, y = mid(i) + s * half(i), l = v.r * (0.22 + R(i + 30) * 0.3) * open; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X(i), y); g.lineTo(X(i) + (R(i + 40) - 0.5) * 12, y + s * l * 0.55); g.lineTo(X(i) + (R(i + 45) - 0.5) * 26, y + s * l); g.stroke(); }
    g.fillStyle = '#5b5066'; lip(3.5); g.fillStyle = '#1a1024'; lip(1.4); g.fillStyle = '#6a2fc0'; lip(-v.r * 0.03); g.globalAlpha = 0.75 + 0.25 * Math.sin(this.t * 8); g.fillStyle = '#c58bff'; lip(-v.r * 0.1); g.globalAlpha = 1; g.fillStyle = '#12081c'; lip(-v.r * 0.17);
    g.fillStyle = '#b9aec6'; for (let i = 2; i < n - 1; i++) { const s = i % 2 ? 1 : -1, y = mid(i) + s * half(i), h = half(i) * (0.62 + 0.14 * Math.sin(this.t * 6 + i)); g.beginPath(); g.moveTo(X(i) - 3.2, y); g.lineTo(X(i) + 3.2, y); g.lineTo(X(i), y - s * h); g.fill(); }
    g.restore(); this.glow(v.x, v.y, v.r * 0.7, '#8c4be0', 0.22 * open);
    for (let i = 0, m = v.hold ? 18 : 8; i < m; i++) { const u = (this.t * (0.8 + R(i + 60) * 0.6) + R(i + 70)) % 1, a = R(i + 80) * 6.3, d = v.r * 1.15 * (1 - u * u), s = 1.5 + R(i + 90) * 2.2; g.globalAlpha = Math.min(1, u * 4) * open * 0.9; g.fillStyle = i % 3 ? '#4b4038' : '#c79bff'; g.fillRect(v.x + Math.cos(a) * d, v.y + Math.sin(a) * d * 0.8, s, s); } g.globalAlpha = 1;
  }
  cloud(dt) { // Stormcall: a wisp of storm at the crystal while lightning keeps coming. Small, see-through and behind everyone, so it never hides the battle
    const up = (this.cloudT = Math.max(0, (this.cloudT || 0) - dt)) > 0; this.cloudA = Math.max(0, Math.min(1, (this.cloudA || 0) + (up ? 5 : -1.8) * dt)); const a = this.cloudA; if (!a) return;
    const g = this.g, y = this.tip.y - 17, lit = this.fx.some(f => f.k === 'zap' && f.sky); if (lit) this.glow(0, y + 3, 24, '#7fb0ff', 0.5 * a);
    for (const [dx, w, s] of [[-10, 34, 1.1], [9, 38, 0.7]]) { g.globalAlpha = (lit ? 0.5 : 0.36) * a; g.drawImage(img.cloud, dx * (2 - a) - w / 2 + Math.sin(this.t * s + dx) * 2, y - w / 4, w, w / 2); } g.globalAlpha = 1;
  }
  moon(run, dt) { // Harvest Moon: it climbs up the field and hangs in the corner while the gold rains. Behind everyone, so it never hides the battle
    const up = run.goldenT > 0; if (up && !this.moonA) this.moonT = 0; this.moonA = Math.max(0, Math.min(1, (this.moonA || 0) + (up ? 3 : -1.6) * dt)); const a = this.moonA; if (!a) return;
    this.moonT += dt; const g = this.g, W = this.w / this.s, H = this.h / this.s, L = this.user.x - W / 2, T = this.user.y - 12 - H / 2, m = Math.min(W, H), u = 1 - (1 - Math.min(1, this.moonT / 1.5)) ** 3, z = m * 0.23, x = L + W * (0.35 + 0.5 * u), y = T + H + z * 0.5 - (H + z * 0.5 - z * 0.75) * u + (1 - a) * m * 0.2;
    this.glow(x, y, z * 0.95, '#ffc24a', 0.4 * a); g.globalAlpha = 0.9 * a; g.drawImage(moonArt(), Math.round(x - z / 2), Math.round(y - z / 2), z, z); g.globalAlpha = 1; this.moonAt = { x, y, z, L, T, W, H, u };
  }
  moonlight() { // its golden light over the whole field, and gold drifting up
    const a = this.moonA; if (!a) return; const g = this.g, { x, y, z, L, T, W, H, u } = this.moonAt;
    g.fillStyle = '#e0a02a'; g.globalAlpha = 0.13 * a; g.fillRect(L, T, W, H);
    for (let i = 0; i < 5; i++) { const b = i / 5 - 0.1 + Math.sin(this.t * 0.4 + i) * 0.03, bx = L + W * b; g.globalAlpha = (0.06 + 0.03 * Math.sin(this.t * 1.3 + i * 2)) * a * u; g.fillStyle = '#ffe08a'; g.beginPath(); g.moveTo(x - z * 0.35, y + z * 0.35); g.lineTo(x + z * 0.2, y + z * 0.48); g.lineTo(bx + W * 0.13, T + H); g.lineTo(bx, T + H); g.fill(); }
    for (let i = 0; i < 22; i++) { const q = (this.t * (0.16 + i % 4 * 0.04) + i * 0.618) % 1, mx = L + W * ((i * 0.377) % 1) + Math.sin(this.t + i) * 5; g.globalAlpha = Math.sin(q * Math.PI) * 0.9 * a; g.fillStyle = i % 3 ? '#ffd36c' : '#fff3c4'; const s = 2 + i % 2; g.fillRect(mx, T + H * (1 - q), s, s); } g.globalAlpha = 1;
  }
  crystal(run) { // what the tower's crystal is doing: gathering power for an aimed special, or feeding one that lasts
    const p = this.tip, pulse = Math.sin(this.t * 7);
    if (this.aiming) { const c = GLOW[this.aiming]; this.glow(p.x, p.y, 20 + pulse * 3, c, 0.8); for (let i = 0; i < 6; i++) { const u = (this.t * 1.6 + i / 6) % 1, a = i * 2.4; this.g.fillStyle = c; this.g.fillRect(p.x + Math.cos(a) * 34 * (1 - u), p.y + Math.sin(a) * 34 * (1 - u), 2, 2); } }
    for (const v of run.rifts) { const f = v.from, big = v.hold ? 1 : 0.5; this.glow(f.x, f.y, (17 + pulse * 2) * (big + 1) / 2, GLOW.vortex, 0.8 * big); const link = 1 - (v.age || 0) / 0.7; if (link > 0) { this.beam(v.x, v.y, '#8c4be0', 6 * big, 0.6 * link, f); this.beam(v.x, v.y, '#ecd9ff', 2 * big, link, f); } }
    if (run.rebornT > 0) { // wrapped in flame: nothing can hurt the tower
      const g = this.g, a = Math.min(1, run.rebornT), y = -14; this.glow(0, y, 74 + pulse * 3, '#ff9a2a', 0.4 * a); g.strokeStyle = '#ffd36c'; g.lineWidth = 2; g.globalAlpha = 0.7 * a; g.beginPath(); g.ellipse(0, y, 52 + pulse, 74 + pulse, 0, 0, 7); g.stroke();
      for (let i = 0; i < 30; i++) { const u = (this.t * 0.9 + i * 0.37) % 1, b = i * 2.4 + this.t * 0.8, s = 5 * (1 - u); g.globalAlpha = a * (1 - u); g.fillStyle = i % 2 ? '#ff7a1c' : '#ffc24a'; g.fillRect(Math.cos(b) * 50 - s / 2, y + Math.sin(b) * 70 - u * 22, s, s); } g.globalAlpha = 1;
    }
    else if (run.usedPhoenix) { // its fire stays with the tower for the rest of the siege
      const g = this.g, y = this.keep.circle; this.glow(p.x, p.y, 19 + pulse, '#ff9a2a', 0.45);
      for (let i = 0; i < 16; i++) { const u = (this.t * (0.7 + i % 3 * 0.15) + i * 0.37) % 1, b = i * 0.393, s = 4.5 * (1 - u); g.globalAlpha = 0.9 * (1 - u); g.fillStyle = i % 2 ? '#ff7a1c' : '#ffc24a'; g.fillRect(Math.cos(b) * 27 - s / 2, y + Math.sin(b) * 10 - u * 17, s, s); } g.globalAlpha = 1;
    }
    if (run.wardT > 0) { this.glow(p.x, p.y, 20 + pulse * 2, GLOW.ward, 0.75); }
    if (run.goldenT > 0) { this.glow(p.x, p.y, 24 + pulse * 3, GLOW.golden, 0.9); }
  }
  shot(p) {
    const g = this.g; g.save();
    if (p.k === 'bolt') { g.translate(p.x, p.y); g.rotate(p.a || -1.5); g.fillStyle = p.crit ? critTone() : tone(this.t); g.fillRect(-9, -1.5, 9, 3); g.fillStyle = '#fff'; g.fillRect(-2, -2, 5, 4); }
    else if (p.k === 'bow') { g.translate(p.x, p.y); g.rotate(p.a || 0); if (p.by === 'apprentice') { g.fillStyle = '#b57bff'; g.fillRect(-6, -1, 8, 2); g.fillStyle = '#fff'; g.fillRect(0, -1, 3, 2); } else { g.fillStyle = '#e8dcc0'; g.fillRect(-5, -0.5, 9, 1); } }
    else if (p.k === 'arrow' && (p.flame || p.hex)) { const r = p.flame ? 13 : 7; this.glow(p.x, p.y, r * 1.8, p.flame ? '#ff7a1f' : '#4dff9a', 0.9); this.glow(p.x, p.y, r * 0.7, p.flame ? '#fff0b0' : '#eafff0', 1); if (p.flame && Math.random() < 0.6) this.burst(p.x, p.y, 1, '#ff9a3c'); }
    else if (p.k === 'arrow') { g.translate(p.x, p.y); g.rotate(p.a || 0); g.fillStyle = '#c03a2b'; g.fillRect(-5, -0.5, 9, 1.4); }
    else if ((p.k === 'shell' || p.k === 'meteor') && p.t > 0) { // both leave the crystal, or a tower: a fireball straight at its target, meteors up and over
      const fire = p.k === 'shell', at = u => { const v = 1 - u, cx = p.x + (p.tx - p.x) * 0.45, cy = Math.min(p.y, p.ty) - (p.size < 36 ? 130 : 190); return fire ? [p.x + (p.tx - p.x) * u, p.y + (p.ty - p.y) * u - Math.sin(u * Math.PI) * 14] : [v * v * p.x + 2 * v * u * cx + u * u * p.tx, v * v * p.y + 2 * v * u * cy + u * u * p.ty]; };
      const f = p.t / p.dur, [x, y] = at(f), z = p.size * Math.min(1, 0.45 + f * 1.4);
      if (!fire) { g.fillStyle = '#0005'; g.beginPath(); g.ellipse(p.tx, p.ty, p.r * 0.5 * f, p.r * 0.25 * f, 0, 0, 7); g.fill(); }
      for (let i = 9; i > 0; i--) { const u = f - i * 0.028; if (u < 0) continue; const [a, b] = at(u); g.globalAlpha = 0.75 - i * 0.07; g.fillStyle = i < 3 ? '#fff0a8' : i < 6 ? '#ff9a3c' : '#c8402a'; g.beginPath(); g.arc(a + Math.sin(i * 9 + this.t * 30) * 1.5, b, z * 0.32 * (1 - i / 12), 0, 7); g.fill(); } g.globalAlpha = 1;
      g.drawImage(fire ? img.fireball : img.meteor, x - z / 2, y - z / 2, z, z); }
    else if (p.k === 'dragon') {
      const s = p.flip ? -1 : 1; g.fillStyle = '#0004'; g.beginPath(); g.ellipse(p.x, p.y + 34, 16, 6, 0, 0, 7); g.fill();
      if (p.hot) for (let i = 0; i < 12; i++) { const u = (this.t * 3 + i / 12) % 1; g.globalAlpha = (1 - u) * 0.85; g.fillStyle = u < 0.3 ? '#fff0a8' : u < 0.65 ? '#ff9a3c' : '#c8402a'; g.beginPath(); g.arc(p.x + s * (18 + u * 16) + Math.sin(i * 7) * u * 9, p.y - 4 + u * 26, 2.5 + u * 7, 0, 7); g.fill(); } g.globalAlpha = 1;
      this.dragon(p.x, p.y, 54, p.flip, Math.floor(this.t * 7) % 2);
    }
    g.restore();
  }
  weather(land) { // under everything: lava breathing in the cracks, grass bending in the wind, shadows of clouds
    const g = this.g, t = this.t;
    if (land.lines) { g.strokeStyle = land.glow; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; land.lines.forEach((p, i) => { const a = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.57); g.globalAlpha = 0.05 + a * 0.07; g.lineWidth = 9; g.stroke(p); g.globalAlpha = 0.06 + a * 0.26; g.lineWidth = 2.4; g.stroke(p); }); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    if (land.tier > 3) return;
    const W = this.w / this.s, H = this.h / this.s, x0 = this.user.x - W / 2, y0 = this.user.y - 12 - H / 2;
    for (let i = 0; i < 2; i++) { const u = (t * 0.012 + i * 0.5) % 1, x = x0 - 160 + u * (W + 320), y = y0 + H * (0.25 + i * 0.45); g.globalAlpha = 0.1; g.fillStyle = '#0b1420'; g.beginPath(); g.ellipse(x, y, 120, 46, 0, 0, 7); g.ellipse(x + 62, y + 24, 86, 34, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    for (const c of [0, 1]) { g.fillStyle = land.T.grass[c]; g.beginPath(); for (let i = c; i < 220; i += 2) { const x = ((i * 0.618) % 1 - 0.5) * 760, y = ((i * 0.377) % 1 - 0.5) * 760; if (x < x0 || x > x0 + W || y < y0 || y > y0 + H || x * x + y * y < 3600) continue; const b = wind(t, x) * 2; g.rect(x, y, 1.2, 2); g.rect(x + b * 0.5, y - 2, 1.2, 2); g.rect(x + b, y - 4, 1.2, 2); } g.fill(); }
  }
  stand(o, land) { // trees sway; embers, vents and crystals glow
    const g = this.g, im = img[o.im], hot = o.im === 'vent' || o.im === 'burnt' ? '#ff8a2a' : o.im === 'corrupt' ? '#c45bff' : null; this.shadow(o.x, o.y, 12);
    const k = o.im === 'pine' || o.im === 'deadtree' ? wind(this.t, o.x) * 0.05 : o.im === 'spears' ? wind(this.t, o.x) * 0.02 : 0;
    g.save(); g.translate(o.x, o.y + 3); g.transform(o.flip ? -1 : 1, 0, -k, 1, 0, 0); g.drawImage(im, -im.width / 2, -im.height); g.restore();
    if (hot) this.glow(o.x, o.y - im.height * 0.5, 20, hot, 0.3 * Math.max(0, flicker(this.t, o.x)));
  }
  leaves(land) { // blown across the greener lands
    const g = this.g, W = this.w / this.s, H = this.h / this.s, z = 2.6, c = [['#fff6b8', '#a8c860'], ['#8aa04a', '#b98a3a'], ['#d9a04a', '#a8622a'], ['#b8a48c', '#8a7460']][land.tier - 1];
    for (let i = 0; i < 12; i++) { const v = 0.7 + (i * 0.73) % 1 * 0.6, x = ((i * 0.618 + this.t * 0.05 * v) % 1 - 0.5) * W, y = ((i * 0.377 + this.t * 0.022 * v) % 1 - 0.5) * H + Math.sin(this.t * 1.4 + i * 2) * 9; g.globalAlpha = 0.7; g.fillStyle = c[i % 2]; g.fillRect(this.user.x + x, this.user.y - 12 + y, z, z * (0.4 + 0.6 * Math.abs(Math.sin(this.t * 3 + i)))); } g.globalAlpha = 1;
  }
  embers(land) { // sparks drifting up over the worst of the battlefields
    const g = this.g, W = this.w / this.s, H = this.h / this.s, z = 1.6 / this.s; g.fillStyle = land.glow;
    for (let i = 0; i < land.embers; i++) { const u = (this.t * (0.05 + i % 5 * 0.012) + i * 0.618) % 1, x = ((i * 0.377 % 1) - 0.5) * W + Math.sin(this.t + i) * 8; g.globalAlpha = Math.sin(u * Math.PI) * 0.75; g.fillRect(this.user.x + x, this.user.y - 12 + (0.5 - u) * H, z * (1 + i % 2), z * (1 + i % 2)); } g.globalAlpha = 1;
  }
  // The phoenix: night falls, the tower burns, the great bird climbs out of it and bursts, and a ring of fire sweeps the field.
  // The battle waits (rising) until it bursts, whatever the speed.
  rising() { return this.fx.some(f => f.k === 'phoenix' && f.t < 1.9); }
  rebirth(f) {
    const g = this.g, t = f.t, W = this.w / this.s, H = this.h / this.s, cx = this.user.x, cy = this.user.y - 12, m = Math.min(W, H), c1 = v => Math.max(0, Math.min(1, v));
    g.globalAlpha = 0.72 * c1(t / 0.3) * c1((2.5 - t) / 0.7); g.fillStyle = '#12060a'; g.fillRect(cx - W, cy - H, W * 2, H * 2); g.globalAlpha = 1;
    const q = c1((t - 0.3) / 1.6), rise = 1 - (1 - q) ** 2, out = c1((t - 1.9) / 0.6), px = cx * rise, py = 20 + (cy - m * 0.04 - 20) * rise, z = m * (0.12 + 0.74 * rise) * (1 + out * 0.5);
    if (t > 0.3) this.rays(px, py, m * 0.75, 16, t * 0.7, '#ffb13c', 0.3 * q * (1 - out));
    for (let i = 0; i < 46; i++) { const u = (t * (1 + i % 4 * 0.2) + i * 0.137) % 1, w = 26 + i % 3 * 8, s = 7 * (1 - u) * c1(t / 0.3) * (1 - out); g.globalAlpha = 0.9 * (1 - u); g.fillStyle = ['#ff5a1c', '#ff9a2a', '#ffd36c'][i % 3]; g.fillRect(Math.sin(i * 7.3) * w * (1 - u * 0.6) - s / 2, 42 - u * (90 + i % 5 * 18), s, s); } g.globalAlpha = 1;
    if (t > 0.3) { this.glow(px, py, z * 0.55, '#ff9a2a', 0.55 * (1 - out)); g.globalAlpha = 1 - out; const im = img[Math.floor(t * 5.5) % 2 ? 'rise2' : 'rise']; g.drawImage(im, px - z / 2, py - z / 2, z, z); g.globalAlpha = 1; }
    if (t > 1.9) { const u = c1((t - 1.9) / 0.9), R = m * 0.95 * (1 - (1 - u) ** 2); g.globalAlpha = 0.75 * c1(1 - (t - 1.9) / 0.3); g.fillStyle = '#fff3d0'; g.fillRect(cx - W, cy - H, W * 2, H * 2);
      for (const [w, col] of [[26, '#ff5a1c'], [14, '#ffa62e'], [5, '#fff3c4']]) { g.globalAlpha = (1 - u) * 0.85; g.strokeStyle = col; g.lineWidth = w * (1 - u * 0.5); g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); } g.globalAlpha = 1; }
  }
  // The tower's end: it cracks and shakes, the wizard vanishes in a flash, the crystal bursts, and the stones come down.
  collapse(K, dt) {
    const g = this.g, sound = this.sound, t = this.fallT += dt, was = t - dt, im = img[K.img], pop = K.size, c1 = v => Math.max(0, Math.min(1, v)), past = v => was < v && t >= v, p = K.tip, H = im.height * pop, cut = 42 - H * 0.48;
    const jx = t < 2.2 ? Math.sin(t * 80) * (t < 0.8 ? 1.4 * t : 1) : 0, q = c1((t - 0.8) / 1.15) ** 2, tower = () => { g.save(); g.translate(jx, 42); drawTower(g, im, this.t, pop, D.KEEPS.indexOf(K) > 3); g.restore(); };
    this.shadow(0, 34, 40);
    if (past(0.45)) { this.burst(0, K.mage, 26, '#c79bff'); this.fx.push({ k: 'bloom', x: 0, y: K.mage - 8, t: 0, d: 0.6 }); sound('cast'); }
    if (past(0.8)) { for (const c of ['#e8faff', tone(t), '#fff']) this.burst(p.x, p.y, 18, c); this.fx.push({ k: 'spark', x: p.x, y: p.y, col: tone(t), t: 0, d: 0.8 }); this.shake = 8; sound('zap'); sound('boom'); }
    if (t > 0.8 && t < 2.1) { this.shake = Math.max(this.shake, 4); if (Math.random() < dt * 26) this.burst((Math.random() - 0.5) * 50, 40 - Math.random() * 30 * (1 - q), 5, ['#8d93a6', '#4d566e', '#b9a98a'][Math.floor(Math.random() * 3)]); }
    if (past(1.9)) { this.shake = 9; sound('crumble'); sound('boom'); }
    if (q < 1) {
      g.save(); g.beginPath(); g.rect(-90, cut + H * 0.42 * q, 180, 42 - cut - H * 0.42 * q + 6); g.clip(); g.translate(0, H * 0.5 * q); tower(); g.restore(); // the lower half sinks
      g.save(); g.globalAlpha = 1 - q ** 3; g.beginPath(); g.rect(-160, -400, 320, 446); g.clip(); g.translate(q * 20, cut + q * H * 0.56); g.rotate(q * 0.75); g.translate(0, -cut); g.beginPath(); g.rect(-90, -400, 180, cut + 400); g.clip(); tower(); g.restore(); // the top breaks away
      if (t < 0.8) { const c = gem(K.crystal, this.t); this.glow(0, p.y, 13 + t * 40, tone(this.t), 0.4 + t * 0.6); g.drawImage(c, -c.width * pop / 2 + jx, p.y - c.height * pop / 2, c.width * pop, c.height * pop); }
    }
    const r = c1((t - 1.5) / 0.5); if (r > 0) for (let row = 0; row < 4; row++) for (let i = 0, n = 9 - row * 2; i < n; i++) { // the rubble, heaped highest in the middle
      const h = (i * 5.7 + row * 3.1) % 1, w = 9 + h * 5, x = (i - (n - 1) / 2) * 9.5 + (h - 0.5) * 5, y = 45 - (row * 7.5 + h * 3) * r, tall = (7 + h * 3) * r;
      g.save(); g.translate(x, y); g.rotate((h - 0.5) * 0.7); g.fillStyle = '#0d101b'; g.fillRect(-w / 2 - 1, -tall - 1, w + 2, tall + 2); g.fillStyle = ['#3d4a66', '#2c3750', '#4a5877'][(i + row) % 3]; g.fillRect(-w / 2, -tall, w, tall); g.fillStyle = '#6f80a6'; g.fillRect(-w / 2, -tall, w, 1.5); g.restore(); }
    const dust = c1((t - 1) / 0.5) * c1((3.4 - t) / 1.2); if (dust > 0) for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, d = 18 + 46 * c1((t - 1) / 1.6) + i % 3 * 7; g.globalAlpha = dust * 0.5; g.fillStyle = i % 2 ? '#a99f90' : '#8a8378'; g.beginPath(); g.arc(Math.cos(a) * d, 36 + Math.sin(a) * d * 0.4 - 8 * c1(t - 1), 12 + i % 4 * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
  }
  // A wave beaten: light rolls out from the tower and gold rains down; after a boss there are fireworks too.
  cheer(f, u) {
    const g = this.g, m = Math.min(this.w, this.h) / this.s, p = this.tip, R = m * 0.55 * (1 - (1 - Math.min(1, f.t / 0.9)) ** 2), a = Math.max(0, 1 - f.t / 0.9);
    g.globalAlpha = a * 0.8; g.strokeStyle = '#ffe08a'; g.lineWidth = 5 * a + 1; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.globalAlpha = 1; if (a > 0) this.rays(p.x, p.y, 26 + 60 * (1 - a), 12, f.t, '#ffe9a8', a * 0.5);
    for (let i = 0; i < 22; i++) { const v = (i * 0.618 + f.t * 0.9) % 1, x = ((i * 0.377 % 1) - 0.5) * m * 0.95, s = 1.6 + i % 3 * 0.8; g.globalAlpha = Math.sin(v * Math.PI) * (1 - u); g.fillStyle = i % 3 ? '#ffd36c' : '#fff6d0'; g.fillRect(this.user.x + x + Math.sin(f.t * 5 + i) * 3, this.user.y + (v - 0.55) * m * 0.9, s, s); } g.globalAlpha = 1;
    if (f.big) { const n = Math.floor(f.t / 0.26); if (n !== f.n && n < 7) { f.n = n; const x = this.user.x + ((n * 0.618 % 1) - 0.5) * m * 0.75, y = this.user.y - m * (0.12 + n * 0.37 % 0.25), c = ['#ffd36c', '#c79bff', '#6cc4f5', '#ff8a6a'][n % 4]; this.fx.push({ k: 'spark', x, y, col: c, t: 0, d: 0.9 }); this.sound('boom'); } }
  }
  effects(dt) {
    const g = this.g;
    for (const f of this.fx) {
      f.t += dt; const u = Math.min(1, f.t / f.d);
      if (f.k === 'phoenix') this.rebirth(f);
      else if (f.k === 'num') this.text(f.s, f.x, f.y - u * 14, f.crit ? 12 : 8, f.m < 0.7 ? '#9aa6c4' : f.m > 1.3 ? '#8dffb0' : f.crit ? '#ffd36c' : '#fff', 1 - u * u);
      else if (f.k === 'bit') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 160 * dt; g.fillStyle = f.col; g.globalAlpha = 1 - u; g.fillRect(f.x, f.y, 2, 2); g.globalAlpha = 1; }
      else if (f.k === 'die') { const E = D.ENEMIES[f.type]; this.actor(dress(E.img, this.run.tier), f.dir, true, 7, f.x, f.y + E.r * 0.8, { flip: f.flip, a: 1 - u * u, rot: f.type === 'ram' ? 0 : -Math.min(1, u * 2.5) * 1.45, tint: u < 0.2 ? 'hit' : null }); if (f.gold >= 1) { g.globalAlpha = 1 - u; g.drawImage(img.gold, f.x - 4, f.y - 12 - u * 14, 8, 8); g.globalAlpha = 1; } }
      else if (f.k === 'slain') this.actor(D.JOBS[f.job].img, f.dir || 0, true, 0, f.x, f.y + 7, { flip: f.flip, rot: -Math.min(1, u * 4) * 1.5, a: 1 - u * u });
      else if (f.k === 'plus') { g.globalAlpha = 1 - u; g.fillStyle = '#0b2a12'; g.fillRect(f.x - 4, f.y - u * 10 - 2, 8, 4); g.fillRect(f.x - 2, f.y - u * 10 - 4, 4, 8); g.fillStyle = '#7dea8a'; g.fillRect(f.x - 3, f.y - u * 10 - 1, 6, 2); g.fillRect(f.x - 1, f.y - u * 10 - 3, 2, 6); g.globalAlpha = 1; }
      else if (f.k === 'jab') { const dx = f.to.x - f.x, dy = f.to.y - f.y, d = Math.hypot(dx, dy) || 1, l = Math.min(d, D.JOBS.guard.range + 4), a = 0.35 + u * 0.4; g.globalAlpha = 1 - u * 0.5; g.strokeStyle = '#eef3ff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.x + dx / d * l * a, f.y + dy / d * l * a); g.lineTo(f.x + dx / d * l, f.y + dy / d * l); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'cheer') this.cheer(f, u);
      else if (f.k === 'spark') { const r = 44 * (1 - (1 - u) ** 3); this.glow(f.x, f.y, 14 * (1 - u) + 1, f.col, 1 - u); g.globalAlpha = 1 - u * u; for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, l = r * (i % 2 ? 1 : 0.6); g.fillStyle = i % 3 ? f.col : '#fff'; g.fillRect(f.x + Math.cos(a) * l - 1.2, f.y + Math.sin(a) * l + u * u * 12 - 1.2, 2.4, 2.4); } g.globalAlpha = 1; }
      else if (f.k === 'boom') { g.globalAlpha = (1 - u) * 0.75; g.fillStyle = u < 0.3 ? '#fff3c4' : '#ff8a2b'; g.beginPath(); g.arc(f.x, f.y, f.r * (0.4 + u * 0.6), 0, 7); g.fill(); g.globalAlpha = 1; }
      else if (f.k === 'frost') { g.globalAlpha = (1 - u) * 0.45; g.strokeStyle = '#a8e6ff'; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.r * u, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'freeze') { g.globalAlpha = (1 - u) * 0.4; g.fillStyle = '#c9f1ff'; g.beginPath(); g.arc(f.x, f.y, f.r * Math.sqrt(u), 0, 7); g.fill(); g.globalAlpha = 1 - u; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'slam') { g.globalAlpha = (1 - u) * 0.8; g.strokeStyle = '#b98cff'; g.lineWidth = 5 * (1 - u) + 1; g.beginPath(); g.ellipse(f.x, f.y, f.r * u, f.r * u * 0.8, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'stomp') { for (const [w, c] of [[1, f.hot ? '#ff7a1f' : '#d9c49a'], [0.72, f.hot ? '#ffd36c' : '#8d7a55']]) { g.globalAlpha = (1 - u) * 0.8; g.strokeStyle = c; g.lineWidth = 6 * (1 - u) + 1; g.beginPath(); g.ellipse(f.x, f.y, f.r * w * Math.sqrt(u), f.r * w * 0.75 * Math.sqrt(u), 0, 0, 7); g.stroke(); } g.globalAlpha = 1; }
      else if (f.k === 'hex') { const h = Math.min(1, u * 2); g.globalAlpha = 1 - u; g.strokeStyle = '#6dffa8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.from.x, f.from.y); g.quadraticCurveTo((f.from.x + f.x) / 2, Math.min(f.from.y, f.y) - 14, f.from.x + (f.x - f.from.x) * h, f.from.y + (f.y - f.from.y) * h); g.stroke(); g.globalAlpha = 1; this.glow(f.x, f.y, 12, '#4dff9a', (1 - u) * 0.7); }
      else if (f.k === 'summon') { this.glow(f.x, f.y, 26, f.col, 1 - u); g.globalAlpha = 1 - u; g.strokeStyle = f.col; g.lineWidth = 2; g.beginPath(); g.ellipse(f.x, f.y + 8, 16 * u + 4, 6 * u + 2, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'bloom') { this.glow(f.x, f.y, 20 + 50 * u, '#ffd36c', 1 - u); this.rays(f.x, f.y, 30 + u * 60, 10, u * 2, '#ffe9a8', (1 - u) * 0.6); }
      else if (f.k === 'flare') { const p = this.tip; this.glow(p.x, p.y, 14 + 46 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2), f.col, 1 - u); this.rays(p.x, p.y, 20 + u * 60, 8, 0.4, f.col, (1 - u) * 0.55); }
      else if (f.k === 'nova') { // frost pours down the tower, then sweeps outward as a ring of ice
        const p = this.tip, w = Math.max(0, (u - 0.12) / 0.88), R = f.r * (1 - (1 - w) ** 2); if (u < 0.45) { g.globalAlpha = 1 - u / 0.45; g.fillStyle = '#c9f1ff'; g.beginPath(); g.moveTo(p.x - 3, p.y); g.lineTo(p.x + 3, p.y); g.lineTo(26, 34); g.lineTo(-26, 34); g.fill(); }
        g.globalAlpha = (1 - w) * 0.28; g.fillStyle = '#a8e6ff'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.globalAlpha = (1 - w) * 0.95; g.strokeStyle = '#e8faff'; g.lineWidth = 5 * (1 - w) + 1; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
        for (let i = 0; i < 26; i++) { const a = f.spin + i * Math.PI * 2 / 26, l = 9 + i % 3 * 6; g.fillStyle = i % 2 ? '#8fdcff' : '#fff'; g.beginPath(); g.moveTo(Math.cos(a - 0.035) * R, Math.sin(a - 0.035) * R); g.lineTo(Math.cos(a) * (R + l), Math.sin(a) * (R + l)); g.lineTo(Math.cos(a + 0.035) * R, Math.sin(a + 0.035) * R); g.fill(); } g.globalAlpha = 1; }
      else if (f.k === 'ward') { // light flies from the crystal to everything it shields
        const h = Math.min(1, u * 1.8), p = this.tip; g.globalAlpha = (1 - u) * 0.8; g.strokeStyle = '#ffe08a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 40 + 260 * u, 0, 7); g.stroke();
        for (const q of this.shielded || []) { const x = p.x + (q.x - p.x) * h, y = p.y + (q.y - p.y) * h, h0 = Math.max(0, h - 0.35); g.strokeStyle = '#fff3c4'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x + (q.x - p.x) * h0, p.y + (q.y - p.y) * h0); g.lineTo(x, y); g.stroke(); } g.globalAlpha = 1; }
      else if (f.k === 'join') { // the crystal's light leaps to a tower that joins the spell
        const p = this.tip, c = GLOW[f.id], h = Math.min(1, u * 2.2); g.strokeStyle = c; g.globalAlpha = 1 - u; for (const w of [5, 2]) { g.lineWidth = w * (1 - u) + 0.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + (f.x - p.x) * h, p.y + (f.y - p.y) * h); g.stroke(); g.strokeStyle = '#fff'; } g.globalAlpha = 1;
        if (h === 1) { this.glow(f.x, f.y, 26, c, (1 - u) * 1.4 > 1 ? 1 : (1 - u) * 1.4); this.rays(f.x, f.y, 34, 8, 0.4, c, (1 - u) * 0.6); } }
      else if (f.k === 'implode') { g.globalAlpha = (1 - u) * 0.7; g.fillStyle = u < 0.35 ? '#ecd9ff' : '#8c4be0'; g.beginPath(); g.arc(f.x, f.y, f.r * (u < 0.35 ? 1 - u * 2 : 0.3 + u * 0.7), 0, 7); g.fill(); g.globalAlpha = 1; }
      else if (f.k === 'zap') { for (const [w, c] of [[4, '#4f8dff88'], [1.5, '#eaf6ff']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); f.pts.forEach((p, i) => { if (!i) return g.moveTo(p.x, p.y); const q = f.pts[i - 1]; g.lineTo((p.x + q.x) / 2 + (Math.random() - 0.5) * 12, (p.y + q.y) / 2 + (Math.random() - 0.5) * 12); g.lineTo(p.x, p.y); }); g.stroke(); } }
      else if (f.k === 'loot') { g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; g.drawImage(img[f.img], f.x - 10, f.y - 10 - u * 34, 20, 20); g.globalAlpha = 1; }
    }
    this.fx = this.fx.filter(f => f.t < f.d);
  }
}
