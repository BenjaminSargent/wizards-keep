// Looks bought with gems (D.WARDROBE): the crystal's colour, the wizard's robe, what drifts around the tower and what fills the air.
// They change pictures only, never the battle. `setLook` says what is worn now; the battle, the menus and the cutscenes all read it here.
import * as D from './data.js';
import { ANIMS } from './anims.js';
import { img, sheets, redye, copyScale } from './render.js';

export const look = { crystal: null, robe: null, round: null, sky: null };
export const setLook = o => Object.assign(look, { crystal: null, robe: null, round: null, sky: null }, o);

const hex = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
const STONES = { ruby: ['#ff5a6a', 352], jade: ['#5fe08a', 140], amethyst: ['#c07bff', 275], sunstone: ['#ffc53d', 42] }, STEPS = 24;
const hueAt = t => (t * 0.07 % 1) * 360;
// The crystal's light, and the colour of a bolt that overcharges: always told apart from a plain one.
export const tone = t => look.crystal === 'prism' ? hex(hueAt(t), 1, 0.7) : STONES[look.crystal]?.[0] || '#6cc4f5';
export const critTone = () => look.crystal === 'sunstone' ? '#ff6a4a' : '#ffd36c';

function recolor(im, rules) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = im.width; c.height = im.height; g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height), d = px.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const v = redye(d[i], d[i + 1], d[i + 2], rules); d[i] = v >> 16; d[i + 1] = v >> 8 & 255; d[i + 2] = v & 255; }
  g.putImageData(px, 0, 0); return c;
}
const stones = {};
export function gem(name, t = 0) { // the crystal in its colour
  const im = img[name]; if (!look.crystal || !im?.width) return im; const step = Math.floor(hueAt(t) / 360 * STEPS), key = name + look.crystal + (look.crystal === 'prism' ? step : '');
  return stones[key] ||= recolor(im, [[150, 300, 0.12, 1, look.crystal === 'prism' ? step * 360 / STEPS : STONES[look.crystal][1], 1.1, 1, 0.3]]);
}
// Which pixels of each wizard are cloth: from hue, to hue, least and most colour, and how much to brighten. His beard, skin, staff and gold trim stay.
const CLOTH = { mage: [[240, 305, 0.12, 1, 1]], mage2: [[240, 305, 0.12, 1, 1]], mage3: [[200, 245, 0.2, 0.85, 1.05]], mage4: [[332, 360, 0.35, 1, 1], [0, 9, 0.5, 1, 1]], mage5: [[240, 320, 0, 1, 1.15]], mage6: [[205, 250, 0.1, 1, 0.62], [140, 165, 0.1, 0.5, 0.74]] };
const DYES = { forest: [138, 0.8, 0.95, 0.4], ember: [14, 1.1, 1.05, 0.62], ocean: [196, 1, 1.1, 0.55], rose: [332, 1, 1.2, 0.55], sun: [44, 1.1, 1.45, 0.7] };
export function robed(who) { // the name of the wizard's sheet in his robe
  const dye = DYES[look.robe], im = sheets[who]; if (!dye || !CLOTH[who] || !im?.width) return who; const key = who + '#' + look.robe; if (sheets[key]) return key;
  sheets[key] = recolor(im, CLOTH[who].map(([a, z, s0, s1, l]) => [a, z, s0, s1, dye[0], dye[1], dye[2] * l, dye[3]])); copyScale(who, key); return key;
}

function halo(g, x, y, r, col, a) { const c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, '#fff'); c.addColorStop(0.25, col); c.addColorStop(1, col + '00'); g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; }
const RAVEN = [['......ww.........', '.....wbw.........', '....wbbw....www..', '....wbbbw..wbbbw.', '.www.wbbbwwbbebyy', 'wbbbwbbbbbbbbbw..', '.wbbbbbbbbbbbw...', '..wwbbbbbbwww....', '....wwwwww.......'],
  ['.................', '.................', '............www..', '...........wbbbw.', '.www..wwwwwbbebyy', 'wbbbwwbbbbbbbbw..', '.wbbbbbbbbbbbw...', '..wwbbdddbwww....', '....wbdddw.......', '.....wbddw.......', '......wbw........', '.......w.........']]; // wings up, wings down
const INK = { b: '#23263b', w: '#8c97c4', d: '#383d5e', e: '#ffd36c', y: '#e0a035' }, birds = {};
export function raven(g, x, y, k, flap, flip) {
  const n = Math.sin(flap) > 0 ? 0 : 1, im = birds[n] ||= (() => { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = 17; c.height = 12; RAVEN[n].forEach((r, j) => [...r].forEach((p, i) => { if (INK[p]) { q.fillStyle = INK[p]; q.fillRect(i, j, 1, 1); } })); return c; })();
  g.save(); g.translate(x, y); g.scale(flip ? -k : k, k); g.drawImage(im, -8.5, -6); g.restore();
}
// What drifts around the tower, in the same coordinates as the battle's tower. Drawn twice: first what is behind it, then what is in front.
export function orbit(g, t, back) {
  const kind = look.round; if (!kind) return; const ring = (n, speed, rx, ry, y, draw) => { for (let i = 0; i < n; i++) { const a = t * speed + i * Math.PI * 2 / n; if (Math.sin(a) < 0 === back) draw(Math.cos(a) * rx, y + Math.sin(a) * ry, i, a); } };
  if (kind === 'lanterns' && img.lantern?.width) ring(4, 0.16, 52, 15, -6, (x, y0, i) => { const y = y0 - (i % 2) * 24 + Math.sin(t * 1.3 + i * 2) * 3; halo(g, x, y, 15, '#ffc04a', 0.4 + 0.08 * Math.sin(t * 7 + i * 3)); g.drawImage(img.lantern, x - 7, y - 9, 14, 17.5); });
  if (kind === 'fireflies') ring(11, 0.11, 44, 16, -12, (x, y, i) => { const a = Math.max(0, Math.sin(t * 1.7 + i * 2.4)), X = x + Math.sin(t * 0.9 + i * 3) * 13, Y = y + Math.sin(t * 1.2 + i * 1.7) * 9 - (i % 4) * 15; halo(g, X, Y, 6, '#d8ff6a', 0.15 + a * 0.75); });
  if (kind === 'runes' && img.rune?.width) ring(5, 0.3, 50, 15, -16, (x, y0, i) => { const y = y0 + Math.sin(t * 1.5 + i * 1.3) * 5; halo(g, x, y, 12, '#b57bff', 0.32); g.drawImage(img.rune, x - 6.5, y - 6.5, 13, 13); });
  if (kind === 'ravens') ring(3, 0.55, 58, 18, -34, (x, y, i, a) => raven(g, x, y - i * 13 + Math.sin(t * 1.1 + i) * 4, 1, t * 9 + i * 2, Math.sin(a) > 0));
  if (kind === 'hatchling' && img.dragon?.width) ring(1, 0.6, 56, 18, -30, (x, y, i, a) => { const im = img[Math.floor(t * 5) % 2 ? 'dragon2' : 'dragon']; g.save(); g.translate(x, y + Math.sin(t * 2) * 5); if (Math.sin(a) > 0) g.scale(-1, 1); g.drawImage(im, -15, -15, 30, 30 * im.height / im.width); g.restore(); });
  if (kind === 'firebird' && img.rise?.width) ring(1, 0.5, 54, 17, -30, (x, y0, i, a) => {
    const y = y0 + Math.sin(t * 1.8) * 5, im = img[Math.floor(t * 4) % 2 ? 'rise2' : 'rise']; halo(g, x, y, 20, '#ff9a2a', 0.4);
    for (let k = 1; k < 9; k++) { const b = a - k * 0.11; g.globalAlpha = 0.8 - k * 0.085; g.fillStyle = k % 2 ? '#ffc24a' : '#ff7a1c'; g.fillRect(Math.cos(b) * 54 - 1.5, -30 + Math.sin(b) * 17 + Math.sin(k * 4 + t * 6) * 3, 3 - k * 0.2, 3 - k * 0.2); } g.globalAlpha = 1; g.drawImage(im, x - 16, y - 17, 32, 32); });
}
const frac = v => v - Math.floor(v);
// What fills the air, over a w by h area from x0, y0. z: the size of one speck there. Kept thin and pale, so enemies always show.
export function sky(g, t, x0, y0, w, h, z) {
  const kind = look.sky; if (!kind) return;
  if (kind === 'petals') for (let i = 0; i < 20; i++) { const v = 0.7 + frac(i * 0.73) * 0.6, x = x0 + frac(i * 0.618 + t * 0.045 * v) * w, y = y0 + frac(i * 0.377 + t * 0.05 * v) * h + Math.sin(t * 1.3 + i) * z * 4; g.globalAlpha = 0.8; g.fillStyle = i % 3 ? '#ffb7d0' : '#ffe1ea'; g.fillRect(x, y, z * 1.7, z * (0.5 + 1.1 * Math.abs(Math.sin(t * 2.6 + i)))); }
  if (kind === 'snow') for (let i = 0; i < 46; i++) { const v = 0.6 + frac(i * 0.73) * 0.8, s = z * (0.7 + frac(i * 0.29)); g.globalAlpha = 0.45 + 0.35 * frac(i * 0.51); g.fillStyle = '#fff'; g.fillRect(x0 + frac(i * 0.618 + t * 0.012 * v) * w + Math.sin(t * 0.8 + i) * z * 4, y0 + frac(i * 0.377 + t * 0.075 * v) * h, s, s); }
  if (kind === 'stars') for (let i = 0; i < 3; i++) { const T = t / 5.2 + i / 3, n = Math.floor(T) + i * 17, u = (T % 1) * 5.2; if (u > 0.9) continue; const X = x0 + w * (0.25 + 0.75 * frac(n * 0.618)), Y = y0 + h * 0.4 * frac(n * 0.377), d = w * 0.5 * u, L = w * 0.17; for (let k = 0; k < 9; k++) { g.globalAlpha = Math.sin(u / 0.9 * Math.PI) * (1 - k / 9); g.fillStyle = k < 2 ? '#fff' : '#a9d8ff'; const s = z * (1.8 - k * 0.14); g.fillRect(X - d + k / 9 * L, Y + (d - k / 9 * L) * 0.55, s, s); } }
  if (kind === 'aurora') for (let b = 0; b < 3; b++) { const n = 26, col = ['#5affb0', '#6ab8ff', '#c07bff'][b], H = h * (0.2 + b * 0.03); for (let i = 0; i < n; i++) { const u = i / n, wave = Math.sin(u * 5 + t * 0.4 + b * 2) * 0.5 + Math.sin(u * 11 - t * 0.6 + b) * 0.25, y = y0 + h * (0.015 + b * 0.035) + wave * h * 0.03, c = g.createLinearGradient(0, y, 0, y + H); c.addColorStop(0, col + '00'); c.addColorStop(0.3, col); c.addColorStop(1, col + '00'); g.globalAlpha = 0.1 + 0.09 * Math.sin(u * 9 + t * 0.9 + b * 2); g.fillStyle = c; g.fillRect(x0 + u * w, y, w / n + z * 0.05, H); } }
  g.globalAlpha = 1;
}
// A small picture of one look, for the shop.
const tiles = {};
export function tile(kind, id, who) {
  const key = kind + id + who; if (tiles[key]) return tiles[key]; const was = { ...look }, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 88; g.imageSmoothingEnabled = false; look[kind] = id;
  try {
    if (!id && (kind === 'round' || kind === 'sky')) { g.strokeStyle = '#6a6190'; g.lineWidth = 6; g.beginPath(); g.arc(44, 44, 26, 0, 7); g.moveTo(26, 62); g.lineTo(62, 26); g.stroke(); }
    else if (kind === 'crystal') { const im = gem('crystal2', 9), k = 76 / im.height; halo(g, 44, 44, 42, tone(9), 0.5); g.drawImage(im, 44 - im.width * k / 2, 6, im.width * k, 76); }
    else if (kind === 'robe') { const n = robed(who), A = ANIMS[n]; g.drawImage(sheets[n], 0, 6 * A.h, A.w, A.h, 44 - A.w * 1.2, 92 - A.h * 2.4, A.w * 2.4, A.h * 2.4); }
    else if (kind === 'round') { if (id === 'ravens') raven(g, 44, 50, 4.6, 1.3); else if (id === 'fireflies') for (const [x, y, r] of [[26, 30, 17], [62, 42, 22], [36, 66, 14]]) halo(g, x, y, r, '#d8ff6a', 0.9); else if (id) { const im = img[{ lanterns: 'lantern', runes: 'rune', hatchling: 'dragon', firebird: 'rise' }[id]], k = Math.min(78 / im.width, 78 / im.height); g.drawImage(im, 44 - im.width * k / 2, 44 - im.height * k / 2, im.width * k, im.height * k); } }
    else if (id) { g.fillStyle = '#1a2340'; g.fillRect(4, 4, 80, 80); g.beginPath(); g.rect(4, 4, 80, 80); g.clip(); for (const t of id === 'stars' ? [5.6, 7.3, 9.1] : [5]) sky(g, t, 4, id === 'aurora' ? 14 : 4, 80, id === 'aurora' ? 190 : 80, id === 'snow' ? 2.6 : 3); }
  } finally { Object.assign(look, was); }
  return tiles[key] = c.toDataURL();
}
