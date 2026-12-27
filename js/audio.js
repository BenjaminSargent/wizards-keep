// Small synthesized sound effects. Nothing plays until the first tap (an iPhone rule).
let ctx = null, muted = false; const last = {};
export const setMuted = m => { muted = m; };
export function wake() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx ||= new AC(); if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
function tone(f0, f1, d, type = 'square', v = 0.05, at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d);
}
let buf;
function noise(d, cut, v) {
  if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const b = buf.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.5, d);
}
const FX = {
  shoot: [90, () => tone(900, 380, 0.07, 'triangle', 0.03)], die: [70, () => tone(220, 60, 0.1, 'square', 0.025)],
  boom: [120, () => noise(0.35, 500, 0.22)], crumble: [150, () => noise(0.5, 900, 0.25)], zap: [120, () => tone(1600, 200, 0.12, 'sawtooth', 0.03)],
  hurt: [180, () => { noise(0.15, 300, 0.25); tone(120, 50, 0.15, 'square', 0.05); }], build: [80, () => { noise(0.06, 1800, 0.12); tone(300, 200, 0.05, 'square', 0.03); }],
  buy: [40, () => tone(520, 780, 0.07, 'triangle', 0.06)], loot: [100, () => [660, 880, 1320].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.06, i * 0.07))],
  cast: [200, () => tone(200, 900, 0.3, 'sawtooth', 0.03)], wave: [500, () => { tone(196, 196, 0.35, 'sawtooth', 0.035); tone(147, 147, 0.35, 'sawtooth', 0.03, 0.05); }],
  phoenix: [2000, () => { noise(1.6, 700, 0.2); tone(110, 440, 1.7, 'sawtooth', 0.045); [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.01, 0.5, 'triangle', 0.08, 0.35 + i * 0.22)); tone(1400, 2300, 0.45, 'triangle', 0.05, 1.45); tone(1047, 1047, 1.1, 'triangle', 0.09, 1.9); tone(130, 60, 0.9, 'sawtooth', 0.07, 1.9); }],
  tick: [120, () => tone(740, 520, 0.05, 'triangle', 0.025)], age: [1500, () => { noise(1.4, 600, 0.16); [196, 247, 294, 392, 494].forEach((f, i) => tone(f, f * 1.01, 0.8, 'triangle', 0.06, i * 0.13)); }],
  horn: [500, () => { tone(147, 150, 0.6, 'sawtooth', 0.06); tone(220, 222, 0.9, 'sawtooth', 0.05, 0.5); }], over: [500, () => [330, 262, 220, 165].forEach((f, i) => tone(f, f * 0.97, 0.3, 'triangle', 0.08, i * 0.22))],
  ouch: [150, () => tone(420, 260, 0.08, 'triangle', 0.05)], slain: [200, () => tone(400, 90, 0.5, 'triangle', 0.09)],
  roar: [600, () => { noise(0.7, 420, 0.2); tone(150, 60, 0.7, 'sawtooth', 0.05); }],
  no: [100, () => tone(160, 120, 0.1, 'square', 0.03)],
};
export function sound(k) {
  const f = FX[k]; if (!f || muted || !ctx || ctx.state !== 'running') return;
  const now = performance.now(); if (now - (last[k] || 0) < f[0]) return;
  last[k] = now; f[1]();
}
