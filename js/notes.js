// Notes from players, sent from inside the game. They wait on the device until they get through. No DOM here.
import { URL, PUBLIC_KEY } from './cloud.js';
const KEY = 'wizards-keep-notes', here = typeof location !== 'undefined' ? location : { hostname: '' };
const real = here.hostname === 'benjaminsargent.github.io' && !navigator.webdriver; // never from a test
export const MOODS = ['Love it', "It's okay", 'Not for me'], NOTE_MAX = 1000, A_DAY = 10;

export class Notes {
  constructor(live = real) { this.live = live; this.busy = false; try { this.d = JSON.parse(localStorage.getItem(KEY)); } catch { /* start afresh */ } this.d ||= { q: [], day: '', n: 0 }; }
  keep() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* it is still sent now if it can be */ } }
  // 'sent', 'waiting' (no connection, or the server is not ready) or 'enough' for one day
  async add(mood, text, at, day) {
    if (this.d.day !== day) { this.d.day = day; this.d.n = 0; } if (this.d.n >= A_DAY) return 'enough';
    this.d.n++; this.d.q.push({ id: crypto.randomUUID(), mood, text: text.trim().slice(0, NOTE_MAX), at }); this.keep(); await this.send(); return this.d.q.length ? 'waiting' : 'sent';
  }
  async send() {
    if (this.busy || !this.live) return; this.busy = true;
    try {
      while (this.d.q.length) {
        const n = this.d.q[0], r = await fetch(URL + 'keep_note', { method: 'POST', signal: AbortSignal.timeout?.(8000), headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: n.id, p_mood: n.mood, p_text: n.text, p_at: n.at }) });
        if (!r.ok && r.status !== 400) break; if (r.ok && await r.json() === false) break; // full for now: try again later
        this.d.q.shift(); this.keep();
      }
    } catch { /* offline: they wait */ } finally { this.busy = false; }
  }
}
