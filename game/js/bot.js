// The playtest bot: plays seat 0. think = looks at what each move does and where it leaves you (a careful person);
// greedy = only takes a move that survives this turn; random = any legal move.
import { STAY, SOLID, row, col, MID } from './floor.js';
import { TOOLS } from './data.js';
import { makeRng } from './rng.js';

const MOVES = [STAY, 0, 1, 2, 3];
export class Bot {
  constructor({ seed = 1, kind = 'think', tools = true } = {}) { this.rng = makeRng(seed); this.kind = kind; this.tools = tools; }

  score(g, f) {
    const y = g.you; if (!y.alive) return -1000;
    if (g.over === 'won') return 500;
    const late = new Set(g.next); const open = (i) => g.st[i] === SOLID;
    const exits = g.exits(y.at).filter((i) => !late.has(i)).length;
    let v = (f.alive().length - g.alive().length) * 14 + (y.kos - f.you.kos) * 4;
    if (late.has(y.at)) v -= exits ? 4 : 60;
    // room to move two turns from now
    let reach = new Set([y.at]); for (let k = 0; k < 2; k++) { const n = new Set(); for (const i of reach) for (const j of [i, ...g.exits(i)]) if (!late.has(j)) n.add(j); reach = n; }
    v += Math.min(8, reach.size) * 1.2 - (Math.abs(row(y.at) - 2) + Math.abs(col(y.at) - 2)) * 0.4 + (y.at === MID ? 2 : 0);
    for (const q of g.people) if (q.id && q.alive && late.has(q.at)) v += 1;
    // somebody next to you with a hole behind you can finish you
    for (const q of g.people) if (q.id && q.alive) { const dr = row(y.at) - row(q.at); const dc = col(y.at) - col(q.at); if (Math.abs(dr) + Math.abs(dc) === 1) { const r = row(y.at) + dr; const c = col(y.at) + dc; if (r >= 0 && c >= 0 && r < 5 && c < 5 && !open(r * 5 + c)) v -= 5; } }
    return v;
  }

  // Returns { move } or { tool, at }.
  decide(run) {
    const f = run.floor; const legal = MOVES.filter((d) => f.can(d));
    if (this.kind === 'random') return { move: this.rng.pick(legal) };
    if (this.kind === 'camper') { const ok = legal.filter((d) => f.peek(d).you.alive); return { move: f.you.at === MID && ok.includes(STAY) ? STAY : (ok.length ? ok : legal).sort((a, b) => dist(f, a) - dist(f, b))[0] }; }
    if (this.kind === 'greedy') { const ok = legal.filter((d) => f.peek(d).you.alive); return { move: this.rng.pick(ok.length ? ok : legal) }; }
    if (this.kind === 'deep') { // tries every move, then every answer to a few possible next turns
      let b = { v: -1e9 };
      for (const d of legal) {
        const g = f.peek(d); if (!g.you.alive) { if (b.v < -1e8) b = { v: -1e8, move: d }; continue; }
        let v = this.score(g, f);
        if (!g.over) { let sum = 0; for (let k = 0; k < 3; k++) { const h = g.copy(); h.rng = makeRng(this.rng.int(1, 1e9)); h.close(); let m = -1000; for (const e of MOVES) if (h.can(e)) m = Math.max(m, this.score(h.peek(e), f)); sum += m; } v = v * 0.3 + sum / 3; }
        if (v > b.v) b = { v, move: d };
      }
      return b;
    }
    const bestOf = (g) => { let b = { v: -1e9 }; for (const d of MOVES) if (g.can(d)) { const v = this.score(g.peek(d), f) + this.rng.next() * 0.2; if (v > b.v) b = { v, move: d }; } return b; };
    const plain = bestOf(f); let best = plain;
    if (this.tools) for (const id of Object.keys(f.tools)) if (TOOLS[id].active) for (const at of f.targets(id)) { const g = f.copy(); g.use(id, at); const b = g.over ? { v: g.over === 'won' ? 600 : -1000 } : bestOf(g); if (b.v - 9 > best.v) best = { v: b.v - 9, tool: id, at }; }
    return best;
  }
  pick() { return this.rng.int(0, 2); }
}
const dist = (f, d) => { const p = f.peek(d).you.at; return Math.abs(row(p) - 2) + Math.abs(col(p) - 2); };

export function playOut(run, bot, max = 400) {
  for (let i = 0; i < max && run.phase !== 'dead' && run.phase !== 'out'; i++) {
    if (run.phase === 'pick') { run.take(bot.pick(run)); continue; }
    const a = bot.decide(run); if (a.tool) run.use(a.tool, a.at); else run.play(a.move);
    run.floor.events = [];
  }
  return run;
}
