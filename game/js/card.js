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

export const NEAR = Array.from({ length: 25 }, (_, i) => {
  const r = Math.floor(i / 5); const c = i % 5; const out = [];
  if (r > 0) out.push(i - 5); if (r < 4) out.push(i + 5); if (c > 0) out.push(i - 1); if (c < 4) out.push(i + 1);
  return out;
});

export class Card {
  constructor(rng) {
    this.rng = rng;
    this.st = new Array(25).fill(OPEN);
    this.num = new Array(25).fill(0);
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
  }

  find(n) { return this.num.indexOf(n); }
  hot(i) { return this.st[i] === MARK || this.st[i] === FREE; }
  complete() { return this.lines.filter((l) => l.every((i) => this.hot(i))); }
  alive() { return this.lines.reduce((s, l) => s + (l.some((i) => this.st[i] === SLAB) ? 0 : 1), 0); }
  slabs() { return this.st.reduce((s, v) => s + (v === SLAB ? 1 : 0), 0); }
  cellsOf(state) { const out = []; for (let i = 0; i < 25; i++) if (this.st[i] === state) out.push(i); return out; }

  // Cells one mark away from finishing a line.
  oneAway() {
    const out = new Set();
    for (const l of this.lines) {
      const miss = l.filter((i) => !this.hot(i));
      if (miss.length === 1 && this.st[miss[0]] === OPEN) out.add(miss[0]);
    }
    return out;
  }

  // Lines a slab on this cell would block.
  harm(i) { return this.lines.reduce((s, l) => s + (l.includes(i) && !l.some((k) => this.st[k] === SLAB) ? 1 : 0), 0); }

  pour(n) {
    const pool = []; for (let i = 0; i < 25; i++) if (this.st[i] === OPEN || this.st[i] === MARK) pool.push(i);
    const hit = [];
    // Two cells are drawn per slab and the one that blocks fewer lines takes it, so a card dies
    // over several loads instead of one unlucky one.
    for (let k = 0; k < n && pool.length; k++) {
      const [a, b] = [this.rng.int(0, pool.length - 1), this.rng.int(0, pool.length - 1)];
      const at = this.harm(pool[a]) <= this.harm(pool[b]) ? a : b;
      const i = pool.splice(at, 1)[0];
      this.st[i] = SLAB;
      hit.push(i);
    }
    return hit;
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
