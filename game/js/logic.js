// A run: five floors, one card each. The last one standing on a card goes up one floor.
// Seeded and driven only by commands (play, use, take), so the same seed and commands give the same run.
import { LEVELS, TOOLS, RULES, FIRST, NICK } from './data.js';
import { makeRng } from './rng.js';
import { Floor } from './floor.js';

export class Run {
  constructor({ seed, look = 1, level = 0, tools = {}, sentence = 0 }) {
    this.sentence = sentence;
    this.seed = seed; this.rng = makeRng(seed); this.look = look; this.tools = { ...tools }; this.rope = !!tools.rope;
    this.phase = 'floor'; // floor | pick | dead | out
    this.offer = null; this.kos = 0; this.bingos = 0; this.turns = 0; this.names = new Set(); this.log = []; // every command so far: enough to rebuild the run after a reload
    this.enter(level);
  }

  name() { let n; do n = this.rng.next() < 0.6 ? `${this.rng.pick(NICK)} ${this.rng.pick(FIRST)}` : this.rng.pick(FIRST); while (this.names.has(n) || n.length > 17); this.names.add(n); return n; }
  enter(i) {
    this.at = i; const L = LEVELS[i]; const h = this.sentence;
    this.level = h ? { ...L, skill: Math.min(1, L.skill + h * 0.12), drops: h > 2 ? L.drops.map((n) => n + 1) : L.drops } : L; this.phase = 'floor'; this.offer = null;
    const people = [{ kind: 'con', name: 'You', look: this.look, no: 0 }, ...L.rivals.map((kind) => ({ kind, name: kind === 'warden' ? 'The Warden' : this.name(), look: this.rng.int(1, 1e6), no: kind === 'warden' ? 1 : this.rng.int(2, 3124) }))];
    this.floor = new Floor({ level: this.level, rng: this.rng, people, tools: this.tools, rope: this.rope });
  }

  play(d) { if (this.phase !== 'floor' || !this.floor.play(d)) return false; this.log.push(d); this.after(); return true; }
  use(id, i) { if (this.phase !== 'floor' || !this.floor.use(id, i)) return false; this.log.push([id, i]); this.after(); return true; }
  after() {
    const f = this.floor; this.rope = f.rope;
    if (!f.over) return;
    this.kos += f.you.kos; this.bingos += f.you.bingos; this.turns += f.turn;
    if (f.over === 'dead') { this.phase = 'dead'; return; }
    if (this.at === LEVELS.length - 1) { this.phase = 'out'; return; }
    this.phase = 'pick';
    this.offer = this.rng.pickDistinct(Object.keys(TOOLS).filter((k) => TOOLS[k].active || !this.tools[k]), RULES.tools);
  }
  take(k) {
    if (this.phase !== 'pick' || !this.offer[k]) return false;
    this.log.push(`t${k}`);
    const id = this.offer[k]; this.tools[id] = (this.tools[id] || 0) + 1; if (id === 'rope') this.rope = true;
    this.enter(this.at + 1); return true;
  }
  // How many of the 3125 are still in the building, counting your card.
  get left() { return this.level.left - (this.floor.people.length - this.floor.alive().length); }

  // Plays a stored log again. Returns null when it does not fit (the rules changed since it was saved).
  static replay({ seed, look, sentence, log }) {
    const r = new Run({ seed, look, sentence });
    for (const a of log) { const ok = Array.isArray(a) ? r.use(a[0], a[1]) : typeof a === 'string' ? r.take(Number(a.slice(1))) : r.play(a); if (!ok) return null; }
    r.floor.events = []; return r.phase === 'floor' || r.phase === 'pick' ? r : null;
  }
}
