// The rivals. Each one picks a plan at the start of the turn and shows it; the plan is carried out blindly after you move.
import { KINDS } from './data.js';
import { STAY, MID, row, col } from './floor.js';

// How good the board is for p once the tiles have dropped. Higher is better.
function worth(f, p, me) {
  if (!me.alive) return -100;
  let v = 0;
  const late = new Set(f.next);
  const exits = f.exits(me.at).filter((i) => !late.has(i)).length;
  if (late.has(me.at)) v -= exits ? 3 : 40;
  v += Math.min(3, exits) * 1.6 - (Math.abs(row(me.at) - 2) + Math.abs(col(me.at) - 2)) * 0.5;
  if (me.at === MID) v += 2;
  for (const q of f.people) {
    if (q.id === p.id) continue;
    const was = p.floor.people[q.id].alive;
    if (was && !q.alive) v += q.id === 0 ? 12 : 8;
    else if (q.alive && late.has(q.at)) v += q.id === 0 ? 1.5 : 0.7;
    if (q.id === 0 && q.alive) v -= (Math.abs(row(me.at) - row(q.at)) + Math.abs(col(me.at) - col(q.at))) * 0.45; // they come for you
  }
  v += (me.bingos - p.bingos) * 5;
  return v;
}

const options = (p) => {
  const one = [[STAY], [0], [1], [2], [3]];
  if (KINDS[p.kind].steps < 2) return one;
  const two = []; for (const a of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) two.push([a, b]);
  return [...one, ...two];
};

// The board as it would look when it is p's turn, if you stay where you are and the rivals before p do what they planned.
function before(f, id) {
  const g = f.copy();
  for (const q of g.people.slice(1, id)) for (const s of q.plan) if (q.alive && !q.stun && s !== STAY) g.step(q, s);
  return g;
}

function choices(f, p) {
  const base = before(f, p.id); const list = [];
  if (!base.people[p.id].alive) return [{ plan: [STAY], v: 0 }];
  for (const plan of options(p)) {
    const g = base.copy(); const me = g.people[p.id]; let ok = true; const real = [];
    for (const s of plan) {
      if (s === STAY || !me.alive) continue;
      const m = g.way(me.at, s); if (m === null) { ok = false; break; } // nobody plans to walk into a hole or a wall
      real.push(m); g.step(me, m);
    }
    if (!ok) continue;
    if (me.alive) g.collapse();
    list.push({ plan: real.length ? real : [STAY], v: worth(g, { ...p, floor: base }, me) });
  }
  return list;
}

export function makePlans(f) {
  const skill = f.level.skill;
  for (const p of f.people) p.plan = [];
  for (const p of f.people.slice(1)) {
    if (!p.alive) continue;
    const list = choices(f, p);
    for (const c of list) c.v += (f.rng.next() - 0.5) * (1 - skill) * 9;
    p.ranked = list.sort((a, b) => b.v - a.v).map((c) => c.plan); p.plan = p.ranked[0] || [STAY];
  }
  // There is always a move that keeps you alive. If their plans leave none, the last ones to move think again.
  for (let guard = 0; guard < (f.hot.includes(f.you.at) ? 0 : 24) && !survivable(f); guard++) {
    const p = f.rng.pick(f.people.slice(1).filter((q) => q.alive)); const k = p.ranked.indexOf(p.plan);
    p.plan = p.ranked[k + 1] || [STAY];
  }
  for (const p of f.people) delete p.ranked;
}
// At least one move leaves you standing, on a tile you can still leave.
export function survivable(f) {
  let any = false;
  for (const d of [STAY, 0, 1, 2, 3]) {
    const g = f.peek(d); if (!g || !g.you.alive) continue;
    any = true; if (g.over === 'won' || !g.next.includes(g.you.at) || g.exits(g.you.at).some((i) => !g.next.includes(i))) return true;
  }
  return any && f.solids() < 7;
}
