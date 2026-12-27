// Cloud saves, shared between devices by a private code. The device's own save always comes first; this keeps a copy online. No DOM here.
import { RELEASE } from './data.js';

export const URL = 'https://orrrlulfgqysrwxqpzzp.supabase.co/rest/v1/rpc/', PUBLIC_KEY = 'sb_publishable_eeDfG0UzMEv-tHUZzTtBgA_mPHfySTB'; // made to be public: it can only call what tools/supabase_*.sql allow
const KEY = 'wizards-keep-cloud', LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', LEN = 12;

export const tidy = s => s.toUpperCase().replace(/[^0-9A-Z]/g, '');
export const pretty = c => c.match(/.{1,4}/g).join('-');
const newCode = () => { let s = ''; while (s.length < LEN) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && s.length < LEN) s += LETTERS[b % 31]; return s; };
export function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

// What counts as progress: just opening the game on another day does not, so it never makes two devices disagree.
const mark = text => { const d = JSON.parse(text); if (d.gifts) for (const k of ['days', 'week', 'month', 'owed']) delete d.gifts[k]; return hash(JSON.stringify(d)); };

async function rpc(name, body, keepalive) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch(URL + name, { method: 'POST', keepalive, signal: stop.signal, headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 404) throw new Error('setup');
    if (!r.ok) throw new Error('server');
    return await r.json();
  } finally { clearTimeout(t); }
}

// link: { code, rev: last revision seen, synced: fingerprint of the save at that revision, tries: [id, fingerprint] of recent uploads, in case an answer never came }
export class Cloud {
  constructor(text, live = true) { this.text = text; this.link = null; this.error = ''; this.line = Promise.resolve(); if (live) try { this.link = JSON.parse(localStorage.getItem(KEY)); } catch { /* not linked */ } } // the second game never uses the cloud
  get on() { return !!this.link; }
  keep() { this.link ? localStorage.setItem(KEY, JSON.stringify(this.link)) : localStorage.removeItem(KEY); }
  dirty() { return this.on && mark(this.text()) !== this.link.synced; }
  tidied(raw) { if (this.on && raw && mark(raw) === this.link.synced) { this.link.synced = mark(this.text()); this.keep(); } } // an update may add fields to a save; that is not progress
  one(f) { const p = this.line.then(f); this.line = p.catch(() => {}); return p; } // one request at a time
  async guard(f) { try { const r = await f(); this.error = ''; return r; } catch (e) { this.error = e.message === 'setup' ? 'setup' : 'offline'; return { state: 'error' }; } }
  settle(r) { // the server is ahead: is that our own upload, a newer save, or two different ones?
    const L = this.link;
    const own = (L.tries || []).find(t => t[0] === r.data.sync);
    if (own) { Object.assign(L, { rev: r.rev, at: r.at, synced: own[1] }); this.keep(); return { state: 'same' }; }
    return { state: r.data.ver > RELEASE ? 'update' : this.dirty() ? 'conflict' : 'newer', remote: r };
  }
  check() {
    return this.one(() => this.guard(async () => {
      if (!this.on) return { state: 'off' };
      const L = this.link, r = await rpc('keep_load', { p_code: L.code, p_known: L.rev }); if (this.link !== L) return { state: 'off' };
      if (!r) { L.rev = 0; L.synced = ''; return { state: 'same' }; } // gone from the server: the next upload puts it back
      return r.rev === L.rev ? { state: 'same' } : this.settle(r);
    }));
  }
  push(keepalive = false) {
    const send = async again => {
      if (!this.dirty()) return { state: 'same' };
      const L = this.link, text = this.text(), sync = newCode(), sum = mark(text); L.tries = [...(L.tries || []), [sync, sum]].slice(-12); this.keep();
      const r = await rpc('keep_save', { p_code: L.code, p_base: L.rev, p_data: { sync, ver: RELEASE, save: JSON.parse(text) } }, keepalive && text.length < 55000); if (this.link !== L) return { state: 'off' };
      if (!r.ok) { const a = this.settle(r); return a.state === 'same' && again ? send(false) : a; } // it was our own earlier upload: now send what came after
      Object.assign(L, { rev: r.rev, at: r.at, synced: sum, tries: [] }); this.keep(); return { state: 'same' };
    };
    return this.one(() => this.guard(() => send(true)));
  }
  async create() {
    this.link = { code: newCode(), rev: 0, synced: '' }; const r = await this.push();
    if (r.state !== 'same') { this.link = null; this.keep(); return false; } return true;
  }
  find(code) { return this.one(() => this.guard(async () => { const r = code.length === LEN && await rpc('keep_load', { p_code: code, p_known: 0 }); return r ? { state: r.data.ver > RELEASE ? 'update' : 'found', remote: r } : { state: 'none' }; })); }
  use(code, r, theirs) { this.link = { code, rev: r.rev, at: r.at, synced: theirs ? mark(JSON.stringify(r.data.save)) : '' }; this.keep(); } // theirs: this device takes the cloud's save
  off() { this.link = null; this.keep(); }
}
