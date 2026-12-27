// The cutscene when a new age begins: the same valley and the same tower, while the years race by.
import * as D from './data.js';
import { ANIMS } from './anims.js';
import { img, sheets, SCALE, FEET, dress } from './render.js';
import { pic, SCENES, Scene, W, H } from './scene.js';
import { waves } from './alive.js';
const OPEN = 3.4, RACE = 5.6, HOST = OPEN + RACE - 0.5, TITLE = OPEN + RACE + 0.5, DAYS = 7, CHANGE = 0.62; // seconds: the old age, the years going by, when the enemy arrives, when the title shows. DAYS stays low enough never to flash more than twice a second
const clamp = v => Math.max(0, Math.min(1, v)), ease = v => v * v * (3 - 2 * v);
// Who marches in with an age: its boss, whoever is new, and some of the old crowd. x and y: where they stop, as parts of the picture.
const SPOTS = [[0.2, 0.5], [0.81, 0.52], [0.09, 0.62], [0.92, 0.66], [0.27, 0.68], [0.74, 0.7]];
const host = t => { const boss = D.ENEMIES[D.bossOf(t)].img, fresh = D.NEWCOMERS.filter(k => D.ENEMIES[k].t <= t).slice(-2).map(k => D.ENEMIES[k].img); return [boss, ...fresh, 'orc', 'goblin', 'gobarcher', 'wolf'].slice(0, t === 1 ? 5 : 6).filter((n, i) => t > 1 || i || n !== boss); };

export class Passage {
  // box: the element it plays in. t: the age that begins. done: called when the player taps on.
  constructor(box, t, { sound, lanterns, verb = 'Tap', done }) {
    this.verb = verb;
    this.t = 0; this.to = t; this.from = Math.max(1, t - 1); this.sound = sound; this.done = done; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.scene = new Scene(); this.scene.lanterns = lanterns; this.host = host(t); this.box = box; this.day = 0; this.lit = {};
    box.innerHTML = `<div class="film"><canvas></canvas><div class="year"></div><div class="age"><small></small><h2>${D.landName(t)}</h2></div></div><div class="tale"><p></p><span></span></div>`; box.hidden = false;
    this.cv = box.querySelector('canvas'); this.year = box.querySelector('.year'); this.title = box.querySelector('.age'); this.tale = box.querySelector('.tale p'); this.hint = box.querySelector('.tale span'); this.title.firstChild.textContent = 'Year ' + D.LANDS[t - 1].year;
    pic(this.from); pic(t);
    this.tap = ev => { if (ev.type === 'keydown') { ev.preventDefault(); if (ev.repeat) return ev.stopImmediatePropagation(); } ev.stopImmediatePropagation(); this.next(); };
    box.addEventListener('click', this.tap); addEventListener('keydown', this.tap, true); sound('wave');
  }
  next() { if (this.t < TITLE) { this.t = TITLE; this.sound('buy'); } else if (this.t > TITLE + 0.5) { this.end(); this.done(); } }
  end() { removeEventListener('keydown', this.tap, true); this.box.removeEventListener('click', this.tap); this.box.hidden = true; this.box.innerHTML = ''; }
  tell(s) { if (this.said === s) return; this.said = s; this.tale.textContent = s; this.tale.classList.remove('in'); void this.tale.offsetWidth; this.tale.classList.add('in'); }
  draw(dt) {
    const A = pic(this.from), B = pic(this.to), was = this.t; if (!(A.ok && B.ok) && (this.wait = (this.wait || 0) + dt) < 6) return; // the pictures may still be on their way
    this.t += dt; const t = this.t, p = clamp((t - OPEN) / RACE), e = ease(p), L = D.LANDS[this.to - 1], cv = this.cv, w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const first = this.to === 1, y0 = first ? 1 : D.LANDS[this.from - 1].year; this.year.textContent = 'Year ' + Math.round(y0 + (L.year - y0) * e); this.year.classList.toggle('off', t >= TITLE || first); this.title.classList.toggle('in', t >= TITLE);
    this.tell(L.tale[t < OPEN ? 0 : t < HOST ? 1 : 2]); this.hint.textContent = this.verb + (t < TITLE ? ' to skip' : ' to go on');
    const cross = at => was < at && t >= at; if (cross(OPEN)) this.sound('cast'); if (cross(OPEN + RACE * CHANGE)) this.sound('age'); if (cross(TITLE)) this.sound(this.to > 1 ? 'roar' : 'horn');
    const g = cv.getContext('2d'), k = Math.max(w / W, h / H), oy = (h - H * k) * 0.78, ox = (w - W * k) / 2, at = () => g.setTransform(k * d, 0, 0, k * d, ox * d, oy * d), clock = 20 + t + (this.calm ? 0 : e * 40), now = e < 0.5 ? this.from : this.to, P = now === this.from ? A : B, T = SCENES[now - 1];
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = false; g.fillStyle = '#0b0a12'; g.fillRect(0, 0, cv.width, cv.height);
    at(); if (A.ok) g.drawImage(A.im, 0, 0); if (B.ok && e > 0) { g.globalAlpha = e; g.drawImage(B.im, 0, 0); g.globalAlpha = 1; }
    const lit = P.ok ? this.lit[now] ||= T.light ? waves(P.im, T.light) : [] : []; this.scene.land(g, { T, lit }, clock, -oy / k, h / k);
    const racing = p > 0 && p < 1 && !this.calm && !first, turn = e * DAYS, sun = turn % 1; // one turn is a day; the shadow of the tower swings round with it
    const foot = h * 0.86, size = 0.56;
    if (racing) { const lean = Math.cos(sun * Math.PI), a = 0.34 * Math.sin(sun * Math.PI); g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = a; g.fillStyle = '#05060d'; g.beginPath(); g.moveTo(w / 2 - h * 0.1, foot - 6); g.lineTo(w / 2 + h * 0.1, foot - 6); g.lineTo(w / 2 + lean * h * 0.5 + h * 0.05, foot - h * 0.42); g.lineTo(w / 2 + lean * h * 0.5 - h * 0.05, foot - h * 0.42); g.fill(); g.globalAlpha = 1; }
    this.march(g, t - HOST, w, h, d, foot);
    const K0 = D.keepFor(this.from), K1 = D.keepFor(this.to), grown = p >= CHANGE, off = Math.abs(p - CHANGE) * RACE; this.scene.tower(g, grown ? this.to : this.from, clock, w, h, d, { size, foot, cast: p > 0 && p < 1 ? 0.5 + (t % 0.8) : 0 });
    if (K0 !== K1 && off < 1.1 && p > 0 && p < 1) { const a = (1 - off / 1.1) ** 1.5, r = h * 0.2, c = g.createLinearGradient(w / 2 - r, 0, w / 2 + r, 0); for (const [s, q] of [[0, '00'], [0.3, '88'], [0.5, 'ff'], [0.7, '88'], [1, '00']]) c.addColorStop(s, '#dff4ff' + q); g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = a; g.fillStyle = c; g.fillRect(w / 2 - r, 0, r * 2, foot); g.globalAlpha = 1; }
    at(); this.scene.air(g, T, clock, -oy / k, h / k, -ox / k, w / k);
    if (racing) { // night falls and lifts, clouds stream over, and the seasons turn while anything still grows
      g.setTransform(d, 0, 0, d, 0, 0); const night = 0.5 - 0.5 * Math.cos(turn * Math.PI * 2); g.globalAlpha = 0.52 * night; g.fillStyle = '#080a26'; g.fillRect(0, 0, w, h);
      if (this.from < 4) { g.globalAlpha = 0.13 * Math.sin(p * Math.PI); g.fillStyle = ['#8fe04a', '#f0a030', '#eef4ff'][Math.floor(turn * 1.5) % 3]; g.fillRect(0, 0, w, h); }
      g.fillStyle = '#dfe6f5'; for (let i = 0; i < 6; i++) { const x = ((i * 0.37 + e * (5 + i % 3)) % 1) * (w + 260) - 130, y = h * (0.05 + i * 0.09); g.globalAlpha = 0.13 * Math.sin(p * Math.PI); g.beginPath(); g.ellipse(x, y, 100, 13, 0, 0, 7); g.ellipse(x + 40, y - 7, 50, 12, 0, 0, 7); g.fill(); }
      g.globalAlpha = 1; if (Math.floor(turn) !== this.day) { this.day = Math.floor(turn); this.sound('tick'); }
    }
    const dim = Math.max(0, 1 - t / 0.9); if (dim) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = dim; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1; }
  }
  march(g, t, w, h, d, foot) { // they come down the valley and stop short of the tower
    if (t <= 0) return; const wide = Math.min(w, h * 0.95);
    this.host.map((n, i) => ({ n, i, y: SPOTS[i][1] })).sort((a, b) => a.y - b.y).forEach(({ n: who, i, y }) => {
      const n = dress(who, this.to), im = sheets[n], A = ANIMS[n], [x] = SPOTS[i]; if (!im?.width) return; const q = this.calm ? 1 : clamp((t - i * 0.16) / 1.9); if (!q) return;
      const k = h * 0.0025 * (SCALE[n] || 1) * (0.72 + 0.28 * q), Y = h * (0.24 + (y - 0.24) * q), X = w / 2 + (x - 0.5) * wide * (0.62 + 0.38 * q);
      g.setTransform(d, 0, 0, d, X * d, Y * d); g.imageSmoothingEnabled = false; g.globalAlpha = Math.min(1, q * 4); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, -1, A.tall * 0.42 * k, A.tall * 0.12 * k, 0, 0, 7); g.fill();
      const rest = q >= 1 && A.idle, col = q < 1 ? Math.floor((t + i) * 9) % 8 : rest ? Math.floor(t * 5 + i * 3) % A.idle[0] : 0; g.drawImage(im, col * A.w, rest ? 6 * A.h : 0, A.w, A.h, -A.w * k / 2, (FEET - A.h) * k, A.w * k, A.h * k); g.globalAlpha = 1;
    });
  }
}
