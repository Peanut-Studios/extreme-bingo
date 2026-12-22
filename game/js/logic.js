// The rules of one match. Pure logic: no DOM, runs in Node for the playtest.
// Everything a seat does goes through a command (mark, hammer, slam, defuse, aim, pick), so a seat can be a
// person, an AI (ai.js) or, later, a remote player. Same seed + same commands = same match.
import { RULES, ROUNDS, DUEL_EVERY, LEVELS, PERKS, NUMBERS, FIRST, NICK } from './data.js';
import { makeRng } from './rng.js';
import { Card, NEAR, OPEN, MARK, SLAB, FREE, CORNER_LINE, STAMP_LINES } from './card.js';
import { makeMind, think, onCall, onDeal, choosePerk } from './ai.js';

const PERK_IDS = Object.keys(PERKS);

export class Match {
  // humans: seat ids that are not run by the AI.
  constructor({ seed = 0, level = 0, humans = [0], names = {} } = {}) {
    this.rng = makeRng(seed);
    this.level = LEVELS[level];
    this.time = 0;
    this.events = [];
    this.over = false;
    this.winner = -1;
    this.round = 0;
    this.roundTime = 0;
    this.phase = 'break'; // break (pick contraband) | play
    this.breakLeft = RULES.breakTime;
    this.belt = []; // newest first: {id, n, kind, at}
    this.calls = 0;
    this.nextCall = 1;
    this.bag = [];
    this.recent = [];
    this.players = [];
    this.aliveCount = RULES.seats;
    this.ceilAt = ROUNDS[0].ceil[0];
    this.duel = false;
    this.hold = 0;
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
        id, human, boss, name, alive: true, place: 0, kos: 0, streak: 0, bestStreak: 0,
        card: new Card(this.rng), inbox: [], perks: {}, offer: null, aim: 'random', aimAt: -1,
        used: {}, jam: 0, rest: 0, charge: 0, hammers: 0, swings: 0, quicks: 0, hitBy: -1, hitAt: -99, marks: 0, bingos: 0, triples: 0, poured: 0, biggest: 0, marksForDip: 0, ritesUsed: false,
        out: [], mind: human ? null : makeMind(skill, this.rng),
      });
      // every card starts with a few cells marked by the last owner
      const card = this.players[id].card;
      for (const i of this.rng.pickDistinct(card.cellsOf(OPEN), RULES.head)) card.st[i] = MARK;
    }
  }

  emit(type, data) { this.events.push({ type, ...data }); }
  has(p, perk) { return p.perks[perk] === true; }
  living() { return this.players.filter((p) => p.alive); }
  beltFor(p) { return RULES.belt + (this.has(p, 'belt') ? 2 : 0); }
  every() { return this.duel ? DUEL_EVERY : ROUNDS[this.round].every; }

  // ---------- time ----------
  step(dt) {
    this.events = [];
    if (this.over) return;
    this.time += dt;
    for (const p of this.players) if (p.jam > 0) p.jam -= dt;
    if (this.phase === 'break') {
      this.breakLeft -= dt;
      // nobody is kept waiting for the AIs
      if (this.breakLeft > 1.2 && this.players.every((p) => !p.human || !p.alive || !p.offer)) this.breakLeft = this.players.some((p) => p.human && p.alive) ? 1.2 : Math.min(this.breakLeft, 5);
      for (const p of this.players) if (p.alive && p.offer && !p.human && this.breakLeft < p.mind.pickAt) this.pick(p.id, choosePerk(p, this.rng));
      if (this.breakLeft <= 0) this.startRound();
      return;
    }
    // a beat of silence when a round or the duel starts; the clock and the slabs wait, the players may act
    if (this.hold > 0) { this.hold -= dt; return; }
    this.roundTime += dt;
    this.nextCall -= dt;
    if (this.nextCall <= 0) { this.nextCall += this.every(); this.call(); }
    this.ceiling();
    for (const p of this.players) {
      if (!p.alive || this.over) continue;
      this.runInbox(p, dt);
      if (p.alive && p.mind) think(this, p, dt);
    }
    if (!this.over) this.checkRound();
  }

  offerPerks() {
    for (const p of this.players) {
      if (!p.alive) continue;
      p.offer = this.rng.pickDistinct(PERK_IDS.filter((k) => !p.perks[k]), 3);
    }
    this.emit('break', { round: this.round, alive: this.aliveCount });
  }

  startRound() {
    for (const p of this.players) if (p.alive && p.offer) this.pick(p.id, 0);
    this.phase = 'play';
    this.roundTime = 0;
    this.nextCall = 0.1;
    this.hold = RULES.hold;
    this.ceilAt = ROUNDS[this.round].ceil[0];
    this.emit('round', { round: this.round, alive: this.aliveCount });
  }

  checkRound() {
    const r = ROUNDS[this.round];
    if (!this.duel && this.aliveCount === 2) { this.duel = true; this.hold = RULES.hold; this.emit('duel', {}); }
    if (this.aliveCount > r.until || this.round >= ROUNDS.length - 1) return;
    this.round += 1;
    this.phase = 'break';
    this.breakLeft = RULES.breakTime;
    this.belt = [];
    this.offerPerks();
  }

  // ---------- the ball machine ----------
  call() {
    this.calls += 1;
    let kind = 'num';
    if (this.calls > 5) {
      const x = this.rng.next();
      const bomb = this.round === 0 && !this.level.bombs ? RULES.bombChance / 2 : RULES.bombChance * (this.level.bombs || 1);
      if (x < RULES.goldChance) kind = 'gold';
      else if (x < RULES.goldChance + bomb) kind = 'bomb';
    }
    const n = kind === 'num' ? this.drawNumber() : 0;
    const ball = { id: this.calls, n, kind, at: this.time };
    this.belt.unshift(ball);
    this.emit('call', { ball });
    for (const p of this.players) {
      if (!p.alive) continue;
      const gone = this.belt[this.beltFor(p)];
      if (gone) this.dropOff(p, gone);
      if (p.alive && p.mind) onCall(this, p, ball);
      if (this.over) return;
    }
    if (this.belt.length > RULES.belt + 3) this.belt.pop();
  }

  drawNumber() {
    if (!this.bag.length) {
      this.bag = this.rng.pickDistinct(Array.from({ length: NUMBERS }, (_, i) => i + 1), NUMBERS);
    }
    // never call a number that is still on the belt
    let k = this.bag.length - 1;
    while (k > 0 && this.recent.includes(this.bag[k])) k -= 1;
    const n = this.bag.splice(k, 1)[0];
    this.recent = [n, ...this.recent].slice(0, RULES.belt + 2);
    return n;
  }

  // A ball leaves this seat's belt.
  dropOff(p, ball) {
    const used = p.used[ball.id];
    delete p.used[ball.id];
    if (used) return;
    if (ball.kind === 'bomb') {
      this.emit('boom', { id: p.id });
      this.land(p, 1, -1, 'bomb');
      return;
    }
    if (ball.kind !== 'num') return;
    const i = p.card.find(ball.n);
    if (i < 0 || p.card.st[i] !== OPEN) return;
    if (this.has(p, 'inside') && this.rng.next() < 0.5) { this.setMark(p, i, 'inside'); return; }
    p.streak = Math.max(0, p.streak - RULES.missCost);
    this.emit('miss', { id: p.id, cell: i, n: ball.n });
  }

  // How many marks this ball can still give this seat, as a wild ball.
  wild(p, ball) {
    const used = p.used[ball.id] || 0;
    if (ball.kind === 'gold') return Math.max(0, (this.has(p, 'tooth') ? 3 : 1) - used);
    if (ball.kind === 'num' && ball.n % 10 === 7 && this.has(p, 'sevens')) return used ? 0 : 1;
    return 0;
  }

  // ---------- commands ----------
  mark(id, cell) {
    const p = this.players[id];
    if (!p.alive || this.phase !== 'play' || this.over || p.jam > 0) return 'no';
    if (p.card.st[cell] !== OPEN) return 'no';
    const live = this.belt.slice(0, this.beltFor(p));
    let ball = live.find((b) => b.kind === 'num' && b.n === p.card.num[cell] && !p.used[b.id]);
    // spend the wild ball that is about to drop off first
    if (!ball) ball = live.slice().reverse().find((b) => this.wild(p, b) > 0);
    if (!ball) {
      p.streak = 0;
      p.jam = RULES.jam;
      this.emit('wrong', { id, cell });
      return 'wrong';
    }
    p.used[ball.id] = (p.used[ball.id] || 0) + 1;
    p.streak += this.has(p, 'salts') ? 2 : 1;
    p.bestStreak = Math.max(p.bestStreak, p.streak);
    // a mark made while the ball is still the newest on the belt charges the hammer twice as fast
    const quick = this.belt[0] === ball;
    if (quick) p.quicks += 1;
    this.setMark(p, cell, ball.kind === 'gold' ? 'gold' : 'hand', ball, quick);
    p.charge += quick ? 2 : 1;
    if (p.charge >= RULES.charge) {
      p.charge -= RULES.charge;
      this.giveHammers(p, 1);
    }
    if (this.has(p, 'dip') && ++p.marksForDip % 5 === 0) {
      const open = p.card.cellsOf(OPEN);
      if (open.length) this.setMark(p, this.rng.pick(open), 'dip');
    }
    return 'ok';
  }

  giveHammers(p, n) {
    const had = p.hammers;
    p.hammers = Math.min(RULES.hammers, p.hammers + n);
    if (p.hammers > had) this.emit('hammer', { id: p.id, n: p.hammers });
  }

  // Swing a hammer at a slab: it breaks and leaves the cell marked.
  hammer(id, cell) {
    const p = this.players[id];
    if (!p.alive || this.phase !== 'play' || this.over || p.hammers <= 0 || p.card.st[cell] !== SLAB) return false;
    p.hammers -= 1;
    p.swings += 1;
    const near = this.has(p, 'jackhammer') ? p.card.smash(NEAR[cell]) : [];
    p.card.smash([cell]);
    this.emit('swing', { id, cell, near });
    this.setMark(p, cell, 'hammer');
    if (near.length && p.mind) onDeal(this, p);
    return true;
  }

  setMark(p, cell, how, ball = null, quick = false) {
    const before = p.card.complete().length;
    p.card.st[cell] = MARK;
    p.marks += 1;
    const lines = p.card.complete().length;
    this.emit('mark', { id: p.id, cell, how, lines, fresh: lines > before, ball, quick });
  }

  defuse(id, ballId) {
    const p = this.players[id];
    if (!p.alive || this.phase !== 'play' || this.over) return false;
    const b = this.belt.slice(0, this.beltFor(p)).find((x) => x.id === ballId && x.kind === 'bomb');
    if (!b || p.used[b.id]) return false;
    p.used[b.id] = 1;
    this.emit('defuse', { id, ball: b });
    if (this.has(p, 'bombsquad')) this.attack(p, 3, 0);
    return true;
  }

  aim(id, mode, target = -1) {
    const p = this.players[id];
    p.aim = mode; p.aimAt = target;
  }

  pick(id, index) {
    const p = this.players[id];
    if (!p.offer) return false;
    const perk = p.offer[index];
    if (!perk) return false;
    p.offer = null;
    p.perks[perk] = true;
    if (perk === 'corners') p.card.lines.push(CORNER_LINE);
    if (perk === 'stamp') p.card.lines.push(...STAMP_LINES);
    if (perk === 'loophole') {
      const i = this.rng.pick([6, 8, 16, 18]);
      p.card.st[i] = FREE; p.card.num[i] = 0;
    }
    this.emit('perk', { id, perk });
    return true;
  }

  // Slabs a bingo of n lines would pour right now.
  power(p, n) {
    if (!n) return 0;
    let v = RULES.power[Math.min(n, RULES.power.length - 1)];
    if (n >= 3 && this.has(p, 'allin')) v = Math.ceil(v * 1.5);
    return v + this.streakBonus(p) + this.koBonus(p) + (this.has(p, 'knuckles') ? 2 : 0);
  }
  streakBonus(p) { return Math.min(RULES.streakMax, Math.floor(p.streak / RULES.streakStep)); }
  koBonus(p) { return Math.min(RULES.koMax, Math.floor(p.kos / RULES.koStep)); }

  slam(id) {
    const p = this.players[id];
    if (!p.alive || this.phase !== 'play' || this.over) return null;
    const n = p.card.complete().length;
    if (!n) return null;
    const total = this.power(p, n);
    const res = p.card.cash(this.has(p, 'marker') ? 2 : 0);
    res.smashed.push(...p.card.smashAny(n));
    p.bingos += 1;
    if (n >= 3) p.triples += 1;
    p.biggest = Math.max(p.biggest, n);
    let left = total; let blocked = 0;
    while (left > 0 && p.inbox.length) {
      const e = p.inbox[0];
      const k = Math.min(left, e.n);
      e.n -= k; left -= k; blocked += k;
      if (!e.n) p.inbox.shift();
    }
    this.emit('bingo', { id, n, lines: res.lines, cells: res.cells, kept: res.kept, smashed: res.smashed, power: total, blocked, sent: left });
    this.attack(p, left, n);
    if (this.has(p, 'shrapnel')) {
      for (const t of this.rng.pickDistinct(this.players.filter((x) => x.alive && x !== p), 3)) this.send(p, t, 1);
    }
    if (p.mind) onDeal(this, p);
    return { n, total, blocked, sent: left };
  }

  // Splits an attack over targets, at most `cap` slabs each.
  attack(p, n, lines) {
    if (n <= 0) return;
    const others = this.players.filter((x) => x.alive && x !== p);
    if (!others.length) return;
    const order = this.targets(p, others, Math.ceil(n / RULES.cap));
    let i = 0;
    const cap = others.length <= 2 ? 99 : RULES.cap;
    while (n > 0) {
      const k = Math.min(cap, n);
      this.send(p, order[i % order.length], k, lines);
      n -= k; i += 1;
    }
  }

  targets(p, others, count) {
    const shuffled = this.rng.pickDistinct(others, others.length);
    let list = shuffled;
    if (p.aim === 'one') {
      const t = this.players[p.aimAt];
      if (t && t.alive && t !== p) return [t, ...shuffled.filter((x) => x !== t)].slice(0, Math.max(1, count));
      p.aim = 'random';
    }
    if (p.aim === 'weakest') list = shuffled.map((x) => [x, x.card.alive()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    else if (p.aim === 'leader') list = shuffled.slice().sort((a, b) => b.kos - a.kos);
    else if (p.aim === 'payback') {
      const from = new Set(p.inbox.map((e) => e.from));
      if (p.hitBy >= 0) from.add(p.hitBy);
      list = [...shuffled.filter((x) => from.has(x.id)), ...shuffled.filter((x) => !from.has(x.id))];
    }
    return list.slice(0, Math.max(1, count));
  }

  send(p, t, n, lines = 0) {
    p.poured += n;
    t.inbox.push({ from: p.id, n, t: RULES.fuse + (this.has(t, 'scaffold') ? 4 : 0) });
    this.emit('attack', { from: p.id, to: t.id, n, lines });
  }

  runInbox(p, dt) {
    for (const e of p.inbox) e.t -= dt;
    p.rest -= dt;
    if (p.rest > 0 || !p.inbox.length || p.inbox[0].t > 0) return;
    // one load at a time, so there is always a moment to answer with a bingo
    const e = p.inbox[0];
    const n = Math.min(e.n, RULES.load);
    e.n -= n;
    if (!e.n) p.inbox.shift();
    p.rest = RULES.rest;
    this.land(p, n, e.from, e.from >= 0 ? 'rival' : 'ceiling');
  }

  ceiling() {
    const [, gap, base, grow] = ROUNDS[this.round].ceil;
    if (this.roundTime < this.ceilAt) return;
    const n = base + Math.floor(this.roundTime / (grow * (this.level.heavy || 1)));
    this.ceilAt += gap;
    this.emit('ceiling', { n });
    for (const p of this.players) if (p.alive) p.inbox.push({ from: -1, n, t: 3 });
  }

  land(p, n, from, why) {
    if (this.has(p, 'hardhat')) n -= 1;
    if (n <= 0) { this.emit('land', { id: p.id, cells: [], from, why }); return; }
    if (from >= 0) { p.hitBy = from; p.hitAt = this.time; }
    const cells = p.card.pour(n);
    this.emit('land', { id: p.id, cells, from, why });
    if (from >= 0 && this.has(p, 'rebar') && this.players[from].alive) this.send(p, this.players[from], 2);
    if (p.card.alive() === 0) {
      if (this.has(p, 'rites') && !p.ritesUsed) {
        p.ritesUsed = true;
        this.emit('rites', { id: p.id, cells: p.card.smash(p.card.cellsOf(SLAB)) });
        if (p.mind) onDeal(this, p);
        return;
      }
      this.entomb(p);
    } else if (p.mind) onDeal(this, p);
  }

  entomb(p) {
    p.alive = false;
    p.place = this.aliveCount;
    this.aliveCount -= 1;
    p.offer = null;
    const by = p.hitBy >= 0 && this.time - p.hitAt <= RULES.koWindow && this.players[p.hitBy].alive ? p.hitBy : -1;
    this.emit('ko', { id: p.id, by, place: p.place });
    if (by >= 0) {
      const k = this.players[by];
      k.kos += 1;
      k.out.push(p.id);
      this.giveHammers(k, 1);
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
