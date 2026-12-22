// One bingo card: 25 cells, its lines, and what can be done to it. Pure logic.
import { PER_COL, CENTER } from './data.js';

export const OPEN = 0, MARK = 1, SLAB = 2, FREE = 3;

export const BASE_LINES = (() => {
  const out = [];
  for (let r = 0; r < 5; r++) out.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) out.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  out.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return out;
})();
export const CORNER_LINE = [0, 4, 20, 24];
export const STAMP_LINES = [[0, 1, 5, 6], [3, 4, 8, 9], [15, 16, 20, 21], [18, 19, 23, 24]];

const around = (i, corners) => {
  const r = Math.floor(i / 5); const c = i % 5; const out = [];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    if ((!x && !y) || (!corners && x && y)) continue;
    if (r + y >= 0 && r + y < 5 && c + x >= 0 && c + x < 5) out.push((r + y) * 5 + c + x);
  }
  return out;
};
export const NEAR = Array.from({ length: 25 }, (_, i) => around(i, false)); // the 4 neighbours
export const BLAST = Array.from({ length: 25 }, (_, i) => [i, ...around(i, true)]); // 3x3

export class Card {
  constructor(rng) {
    this.rng = rng;
    this.st = new Array(25).fill(OPEN);
    this.num = new Array(25).fill(0);
    this.hard = new Array(25).fill(false); // marked dead on: worth a slab, and shrugs off one hit
    this.lines = BASE_LINES.slice();
    this.st[CENTER] = FREE;
    for (let i = 0; i < 25; i++) if (i !== CENTER) this.deal(i);
  }

  // Puts a new number on a cell: any number of its column that is not on the card.
  deal(i) {
    const c = i % 5;
    const old = this.num[i];
    const pool = [];
    for (let k = 1; k <= PER_COL; k++) {
      const n = c * PER_COL + k;
      if (n === old) continue;
      let used = false;
      for (let r = 0; r < 5; r++) if (this.num[r * 5 + c] === n) used = true;
      if (!used) pool.push(n);
    }
    this.num[i] = this.rng.pick(pool);
    this.st[i] = OPEN;
    this.hard[i] = false;
  }

  copyState() { return { st: this.st.slice(), num: this.num.slice(), hard: this.hard.slice() }; }
  setState(s) { this.st = s.st.slice(); this.num = s.num.slice(); this.hard = s.hard.slice(); }

  hot(i) { return this.st[i] === MARK || this.st[i] === FREE; }
  complete() { return this.lines.filter((l) => l.every((i) => this.hot(i))); }
  slabs() { return this.st.reduce((s, v) => s + (v === SLAB ? 1 : 0), 0); }
  cellsOf(state) { const out = []; for (let i = 0; i < 25; i++) if (this.st[i] === state) out.push(i); return out; }

  // Lines that can still be won. falling = cells where a slab is about to land.
  alive(falling = []) {
    const block = (i) => this.st[i] === SLAB || (falling.includes(i) && !this.hard[i] && this.st[i] !== FREE);
    return this.lines.reduce((s, l) => s + (l.some(block) ? 0 : 1), 0);
  }

  // Cells one mark away from finishing a line.
  oneAway() {
    const out = new Set();
    for (const l of this.lines) {
      const miss = l.filter((i) => !this.hot(i));
      if (miss.length === 1 && this.st[miss[0]] === OPEN) out.add(miss[0]);
    }
    return out;
  }

  // Lines a slab on this cell would block, on top of the cells already falling.
  harm(i, falling = []) { return this.lines.reduce((s, l) => s + (l.includes(i) && !l.some((k) => this.st[k] === SLAB || falling.includes(k)) ? 1 : 0), 0); }

  // Where n slabs will land. Two cells are drawn per slab and the one that blocks fewer lines takes it,
  // so a card dies over several hits instead of one unlucky one.
  aimSlabs(n, falling = []) {
    const pool = []; for (let i = 0; i < 25; i++) if ((this.st[i] === OPEN || this.st[i] === MARK) && !falling.includes(i)) pool.push(i);
    const all = falling.slice(); const out = [];
    for (let k = 0; k < n && pool.length; k++) {
      const a = this.rng.int(0, pool.length - 1); const b = this.rng.int(0, pool.length - 1);
      const i = pool.splice(this.harm(pool[a], all) <= this.harm(pool[b], all) ? a : b, 1)[0];
      all.push(i); out.push(i);
    }
    return out;
  }

  // Slabs land. Returns {hit: cells now blocked, held: cells where a dead-on mark broke the slab}.
  drop(cells) {
    const hit = []; const held = [];
    for (const i of cells) {
      if (this.st[i] === FREE || this.st[i] === SLAB) continue;
      if (this.st[i] === MARK && this.hard[i]) { this.hard[i] = false; held.push(i); continue; }
      this.st[i] = SLAB; this.hard[i] = false; hit.push(i);
    }
    return { hit, held };
  }

  smash(cells) {
    const hit = cells.filter((i) => this.st[i] === SLAB);
    for (const i of hit) this.deal(i);
    return hit;
  }
  smashAny(n) { return this.smash(this.rng.pickDistinct(this.cellsOf(SLAB), n)); }

  // Cashes every finished line. keep = how many cashed cells stay marked.
  cash(keep = 0) {
    const lines = this.complete();
    const cells = [...new Set(lines.flat())];
    const kept = this.rng.pickDistinct(cells.filter((i) => this.st[i] === MARK), keep);
    const near = new Set(cells.flatMap((i) => NEAR[i]));
    for (const i of cells) if (this.st[i] === MARK && !kept.includes(i)) this.deal(i);
    const smashed = this.smash([...near]);
    return { lines, cells, kept, smashed };
  }
}
