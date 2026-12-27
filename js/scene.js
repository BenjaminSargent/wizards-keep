// The living picture at the top of the Siege page: the chosen tier's land, with its tower, wind, weather and lights.
import * as D from './data.js';
import { ANIMS } from './anims.js';
import { img, sheets, SCALE, FEET, lanternAt, dress } from './render.js';
import { aura, drawTower, waves, shine, wind, WAVES, LAVA_PX, VOID_PX } from './alive.js';
// air: what drifts through it. grass: colours of the swaying blades. clouds: shadows passing over. light: which pixels glow. edge: what grows in front, swaying.
export const SCENES = [
  { air: 'pollen', grass: ['#8fc04a', '#5f9438'], clouds: 0.16, edge: 'pine' },
  { air: 'leaves', grass: ['#73864f', '#4a5f38'], clouds: 0.2, edge: 'pine' },
  { air: 'dry', grass: ['#c9a75a', '#8a6a34'], clouds: 0.18, edge: 'deadtree' },
  { air: 'smoke', light: LAVA_PX, clouds: 0.2, edge: 'deadtree' },
  { air: 'ash', light: LAVA_PX, edge: 'deadtree' }, { air: 'ember', light: LAVA_PX, edge: 'burnt' }, { air: 'ember', light: LAVA_PX, edge: 'burnt' }, { air: 'fire', light: LAVA_PX, edge: 'burnt' },
  { air: 'motes', light: VOID_PX, edge: 'corrupt' }, { air: 'motes', light: VOID_PX, edge: 'corrupt' },
];
// n, colours, size, sideways drift, rise (minus falls), flutter
const AIR = {
  pollen: [16, ['#fff6b8', '#ffffff'], 1.4, 7, 2, 6], leaves: [12, ['#8aa04a', '#b98a3a', '#6d8a3c'], 2.6, 20, -13, 9], dry: [18, ['#c98a34', '#a8622a', '#d9b46a'], 2.6, 30, -11, 9], smoke: [16, ['#ffb35a', '#d8c4ae', '#a89484'], 1.6, 13, 14, 6],
  ash: [30, ['#c9c0b8', '#8f8680', '#ff9a4a'], 1.7, 9, -12, 6], ember: [30, ['#ff8a2a', '#ffc45a', '#a89a92'], 1.8, 7, 20, 7], fire: [46, ['#ff6a1c', '#ffc24a', '#ff3a1c'], 2, 8, 32, 8], motes: [34, ['#d58aff', '#ff9af0', '#8a5cff'], 1.9, 4, 13, 9],
};
export const W = 320, H = 416;
const frac = v => v - Math.floor(v), pics = {};
export const pic = t => pics[t] ||= (() => { const p = { im: new Image(), ok: false }; p.im.onload = () => { p.ok = true; }; p.im.onerror = () => { delete pics[t]; }; p.im.src = `assets/scene${t}.png`; return p; })();
// Who waits below the tower: just passing the time until the siege. x: across the picture. tall: share of its height.
// breath: seconds for one slow breath. at: where in it they start, so they never move together. habit: the one small thing they do, once in a long while.
const FOES = [{ n: 'troll', x: 0.215, tall: 0.23, breath: 5.6, at: 0, foot: 0.8, habit: 4 }, { n: 'orc', x: 0.075, tall: 0.165, breath: 4.4, at: 1.7, foot: 0.835 }, { n: 'wolf', x: 0.78, tall: 0.14, breath: 3.8, at: 2.9, foot: 0.8, flip: true, habit: 5 }, { n: 'goblin', x: 0.925, tall: 0.13, breath: 3.6, at: 0.8, foot: 0.835, flip: true }];
const HABIT_EVERY = 38, CAST_EVERY = 45; // seconds between habits (one character at a time), and between the wizard's idle spells
// A resting breath: mostly still, then in and out over the first three drawings.
const breathe = (t, len) => { const u = (t % len) / len; return u < 0.46 ? 0 : u < 0.58 ? 1 : u < 0.8 ? 2 : u < 0.92 ? 1 : 0; };
const still = matchMedia('(prefers-reduced-motion: reduce)');

export class Scene {
  constructor() { this.t = 0; this.shown = null; this.fade = 1; }
  draw(cv, tier, top, dt) {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    this.t += still.matches ? 0 : dt; const t = this.t + 20, g = cv.getContext('2d'), p = pic(tier);
    for (const n of [tier - 1, tier + 1]) if (p.ok && n >= 1 && n <= top) pic(n); // have the neighbours ready for the arrows
    if (p.ok && this.shown?.p !== p) { this.last = this.shown; this.shown = { p, tier, T: SCENES[tier - 1], lit: SCENES[tier - 1].light ? waves(p.im, SCENES[tier - 1].light) : [] }; this.fade = 0; }
    this.fade = Math.min(1, this.fade + dt * 3.5);
    const k = Math.max(w / W, h / H), y0 = (h - H * k) * 0.78, x0 = (w - W * k) / 2, at = () => g.setTransform(k * d, 0, 0, k * d, x0 * d, y0 * d);
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.fillStyle = '#14121c'; g.fillRect(0, 0, cv.width, cv.height);
    if (this.fade < 1 && this.last) { at(); g.drawImage(this.last.p.im, 0, 0); }
    if (this.shown) { at(); g.globalAlpha = this.fade; g.drawImage(this.shown.p.im, 0, 0); g.globalAlpha = 1; if (this.shown.p === p) this.land(g, this.shown, t, -y0 / k, h / k); }
    this.tower(g, tier, t, w, h, d); this.foes(g, tier, t, w, h, d);
    if (this.shown?.p === p) { at(); this.air(g, this.shown.T, t, -y0 / k, h / k, -x0 / k, w / k); }
  }
  land(g, s, t, top, tall) {
    const T = s.T;
    if (T.clouds) for (let i = 0; i < 3; i++) { const x = frac(t * 0.018 + i * 0.37) * 560 - 120, y = top + tall * (0.3 + i * 0.22); g.globalAlpha = T.clouds; g.fillStyle = '#0b1420'; g.beginPath(); g.ellipse(x, y, 74, 17, 0, 0, 7); g.ellipse(x + 38, y + 9, 52, 14, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    s.lit.forEach((L, i) => { const a = 0.5 + 0.5 * Math.sin(t * 1.8 - i / WAVES * 6.283); shine(g, L, 0, 0, W, H, a * 0.4, 0.12 + a * 0.4); });
    if (T.grass) for (let i = 0; i < 130; i++) { const x = 42 + frac(i * 0.618) * 236, y = 88 + frac(i * 0.377 + 0.1) * 242, b = wind(t, x) * 2.2; g.fillStyle = T.grass[i % 2]; g.fillRect(x, y, 1, 2); g.fillRect(x + b * 0.5, y - 2, 1, 2); g.fillRect(x + b, y - 4, 1, 2); }
    const im = img[T.edge]; if (im?.width) for (const [x, y, z] of [[36, 0.66, 1], [284, 0.7, 1.1], [12, 0.82, 1.25], [310, 0.86, 1.2]]) { const Y = top + tall * y, sway = /pine|tree/.test(T.edge) ? wind(t, x) * 0.05 : 0; g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x, Y, 15 * z, 5 * z, 0, 0, 7); g.fill(); g.save(); g.translate(x, Y + 2); g.transform(x > W / 2 ? -z : z, 0, -sway, z, 0, 0); g.drawImage(im, -im.width / 2, -im.height); g.restore(); }
  }
  air(g, T, t, top, tall, left, wide) {
    const [n, cols, size, drift, rise, sway] = AIR[T.air];
    for (let i = 0; i < n; i++) {
      const v = 0.7 + frac(i * 0.73) * 0.6, x = left + frac(i * 0.618 + t * drift * v / wide) * wide + Math.sin(t * 1.4 + i * 2) * sway, u = frac(i * 0.377 - t * rise * v / tall), y = top + u * tall, z = size * v;
      g.globalAlpha = 0.85 * Math.sin(u * Math.PI) * (0.65 + 0.35 * Math.sin(t * 3 + i)); g.fillStyle = cols[i % cols.length]; g.fillRect(x, y, z, T.air === 'leaves' || T.air === 'dry' ? z * (0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i))) : z);
    } g.globalAlpha = 1;
  }
  foes(g, tier, t, w, h, d) {
    g.imageSmoothingEnabled = false;
    for (const f of FOES) {
      const n = dress(f.n + '_m', tier), im = sheets[n], A = ANIMS[n]; if (!im?.width) continue;
      const turn = Math.floor(t / HABIT_EVERY), q = (t % HABIT_EVERY) * (f.habit || 0), busy = f.habit && im.height > A.h && turn > 0 && FOES.filter(o => o.habit)[turn % 2] === f && q < 13, col = busy ? Math.floor(q) : breathe(t + f.at, f.breath), k = h * f.tall / A.tall;
      g.setTransform(d, 0, 0, d, w * f.x * d, h * f.foot * d); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, -1, A.tall * 0.42 * k, A.tall * 0.11 * k, 0, 0, 7); g.fill(); if (f.flip) g.scale(-1, 1);
      g.drawImage(im, col * A.w, busy ? A.h : 0, A.w, A.h, -A.w * k / 2, (FEET - A.h) * k, A.w * k, A.h * k);
    }
  }
  // o: for the cutscenes. size and foot: how tall and where. cast: seconds into a spell, or 0 to rest.
  tower(g, tier, t, w, h, d, o = {}) {
    const K = D.keepFor(tier), im = img[K.img], gem = img[K.crystal], m = sheets[K.who], A = ANIMS[K.who], pow = D.KEEPS.indexOf(K); if (!im?.width || !gem?.width || !m?.width) return;
    const z = h * (o.size || 0.74) / (im.height + 6); g.setTransform(z * d, 0, 0, z * d, w / 2 * d, (o.foot || h - 8) * d); g.imageSmoothingEnabled = false;
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, -5, im.width * 0.44, 9, 0, 0, 7); g.fill();
    const hang = back => { if (this.lanterns && img.lantern?.width) for (let i = 0; i < 4; i++) { const p = lanternAt(i, t); if (p.back !== back) continue; const x = p.x * 1.15, y = p.y * 1.15 - 62, c = g.createRadialGradient(x, y, 0, x, y, 20); c.addColorStop(0, '#ffc04a'); c.addColorStop(1, '#ffc04a00'); g.globalAlpha = 0.45 + p.f; g.fillStyle = c; g.fillRect(x - 20, y - 20, 40, 40); g.globalAlpha = 1; g.drawImage(img.lantern, x - 8, y - 10, 16, 20); } };
    hang(true); drawTower(g, im, t, 1, D.KEEPS.indexOf(K) > 3);
    const cy = K.gem - im.height + Math.sin(t * 1.7) * 1.6, r = 24 + Math.sin(t * 1.7) * 3, c = g.createRadialGradient(0, cy, 0, 0, cy, r); c.addColorStop(0, '#dff4ff'); c.addColorStop(0.3, '#6cc4f5'); c.addColorStop(1, '#6cc4f500'); g.globalAlpha = 0.42; g.fillStyle = c; g.fillRect(-r, cy - r, r * 2, r * 2); g.globalAlpha = 1;
    g.drawImage(gem, -gem.width / 2, cy - gem.height / 2);
    // He stands and breathes, and once in a while raises his staff to the crystal.
    const rest = CAST_EVERY - 1.8, q = t % CAST_EVERY, u = o.cast ?? q - rest, cast = u > 0, col = !cast ? breathe(t, 4.8) : u < 0.3 ? 1 : u < 1.4 ? 2 + Math.floor(t * 8) % 2 : u < 1.65 ? 5 : 8, k = SCALE[K.who] / K.size, y = K.floor - im.height + 3 + 3 / K.size;
    aura(g, K.aura, pow, t, 0, y, k / 0.8, true);
    if (cast) { const a = Math.sin(u / 1.8 * Math.PI), sx = -7 / K.size, sy = y - 20 / K.size; g.strokeStyle = '#8fdcff'; g.lineCap = 'round'; for (const [lw, b] of [[3.5, 0.45], [1.2, 1]]) { g.lineWidth = lw; g.globalAlpha = a * b; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx - 5 + Math.sin(t * 20) * 2, (sy + cy) / 2, 0, cy); g.stroke(); } g.globalAlpha = 1; }
    g.drawImage(m, col * A.w, (cast ? 3 : 6) * A.h, A.w, A.h, -A.w * k / 2, y + (FEET - A.h) * k, A.w * k, A.h * k); aura(g, K.aura, pow, t, 0, y, k / 0.8, false); hang(false);
  }
}
