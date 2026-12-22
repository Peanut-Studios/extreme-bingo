// Draws the floor: the wall, the shaft, the tiles, the people, their plans, and everything that moves.
// Takes the events of a turn and plays them back as a timeline (`play`). Never changes the rules' state.
import { LEVELS, LETTERS, SIZE } from './data.js';
import { SOLID, HOLE, PILLAR, CELLS, STAY, row, col, to } from './floor.js';
import { canvas, concrete, crack, slab, paintWall } from './concrete.js';
import { drawFigure, FW, FH, FEET } from './figures.js';

export const W = 1280; export const H = 720;
export const TW = 140; export const TH = 92; const X0 = 290; const Y0 = 122; const THICK = 26; const GAP = 5;
const INK = '#100e0c'; const PAPER = '#ece4d2'; const ACCENT = '#f0b400'; const BLOOD = '#c2382c';
export const cx = (i) => X0 + (col(i) + 0.5) * TW; export const cy = (i) => Y0 + (row(i) + 0.5) * TH;
const ease = (t) => t * t * (3 - 2 * t); const clamp = (t) => Math.max(0, Math.min(1, t));

export class Scene {
  constructor(view) {
    this.view = view; this.c = view.getContext('2d'); this.k = 1; this.t = 0; this.draws = 0;
    this.shake = 0; this.shakeOn = true; this.level = 0; this.wall = null; this.offset = [0, 0];
    this.actors = []; this.tiles = []; this.falling = []; this.bits = []; this.dust = []; this.rings = []; this.words = []; this.queue = []; this.clock = 0; this.speed = 1;
    this.soft = canvas(64, 64); { const c = this.soft.getContext('2d'); const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(158,149,132,.9)'); g.addColorStop(0.5, 'rgba(140,132,116,.4)'); g.addColorStop(1, 'rgba(130,122,106,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
    this.sprites = new Map();
  }

  resize(scale, dpr) {
    const k = Math.min(2, scale * dpr); // above 1440p the picture is scaled up: 4K canvases cost a lot and show no more
    if (Math.abs(k - this.k) < 0.001 && this.wall) return;
    this.k = k; this.view.width = Math.round(W * k); this.view.height = Math.round(H * k); this.sprites.clear(); this.paint();
  }
  // bare = only the wall, for the title
  setLevel(i, bare = false) { if (this.level !== i || this.bare !== bare || !this.wall) { this.level = i; this.bare = bare; this.paint(); } }

  // ---------- pictures made once ----------
  sprite(key, w, h, draw) {
    let s = this.sprites.get(key);
    if (!s) { s = canvas(w * this.k, h * this.k); const c = s.getContext('2d'); c.scale(this.k, this.k); draw(c); s.w = w; s.h = h; this.sprites.set(key, s); }
    return s;
  }
  paint() {
    const L = LEVELS[this.level]; for (const key of [...this.sprites.keys()]) if (key.startsWith('tile')) this.sprites.delete(key);
    this.wall = canvas(W * this.k, H * this.k); const c = this.wall.getContext('2d'); c.scale(this.k, this.k);
    paintWall(c, W, H, L, this.level);
    c.fillStyle = 'rgba(10,9,8,.42)'; c.fillRect(0, 0, W, H);
    if (this.bare) return;
    // the rim of the shaft
    const x = X0 - 26; const y = Y0 - 54; const w = SIZE * TW + 52; const h = SIZE * TH + 92;
    c.save(); c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 30 * this.k; c.shadowOffsetY = 8 * this.k; c.fillStyle = INK; c.fillRect(x, y, w, h); c.restore();
    concrete(c, x, y, w, h, { base: '#6d685d', seed: 2 + this.level, grit: 0.7, pits: 1.4 });
    c.fillStyle = 'rgba(255,248,225,.2)'; c.fillRect(x, y, w, 4); c.fillStyle = 'rgba(8,7,5,.5)'; c.fillRect(x, y + h - 7, w, 7);
    c.font = "900 46px 'Big Shoulders Stencil'"; c.textAlign = 'center'; c.textBaseline = 'middle';
    LETTERS.forEach((l, i) => { c.fillStyle = 'rgba(16,14,12,.75)'; c.fillText(l, X0 + (i + 0.5) * TW + 2, Y0 - 25); c.fillStyle = ACCENT; c.fillText(l, X0 + (i + 0.5) * TW, Y0 - 27); });
    // the shaft: the far wall going down into the dark
    const sx = X0 - 8; const sw = SIZE * TW + 16; const sh = SIZE * TH + 16;
    c.save(); c.beginPath(); c.rect(sx, Y0 - 8, sw, sh); c.clip();
    concrete(c, sx, Y0 - 8, sw, 260, { base: '#48443c', seed: 9, grit: 0.8 });
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(sx, Y0 + 26 + i * 40, sw, 2); }
    let g = c.createLinearGradient(0, Y0 - 8, 0, Y0 + 235); g.addColorStop(0, 'rgba(6,5,4,.45)'); g.addColorStop(0.45, 'rgba(6,5,4,.86)'); g.addColorStop(1, '#060504'); c.fillStyle = g; c.fillRect(sx, Y0 - 8, sw, sh);
    g = c.createRadialGradient(W / 2, Y0 + 330, 10, W / 2, Y0 + 330, 360); g.addColorStop(0, `${L.light}2e`); g.addColorStop(1, `${L.light}00`); c.fillStyle = g; c.fillRect(sx, Y0 - 8, sw, sh);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(sx, Y0 - 8, 5, sh); c.fillRect(sx + sw - 5, Y0 - 8, 5, sh);
    c.restore();
    // hazard edge at the front
    c.save(); c.beginPath(); c.rect(x + 8, Y0 + SIZE * TH + 12, w - 16, 12); c.clip(); c.fillStyle = ACCENT; c.fillRect(x, Y0 + SIZE * TH + 12, w, 12); c.fillStyle = INK; for (let i = -1; i < w / 24 + 1; i++) { c.beginPath(); c.moveTo(x + i * 28, Y0 + SIZE * TH + 26); c.lineTo(x + i * 28 + 14, Y0 + SIZE * TH + 26); c.lineTo(x + i * 28 + 28, Y0 + SIZE * TH + 10); c.lineTo(x + i * 28 + 14, Y0 + SIZE * TH + 10); c.fill(); } c.globalAlpha = 0.35; c.fillStyle = INK; c.fillRect(x, Y0 + SIZE * TH + 12, w, 12); c.restore();
  }

  // state: '' solid, hot = drops this turn, next = drops next turn, later, gold = bingo tile
  tile(i, state) {
    const w = TW - GAP; const h = TH - GAP;
    return this.sprite(`tile${i}${state}`, w, h + THICK, (c) => {
      const base = { hot: '#9c3226', gold: '#e0a800' }[state] || '#8f897b';
      concrete(c, 0, h - 1, w, THICK + 1, { base: { hot: '#5a1d16', gold: '#8c6500' }[state] || '#4d4941', seed: i % 7, k: 0.7 });
      const g = c.createLinearGradient(0, h, 0, h + THICK); g.addColorStop(0, 'rgba(0,0,0,.15)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); c.fillStyle = g; c.fillRect(0, h, w, THICK);
      concrete(c, 0, 0, w, h, { base, seed: i, grit: 0.5, pits: 1.6, k: 0.8 });
      if (state === 'next') { // hazard stripes around the edge
        c.save(); c.beginPath(); c.rect(0, 0, w, h); c.rect(10, 10, w - 20, h - 20); c.clip('evenodd'); c.fillStyle = ACCENT; c.fillRect(0, 0, w, h); c.fillStyle = INK; for (let x = -h; x < w; x += 22) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 11, h); c.lineTo(x + h + 11, 0); c.lineTo(x + h, 0); c.fill(); } c.restore();
        c.fillStyle = 'rgba(16,14,12,.5)'; c.fillRect(10, 10, w - 20, 2); c.fillRect(10, 10, 2, h - 20);
      }
      if (state === 'later') { c.strokeStyle = 'rgba(236,228,210,.75)'; c.lineWidth = 3; c.setLineDash([7, 6]); c.strokeRect(8, 8, w - 16, h - 16); c.setLineDash([]); }
      if (state === 'hot') { for (let n = 0; n < 5; n++) crack(c, w * (0.12 + n * 0.19), h * (n % 2 ? 0.1 : 0.9), h * 0.95, n % 2 ? 1.2 : -1.3, i * 7 + n, 3.4); c.strokeStyle = '#ff8d7d'; c.lineWidth = 3; c.strokeRect(3, 3, w - 6, h - 6); }
      c.fillStyle = 'rgba(255,248,225,.3)'; c.fillRect(0, 0, w, 3); c.fillStyle = 'rgba(8,7,5,.45)'; c.fillRect(0, h - 3, w, 3);
      const n = this.num[i]; const pad = state === 'next' ? 15 : 9;
      c.font = "900 38px 'Big Shoulders'"; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = state === 'hot' ? '#ffd9cf' : 'rgba(16,14,12,.86)'; c.fillText(n, pad, pad - 1);
      if (state === 'gold') { c.font = "900 25px 'Big Shoulders Stencil'"; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('BINGO', w - 9, h - 10); c.strokeStyle = PAPER; c.lineWidth = 4; c.strokeRect(3, 3, w - 6, h - 6); }
    });
  }
  pillar() { return this.sprite('tilePillar', 104, 106, (c) => { concrete(c, 2, 58, 100, 46, { base: '#5d584e', seed: 4, k: 0.8 }); const g = c.createLinearGradient(2, 0, 102, 0); g.addColorStop(0, 'rgba(255,240,210,.12)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(2, 58, 100, 46); concrete(c, 2, 2, 100, 58, { base: '#77715f', seed: 6, k: 0.8 }); c.strokeStyle = INK; c.lineWidth = 3.5; c.strokeRect(2, 2, 100, 102); c.strokeRect(2, 2, 100, 57); c.fillStyle = 'rgba(255,248,225,.25)'; c.fillRect(4, 4, 96, 3); c.strokeStyle = 'rgba(12,10,8,.55)'; c.lineWidth = 9; c.beginPath(); c.moveTo(38, 18); c.lineTo(66, 44); c.moveTo(66, 18); c.lineTo(38, 44); c.stroke(); }); }
  figure(a, dead = false) { return this.sprite(`fig${a.key}${dead}`, FW, FH, (c) => drawFigure(c, { ...a, dead })); }

  // ---------- a new card ----------
  start(floor, suit) {
    this.floor = floor; this.num = floor.num; this.suit = suit; this.queue = []; this.clock = 0; this.falling = []; this.bits = []; this.dust = []; this.rings = []; this.words = [];
    for (const key of [...this.sprites.keys()]) if (/^(tile|fig)/.test(key)) this.sprites.delete(key);
    this.actors = floor.people.map((p) => ({ id: p.id, key: `${p.id}/${p.look.seed}`, look: p.look, kind: p.kind, suit: p.id ? null : suit, label: p.id ? String(p.no) : 'YOU', at: p.at, x: cx(p.at), y: cy(p.at), z: 700 + p.id * 130, alive: true, stun: 0, hit: 0, dx: 0, dy: 0 }));
    this.tiles = floor.st.map((s) => ({ s, gone: 0 })); this.mark(floor);
    for (const a of this.actors) this.tween(a, { z: 0 }, 0.42 + a.id * 0.06, a.id * 0.05, (t) => t * t, () => { this.puff(a.x, a.y + 18, 7); this.shake = Math.max(this.shake, 4); this.on('land', { id: a.id }); });
    this.clock = 0.8;
  }
  // Copies what the marks on the tiles should be. Called when the timeline reaches the new turn.
  mark(f) { this.hot = new Set(f.hot); this.next = new Set(f.next); this.later = new Set(f.tools.inside ? f.later : []); this.gold = f.gold(); this.st = f.st.slice(); }
  // Puts everything where the rules say it is.
  sync() { for (const a of this.actors) { const p = this.floor.people[a.id]; a.alive = p.alive; a.at = p.at; if (p.alive) { a.x = cx(p.at); a.y = cy(p.at); a.z = 0; } a.stun = 0; a.dx = 0; a.dy = 0; } this.mark(this.floor); this.tiles = this.floor.st.map((s) => ({ s, gone: 0 })); }

  // ---------- the timeline ----------
  on() {} // main.js listens here: (what, event) at the moment it is seen
  at(t, fn) { this.queue.push({ t: this.clock + t, fn }); }
  tween(o, goal, dur, delay = 0, curve = ease, done = null) { const q = { o, goal, dur, curve, done, t: -delay, from: null }; (this.tweens ||= []).push(q); return q; }
  get idle() { return !this.queue.length && this.clock <= 0 && !(this.tweens || []).length; }

  play(events, after) {
    let t = 0; const A = this.actors; const add = (fn) => { const w = t; this.queue.push({ t: w, fn }); };
    let lastMoved = new Set(); let chain = 0; this.clock = 0;
    for (const e of events) {
      if (e.type !== 'shoved') { t += chain; chain = 0; lastMoved = new Set(); }
      switch (e.type) {
        case 'step': case 'leap': {
          const leap = e.type === 'leap'; const d = leap ? 0.3 : 0.17;
          add(() => { const a = A[e.id]; a.at = e.to; this.tween(a, { x: cx(e.to), y: cy(e.to), dx: 0, dy: 0 }, d); this.hop(a, leap ? 62 : 14, d); this.on(e.type, e); if (leap) this.puff(a.x, a.y + 18, 5); }); t += d + 0.08; break;
        }
        case 'jump': add(() => { const a = A[e.id]; a.at = e.to; this.tween(a, { x: cx(e.to), y: cy(e.to) }, 0.4); this.hop(a, 120, 0.4); this.on('jump', e); }); t += 0.48; break;
        case 'shove': {
          add(() => { const a = A[e.id]; const r = [[0, -1], [1, 0], [0, 1], [-1, 0]][e.dir]; const m = e.leap ? 1.25 : 0.42; if (e.leap) this.hop(a, 56, 0.24); this.tween(a, { dx: r[0] * TW * m, dy: r[1] * TH * m }, e.leap ? 0.22 : 0.1, 0, (q) => q * q); this.at(e.leap ? 0.2 : 0.09, () => { const b = A[e.to]; b.hit = 1; this.shake = Math.max(this.shake, e.id === 0 || e.to === 0 ? 9 : 4); this.puff(b.x, b.y - 24, 6); this.on('shove', e); this.tween(a, { dx: 0, dy: 0 }, 0.16, 0.02); }); });
          t += e.leap ? 0.22 : 0.11; break;
        }
        case 'shoved': {
          if (lastMoved.has(e.id)) { t += chain; lastMoved = new Set(); } lastMoved.add(e.id);
          add(() => { const a = A[e.id]; a.at = e.to; this.tween(a, { x: cx(e.to), y: cy(e.to) }, 0.15, 0, (q) => 1 - (1 - q) ** 2); this.on('shoved', e); }); chain = 0.16; break;
        }
        case 'stun': add(() => { const a = A[e.id]; a.stun = 1; a.hit = 1; this.word(a.x, a.y - 92, 'WINDED', 'loses the move', PAPER, 0.8); this.on('stun', e); }); t += 0.28; break;
        case 'braced': add(() => { const a = A[0]; a.hit = 1; this.word(a.x, a.y - 92, 'BRACED', '', ACCENT, 0.8); this.on('stun', e); }); t += 0.28; break;
        case 'bump': add(() => { const a = A[e.id]; const r = [[0, -1], [1, 0], [0, 1], [-1, 0]][e.dir]; this.tween(a, { dx: r[0] * 24, dy: r[1] * 18 }, 0.07); this.tween(a, { dx: 0, dy: 0 }, 0.1, 0.08); this.on('bump', e); }); t += 0.2; break;
        case 'fall': add(() => { const a = A[e.id]; a.falls = e.how === 'drop' ? -0.05 : 0; a.alive = false; this.falling.push(a); this.on('fall', e); if (e.id === 0) this.shake = 22; if (e.by === 0) this.word(cx(e.at), cy(e.at) - 40, 'KO', '', ACCENT, 1.1); }); t += e.how === 'pit' ? 0.4 : 0.05; break;
        case 'climb': add(() => { const a = A[0]; this.falling = this.falling.filter((x) => x !== a); a.falls = undefined; a.alive = true; a.x = cx(e.at); a.y = cy(e.at); a.at = e.at; a.z = -90; this.tween(a, { z: 0 }, 0.5); this.word(a.x, a.y - 92, 'NOT YET', 'the rope held', ACCENT, 1.3); this.on('climb', e); }); t += 0.6; break;
        case 'swap': add(() => { const a = A[0]; const b = A[e.id]; const [ax, ay, aa] = [a.x, a.y, a.at]; a.at = b.at; b.at = aa; this.hop(a, 44, 0.3); this.hop(b, 44, 0.3); this.tween(a, { x: b.x, y: b.y }, 0.3); this.tween(b, { x: ax, y: ay }, 0.3); this.on('swap', e); }); t += 0.36; break;
        case 'tool': add(() => { this.on('tool', e); if (e.tool === 'cement') { this.st[e.at] = SOLID; this.tiles[e.at] = { s: SOLID, gone: 0, grow: 0 }; this.tween(this.tiles[e.at], { grow: 1 }, 0.35); this.gold = this.floor.gold(); this.puff(cx(e.at), cy(e.at), 12); } if (e.tool === 'whiteout') { this.hot.delete(e.at); this.puff(cx(e.at), cy(e.at), 8); } if (e.tool === 'ball') { this.next.delete(e.at); this.hot.add(e.at); this.shake = 8; this.chips(cx(e.at), cy(e.at), 12); } if (e.tool === 'flash') { this.flash = 1; for (const a of A) if (a.id && a.alive) { a.stun = 1; a.hit = 1; } } }); t += 0.3; break;
        case 'bingo': {
          t += 0.05;
          add(() => { const a = A[e.id]; this.shake = 20; this.line = { cells: e.line, t: 1 }; this.rings.push({ x: a.x, y: a.y, t: 0, big: 2, color: '240,180,0' }, { x: a.x, y: a.y, t: -0.16, big: 1, color: '236,228,210' }); this.chips(a.x, a.y, 26, 1.2); this.on('bingo', e); }); t += 0.42; break;
        }
        case 'drop': {
          t += 0.1;
          add(() => { this.on('drop', e); this.shake = Math.max(this.shake, 8 + e.cells.length * 2); e.cells.forEach((i, n) => { const q = this.tiles[i]; q.state = this.gold.has(i) ? 'gold' : 'hot'; q.gone = 0.0001; q.wait = n * 0.05; this.st[i] = HOLE; this.chips(cx(i), cy(i) + 20, 9); this.puff(cx(i), cy(i) + 26, 6); }); });
          t += 0.14; break;
        }
        case 'turn': t += 0.32; add(() => { for (const a of A) a.stun = 0; this.mark(this.floor); for (const i of e.fresh || []) { this.tiles[i].stamp = 1; this.tween(this.tiles[i], { stamp: 0 }, 0.28); } this.on('turn', e); }); t += 0.18; break;
        default: add(() => this.on(e.type, e));
      }
    }
    this.queue.push({ t: t + chain, fn: () => { if (after) after(); } });
  }
  hop(a, h, dur) { a.hopH = h; a.hop = 0; this.tween(a, { hop: 1 }, dur, 0, (q) => q, () => { a.hop = undefined; this.puff(a.x, a.y + 20, 2, 0.6); }); }

  // ---------- particles ----------
  puff(x, y, n, power = 1) { for (let i = 0; i < n && this.dust.length < 300; i++) { const a = Math.random() * 7; const v = (10 + Math.random() * 60) * power; this.dust.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 10, r: (3 + Math.random() * 9) * power ** 0.5, life: 0.4 + Math.random() * 0.7, max: 1.1 }); } }
  chips(x, y, n, power = 1) { for (let i = 0; i < n && this.bits.length < 260; i++) { const a = -Math.PI * Math.random(); const v = (60 + Math.random() * 240) * power; this.bits.push({ x: x + (Math.random() - 0.5) * 60, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 7, vr: (Math.random() - 0.5) * 16, s: 2 + Math.random() * 6, life: 0.5 + Math.random() * 0.6, color: ['#8f897b', '#4b4740', '#6a665d'][i % 3] }); } }
  word(x, y, text, small, color, dur = 1) { this.words.push({ x, y, text, small, color, t: 0, dur }); }
  jolt(n) { this.shake = Math.min(26, Math.max(this.shake, n)); }

  // ---------- each frame ----------
  busy() { return !this.idle || this.shake > 0 || this.falling.length + this.bits.length + this.dust.length + this.rings.length + this.words.length > 0 || this.actors.some((a) => a.hit > 0) || this.tiles.some((q) => q.gone > 0 && q.gone < 1) || !!this.line || this.flash > 0; }
  update(dt0) {
    const dt = dt0 * this.speed; this.t += dt0;
    if (this.queue.length) { this.clock += dt; for (let guard = 0; guard < 200; guard++) { const n = this.queue.findIndex((q) => q.t <= this.clock); if (n < 0) break; const [q] = this.queue.splice(this.first(), 1); q.fn(); } if (!this.queue.length) this.clock = 0; } else this.clock = Math.max(0, this.clock - dt);
    const tw = this.tweens || []; this.tweens = [];
    const keep = tw.filter((q) => { q.t += dt; if (q.t < 0) return true; if (!q.from) q.from = Object.fromEntries(Object.keys(q.goal).map((g) => [g, q.o[g] || 0])); const v = q.curve(clamp(q.t / q.dur)); for (const g of Object.keys(q.goal)) q.o[g] = q.from[g] + (q.goal[g] - q.from[g]) * v; if (q.t < q.dur) return true; if (q.done) q.done(); return false; });
    this.tweens = keep.concat(this.tweens);
    this.shake = Math.max(0, this.shake - dt * 40); if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.4);
    for (const a of this.actors) a.hit = Math.max(0, a.hit - dt * 4);
    for (const a of this.falling) a.falls += dt; this.falling = this.falling.filter((a) => a.falls < 1.1);
    for (const q of this.tiles) if (q.gone > 0 && q.gone < 1) { if (q.wait > 0) q.wait -= dt; else q.gone = Math.min(1, q.gone + dt * 1.25); }
    if (this.line) { this.line.t -= dt * 1.1; if (this.line.t <= 0) this.line = null; }
    for (const d of this.dust) { d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - Math.min(1, dt * 2.4); d.vy *= 1 - Math.min(1, dt * 2); d.r += dt * 9; } this.dust = this.dust.filter((d) => d.life > 0);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt; b.r += b.vr * dt; } this.bits = this.bits.filter((b) => b.life > 0);
    for (const r of this.rings) r.t += dt * 1.7; this.rings = this.rings.filter((r) => r.t < 1);
    for (const q of this.words) q.t += dt / q.dur; this.words = this.words.filter((q) => q.t < 1);
  }
  first() { let m = 0; this.queue.forEach((q, i) => { if (q.t < this.queue[m].t) m = i; }); return m; }

  // look = { can: [cells you can go to], hover: cell, peek: Floor after that move, plans: true, danger, picking: [cells], who: id }
  draw(look = {}) {
    const c = this.c; const k = this.k; this.draws += 1;
    const amp = this.shakeOn ? this.shake : 0; const sx = (Math.random() - 0.5) * amp; const sy = (Math.random() - 0.5) * amp; this.offset = [sx, sy];
    c.setTransform(1, 0, 0, 1, 0, 0); if (this.wall) c.drawImage(this.wall, 0, 0);
    if (!this.floor) { this.lamp(c, k); return; }
    c.setTransform(k, 0, 0, k, sx * k, sy * k);
    const img = (s, x, y, w = s.w, h = s.h) => c.drawImage(s, x, y, w, h);
    const w = TW - GAP; const h = TH - GAP;
    // 1. what is falling, below everything
    c.save(); c.beginPath(); c.rect(X0 - 8, Y0 - 70, SIZE * TW + 16, SIZE * TH + 78); c.clip();
    for (let i = 0; i < CELLS; i++) {
      const q = this.tiles[i]; if (!(q.gone > 0 && q.gone < 1)) continue;
      const t = q.gone; const s = 1 - t * 0.5; const s2 = this.tile(i, q.state); c.save(); c.translate(cx(i), cy(i) + t * t * 230 + t * 10); c.rotate((i % 2 ? 1 : -1) * t * 0.35); c.scale(s, s); c.globalAlpha = 1 - t; img(s2, -w / 2, -h / 2); c.restore();
    }
    for (const a of this.falling) { const t = Math.max(0, a.falls); const s = Math.max(0.12, 0.95 - t * 0.7); c.save(); c.translate(a.x + a.dx, a.y + 10 + t * t * 260); c.rotate((a.id % 2 ? 1 : -1) * t * 3.4); c.scale(s, s); c.globalAlpha = clamp(1.15 - t); img(this.figure(a, true), -FW / 2, -FEET + 46); c.restore(); }
    c.restore();
    // 2. the tiles
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 7);
    for (let i = 0; i < CELLS; i++) {
      const q = this.tiles[i]; if (this.st[i] === HOLE) continue;
      const hot = this.hot.has(i); const state = this.st[i] === PILLAR ? '' : this.gold.has(i) && !hot ? 'gold' : hot ? 'hot' : this.next.has(i) ? 'next' : this.later.has(i) ? 'later' : '';
      let x = cx(i) - w / 2; let y = cy(i) - h / 2; if (hot) { x += Math.sin(this.t * 31 + i) * 0.9; y += 3 + Math.cos(this.t * 27 + i * 2) * 0.7; }
      if (q.grow !== undefined && q.grow < 1) y += (1 - q.grow) * 60;
      img(this.tile(i, state), x, y);
      if (hot) { c.fillStyle = `rgba(255,120,90,${pulse * 0.16})`; c.fillRect(x, y, w, h); if (this.gold.has(i)) { c.fillStyle = ACCENT; c.font = "900 25px 'Big Shoulders Stencil'"; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('BINGO', x + w - 9, y + h - 10); } }
      if (q.stamp > 0) { c.fillStyle = `rgba(240,180,0,${q.stamp * 0.7})`; c.fillRect(x, y, w, h); }
      if (this.line && this.line.cells.includes(i)) { c.fillStyle = `rgba(240,180,0,${this.line.t * 0.8})`; c.fillRect(x, y, w, h); }
    }
    if (this.line) for (const i of this.line.cells) if (this.st[i] === HOLE) { c.strokeStyle = `rgba(240,180,0,${this.line.t})`; c.lineWidth = 7; c.strokeRect(cx(i) - w / 2 + 5, cy(i) - h / 2 + 5, w - 10, h - 10); }
    // where you can go
    const bracket = (i, color, lw, inset = 5) => { const x = cx(i) - w / 2 + inset; const y = cy(i) - h / 2 + inset; const a = w - inset * 2; const b = h - inset * 2; const n = 20; c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); for (const [px, py, qx, qy] of [[x, y, 1, 1], [x + a, y, -1, 1], [x, y + b, 1, -1], [x + a, y + b, -1, -1]]) { c.moveTo(px + qx * n, py); c.lineTo(px, py); c.lineTo(px, py + qy * n); } c.stroke(); };
    for (const i of look.can || []) if (i !== look.hover) { bracket(i, INK, 9); bracket(i, PAPER, 5); }
    for (const i of look.picking || []) { c.fillStyle = `rgba(240,180,0,${0.16 + pulse * 0.2})`; c.fillRect(cx(i) - w / 2, cy(i) - h / 2, w, h); bracket(i, INK, 10); bracket(i, ACCENT, 6); }
    if (look.hover >= 0) { c.fillStyle = 'rgba(236,228,210,.3)'; c.fillRect(cx(look.hover) - w / 2, cy(look.hover) - h / 2, w, h); c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(cx(look.hover) - w / 2 + 5, cy(look.hover) - h / 2 + 5, w - 10, h - 10); c.strokeStyle = PAPER; c.lineWidth = 5; c.strokeRect(cx(look.hover) - w / 2 + 5, cy(look.hover) - h / 2 + 5, w - 10, h - 10); }
    // 3. people and pillars, back to front
    const stand = this.actors.filter((a) => a.alive).map((a) => ({ y: a.y + a.dy, a }));
    for (let i = 0; i < CELLS; i++) if (this.st[i] === PILLAR) stand.push({ y: cy(i), i });
    for (const { a, i } of stand.sort((p, q) => p.y - q.y)) {
      if (!a) { img(this.pillar(), cx(i) - 52, cy(i) + 38 - 106); continue; }
      const hop = a.hop !== undefined ? Math.sin(a.hop * Math.PI) * a.hopH : 0; const z = a.z + hop; const x = a.x + a.dx; const y = a.y + a.dy + 26; const big = a.kind === 'warden' ? 0.98 : a.kind === 'bruiser' || a.kind === 'slab' ? 0.92 : 0.84;
      const sh = Math.max(0.3, 1 - Math.abs(z) / 260); c.fillStyle = `rgba(0,0,0,${0.5 * sh})`; c.beginPath(); c.ellipse(x, y - 1, 36 * big * sh, 11 * sh, 0, 0, 7); if (z >= 0) c.fill();
      const j = a.hit * 5; c.save(); c.translate(x + (Math.random() - 0.5) * j, y - z); if (a.id === look.who || (look.hover >= 0 && a.at === look.hover)) c.scale(1.05, 1.05);
      c.scale(big, big); if (a.hit > 0) c.rotate((a.id % 2 ? 1 : -1) * a.hit * 0.12); img(this.figure(a), -FW / 2, -FEET);
      if (a.stun) { c.strokeStyle = ACCENT; c.lineWidth = 3.500; for (let n = 0; n < 3; n++) { const q = this.t * 5 + n * 2.1; const px = Math.cos(q) * 30; const py = -124 + Math.sin(q) * 8; c.beginPath(); c.moveTo(px - 5, py); c.lineTo(px + 5, py); c.moveTo(px, py - 5); c.lineTo(px, py + 5); c.stroke(); } }
      c.restore();
    }
    // 4. what the rivals are about to do
    if (look.plans && !look.peek) for (const p of this.floor.people) if (p.id && p.alive) this.plan(c, p, look);
    if (look.peek) this.peek(c, look);
    else if (look.danger) this.tag(c, cx(this.floor.you.at), cy(this.floor.you.at) + 34, look.danger, BLOOD, PAPER, 0.9 + pulse * 0.1);
    // 5. everything in the air
    c.lineJoin = 'miter'; for (const r of this.rings) { if (r.t < 0) continue; const q = 1 - (1 - r.t) ** 3; c.strokeStyle = `rgba(${r.color},${(1 - r.t) * 0.9})`; c.lineWidth = 26 * (1 - r.t) * r.big; const a = 420 * q * (0.6 + r.big * 0.3); c.strokeRect(r.x - a, r.y - a * 0.66, a * 2, a * 1.32); }
    for (const d of this.dust) { c.globalAlpha = Math.min(0.6, (d.life / d.max) * 0.7); const s = d.r * 3.4; c.drawImage(this.soft, d.x - s / 2, d.y - s / 2, s, s); } c.globalAlpha = 1;
    for (const q of this.bits) { c.save(); c.globalAlpha = Math.min(1, q.life * 3); c.translate(q.x, q.y); c.rotate(q.r); c.fillStyle = q.color; c.fillRect(-q.s / 2, -q.s / 2, q.s, q.s * 0.8); c.restore(); }
    for (const q of this.words) { const pop = q.t < 0.12 ? 2 - q.t / 0.12 : 1; c.save(); c.globalAlpha = Math.min(1, (1 - q.t) * 3); c.translate(q.x, q.y - q.t * 24); c.rotate(-0.06); c.scale(pop, pop); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 10; c.font = `900 ${q.text.length < 4 ? 66 : 38}px 'Big Shoulders Stencil'`; c.strokeText(q.text, 0, 0); c.fillStyle = q.color; c.fillText(q.text, 0, 0); if (q.small) { c.font = "800 18px 'Big Shoulders'"; c.lineWidth = 6; c.strokeText(q.small, 0, 20); c.fillStyle = PAPER; c.fillText(q.small, 0, 20); } c.restore(); }
    this.lamp(c, k); if (this.flash > 0) { c.fillStyle = `rgba(255,252,240,${this.flash})`; c.fillRect(0, 0, W, H); }
  }
  // the swinging work light
  lamp(c, k) {
    c.setTransform(k, 0, 0, k, 0, 0); const a = 0.05 + Math.sin(this.t * 13) * 0.006 + (Math.sin(this.t * 0.7) > 0.985 ? -0.03 : 0); const swing = Math.sin(this.t * 0.8) * 60;
    c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = Math.max(0, a) * 2; c.fillStyle = LEVELS[this.level].light; c.beginPath(); c.moveTo(610, 40); c.lineTo(670, 40); c.lineTo(1010 + swing, 720); c.lineTo(270 + swing, 720); c.closePath(); c.fill(); c.restore();
  }

  // An arrow for every step of a plan: yellow for a move, red for a shove.
  plan(c, p, look) {
    let at = p.at; const dim = look.who > 0 && look.who !== p.id; c.globalAlpha = dim ? 0.3 : 1;
    p.plan.forEach((m) => {
      if (m === STAY) return;
      const d = m % 4; const leap = m > 3; const t = to(at, d, leap ? 2 : 1); if (t < 0) return;
      const q = this.floor.who(t); const hit = q && q.id !== p.id; const r = [[0, -1], [1, 0], [0, 1], [-1, 0]][d];
      const mx = (cx(at) + cx(t)) / 2; const my = (cy(at) + cy(t)) / 2; const len = d % 2 ? 27 : 23; const lift = leap ? 34 : 0;
      const color = hit ? (q.id === 0 ? BLOOD : '#d8604f') : ACCENT; c.lineJoin = 'round'; c.lineCap = 'butt';
      c.save(); c.translate(mx, my - (leap && d % 2 ? 6 : 0)); c.rotate(Math.atan2(r[1], r[0]));
      const shaft = () => { c.beginPath(); if (leap) { c.moveTo(-len - 24, 0); c.quadraticCurveTo(0, d === 3 || d === 0 ? lift : -lift, len + 14, 0); } else { c.moveTo(-len, 0); c.lineTo(len - 10, 0); } };
      const head = (e) => { const x = leap ? len + 12 : len - 12; c.beginPath(); c.moveTo(x - e, -14 - e); c.lineTo(x + 20 + e * 1.4, 0); c.lineTo(x - e, 14 + e); c.closePath(); };
      c.strokeStyle = INK; c.lineWidth = hit ? 21 : 17; shaft(); c.stroke(); c.fillStyle = INK; head(5); c.fill(); c.strokeStyle = color; c.lineWidth = hit ? 12 : 8; shaft(); c.stroke(); c.fillStyle = color; head(0); c.fill(); c.restore();
      at = t;
    });
    // the order they move in
    const x = cx(p.at) + 40; const y = cy(p.at) - 66; const hits = this.hitsYou(p);
    c.fillStyle = INK; c.beginPath(); c.arc(x, y, 15, 0, 7); c.fill(); c.fillStyle = hits ? BLOOD : PAPER; c.beginPath(); c.arc(x, y, 11.5, 0, 7); c.fill(); c.fillStyle = hits ? PAPER : INK; c.font = "900 17px 'Big Shoulders'"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.order(p), x, y + 1);
    c.globalAlpha = 1;
  }
  order(p) { return this.floor.people.filter((q) => q.id && q.alive && q.id <= p.id).length; }
  hitsYou(p) { let at = p.at; for (const m of p.plan) { if (m === STAY) continue; at = to(at, m % 4, m > 3 ? 2 : 1); if (at === this.floor.you.at) return true; } return false; }

  tag(c, x, y, text, bg, fg, s = 1) { c.save(); c.translate(x, y); c.scale(s, s); c.font = "900 21px 'Big Shoulders'"; const w = c.measureText(text).width + 18; c.fillStyle = INK; c.fillRect(-w / 2 - 3, -16, w + 6, 32); c.fillStyle = bg; c.fillRect(-w / 2, -13, w, 26); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 1.500); c.restore(); }
  // The end of the turn if you make this move: ghosts where people end up, and a tag on everybody who falls.
  peek(c, look) {
    const g = look.peek; const f = this.floor;
    for (const p of g.people) {
      const was = f.people[p.id]; if (!was.alive) continue; const a = this.actors[p.id];
      if (p.at !== was.at) { c.strokeStyle = INK; c.lineWidth = 9; c.setLineDash([9, 7]); c.beginPath(); c.moveTo(cx(was.at), cy(was.at) + 14); c.lineTo(cx(p.at), cy(p.at) + 14); c.stroke(); c.strokeStyle = p.id ? PAPER : ACCENT; c.lineWidth = 4; c.stroke(); c.setLineDash([]); if (p.alive) { c.globalAlpha = 0.55; const s = 0.78; c.drawImage(this.figure(a), cx(p.at) - FW * s / 2, cy(p.at) + 26 - FEET * s, FW * s, FH * s); c.globalAlpha = 1; } }
    }
    for (const p of g.people) { const was = f.people[p.id]; if (was.alive && !p.alive) this.tag(c, cx(p.at), cy(p.at) + (p.id ? 30 : 6), p.id ? 'FALLS' : 'YOU FALL', p.id ? ACCENT : BLOOD, p.id ? INK : PAPER, p.id ? 1 : 1.25); }
  }
}
