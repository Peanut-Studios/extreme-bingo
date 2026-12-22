// The rivals. An AI seat uses the same commands as a person. It tries every ball on every cell, keeps the one that
// leaves the best card, then decides to cash, block or hold. skill 0..1: how often it just plays anywhere.
import { OPEN, MARK, SLAB, FREE, BLAST } from './card.js';
import { RULES } from './data.js';

export function makeMind(skill, rng) {
  return {
    skill,
    greed: rng.next() < 0.25 + skill * 0.45 ? (rng.next() < 0.25 ? 3 : 2) : 1, // lines it wants before it cashes
    patience: rng.int(1, 3), // turns it holds a finished line
    held: 0,
    aims: rng.pick(['random', 'random', 'weakest', 'weakest', 'payback', 'leader']),
  };
}

const NEED = [0, 9, 3.4, 1.3, 0.5, 0.2]; // worth of a line by how many marks it still needs

// How good a card is for its owner. falling = cells where slabs are about to land.
export function worth(card, falling) {
  let v = 0; let done = 0; let live = 0; let safe = 0;
  for (const l of card.lines) {
    let need = 0; let dead = false; let risk = false;
    for (const i of l) {
      const st = card.st[i];
      if (st === SLAB) { dead = true; break; }
      if (st === OPEN) need += 1;
      if (falling.includes(i) && !card.hard[i] && st !== FREE) risk = true;
    }
    if (dead) continue;
    live += 1; if (!risk) safe += 1;
    if (!need) done += 1; else v += NEED[need] * (risk ? 0.3 : 1);
  }
  for (let i = 0; i < 25; i++) if (card.st[i] === MARK) v += card.hard[i] ? 1.4 : 0.1;
  return v + RULES.power[Math.min(done, RULES.power.length - 1)] * 3.2 + 9 * Math.sqrt(live) + 9 * Math.sqrt(safe);
}

// Every legal play with the worth of the card after it, best first.
export function plays(match, p, careful = true) {
  const { card } = p; const falling = careful ? match.landing(p) : []; const out = [];
  for (const b of p.rack) for (let cell = 0; cell < 25; cell++) {
    const what = match.effect(p, b, cell); if (!what) continue;
    const was = [];
    const set = (i, st, hard) => { was.push([i, card.st[i], card.hard[i]]); card.st[i] = st; card.hard[i] = hard; };
    if (what === 'blast') { for (const i of BLAST[cell]) if (card.st[i] === SLAB) set(i, OPEN, false); } else if (what === 'smash') set(cell, OPEN, false); else set(cell, MARK, what === 'exact');
    // a gold ball is worth keeping for a cell that matters
    out.push({ ball: b.id, cell, what, v: worth(card, falling) - (b.kind === 'gold' ? 5 : 0) });
    for (const [i, st, hard] of was.reverse()) { card.st[i] = st; card.hard[i] = hard; }
  }
  return out.sort((a, b) => b.v - a.v);
}

// '' = hold, 'hit' = cash at the target, 'cover' = cash and block.
export function cashIn(match, p, greed, tired) {
  const lines = p.card.complete(); if (!lines.length) return '';
  const falling = match.landing(p); const now = p.card.alive(); const after = p.card.alive(falling);
  if (falling.length && (after <= 3 || (after <= 6 && now - after >= 3))) return 'cover';
  const broken = lines.some((l) => l.some((i) => falling.includes(i) && !p.card.hard[i] && p.card.st[i] !== FREE));
  return lines.length >= greed || broken || tired || after <= 3 ? 'hit' : '';
}

export function takeTurn(match, p) {
  const m = p.mind; const { rng } = match;
  while (p.plays > 0 && p.rack.length) {
    const list = plays(match, p, m.skill > 0.4);
    if (!list.length) { if (!match.respin(p.id)) break; continue; }
    const at = rng.next() < 0.08 + (1 - m.skill) * 0.5 ? rng.int(0, list.length - 1) : 0;
    match.play(p.id, list[at].ball, list[at].cell);
  }
  if (!p.card.complete().length) { m.held = 0; return; }
  m.held += 1;
  let how = cashIn(match, p, m.greed, m.held > m.patience);
  if (how === 'cover' && rng.next() > 0.35 + m.skill * 0.6) how = 'hit';
  if (how) { match.slam(p.id, how === 'cover'); m.held = 0; }
}

// Who this rival looks at this turn. The page shows it.
export function chooseAim(match, p) {
  const { rng } = match; const list = match.rivals(p);
  if (!list.length) return -1;
  // most keep staring at the same card for a while
  if (match.canHit(p, p.aimAt) && rng.next() < 0.6) return p.aimAt;
  const kind = p.mind.aims;
  if (kind === 'weakest' && rng.next() < 0.5) return match.weakest(p);
  if (kind === 'leader') { const top = Math.max(...list.map((x) => x.kos)); return rng.pick(list.filter((x) => x.kos === top)).id; }
  if (kind === 'payback') { const from = p.inbox.map((e) => e.from).filter((id) => match.canHit(p, id)); if (from.length) return rng.pick(from); }
  return rng.pick(list).id;
}

const RATE = { knuckles: 3, corners: 3, stamp: 4, loophole: 3, hardhat: 3, marker: 3, rites: 3, belt: 2, salts: 2, tooth: 2 };
export function choosePerk(p, rng) {
  if (rng.next() > 0.3 + p.mind.skill * 0.6) return rng.int(0, p.offer.length - 1);
  let best = 0;
  p.offer.forEach((k, i) => { if ((RATE[k] || 1) > (RATE[p.offer[best]] || 1)) best = i; });
  return best;
}
