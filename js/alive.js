// Brings still pictures to life: finds the glowing pixels in a picture so they can flicker, and the loose pieces so they can float.
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const RUNE = (r, g, b) => b > 190 && g > 170 && r < 130, WINDOW = (r, g, b) => b > 165 && r > 95 && g < 130 && b - g > 70, LAMP = (r, g, b) => r > 215 && g > 120 && b < 130;
export const LAVA_PX = (r, g, b) => r > 185 && r - b > 95 && r - g > 20, VOID_PX = (r, g, b) => b > 165 && r > 85 && b - g > 70;

// Splits a picture's pixels into groups that light up in turn. pick(r, g, b, x, y) gives a group number, or -1 to leave the pixel alone.
function split(im, n, pick) {
  const w = im.width, h = im.height, c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const src = g.getImageData(0, 0, w, h).data, out = Array.from({ length: n }, () => null);
  for (let i = 0, p = 0; p < w * h; p++, i += 4) { if (src[i + 3] < 40) continue; const k = pick(src[i], src[i + 1], src[i + 2], p % w, (p / w) | 0); if (k < 0) continue; const d = out[k] ||= new ImageData(w, h); d.data.set(src.subarray(i, i + 4), i); }
  return out.map(d => { if (!d) return null; const o = canvas(w, h); o.getContext('2d').putImageData(d, 0, 0); const s = canvas(Math.ceil(w / 6), Math.ceil(h / 6)); const q = s.getContext('2d'); q.imageSmoothingEnabled = true; q.drawImage(o, 0, 0, s.width, s.height); return { o, s }; });
}
// Adds the light of one group on top of what is drawn: the pixels themselves, and a soft halo around them.
export function shine(g, L, x, y, w, h, a, halo) {
  if (!L) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(L.o, x, y, w, h); g.imageSmoothingEnabled = true; g.globalAlpha = halo; g.drawImage(L.s, x, y, w, h); g.restore();
}
// A picture whose light travels across it in slow waves, for lava and crystals.
export const WAVES = 6;
export const waves = (im, test) => split(im, WAVES, (r, g, b, x, y) => test(r, g, b) ? Math.floor((x * 0.8 + y + Math.sin(x / 9) * 5) / 9) % WAVES : -1);

const towers = new Map();
function towerArt(im, floats) {
  if (towers.has(im)) return towers.get(im);
  const w = im.width, h = im.height, c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const src = g.getImageData(0, 0, w, h), solid = p => src.data[p * 4 + 3] > 0, part = new Int32Array(w * h), sizes = [0];
  for (let s = 0; s < w * h; s++) if (!part[s] && solid(s)) { // which pixels hang together
    const id = sizes.length, todo = [s]; part[s] = id; let n = 0;
    while (todo.length) { const p = todo.pop(), x = p % w; n++; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const q = p + dy * w + dx; if (x + dx < 0 || x + dx >= w || q < 0 || q >= w * h || part[q] || !solid(q)) continue; part[q] = id; todo.push(q); } }
    sizes.push(n);
  }
  const main = sizes.indexOf(Math.max(...sizes)), loose = (x, y) => floats && part[y * w + x] !== main, id = (x, y) => part[y * w + x];
  const art = { body: split(im, 1, (r, gg, b, x, y) => loose(x, y) ? -1 : 0)[0].o, bits: floats ? split(im, 4, (r, gg, b, x, y) => loose(x, y) ? id(x, y) % 4 : -1).map(L => L?.o) : [],
    // Windows and lamps flicker a floor at a time; the runes breathe slowly.
    runes: split(im, 3, (r, gg, b, x, y) => RUNE(r, gg, b) && !loose(x, y) ? Math.floor(y / 14) % 3 : -1), lights: split(im, 5, (r, gg, b, x, y) => WINDOW(r, gg, b) ? (Math.floor(y / 22) + (x > w / 2 ? 2 : 0)) % 4 : LAMP(r, gg, b) && y > h * 0.8 ? 4 : -1) };
  towers.set(im, art); return art;
}
// Candle light: mostly steady, with small quick dips.
export const flicker = (t, i) => 0.62 + 0.2 * Math.sin(t * 2.1 + i * 2.3) + 0.13 * Math.sin(t * 9.7 + i * 4.1) + 0.1 * Math.sin(t * 17.3 + i);
// Draws a tower with its feet at 0,0.
export function drawTower(g, im, t, size, floats) {
  const A = towerArt(im, floats), w = im.width * size, h = im.height * size, x = -w / 2, y = -h;
  A.bits.forEach((b, i) => b && g.drawImage(b, x + Math.sin(t * 0.5 + i * 2) * 0.8, y + Math.sin(t * 0.9 + i * 1.7) * 2.6, w, h));
  g.drawImage(A.body, x, y, w, h);
  A.runes.forEach((L, i) => { const a = 0.5 + 0.5 * Math.sin(t * 1.3 - i * 1.4); shine(g, L, x, y, w, h, a * 0.35, a * 0.6); });
  A.lights.forEach((L, i) => { const a = Math.max(0, flicker(t, i)); shine(g, L, x, y, w, h, a * 0.45, a * 0.85); });
}
// The power gathered round the wizard: a glow, and sparks that circle him. back: the half behind him.
export function aura(g, col, n, t, x, y, k, back) {
  if (!col) return; const cy = y - 14 * k;
  if (back) { const r = (15 + n * 1.6 + Math.sin(t * 1.6)) * k, c = g.createRadialGradient(x, cy, 0, x, cy, r); c.addColorStop(0, col + 'b0'); c.addColorStop(1, col + '00'); g.globalAlpha = 0.35 + n * 0.07 + Math.sin(t * 1.6) * 0.06; g.fillStyle = c; g.fillRect(x - r, cy - r, r * 2, r * 2); }
  for (let i = 0; i < n; i++) { const a = t * 1.1 + i * 6.283 / n; if (Math.sin(a) < 0 !== back) continue; const z = (i % 2 ? 1.3 : 1.9) * k, px = x + Math.cos(a) * 16 * k, py = cy + 3 * k + Math.sin(a) * 4 * k + Math.sin(t * 2 + i * 2) * 5 * k; g.globalAlpha = 0.9; g.fillStyle = col; g.fillRect(px - z / 2, py - z / 2, z, z); g.fillStyle = '#fff'; g.fillRect(px - z / 4, py - z / 4, z / 2, z / 2); }
  g.globalAlpha = 1;
}
// How far something growing here leans: slow swaying, with gusts that cross from left to right.
export const wind = (t, x) => Math.sin(t * 1.3 - x * 0.02) * 0.5 + Math.sin(t * 2.9 - x * 0.03) * 0.18 + Math.max(0, Math.sin(t * 0.37 - x * 0.006)) ** 6 * 1.1;
