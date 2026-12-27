// Anonymous play stats: a random number per device and what happened in the game, so we can see where players stop. No names, no save codes. No DOM here.
import * as D from './data.js';
import { URL, PUBLIC_KEY } from './cloud.js';

const KEY = 'wizards-keep-stats', here = typeof location !== 'undefined' ? location : { hostname: '' };
const real = here.hostname === 'benjaminsargent.github.io' && !navigator.webdriver; // never from a test
const id = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => (b % 36).toString(36)).join('');

export class Stats {
  constructor(meta, live = real) { // the second game passes false, so it is not counted as a new player
    this.meta = meta; this.live = live; this.from = 0; this.quiet = false; this.busy = null;
    try { this.d = JSON.parse(localStorage.getItem(KEY)); } catch { /* start afresh */ }
    this.d ||= { who: id(), n: 0, q: [], off: !!navigator.globalPrivacyControl }; // a browser that asks not to be followed starts with this off
  }
  get on() { return !this.d.off; }
  keep() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* nothing lost but a number */ } }
  far() { const t = this.meta.maxTier(); return { t, w: this.meta.d.best[t] || 0 }; }
  add(k, d = {}) { if (!this.on || !this.live) return; this.d.q.push({ n: ++this.d.n, day: D.today(), k, d: { v: D.VERSION, ...d } }); this.d.q = this.d.q.slice(-200); this.keep(); }
  open(fresh, app) { this.from = Date.now(); this.add('open', { new: fresh, app }); return this.send(); }
  back() { if (!this.from) this.from = Date.now(); if (this.d.q.at(-1)?.k !== 'open' && this.last !== D.today()) { this.last = D.today(); this.add('open', { new: false }); } }
  leave() { if (!this.from) return; const s = Math.round((Date.now() - this.from) / 1000); this.from = 0; this.last = D.today(); if (s > 2) this.add('leave', { s, ...this.far() }); this.send(true); }
  async send(leaving) {
    if (!this.on || !this.live || this.quiet || this.busy || !this.d.q.length) return;
    const part = this.d.q.slice(0, 50), top = part.at(-1).n; this.busy = true;
    try {
      const r = await fetch(URL + 'keep_track', { method: 'POST', keepalive: !!leaving, headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_who: this.d.who, p_events: part }) });
      if (r.ok || r.status === 400) { this.d.q = this.d.q.filter(e => e.n > top); this.keep(); } else this.quiet = true; // not set up, or in trouble: try again next time the game opens
    } catch { /* offline: they wait */ } finally { this.busy = false; }
  }
  toggle() { // turning it off also deletes what this device sent
    const d = this.d; d.off = !d.off; d.q = [];
    if (d.off) { if (this.live) fetch(URL + 'keep_forget', { method: 'POST', headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_who: d.who }) }).catch(() => {}); d.who = id(); d.n = 0; }
    else this.from = Date.now(); this.keep();
  }
}
