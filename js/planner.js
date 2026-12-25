// The plan editor: a siege where nothing happens and everything is free, so the map, camera and building rules can be reused.
import * as D from './data.js';
import { Run } from './sim.js';

const wallType = t => t && D.BUILD[t].kind === 'wall';
export class Planner extends Run {
  constructor(cfg, plan) {
    super({ ...cfg, plan: [], snap: null });
    this.planner = true; this.mana = Infinity; this.startLand = this.S.land; this.view = 0;
    this.load(plan); this.setView(Math.max(this.startLand, ...plan.map(p => D.ring(p.c))));
  }
  staff() { this.folk = []; this.grit = this.S.grit; }
  recalc() { super.recalc(); if (this.view) this.S.land = this.view; }
  setView(l) { this.view = Math.max(3, Math.min(D.MAXLAND, l)); this.recalc(); }
  load(plan) {
    this.grid.fill(null); this.plan = plan.map(p => ({ ...p }));
    for (const p of this.plan) this.stand(p);
  }
  stand(p) { const b = this.make(p.c, p.type); b.prog = 1; b.hp = b.max; this.grid[p.c] = b; }
  why(c, type) { // walls swap freely, weaker or stronger
    if (D.ring(c) > this.view && c >= 0) return 'Outside the view. Tap + to plan farther out';
    const cur = this.grid[c]; if (cur && cur.type !== type && wallType(cur.type) && wallType(type)) return this.unlocked(type) ? '' : 'Locked';
    return super.why(c, type);
  }
  build(c, type) {
    if (this.why(c, type)) return false;
    const old = this.plan.find(p => p.c === c), p = old || { c };
    p.type = type; if (!old) this.plan.push(p); // a swapped wall keeps its place in line
    this.stand(p); this.emit({ k: 'build', ...D.cellPos(c) }); return true;
  }
  remove(c) { this.plan = this.plan.filter(p => p.c !== c); this.grid[c] = null; }
}
// Supplies needed to put up a whole plan, each piece bought once.
export function planCost(plan) {
  const n = {}; return plan.reduce((t, { type }) => { const B = D.BUILD[type], k = n[type] = (n[type] || 0) + 1; return t + Math.ceil(B.build * Math.pow(B.grow || 1, k - 1)); }, 0);
}
export const samePlan = (a, b) => a.length === b.length && a.every((p, i) => p.c === b[i].c && p.type === b[i].type);
