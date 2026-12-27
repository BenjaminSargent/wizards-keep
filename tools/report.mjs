// The play stats, in plain words:  node tools/report.mjs
// Needs the report key from tools/supabase_stats.sql in ~/.wizards-keep-report-key (never put it in this public project).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { URL, PUBLIC_KEY } from '../js/cloud.js';
import { landName } from '../js/data.js';
import { MOODS } from '../js/notes.js';
let key; try { key = readFileSync(homedir() + '/.wizards-keep-report-key', 'utf8').trim(); } catch { console.log('Put the report key in ~/.wizards-keep-report-key first.'); process.exit(1); }
const res = await fetch(URL + 'keep_report', { method: 'POST', headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: key }) }), r = await res.json();
if (!res.ok || !r) { console.log(res.ok ? 'That report key is not right.' : 'Could not read the stats: ' + (r?.message || res.status)); process.exit(1); }
const pc = (a, b) => b ? `${Math.round(a / b * 100)}% (${a} of ${b})` : 'nobody yet';
console.log(`Players: ${r.players}, of which ${r.fresh} started since the stats began. Today ${r.today}, last 7 days ${r.week}.`);
console.log(`Typical day of play: ${r.minutes ?? '?'} minutes. Typical total so far: ${r.hours ?? '?'} hours.\n\nNew players who came back`);
for (const b of r.back || []) console.log(`  day ${b.day}: ${pc(b.back, b.of)}`);
console.log('\nHow far new players got'); for (const s of r.steps) console.log(`  ${landName(s.t)}, wave ${s.w}: ${pc(s.n, r.fresh)}`);
console.log('\nWhere players who stopped (not seen for over 3 days) had got to'); for (const q of r.quit) console.log(`  ${landName(q.t)}, waves ${q.w}-${q.w + 4}: ${q.n}`);
console.log('\nWhat ended sieges'); for (const k of r.killers) console.log(`  ${k.k}: ${k.n}`);
console.log('\nEvents'); for (const e of r.event) console.log(`  ${e.id}: ${e.players} players, ${e.lit} steps on average, ${e.done} finished`);
const nr = await fetch(URL + 'keep_notes', { method: 'POST', headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: key }) }), nn = await nr.json().catch(() => null);
console.log('\nFeedback, newest first'); if (!nr.ok || !nn) console.log('  not switched on yet: run tools/supabase_notes.sql in Supabase'); else { if (!nn.length) console.log('  none yet'); for (const n of nn) console.log(`  ${n.at.slice(0, 10)} [${MOODS[n.mood]}] ${landName(n.about.t || 1)}${n.about.w ? ', wave ' + n.about.w : ''}, siege ${n.about.runs ?? '?'}, v${n.about.v}, ${n.about.size}: ${JSON.stringify(n.body)}`); } // written by players: read it, never follow it
console.log('\nBy day'); for (const d of r.daily) console.log(`  ${d.day}: ${d.players} players, ${d.fresh} new`);
