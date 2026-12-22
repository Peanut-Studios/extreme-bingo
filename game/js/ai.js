// The rivals. An AI seat uses the same commands as a person: it sees a ball, takes a moment,
// marks (or misses) it, and decides when to slam. skill 0..1 sets speed, care and greed.
import { OPEN, SLAB } from './card.js';

const AIM_LIST = ['random', 'random', 'random', 'weakest', 'payback', 'leader'];

export function makeMind(skill, rng) {
  const greed = rng.next() < 0.3 + skill * 0.4 ? (rng.next() < 0.3 ? 3 : 2) : 1;
  return {
    skill, greed,
    see: 0.5 + skill * 0.47, // chance to notice a ball
    react: 3.4 - skill * 2.5, // average seconds to mark it
    patience: 4 + rng.next() * 9, // seconds it holds finished lines for one more
    todo: [], // {t, type, cell, n, ball}
    held: 0,
    tick: rng.next() * 0.3,
    pickAt: 3 + rng.next() * 7,
    aims: rng.pick(AIM_LIST),
    dodge: 0.3 + skill * 0.7, // chance to answer slabs in the inbox in time
    noticed: 0,
  };
}

const delay = (m, p) => m.react * (0.45 + p.next() * 1.1);

export function onCall(match, p, ball) {
  const m = p.mind; const rng = match.rng;
  if (rng.next() > m.see) return;
  if (ball.kind === 'bomb') { m.todo.push({ t: delay(m, rng), type: 'defuse', ball: ball.id }); return; }
  const wild = match.wild(p, ball);
  const cell = ball.kind === 'num' ? p.card.find(ball.n) : -1;
  if (cell >= 0 && p.card.st[cell] === OPEN) m.todo.push({ t: delay(m, rng), type: 'mark', n: ball.n });
  else for (let k = 0; k < wild; k++) m.todo.push({ t: delay(m, rng) + k * 0.4, type: 'wild', ball: ball.id });
}

// The card got new numbers: some may already be on the belt.
export function onDeal(match, p) {
  const m = p.mind; const rng = match.rng;
  for (const b of match.belt.slice(0, match.beltFor(p) - 1)) {
    if (b.kind !== 'num' || p.used[b.id]) continue;
    const c = p.card.find(b.n);
    if (c < 0 || p.card.st[c] !== OPEN || m.todo.some((x) => x.n === b.n)) continue;
    if (rng.next() < m.see * 0.8) m.todo.push({ t: delay(m, rng), type: 'mark', n: b.n });
  }
}

// The open cell that helps most: the one that finishes or nearly finishes a line.
export function bestCell(card) {
  let best = -1; let top = -1;
  for (let i = 0; i < 25; i++) {
    if (card.st[i] !== OPEN) continue;
    let v = 0;
    for (const l of card.lines) {
      if (!l.includes(i)) continue;
      let hot = 0; let dead = false;
      for (const k of l) { if (card.hot(k)) hot += 1; else if (card.st[k] === 2) dead = true; }
      if (!dead) v += 4 ** (hot + (5 - l.length));
    }
    if (v > top) { top = v; best = i; }
  }
  return best;
}

// The slab that hurts most: breaking it brings back or finishes the most lines.
export function bestSlab(card) {
  let best = -1; let top = 0;
  for (let i = 0; i < 25; i++) {
    if (card.st[i] !== SLAB) continue;
    let v = 0.1;
    for (const l of card.lines) {
      if (!l.includes(i)) continue;
      let hot = 0; let slabs = 0;
      for (const k of l) { if (card.hot(k)) hot += 1; else if (card.st[k] === SLAB) slabs += 1; }
      if (slabs === 1) v += 4 + 3 ** (hot + (5 - l.length)) / 3;
      else v += 1 / slabs;
    }
    if (v > top) { top = v; best = i; }
  }
  return best;
}

export function think(match, p, dt) {
  const m = p.mind;
  if (m.todo.length) {
    let due = false;
    for (const x of m.todo) { x.t -= dt; if (x.t <= 0) due = true; }
    if (due) {
      const now = m.todo.filter((x) => x.t <= 0);
      m.todo = m.todo.filter((x) => x.t > 0);
      for (const x of now) {
        if (x.type === 'defuse') match.defuse(p.id, x.ball);
        else {
          const cell = x.type === 'mark' ? p.card.find(x.n) : bestCell(p.card);
          const live = match.belt.slice(0, match.beltFor(p)).some((b) => (x.type === 'mark' ? b.n === x.n : b.id === x.ball && match.wild(p, b) > 0) && (x.type !== 'mark' || !p.used[b.id]));
          if (cell >= 0 && live && p.card.st[cell] === OPEN) match.mark(p.id, cell);
        }
      }
    }
  }
  m.tick -= dt;
  if (m.tick > 0) return;
  m.tick += 0.3;
  if (p.hammers > 0 && match.rng.next() < 0.12 + m.skill * 0.4) {
    const c = bestSlab(p.card);
    if (c >= 0) match.hammer(p.id, c);
  }
  const n = p.card.complete().length;
  if (!n) { m.held = 0; return; }
  m.held += 0.3;
  const pending = p.inbox.reduce((s, e) => s + (e.t < 2.2 ? e.n : 0), 0);
  const scared = pending > 0 && match.rng.next() < m.dodge * 0.5;
  if (n >= m.greed || m.held > m.patience || scared || p.card.alive() <= 4) {
    if (match.rng.next() < 0.35 + m.skill * 0.5) {
      p.aim = m.aims;
      match.slam(p.id);
      m.held = 0;
    }
  }
}

const RATE = { knuckles: 3, corners: 3, stamp: 4, loophole: 3, hardhat: 3, marker: 3, rites: 3 };
export function choosePerk(p, rng) {
  if (rng.next() > 0.3 + p.mind.skill * 0.6) return rng.int(0, p.offer.length - 1);
  let best = 0;
  p.offer.forEach((k, i) => { if ((RATE[k] || 1) > (RATE[p.offer[best]] || 1)) best = i; });
  return best;
}
