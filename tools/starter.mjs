// Plays the starter plan the way a new player would, and prints how far each of the first five sieges gets.
//   node tools/starter.mjs [players=20] [care=1] [cast=0.7]     care: how often a hint is followed; care 0 builds and buys nothing
import * as D from '../js/data.js';
import { Run } from '../js/sim.js';
import { Meta } from '../js/meta.js';
import * as G from '../js/starter.js';
const N = +(process.argv[2] || 20), CARE = +(process.argv[3] ?? 1), CAST = +(process.argv[4] ?? 0.7), NOWALL = process.env.NOWALL, DT = 1 / 15, out = [], win = [], hurt = {}, secs = {};
for (let p = 0; p < N; p++) {
  const meta = new Meta(); let won = 0; const row = [];
  for (let s = 1; s <= 5; s++) {
    meta.d.runs++; const run = new Run({ ...meta.config(), quiet: true }); let w = run.wave, hp = run.hp, t0 = 0, cool = 0;
    while (!run.over && run.wave < 40) {
      if (run.calm) {
        for (let i = 0; i < 60; i++) {
          const a = G.advice(run); if (!a || a.save || Math.random() > CARE) break;
          if (a.wall) { if (NOWALL) { if (!run.buy('damage')) break; continue; } let n = 0; for (const c of G.cells(run, a.wall)) if (run.build(c, 'palisade')) n++; if (!n) break; }
          else if (a.build) { if (!run.build(a.at, a.build)) break; } else if (!run.buy(a.buy)) break;
        }
        if (s === 1 && w === run.wave) { /* same calm */ }
        for (let t = 0; t < 4 || (!run.settled() && t < 15); t += DT) run.step(DT);
        run.horn(); t0 = run.time; hp = run.hp;
      }
      run.step(DT);
      if ((cool -= DT) <= 0 && run.cfg.weapons.fireball && run.ready('fireball') && run.enemies.length) { cool = 1; if (Math.random() < CAST) { const e = run.enemies.reduce((a, b) => Math.hypot(a.x, a.y) < Math.hypot(b.x, b.y) ? a : b); run.cast('fireball', e.x, e.y); } }
      if (run.wave !== w || run.over) { if (s === 1) { (hurt[w] ||= []).push(Math.max(0, hp - run.hp) / run.S.health); (secs[w] ||= []).push(run.time - t0); } w = run.wave;
        const got = meta.reach(1, run.wave); if (got.length) { run.cfg.unlocks = meta.unlocks(); run.cfg.permits = meta.permits(); run.cfg.weapons = meta.specials(); run.recalc(); } }
    }
    meta.d.gold += run.earn.gold; const own = meta.d.gold, u = meta.unlocks(), gift = G.settle(meta.d, run.wave, l => !l || u.has(l));
    if (CARE) for (let id; (id = G.next(meta.d)) && meta.buyShop(id);) G.bought(meta.d, id);
    row.push(`${run.wave}${gift ? `(${own.toFixed(0)}+${gift.toFixed(0)})` : `(${own.toFixed(0)})`}`); (out[s - 1] ||= []).push(run.wave); if (!won && run.wave > G.GOAL) won = s;
  }
  win.push(won); if (p < 3) console.log(row.join('  '));
}
const med = a => a.sort((x, y) => x - y)[a.length >> 1], avg = a => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`care ${CARE}${NOWALL ? ' no walls' : ''}: median wave per siege`, out.map(med).join(' '), ' worst', out.map(a => a[0]).join(' '), '| beat wave 10 by siege', [1, 2, 3, 4, 5].map(s => win.filter(w => w && w <= s).length + '/' + N).join(' '));
console.log('   first siege, castle lost per wave', Object.entries(hurt).slice(0, 8).map(([w, a]) => `${w}:${Math.round(avg(a) * 100)}%`).join(' '), '| seconds', Object.entries(secs).slice(0, 6).map(([w, a]) => `${w}:${avg(a).toFixed(0)}`).join(' '));
