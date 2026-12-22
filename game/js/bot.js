// Playtest bot: plays seat 0 the way a thoughtful person would, one action at a time.
// Used by tests/playtest.mjs (rules in Node) and tests/smoke.mjs (real clicks in a browser).
import { makeRng } from './rng.js';
import { plays, cashIn } from './ai.js';

const GOOD = ['stamp', 'knuckles', 'loophole', 'corners', 'rites', 'hardhat', 'salts', 'marker', 'belt', 'tooth', 'allin'];

export class Bot {
  // sloppy = chance to play a ball anywhere; hold = lines it waits for; patience = turns it holds them; cover = does it block.
  constructor({ playing = true, seed = 1, sloppy = 0, hold = 2, patience = 2, cover = true, id = 0 } = {}) {
    Object.assign(this, { playing, sloppy, hold, patience, cover, id });
    this.rng = makeRng(seed); this.held = 0; this.turn = -1;
  }

  // Returns {type: 'pick', index} | {type: 'play', ball, cell} | {type: 'respin'} | {type: 'aim', at} | {type: 'slam', cover} | {type: 'end'} | null.
  decide(match) {
    const p = match.players[this.id];
    if (!p.alive || match.over) return null;
    if (p.offer) {
      const rate = (k) => (GOOD.includes(k) ? GOOD.indexOf(k) : 99);
      return { type: 'pick', index: this.playing ? p.offer.map((k, i) => [rate(k), i]).sort((a, b) => a[0] - b[0])[0][1] : 0 };
    }
    if (!match.canPlay(p)) return null;
    if (!this.playing) return { type: 'end' };
    if (p.plays > 0) {
      const list = plays(match, p);
      if (list.length && this.rng.next() < this.sloppy) { const x = this.rng.pick(list); return { type: 'play', ball: x.ball, cell: x.cell }; }
      if (list.length) return { type: 'play', ball: list[0].ball, cell: list[0].cell };
      if (p.respins > 0) return { type: 'respin' };
    }
    const n = p.card.complete().length;
    if (!n) this.held = 0;
    else {
      if (this.turn !== match.turn) { this.turn = match.turn; this.held += 1; }
      let how = cashIn(match, p, this.hold, this.held > this.patience);
      const target = match.weakest(p); const t = match.players[target];
      // finish someone off when the hit looks big enough
      if (!how && t && match.power(p).total >= t.card.alive(match.falling(t)) * 1.5) how = 'hit';
      if (how === 'cover' && !this.cover) how = 'hit';
      if (how) {
        if (p.aimAt !== target) return { type: 'aim', at: target };
        this.held = 0; return { type: 'slam', cover: how === 'cover' };
      }
    }
    return { type: 'end' };
  }

  act(match, a) {
    if (!a) return;
    if (a.type === 'pick') match.pick(this.id, a.index);
    else if (a.type === 'play') match.play(this.id, a.ball, a.cell);
    else if (a.type === 'respin') match.respin(this.id);
    else if (a.type === 'aim') match.aim(this.id, a.at);
    else if (a.type === 'slam') match.slam(this.id, a.cover);
    else match.end(this.id);
  }
}

// Plays a whole match without a page. Stops when seat 0 is out, unless `all`.
export function playOut(match, bot, all = false) {
  for (let i = 0; i < 20000 && !match.over && (all || match.players[bot.id].alive); i++) {
    if (match.phase === 'rivals') match.next();
    else if (match.players[bot.id].alive) bot.act(match, bot.decide(match));
    else break;
  }
  return match;
}
