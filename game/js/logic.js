// The rules of one match. Pure logic: no DOM and no clock, runs in Node for the playtest.
// Everything a seat does goes through a command (play, undo, respin, slam, aim, end, pick), so a seat can be a
// person, an AI (ai.js) or, later, a remote player. Same seed + same commands = same match.
//
// One turn: every living person plays and calls end(). Then next() runs one seat at a time (so the page can show
// it) until the turn is over. Slabs sent at a card hang over exact cells until the end of that card's next turn.
import { RULES, CAGE, ROUNDS, LEVELS, PERKS, NUMBERS, PER_COL, FIRST, NICK } from './data.js';
import { makeRng } from './rng.js';
import { Card, NEAR, BLAST, OPEN, MARK, SLAB, FREE, CORNER_LINE, STAMP_LINES } from './card.js';
import { makeMind, takeTurn, chooseAim, choosePerk } from './ai.js';

const PERK_IDS = Object.keys(PERKS);
export const column = (n) => Math.floor((n - 1) / PER_COL);

export class Match {
  // humans: seat ids that are not run by the AI.
  constructor({ seed = 0, level = 0, humans = [0], names = {} } = {}) {
    this.rng = makeRng(seed);
    this.level = LEVELS[level];
    this.events = []; // what happened since the page last emptied it
    this.over = false;
    this.winner = -1;
    this.round = 0;
    this.turn = 0; // turns played in the whole match
    this.roundTurn = 0;
    this.drops = 0; // ceiling drops this round
    this.phase = 'break'; // break (pick contraband) | turn (people play) | rivals (call next())
    this.queue = [];
    this.players = [];
    this.tables = [];
    this.aliveCount = RULES.seats;
    this.duel = false;
    this.ballId = 0;
    this.seatPlayers(humans, names);
    this.offerPerks();
  }

  seatPlayers(humans, names) {
    const [lo, hi] = this.level.skill;
    const first = this.rng.pickDistinct(FIRST, FIRST.length);
    let pros = this.level.pros;
    for (let id = 0; id < RULES.seats; id++) {
      const human = humans.includes(id);
      const boss = !human && id === RULES.seats - 1;
      let skill = lo + this.rng.next() * (hi - lo);
      if (!human && !boss && pros > 0) { pros -= 1; skill = Math.min(0.97, hi + 0.12 + this.rng.next() * 0.1); }
      if (boss) skill = Math.min(1, hi + 0.25);
      const f = first[id % first.length];
      let name = this.rng.next() < 0.6 ? `${this.rng.pick(NICK)} ${f}` : f;
      if (boss) name = this.level.boss;
      if (names[id]) name = names[id];
      this.players.push({
        id, human, boss, name, alive: true, place: 0, kos: 0, table: -1,
        card: new Card(this.rng), cage: [], rack: [], plays: 0, respins: RULES.respins, inbox: [], stack: [], perks: {}, offer: null, aimAt: -1, hitBy: -1, hitOn: -9, done: false,
        past: [], turns: 0, dips: 0, marks: 0, exact: 0, bingos: 0, triples: 0, poured: 0, blocked: 0, biggest: 0, ritesUsed: false,
        mind: human ? null : makeMind(skill, this.rng),
      });
      // every card starts with a few cells marked by the last owner
      const card = this.players[id].card;
      for (const i of this.rng.pickDistinct(card.cellsOf(OPEN), RULES.head)) card.st[i] = MARK;
    }
    // people and pros are spread out by a shuffle; the boss is kept for late
    const order = this.rng.pickDistinct(this.players.map((p) => p.id), RULES.seats);
    for (let i = 0; i < order.length; i += RULES.table) this.tables.push(order.slice(i, i + RULES.table));
    this.tables.forEach((t, k) => t.forEach((id) => { this.players[id].table = k; }));
    this.regroup();
  }

  emit(type, data) { this.events.push({ type, ...data }); }
  has(p, perk) { return p.perks[perk] === true; }
  living() { return this.players.filter((p) => p.alive); }
  rivals(p) { return this.tables[p.table].map((id) => this.players[id]).filter((x) => x.alive && x !== p); }
  falling(p) { return p.inbox.flatMap((e) => e.cells); }
  // Cells hit at the end of this turn (SCAFFOLDING can keep slabs up for longer).
  landing(p) { return p.inbox.filter((e) => e.wait <= 0).flatMap((e) => e.cells); }

  // ---------- rounds and turns ----------
  offerPerks() {
    this.phase = 'break';
    for (const p of this.players) if (p.alive) p.offer = this.rng.pickDistinct(PERK_IDS.filter((k) => !p.perks[k]), 3);
    this.emit('break', { round: this.round, alive: this.aliveCount });
  }

  pick(id, index) {
    const p = this.players[id];
    const perk = p.offer && p.offer[index];
    if (!perk) return false;
    p.offer = null;
    this.gain(p, perk);
    if (this.players.every((x) => !x.human || !x.alive || !x.offer)) this.startRound();
    return true;
  }

  gain(p, perk) {
    p.perks[perk] = true;
    if (perk === 'corners') p.card.lines = [...p.card.lines, CORNER_LINE];
    if (perk === 'stamp') p.card.lines = [...p.card.lines, ...STAMP_LINES];
    if (perk === 'loophole') { const i = this.rng.pick([6, 8, 16, 18]); p.card.st[i] = FREE; p.card.num[i] = 0; p.card.hard[i] = false; }
    if (perk === 'bombsquad') this.stash(p, 'bomb', 3);
    if (perk === 'tooth') this.stash(p, 'gold', 3);
    this.emit('perk', { id: p.id, perk });
  }

  startRound() {
    for (const p of this.players) if (p.alive && p.offer) { const k = p.offer[p.mind ? choosePerk(p, this.rng) : 0]; p.offer = null; this.gain(p, k); }
    this.roundTurn = 0; this.drops = 0;
    if (this.round) for (const p of this.living()) { p.respins += 1; p.card.smashAny(RULES.medic); }
    this.emit('round', { round: this.round, alive: this.aliveCount });
    this.newTurn();
  }

  newTurn() {
    this.turn += 1; this.roundTurn += 1;
    for (const p of this.players) {
      if (!p.alive) continue;
      p.turns += 1; p.done = false; p.past = [];
      p.plays = RULES.plays + (this.has(p, 'salts') && p.turns % 3 === 0 ? 1 : 0);
      if (this.has(p, 'inside') && p.turns % 3 === 0) p.respins += 1;
      this.fillRack(p);
      if (p.mind) p.aimAt = chooseAim(this, p);
      else if (!this.canHit(p, p.aimAt)) p.aimAt = this.weakest(p);
    }
    this.phase = 'turn';
    this.emit('turn', { turn: this.turn });
  }

  // Turns until the ceiling hangs its next slabs: 0 = after this turn.
  ceilingIn() { const [gap] = ROUNDS[this.round].ceil; return (gap - (this.roundTurn % gap)) % gap; }

  end(id) {
    const p = this.players[id];
    if (!p.alive || this.phase !== 'turn' || p.done) return false;
    p.done = true; p.past = [];
    if (this.players.some((x) => x.human && x.alive && !x.done)) return true;
    this.phase = 'rivals';
    // tables with people first, people before the others
    const near = new Set(this.players.filter((x) => x.human && x.alive).map((x) => x.table));
    const rank = (x) => (x.human ? 0 : near.has(x.table) ? 1 : 2);
    this.queue = this.living().sort((a, b) => rank(a) - rank(b) || a.id - b.id).map((x) => x.id);
    return true;
  }

  // Runs the next seat of this turn. Returns its id, or -1 when the turn is over.
  next() {
    if (this.phase !== 'rivals' || this.over) return -1;
    while (this.queue.length) {
      const p = this.players[this.queue.shift()];
      if (!p.alive) continue;
      if (p.mind) takeTurn(this, p);
      this.settle(p);
      return p.id;
    }
    this.finishTurn();
    return -1;
  }

  finishTurn() {
    if (this.over) return;
    this.regroup();
    if (!this.duel && this.aliveCount === 2) { this.duel = true; this.emit('duel', {}); }
    if (this.aliveCount <= ROUNDS[this.round].until && this.round < ROUNDS.length - 1) {
      while (this.aliveCount <= ROUNDS[this.round].until && this.round < ROUNDS.length - 1) this.round += 1;
      for (const p of this.players) { p.inbox = []; p.stack = []; }
      this.offerPerks();
      return;
    }
    const [gap, first, grow] = ROUNDS[this.round].ceil;
    if (this.roundTurn % gap === 0) {
      const n = first + Math.floor(this.drops / grow) + (this.level.heavy || 0);
      this.drops += 1;
      this.emit('ceiling', { n });
      for (const p of this.living()) this.hang(p, n, -1);
    }
    this.newTurn();
  }

  // Fills empty chairs. Tables with people never wait; the smallest other tables are broken up for them.
  regroup() {
    for (const t of this.tables) for (let i = t.length - 1; i >= 0; i--) if (!this.players[t[i]].alive) t.splice(i, 1);
    const human = (t) => t.some((id) => this.players[id].human);
    for (let guard = 0; guard < 200; guard++) {
      const live = this.tables.map((t, k) => [t, k]).filter(([t]) => t.length);
      if (live.length < 2) return;
      const from = live.slice().sort((a, b) => human(a[0]) - human(b[0]) || a[0].length - b[0].length)[0];
      const to = live.filter((x) => x !== from && x[0].length < RULES.table).sort((a, b) => human(b[0]) - human(a[0]) || b[0].length - a[0].length)[0];
      if (!to || (!human(to[0]) && from[0].length > 3)) return;
      // the boss sits down last
      const at = Math.max(0, from[0].findIndex((id) => !this.players[id].boss));
      const id = from[0].splice(at, 1)[0];
      to[0].push(id);
      this.players[id].table = to[1];
      this.emit('sit', { id, table: to[1] });
    }
  }

  // ---------- your balls ----------
  makeBall(kind, n = 0) { this.ballId += 1; return { id: this.ballId, kind, n }; }

  fillRack(p) {
    const size = RULES.rack + (this.has(p, 'belt') ? 1 : 0);
    while (p.rack.length < size) {
      if (!p.cage.length) this.fillCage(p);
      p.rack.push(p.cage.pop());
    }
  }

  fillCage(p) {
    const held = p.rack.map((b) => b.n);
    const all = []; for (let n = 1; n <= NUMBERS; n++) if (!held.includes(n)) all.push(this.makeBall('num', n));
    for (const k of ['gold', 'bomb']) for (let i = 0; i < CAGE[k] + (this.has(p, k === 'gold' ? 'tooth' : 'bombsquad') ? 3 : 0); i++) all.push(this.makeBall(k));
    p.cage = this.rng.pickDistinct(all, all.length);
  }

  // Hides n special balls somewhere in this cage.
  stash(p, kind, n) { for (let i = 0; i < n; i++) p.cage.splice(this.rng.int(0, p.cage.length), 0, this.makeBall(kind)); }

  wild(p, b) { return b.kind === 'gold' || (b.kind === 'num' && b.n % 10 === 7 && this.has(p, 'sevens')); }

  // What this ball would do on this cell: 'mark', 'exact', 'smash', 'blast' or '' (not allowed).
  effect(p, b, cell) {
    if (!b) return '';
    const st = p.card.st[cell];
    if (b.kind === 'bomb') return BLAST[cell].some((i) => p.card.st[i] === SLAB) ? 'blast' : '';
    if (!this.wild(p, b) && column(b.n) !== cell % 5) return '';
    if (st === SLAB) return 'smash';
    if (st !== OPEN) return '';
    return b.n && b.n === p.card.num[cell] ? 'exact' : 'mark';
  }

  canPlay(p) { return p.alive && this.phase === 'turn' && !p.done; }

  play(id, ballId, cell) {
    const p = this.players[id];
    if (p.human && !this.canPlay(p)) return '';
    const at = p.rack.findIndex((b) => b.id === ballId);
    const b = p.rack[at];
    const what = p.plays > 0 ? this.effect(p, b, cell) : '';
    if (!what) return '';
    if (p.human) p.past.push({ card: p.card.copyState(), rack: p.rack.slice(), plays: p.plays, dips: p.dips, marks: p.marks, exact: p.exact, rng: this.rng.state() });
    p.rack.splice(at, 1); p.plays -= 1; p.dips += 1;
    const before = p.card.complete().length;
    let cells = [cell];
    if (what === 'blast') cells = p.card.smash(BLAST[cell]);
    else if (what === 'smash') cells = p.card.smash(this.has(p, 'jackhammer') ? [cell, ...NEAR[cell]] : [cell]);
    else { p.card.st[cell] = MARK; p.card.hard[cell] = what === 'exact'; p.marks += 1; if (what === 'exact') p.exact += 1; }
    let extra = -1;
    if (this.has(p, 'dip') && p.dips % 4 === 0) { const open = p.card.cellsOf(OPEN); if (open.length) { extra = this.rng.pick(open); p.card.st[extra] = MARK; p.marks += 1; } }
    const lines = p.card.complete().length;
    this.emit('play', { id, ball: b, cell, what, cells, extra, lines, fresh: lines > before });
    return what;
  }

  // Takes back the last ball played this turn.
  undo(id) {
    const p = this.players[id]; const s = p.past.pop();
    if (!s || !this.canPlay(p)) return false;
    p.card.setState(s.card); p.rack = s.rack; p.plays = s.plays; p.dips = s.dips; p.marks = s.marks; p.exact = s.exact; this.rng.restore(s.rng);
    this.emit('undo', { id });
    return true;
  }

  // Throws the rack back and draws new balls.
  respin(id) {
    const p = this.players[id];
    if ((p.human && !this.canPlay(p)) || p.respins <= 0 || p.plays <= 0) return false;
    const n = p.rack.length; const old = p.rack;
    p.respins -= 1; p.past = []; p.rack = [];
    for (let i = 0; i < n; i++) { if (!p.cage.length) this.fillCage(p); p.rack.push(p.cage.pop()); }
    for (const b of old) p.cage.splice(this.rng.int(0, p.cage.length), 0, b);
    this.emit('respin', { id });
    return true;
  }

  // ---------- bingo ----------
  canHit(p, at) { const t = this.players[at]; return !!t && t !== p && t.alive && t.table === p.table; }
  weakest(p) { let best = -1; let low = 99; for (const x of this.rivals(p)) { const v = x.card.alive(this.falling(x)) + x.id / 1000; if (v < low) { low = v; best = x.id; } } return best; }
  aim(id, at) { const p = this.players[id]; if (!this.canHit(p, at)) return false; p.aimAt = at; return true; }

  // Slabs a bingo with the lines on this card would pour right now: {n, base, exact, extra, total}.
  power(p) {
    const lines = p.card.complete(); const n = lines.length;
    if (!n) return { n: 0, base: 0, exact: 0, extra: 0, total: 0 };
    let base = RULES.power[Math.min(n, RULES.power.length - 1)];
    if (n >= 3 && this.has(p, 'allin')) base = Math.ceil(base * 1.5);
    const exact = [...new Set(lines.flat())].filter((i) => p.card.hard[i]).length;
    const extra = (this.has(p, 'knuckles') ? 2 : 0) + Math.min(RULES.koMax, p.kos);
    return { n, base, exact, extra, total: base + exact + extra };
  }

  // Cashes every finished line. cover = spend it on the slabs over your own card first.
  slam(id, cover = false) {
    const p = this.players[id];
    if (!p.alive || (p.human && !this.canPlay(p))) return null;
    const pow = this.power(p); if (!pow.n) return null;
    const n = pow.n; let left = pow.total; const blocked = []; let stacked = 0;
    if (cover) {
      // the worst ones first
      const shield = () => { spare = (spare + 1) % RULES.shield; if (spare === 1 || RULES.shield === 1) left -= 1; };
      let spare = 0;
      while (left > 0 || spare) {
        const all = this.falling(p); if (!all.length) break;
        let cell = all[0]; let top = -1;
        for (const c of all) { const h = p.card.harm(c, all.filter((x) => x !== c)) * 10 + p.card.harm(c); if (h > top) { top = h; cell = c; } }
        for (const e of p.inbox) e.cells = e.cells.filter((c) => c !== cell);
        p.inbox = p.inbox.filter((e) => e.cells.length);
        blocked.push(cell); shield();
      }
      while ((left > 0 || spare) && p.stack.length) { const e = p.stack[0]; e.n -= 1; shield(); stacked += 1; if (!e.n) p.stack.shift(); }
    }
    const res = p.card.cash(this.has(p, 'marker') ? 2 : 0);
    p.past = []; p.bingos += 1; p.blocked += blocked.length + stacked;
    if (n >= 3) p.triples += 1;
    p.biggest = Math.max(p.biggest, n);
    if (!this.canHit(p, p.aimAt)) p.aimAt = this.weakest(p);
    const t = this.players[p.aimAt];
    this.emit('bingo', { id, n, ...res, power: pow.total, blocked, stacked, sent: t ? left : 0, to: p.aimAt });
    if (t && left > 0) this.send(p, t, left, n);
    if (this.has(p, 'shrapnel')) for (const x of this.rivals(p)) if (x !== t) this.send(p, x, 1);
    return { n, total: pow.total, blocked: blocked.length + stacked, sent: left };
  }

  send(p, t, n, lines = 0) {
    p.poured += n;
    const cells = this.hang(t, n, p.id);
    this.emit('attack', { from: p.id, to: t.id, n, lines, cells });
  }

  // Slabs start to hang over a card. At most `cap` at a time, so there is always a turn to answer; the rest is
  // stacked up and comes down turn by turn.
  hang(t, n, from) {
    const room = Math.max(0, this.cap() - this.falling(t).length);
    const cells = t.card.aimSlabs(Math.min(n, room), this.falling(t));
    if (cells.length) t.inbox.push({ from, cells, wait: this.has(t, 'scaffold') ? 1 : 0 });
    if (n > room) t.stack.push({ from, n: n - room });
    return cells;
  }
  // Most slabs over one card. It grows with every round, and in the last one it keeps growing.
  cap() { const [base, grow] = ROUNDS[this.round].cap; return base + (grow ? Math.floor(this.roundTurn / grow) : 0); }
  stacked(p) { return p.stack.reduce((s, e) => s + e.n, 0); }

  // The end of a seat's turn: everything that hangs over its card comes down.
  settle(p) {
    const due = p.inbox.filter((e) => e.wait <= 0);
    p.inbox = p.inbox.filter((e) => e.wait > 0); for (const e of p.inbox) e.wait -= 1;
    const hit = []; const held = []; const from = new Set();
    for (const e of due) {
      const cells = this.has(p, 'hardhat') ? e.cells.slice(1) : e.cells;
      const r = p.card.drop(cells); hit.push(...r.hit); held.push(...r.held);
      if (e.from < 0) continue;
      from.add(e.from);
      if (r.hit.length) { p.hitBy = e.from; p.hitOn = this.turn; }
    }
    if (due.length) this.emit('land', { id: p.id, cells: hit, held });
    if (this.has(p, 'rebar')) for (const id of from) if (this.canHit(p, id)) this.send(p, this.players[id], 2);
    const more = p.stack; p.stack = [];
    for (const e of more) this.hang(p, e.n, e.from);
    if (p.card.alive() > 0) return;
    if (this.has(p, 'rites') && !p.ritesUsed) {
      p.ritesUsed = true;
      this.emit('rites', { id: p.id, cells: p.card.smash(p.card.cellsOf(SLAB)) });
      return;
    }
    // whoever hit this card last gets the KO, also when the ceiling finishes it soon after
    this.entomb(p, this.turn - p.hitOn <= RULES.koWindow ? p.hitBy : -1);
  }

  entomb(p, by = -1) {
    p.alive = false; p.offer = null; p.inbox = []; p.stack = [];
    p.place = this.aliveCount;
    this.aliveCount -= 1;
    // the dead pour nothing
    for (const x of this.players) { x.stack = x.stack.filter((e) => e.from !== p.id); x.inbox = x.inbox.filter((e) => e.from !== p.id); }
    if (by >= 0 && !this.players[by].alive) by = -1;
    this.emit('ko', { id: p.id, by, place: p.place });
    if (by >= 0) {
      const k = this.players[by];
      k.kos += 1;
      // the KO pays a gold ball, next out of the cage
      k.cage.push(this.makeBall('gold'));
      const cells = this.has(k, 'robber') ? k.card.smashAny(5) : [];
      if (cells.length) this.emit('smash', { id: by, cells });
    }
    if (this.aliveCount === 1) {
      const w = this.players.find((x) => x.alive);
      w.place = 1;
      this.over = true;
      this.winner = w.id;
      this.emit('over', { id: w.id });
    }
  }
}

export { OPEN, MARK, SLAB, FREE };
