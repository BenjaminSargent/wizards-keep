// The battlefield: green at Tier 1, then more ruined and dangerous with every tier. Drawn once per tier.
export const GS = 1240;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// base, two patch colours, two road colours, two grass colours, then how many craters, scorch marks and
// cracks, what the cracks glow with, how much grass is left, embers in the air, and what stands around (parts of a hundred).
const LAVA = '#ff7a2a', VOID = '#c45bff';
const L = (base, patch, road, grass, craters, scorch, cracks, glow, tufts, embers, stands) => ({ base, patch, road, grass, craters, scorch, cracks, glow, tufts, embers, stands });
const LANDS = [
  L('#4b5a38', ['#445333', '#53633e'], ['#64543a', '#58492f'], ['#617349', '#3c492c'], 0, 0, 0, null, 2600, 0, { pine: 80, rock: 20 }),
  L('#535a38', ['#4a5133', '#5d623f'], ['#665439', '#58482f'], ['#6b7448', '#41492c'], 12, 14, 0, null, 2000, 0, { pine: 52, deadtree: 14, spears: 18, rock: 16 }),
  L('#5a5539', ['#504a33', '#645e41'], ['#64513a', '#544430'], ['#747048', '#46432b'], 24, 30, 0, null, 1300, 0, { pine: 22, deadtree: 36, spears: 17, wreck: 11, rock: 14 }),
  L('#574b39', ['#4c4132', '#625541'], ['#5d4c3b', '#4d3f31'], ['#6d6246', '#423829'], 36, 46, 0, null, 700, 0, { deadtree: 42, burnt: 18, spears: 14, wreck: 12, bones: 4, rock: 10 }),
  L('#50463c', ['#463d35', '#5b5046'], ['#564940', '#463b34'], ['#635747', '#3b332b'], 42, 60, 10, LAVA, 350, 14, { deadtree: 22, burnt: 34, spears: 10, wreck: 12, bones: 10, vent: 5, rock: 7 }),
  L('#4a433f', ['#403a37', '#554d48'], ['#4f4540', '#3f3733'], ['#5a504a', '#352f2c'], 46, 74, 18, LAVA, 150, 24, { burnt: 38, deadtree: 8, wreck: 14, bones: 16, vent: 14, rock: 10 }),
  L('#463e3c', ['#3b3433', '#514745'], ['#493e3b', '#393130'], ['#544845', '#302a29'], 46, 80, 28, LAVA, 60, 36, { burnt: 32, wreck: 12, bones: 20, vent: 24, rock: 12 }),
  L('#453a3b', ['#392f31', '#514345'], ['#453738', '#352a2b'], ['#50403f', '#2d2526'], 46, 84, 40, LAVA, 0, 50, { burnt: 24, wreck: 8, bones: 24, vent: 34, rock: 10 }),
  L('#433a49', ['#38303e', '#4f4556'], ['#43384a', '#342b3a'], ['#4d4155', '#2b2431'], 40, 70, 42, VOID, 0, 50, { burnt: 18, bones: 24, vent: 12, corrupt: 38, rock: 8 }),
  L('#3d3348', ['#31293b', '#4a3e57'], ['#3d3148', '#2e2538'], ['#483a55', '#261f2e'], 40, 70, 60, VOID, 0, 70, { burnt: 10, bones: 26, vent: 8, corrupt: 52, rock: 4 }),
];
const landOf = tier => LANDS[Math.max(1, Math.min(LANDS.length, tier)) - 1];

function ground(T) {
  const c = document.createElement('canvas'); c.width = c.height = GS; const g = c.getContext('2d'), R = rng(77), h = GS / 2;
  g.fillStyle = T.base; g.fillRect(0, 0, GS, GS);
  const lines = T.cracks ? [0, 1, 2, 3].map(() => new Path2D()) : null;
  const blot = (x, y, r, col) => { g.fillStyle = col; for (let i = 0; i < 7; i++) { const w = r * (0.5 + R()), a = R() * 6.3; g.fillRect((x + Math.cos(a) * r * 0.6 - w / 2) & ~1, (y + Math.sin(a) * r * 0.5 - w / 4) & ~1, w & ~1, (w / 2) & ~1); } };
  for (let i = 0; i < 420; i++) blot(R() * GS, R() * GS, 14 + R() * 26, T.patch[R() < 0.5 ? 0 : 1]);
  for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) for (let d = 20; d < h; d += 7) { const l = Math.sin(d / 40) * 5; blot(h + dx * d + dy * l, h + dy * d + dx * l, 17 + R() * 7, T.road[R() < 0.6 ? 0 : 1]); }
  // Marks of war are drawn after the roads and thickest near the tower, where the fighting was.
  const spot = min => { const a = R() * 6.3, d = min + (R() ** 1.4) * (h - min); return [h + Math.cos(a) * d, h + Math.sin(a) * d]; };
  g.globalAlpha = 0.35; for (let i = 0; i < T.scorch; i++) blot(...spot(50), 12 + R() * 20, '#15110f'); g.globalAlpha = 1;
  const oval = (x, y, r, col) => { g.fillStyle = col; for (let q = -r; q <= r; q += 2) { const w = Math.sqrt(r * r - q * q); g.fillRect((x - w) & ~1, (y + q * 0.55) & ~1, (w * 2) & ~1, 2); } };
  for (let i = 0; i < T.craters; i++) { const [x, y] = spot(70), r = 7 + R() * 13; g.globalAlpha = 0.75; oval(x, y, r + 3, T.patch[1]); oval(x, y + 1, r, T.patch[0]); g.globalAlpha = 0.45; oval(x, y - 1, r * 0.78, '#100c0b'); g.globalAlpha = 1; }
  for (let i = 0; i < T.cracks; i++) { // jagged cracks, dark at the edges and glowing inside
    let [x, y] = spot(80), a = R() * 6.3; const pts = []; for (let n = 14 + R() * 26; n > 0; n--) { a += (R() - 0.5) * 1.1; for (let s = 0; s < 3; s++) { x += Math.cos(a) * 2; y += Math.sin(a) * 1.4; pts.push([x & ~1, y & ~1]); } }
    const line = lines[i % 4]; pts.forEach(([px, py], n) => n ? line.lineTo(px + 1 - h, py + 1 - h) : line.moveTo(px + 1 - h, py + 1 - h));
    const band = (o, size, col, a) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); for (const [px, py] of pts) g.rect(px - o, py - o, size, size); g.fill(); g.globalAlpha = 1; }; // one shape, so overlaps don't add up
    band(4, 10, T.glow, 0.09); band(2, 6, '#17100f', 0.8); band(0, 2, T.glow, 0.7);
  }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.3; blot(h + Math.cos(a) * 34, h + 10 + Math.sin(a) * 28, 18, R() < 0.5 ? '#6d6455' : '#60584b'); }
  for (let i = 0; i < T.tufts; i++) { const x = R() * GS & ~1, y = R() * GS & ~1; g.fillStyle = T.grass[R() < 0.6 ? 0 : 1]; g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2); }
  return { ground: c, lines };
}
function stands(T) {
  const R = rng(4242), out = [], all = Object.entries(T.stands), pick = () => { let r = R() * all.reduce((a, [, n]) => a + n, 0); return (all.find(([, n]) => (r -= n) < 0) || all[0])[0]; };
  for (let i = 0; i < 900 && out.length < 150; i++) {
    const x = (R() - 0.5) * GS * 0.96, y = (R() - 0.5) * GS * 0.96, road = Math.min(Math.abs(x), Math.abs(y));
    if (road < 74 || out.some(o => Math.hypot(o.x - x, o.y - y) < 30)) continue;
    out.push({ x, y, im: pick(), flip: R() < 0.5 });
  }
  return out;
}
let made = null; // one at a time: each picture takes a few megabytes
export function landFor(tier) { const T = landOf(tier); return made?.T === T ? made : (made = { T, tier: LANDS.indexOf(T) + 1, ...ground(T), stands: stands(T), embers: T.embers, glow: T.glow, dark: T.patch[0] }); }
