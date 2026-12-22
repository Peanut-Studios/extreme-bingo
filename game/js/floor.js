// One floor: a 5x5 bingo card that five people stand on. Pure rules: no page, no clock, no hidden dice.
// Everything that happens inside a turn is decided by what you can see when you move, so `peek` can show it exactly.
import { SIZE, KINDS, PER_COL, RULES } from './data.js';
import { makePlans } from './ai.js';

export const SOLID = 0; export const HOLE = 1; export const PILLAR = 2;
export const CELLS = SIZE * SIZE; export const MID = 12;
export const UP = 0; export const RIGHT = 1; export const DOWN = 2; export const LEFT = 3; export const STAY = -1;
const DR = [-1, 0, 1, 0]; const DC = [0, 1, 0, -1];

export const row = (i) => Math.floor(i / SIZE); export const col = (i) => i % SIZE;
// The cell `n` steps from i in direction d, or -1 outside the walls.
export function to(i, d, n = 1) { const r = row(i) + DR[d] * n; const c = col(i) + DC[d] * n; return r < 0 || c < 0 || r >= SIZE || c >= SIZE ? -1 : r * SIZE + c; }
// The straight direction from a to b, or -1.
export function toward(a, b) { if (a === b) return STAY; if (col(a) === col(b)) return row(b) < row(a) ? UP : DOWN; if (row(a) === row(b)) return col(b) > col(a) ? RIGHT : LEFT; return STAY; }
// The way a blast at `from` throws somebody at `at`: straight away from it, along the longer side.
export function away(from, at) { const r = row(at) - row(from); const c = col(at) - col(from); return Math.abs(r) > Math.abs(c) ? (r < 0 ? UP : DOWN) : (c < 0 ? LEFT : RIGHT); }

export const LINES = [];
for (let k = 0; k < SIZE; k++) { LINES.push([0, 1, 2, 3, 4].map((x) => k * SIZE + x)); LINES.push([0, 1, 2, 3, 4].map((x) => x * SIZE + k)); }
LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);

export class Floor {
  // people: [{ kind, name, look }], seat 0 is you. tools: { id: count }.
  constructor({ level, rng, people, tools = {}, rope = false }) {
    this.level = level; this.rng = rng; this.turn = 1; this.over = ''; this.events = [];
    this.tools = tools; this.spent = {}; this.rope = rope; this.calls = 0;
    this.st = new Array(CELLS).fill(SOLID); this.used = []; // lines that have paid out a bingo
    this.num = new Array(CELLS);
    for (let c = 0; c < SIZE; c++) rng.pickDistinct([...Array(PER_COL).keys()], SIZE).forEach((n, r) => { this.num[r * SIZE + c] = c * PER_COL + n + 1; });
    for (const i of rng.pickDistinct([6, 8, 16, 18], level.pillars)) this.st[i] = PILLAR;
    const spots = [22]; // you start by the door; everybody else keeps a tile of distance
    for (const i of rng.pickDistinct([...Array(CELLS).keys()], CELLS)) if (spots.length < people.length && this.st[i] === SOLID && i !== MID && spots.every((s) => Math.abs(row(s) - row(i)) + Math.abs(col(s) - col(i)) > 1 + (s === 22))) spots.push(i);
    this.people = people.map((p, id) => ({ ...p, id, at: spots[id], alive: true, plan: [], stun: false, by: -1, byTurn: -9, kos: 0, bingos: 0, place: 0 }));
    this.hot = []; this.next = []; this.later = [];
    this.hot = this.call(); this.next = this.call(); this.later = this.call();
    makePlans(this);
  }

  get you() { return this.people[0]; }
  alive() { return this.people.filter((p) => p.alive); }
  who(i) { return this.people.find((p) => p.alive && p.at === i) || null; }
  solids() { let n = 0; for (const s of this.st) if (s === SOLID) n += 1; return n; }
  // Bingo tiles: the last tile left of a line. Whoever steps on one calls BINGO.
  gold() { const out = new Map(); LINES.forEach((l, k) => { if (this.used.includes(k)) return; const left = l.filter((i) => this.st[i] !== HOLE); if (left.length === 1 && this.st[left[0]] === SOLID) out.set(left[0], k); }); return out; }

  // A copy to try things on. It keeps no events and never rolls dice.
  copy() {
    const f = Object.create(Floor.prototype);
    Object.assign(f, this, { st: this.st.slice(), used: this.used.slice(), hot: this.hot.slice(), next: this.next.slice(), later: this.later.slice(), people: this.people.map((p) => ({ ...p })), spent: { ...this.spent }, events: [], rng: null });
    return f;
  }

  // ---------- moving, shoving, falling ----------
  emit(type, data) { this.events.push({ type, ...data }); }

  kill(p, how) {
    p.alive = false; p.place = this.alive().length + 1;
    const by = p.by >= 0 && this.turn - p.byTurn < RULES.koWindow && p.by !== p.id ? p.by : -1;
    this.emit('fall', { id: p.id, at: p.at, how, by });
    if (p.id === 0 && this.rope) {
      const free = [...Array(CELLS).keys()].filter((i) => this.st[i] === SOLID && !this.who(i) && !(how === 'drop' && this.hot.includes(i)));
      if (free.length) {
        const dist = (i) => Math.abs(row(i) - row(p.at)) + Math.abs(col(i) - col(p.at)) + (this.hot.includes(i) ? 3 : 0) + (this.next.includes(i) ? 1.5 : 0);
        p.at = free.sort((a, b) => dist(a) - dist(b) || a - b)[0]; p.alive = true; p.place = 0; this.rope = false; p.by = -1; this.emit('climb', { id: 0, at: p.at }); return;
      }
    }
    if (by >= 0) { this.people[by].kos += 1; if (by === 0 && this.tools.pockets) for (const k of Object.keys(this.spent)) if (this.spent[k]) this.spent[k] -= 1; }
  }

  // Throws p one tile. False when something solid is in the way.
  throwOne(p, d, by) {
    const t = to(p.at, d);
    if (t < 0 || this.st[t] === PILLAR) return false;
    const q = this.who(t);
    if (q && (q === this.people[by] || KINDS[q.kind].heavy || !this.throwOne(q, d, by))) return false;
    const from = p.at; p.at = t; p.by = by; p.byTurn = this.turn;
    this.emit('shoved', { id: p.id, by, from, to: t });
    if (this.st[t] === HOLE) this.kill(p, 'pit');
    return true;
  }
  shove(p, d, force, by) {
    if (p.id === 0 && this.braced) { this.emit('braced', { id: 0, by }); return false; }
    p.by = by; p.byTurn = this.turn;
    if (KINDS[p.kind].heavy) { p.stun = true; this.emit('stun', { id: p.id, by }); return false; }
    let moved = 0; const max = this.level.soap ? SIZE : force;
    while (moved < max && p.alive && this.throwOne(p, d, by)) moved += 1;
    if (!moved) { p.stun = true; this.emit('stun', { id: p.id, by }); }
    return moved > 0;
  }

  force(p) { return Math.max(KINDS[p.kind].force, p.id === 0 && this.tools.crowbar ? 2 : 1); }

  // Moves p: 0-3 is one step, 4-7 is a leap of two tiles (over a hole). If somebody stands there it is a shove,
  // and p takes their place. A plan is carried out blindly, so a step can end in a hole.
  step(p, m) {
    const d = m % 4; const leap = m > 3; const t = to(p.at, d, leap ? 2 : 1);
    if (t < 0 || this.st[t] === PILLAR || (leap && this.st[to(p.at, d)] === PILLAR)) { this.emit('bump', { id: p.id, dir: d }); return; }
    const q = this.who(t);
    if (q) {
      this.emit('shove', { id: p.id, to: q.id, dir: d, leap });
      this.shove(q, d, this.force(p), p.id);
      if (this.who(t)) return; // still there
    }
    const from = p.at; p.at = t; this.emit(leap ? 'leap' : 'step', { id: p.id, from, to: t });
    if (this.st[t] === HOLE) { this.kill(p, 'pit'); return; }
    this.bingo(p);
  }

  bingo(p) {
    const k = this.gold().get(p.at); if (k === undefined) return;
    this.used.push(k); p.bingos += 1; this.emit('bingo', { id: p.id, at: p.at, line: LINES[k] });
    const dist = (q) => Math.abs(row(q.at) - row(p.at)) + Math.abs(col(q.at) - col(p.at));
    const hit = this.alive().filter((q) => q !== p).sort((a, b) => dist(b) - dist(a) || a.id - b.id);
    for (const q of hit) if (q.alive && !(q.id === 0 && this.braced)) { let n = p.id === 0 && this.tools.horn ? 2 : 1; while (n-- && q.alive && this.throwOne(q, away(p.at, q.at), p.id)); }
  }

  // ---------- the turn ----------
  // What pressing a direction means for somebody at `i`: a step onto a tile, a leap over a hole, or null.
  way(i, d) {
    const a = to(i, d); if (a < 0 || this.st[a] === PILLAR) return null;
    if (this.st[a] === SOLID) return d;
    const b = to(i, d, 2); return b >= 0 && this.st[b] === SOLID ? d + 4 : null;
  }
  exits(i) { const out = []; for (let d = 0; d < 4; d++) { const m = this.way(i, d); if (m !== null) out.push(to(i, d, m > 3 ? 2 : 1)); } return out; }
  can(d) { return !this.over && this.you.alive && (d === STAY || this.way(this.you.at, d) !== null); }

  // You move (or stay), the rivals carry out the plans you saw, the hot tiles drop.
  play(d) {
    if (!this.can(d)) return false;
    this.resolve(d); this.close(); return true;
  }
  resolve(d) {
    this.braced = d === STAY && !!this.tools.boots;
    if (d !== STAY) this.step(this.you, this.way(this.you.at, d));
    for (const p of this.people.slice(1)) {
      if (!this.you.alive || !this.rivals()) break;
      for (const s of p.plan) { if (!p.alive || p.stun || this.flash) break; if (s !== STAY) this.step(p, s); }
    }
    if (this.you.alive && this.rivals()) this.collapse();
    this.braced = false;
    if (!this.you.alive) this.over = 'dead'; else if (!this.rivals()) { this.over = 'won'; this.you.place = 1; }
  }
  rivals() { return this.people.some((p) => p.id && p.alive); }

  collapse() {
    const cells = this.hot; if (!cells.length) return;
    this.emit('drop', { cells });
    for (const i of cells) this.st[i] = HOLE;
    // the rope looks for a tile, so everybody falls before anybody climbs
    for (const p of this.alive().filter((q) => q.id).concat(this.you.alive ? [this.you] : [])) if (this.st[p.at] === HOLE) this.kill(p, 'drop');
  }

  // New calls and new plans for the next turn. Only this part uses dice.
  close() {
    for (const p of this.people) { p.stun = false; p.plan = []; }
    this.flash = false;
    if (this.over) return;
    this.turn += 1;
    this.hot = this.next.filter((i) => this.st[i] === SOLID); this.next = this.later.filter((i) => this.st[i] === SOLID);
    this.later = this.call();
    this.emit('turn', { turn: this.turn, hot: this.hot, fresh: this.next });
    makePlans(this);
  }

  // Draws the next numbers. It never calls a set that leaves you with nowhere to go.
  call() {
    const table = this.level.drops; const want = table[Math.min(this.calls, table.length - 1)]; this.calls += 1;
    const taken = new Set([...this.hot, ...this.next]);
    const open = [...Array(CELLS).keys()].filter((i) => this.st[i] === SOLID && !taken.has(i));
    let best = [];
    for (let n = Math.min(want, open.length); n > 0; n--) {
      for (let k = 0; k < 12; k++) { const set = this.rng.pickDistinct(open, n); if (this.wayOut([this.hot, this.next, set])) return set; best = set; }
    }
    return open.length <= 1 ? open : best.slice(0, 1);
  }
  // Can you still stand somewhere after these drops, if nobody touches you?
  wayOut(waves) {
    if (!this.you) return true;
    let at = new Set([this.you.at]); const gone = new Set();
    const near = (i, g) => { const out = []; for (let d = 0; d < 4; d++) { const a = to(i, d); if (a < 0 || this.st[a] === PILLAR) continue; const b = to(i, d, 2); if (this.st[a] === SOLID && !g.has(a)) out.push(a); else if (b >= 0) out.push(b); } return out; };
    for (const w of waves) {
      const n = new Set(); for (const i of at) for (const j of [i, ...near(i, gone)]) if (this.st[j] === SOLID && !gone.has(j) && !w.includes(j)) n.add(j);
      for (const i of w) gone.add(i);
      at = n;
    }
    return at.size > 0;
  }

  // ---------- tools ----------
  left(id) { return (this.tools[id] || 0) - (this.spent[id] || 0); }
  targets(id) {
    const y = this.you; const all = [...Array(CELLS).keys()];
    if (this.over || !this.left(id)) return [];
    switch (id) {
      case 'papers': return all.filter((i) => this.who(i) && this.who(i) !== y);
      case 'ball': return all.filter((i) => this.st[i] === SOLID && !this.hot.includes(i));
      case 'whiteout': return this.hot.slice();
      case 'cement': return all.filter((i) => this.st[i] === HOLE);
      case 'hook': return all.filter((i) => { const q = this.who(i); if (!q || q === y || KINDS[q.kind].heavy) return false; const d = toward(i, y.at); if (d < 0) return false; const t = to(i, d); return this.st[t] !== PILLAR && !this.who(t); });
      case 'springs': return [0, 1, 2, 3].map((d) => to(y.at, d, 2)).filter((i) => i >= 0 && this.st[i] === SOLID && !this.who(i));
      case 'flash': return [y.at];
      default: return [];
    }
  }
  use(id, i) {
    if (!this.targets(id).includes(i)) return false;
    const y = this.you; this.spent[id] = (this.spent[id] || 0) + 1; this.emit('tool', { tool: id, at: i });
    const q = this.who(i);
    if (id === 'papers') { const a = y.at; y.at = q.at; q.at = a; q.by = 0; q.byTurn = this.turn; this.emit('swap', { id: q.id }); this.bingo(y); }
    if (id === 'ball') { this.hot.push(i); this.next = this.next.filter((x) => x !== i); this.later = this.later.filter((x) => x !== i); if (q && q !== y) { q.by = 0; q.byTurn = this.turn; } }
    if (id === 'whiteout') this.hot = this.hot.filter((x) => x !== i);
    if (id === 'cement') { this.st[i] = SOLID; }
    if (id === 'hook') { this.throwOne(q, toward(i, y.at), 0); if (!this.rivals()) { this.over = 'won'; y.place = 1; } }
    if (id === 'springs') { const from = y.at; y.at = i; this.emit('jump', { id: 0, from, to: i }); this.bingo(y); }
    if (id === 'flash') this.flash = true;
    if (!this.rivals()) { this.over = 'won'; y.place = 1; }
    return true;
  }

  // What this move would do: who falls, and where everybody ends up. Exact, because nothing in a turn is random.
  peek(d) { if (!this.can(d)) return null; const f = this.copy(); f.resolve(d); return f; }
}
