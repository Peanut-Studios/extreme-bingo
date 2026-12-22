// Playtest bot: plays seat 0 the way a careful person would, one action at a time.
// Used by tests/playtest.mjs (rules in Node) and tests/smoke.mjs (real clicks in a browser).
import { makeRng } from './rng.js';
import { OPEN } from './card.js';
import { bestCell, bestSlab } from './ai.js';

export class Bot {
  // react = average seconds to find a number; see = chance to notice it; hold = lines it waits for.
  constructor({ playing = true, seed = 1, react = 1.1, see = 0.9, hold = 2, aim = 'weakest', id = 0 } = {}) {
    Object.assign(this, { playing, react, see, hold, aim, id });
    this.rng = makeRng(seed);
    this.seen = new Map(); // ball id -> seconds until it acts, or Infinity when it missed the ball
    this.busy = 0;
    this.held = 0;
  }

  // Returns {type: 'mark', cell} | {type: 'hammer', cell} | {type: 'slam'} | {type: 'defuse', ball} | {type: 'pick', index} | {type: 'aim', mode} | null.
  decide(match, dt) {
    const p = match.players[this.id];
    if (!this.playing || !p.alive || match.over) return null;
    if (p.offer) {
      this.busy -= dt;
      if (this.busy > 0) return null;
      this.busy = 1.5;
      const good = ['stamp', 'knuckles', 'corners', 'loophole', 'hardhat', 'marker', 'rites', 'allin', 'jackhammer', 'belt'];
      const best = p.offer.map((k, i) => [good.includes(k) ? good.indexOf(k) : 99, i]).sort((a, b) => a[0] - b[0])[0][1];
      return { type: 'pick', index: best };
    }
    if (match.phase !== 'play') return null;
    if (p.aim !== this.aim) return { type: 'aim', mode: this.aim };
    const live = match.belt.slice(0, match.beltFor(p));
    for (const b of live) if (!this.seen.has(b.id)) this.seen.set(b.id, this.rng.next() < this.see ? this.react * (0.5 + this.rng.next()) : Infinity);
    for (const [k, v] of this.seen) this.seen.set(k, v - dt);
    if (this.seen.size > 40) for (const k of [...this.seen.keys()].slice(0, 20)) this.seen.delete(k);
    this.busy -= dt;
    if (this.busy > 0 || p.jam > 0) return null;

    const n = p.card.complete().length;
    this.held = n ? this.held + dt : 0;
    const danger = p.inbox.some((e) => e.t < 1.6) || p.card.alive() <= 4;
    if (n && (n >= this.hold || danger || this.held > 9)) { this.busy = 0.3; this.held = 0; return { type: 'slam' }; }
    if (p.hammers > 0) { const c = bestSlab(p.card); if (c >= 0) { this.busy = 0.5; return { type: 'hammer', cell: c }; } }
    for (const b of live.slice().reverse()) {
      if (this.seen.get(b.id) > 0) continue;
      if (b.kind === 'bomb') { if (!p.used[b.id]) { this.busy = 0.35; return { type: 'defuse', ball: b.id }; } continue; }
      if (b.kind === 'num' && !p.used[b.id]) {
        const c = p.card.find(b.n);
        if (c >= 0 && p.card.st[c] === OPEN) { this.busy = 0.35; return { type: 'mark', cell: c }; }
      }
      if (match.wild(p, b) > 0) { const c = bestCell(p.card); if (c >= 0) { this.busy = 0.35; return { type: 'mark', cell: c }; } }
    }
    return null;
  }

  act(match, a) {
    if (!a) return;
    if (a.type === 'mark') match.mark(this.id, a.cell);
    else if (a.type === 'hammer') match.hammer(this.id, a.cell);
    else if (a.type === 'slam') match.slam(this.id);
    else if (a.type === 'defuse') match.defuse(this.id, a.ball);
    else if (a.type === 'pick') match.pick(this.id, a.index);
    else if (a.type === 'aim') match.aim(this.id, a.mode);
  }
}
