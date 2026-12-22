// The wall of rivals and everything that flies: two canvases, one under and one over the interface.
// It only draws. main.js hands it the match and its events. All positions are in the 1280x720 stage.
import { paintWall, concrete, slab, crack, canvas } from './concrete.js';
import { drawMug, makeLook } from './mugs.js';
import { LEVELS } from './data.js';
import { MARK, SLAB, FREE } from './card.js';

export const W = 1280; export const H = 720;
export const CARD = { x: 437, y: 146, w: 406, cell: 74, gap: 5, pad: 8, head: 32 };
export const cellAt = (i) => ({ x: CARD.x + CARD.pad + (i % 5) * (CARD.cell + CARD.gap) + CARD.cell / 2, y: CARD.y + CARD.pad + CARD.head + Math.floor(i / 5) * (CARD.cell + CARD.gap) + CARD.cell / 2 });
// The rest of the room hangs at the outside, your own table next to your card: 3 rivals on each side.
const WALLS = [{ x: 8, y: 60, w: 204, h: 650 }, { x: 1068, y: 60, w: 204, h: 650 }];
const SEATS = 6; const BIG = 0.66;
const PAPER = '#cfc5b0'; const INK = '#100e0c'; const ACCENT = '#f0b400';

// The biggest tile that fits n tiles on one wall.
function grid(n, wall) {
  let best = { w: 0 };
  for (let cols = 1; cols <= 8; cols++) {
    const rows = Math.ceil(n / cols); const gap = 5;
    const w = Math.min((wall.w - gap * (cols - 1)) / cols, ((wall.h - gap * (rows - 1)) / rows) * 0.66, 62);
    if (w > best.w) best = { w, h: w / 0.66, cols, rows, gap };
  }
  return best;
}

export class Scene {
  constructor(back, front) {
    this.back = back; this.front = front; this.b = back.getContext('2d'); this.f = front.getContext('2d');
    this.t = 0; this.draws = 0; this.used = true; this.k = 1; this.shake = 0; this.shakeOn = true;
    this.tiles = []; this.shots = []; this.dust = []; this.bits = []; this.rings = []; this.words = [];
    this.soft = canvas(64, 64); { const c = this.soft.getContext('2d'); const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(158,149,132,.9)'); g.addColorStop(0.5, 'rgba(140,132,116,.4)'); g.addColorStop(1, 'rgba(130,122,106,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
    this.level = 0; this.wall = null; this.ambient = 0; this.press = 0; this.inset = 0; this.insetTo = 0;
    this.chunks = [1, 2, 3, 4].map((s) => { const cv = canvas(48, 48); const c = cv.getContext('2d'); c.beginPath(); c.moveTo(6, 12); c.lineTo(24, 3); c.lineTo(43, 10); c.lineTo(45, 32); c.lineTo(30, 45); c.lineTo(8, 38); c.closePath(); c.clip(); slab(c, 0, 0, 48, 48, s); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); return cv; });
  }

  resize(scale, dpr) {
    const k = Math.min(2, scale * dpr); // above 1440p the walls are scaled up: 4K canvases cost a lot and show no more
    if (Math.abs(k - this.k) < 0.001 && this.wall) return;
    this.k = k;
    for (const cv of [this.back, this.front]) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    this.paint();
    for (const t of this.tiles) t.dirty = true;
  }

  setLevel(i) { if (this.level !== i || !this.wall) { this.level = i; this.paint(); } }
  paint() {
    this.sides = [0, 1].map((i) => { const cv = canvas(100 * this.k, H * this.k); const c = cv.getContext('2d'); c.scale(this.k, this.k); for (let y = 0; y < 5; y++) slab(c, 0, y * 144, 100, 144, 3 + y + i * 5, { base: '#4f4b44' }); return cv; });
    this.wall = canvas(W * this.k, H * this.k); const c = this.wall.getContext('2d'); c.scale(this.k, this.k); paintWall(c, W, H, LEVELS[this.level], this.level);
  }

  // The side walls move in every round and never go back.
  closeIn(to) { this.insetTo = to; }

  // ---------- tiles ----------
  start(match, looks, me) {
    this.match = match; this.me = match.players[me];
    this.shots = []; this.dust = []; this.bits = []; this.rings = []; this.words = []; this.inset = 0; this.insetTo = 0;
    this.tiles = match.players.filter((p) => p !== this.me).map((p) => ({ p, look: looks[p.id], x: 640, y: -200, w: 50, h: 76, tx: 0, ty: 0, tw: 50, th: 76, dirty: true, cv: null, bump: 0, hit: 0, gone: false, side: 0, big: false }));
    this.byId = {}; for (const t of this.tiles) this.byId[t.p.id] = t;
    this.slots = new Array(SEATS).fill(null); // left top to bottom, then right
    this.layout(true);
  }

  // Lays the living rivals out again; the entombed leave the wall and somebody else takes the chair.
  layout(first = false) {
    for (const t of this.tiles) { if (!t.p.alive) t.gone = true; t.big = t.p.alive && t.p.table === this.me.table; }
    this.slots = this.slots.map((t) => (t && t.big ? t : null));
    for (const t of this.tiles) if (t.big && !this.slots.includes(t)) { const k = [0, 3, 1, 4, 2, 5].find((i) => !this.slots[i]); if (k !== undefined) this.slots[k] = t; }
    const crowd = this.tiles.filter((t) => !t.gone && !t.big);
    // a small table spreads out: at most one side taller than the other by one
    if (!crowd.length) { const list = this.slots.filter(Boolean); this.slots = new Array(SEATS).fill(null); const half = Math.ceil(list.length / 2); list.forEach((t, i) => { this.slots[i < half ? i : 3 + i - half] = t; }); }
    for (const side of [0, 1]) {
      const list = this.slots.slice(side * 3, side * 3 + 3).filter(Boolean); if (!list.length) continue;
      const h = crowd.length || list.length > 2 ? 208 : list.length === 2 ? 300 : 340; const w = h * BIG;
      const inner = side ? 918 : 362 - w; const mid = side ? 918 + (362 - this.insetTo - w) / 2 : this.insetTo + (362 - this.insetTo - w) / 2;
      const top = 60 + (650 - list.length * h - (list.length - 1) * 11) / 2;
      list.forEach((t, i) => this.place(t, crowd.length ? inner : mid, top + i * (h + 11), w, h, first));
    }
    if (first) crowd.forEach((t, i) => { t.side = i % 2; });
    else crowd.slice().sort((a, b) => a.side - b.side || a.ty - b.ty || a.tx - b.tx).forEach((t, i) => { t.side = i < Math.ceil(crowd.length / 2) ? 0 : 1; });
    for (const side of [0, 1]) {
      const list = crowd.filter((t) => t.side === side); if (!list.length) continue;
      const wall = { ...WALLS[side], x: WALLS[side].x + (side ? 0 : this.insetTo), w: WALLS[side].w - this.insetTo };
      const g = grid(list.length, wall);
      const used = g.rows * g.h + (g.rows - 1) * g.gap; const top = wall.y + (wall.h - used) / 2;
      list.forEach((t, i) => {
        const row = Math.floor(i / g.cols); const inRow = Math.min(g.cols, list.length - row * g.cols);
        const left = wall.x + (wall.w - (inRow * g.w + (inRow - 1) * g.gap)) / 2;
        this.place(t, left + (i % g.cols) * (g.w + g.gap), top + row * (g.h + g.gap), g.w, g.h, first);
      });
    }
  }
  place(t, x, y, w, h, first) { if (Math.abs(t.tw - w) > 0.5) t.dirty = true; Object.assign(t, { tx: x, ty: y, tw: w, th: h }); if (first) Object.assign(t, { x, y: y - 760, w, h, dirty: true }); }

  drawTile(t) {
    const k = this.k; const w = t.tw; const h = t.th; const p = t.p;
    if (!t.cv || t.cv.width !== Math.round(w * k)) t.cv = canvas(w * k, h * k);
    const c = t.cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
    const u = w / 50; const cardTop = h - w * 0.86;
    if (!p.alive) {
      slab(c, 0, 0, w, h, 11 + (p.id % 23), { base: '#514d46', k: Math.max(0.5, u * 0.5) });
      crack(c, w * 0.7, h * 0.2, h * 0.6, 1.9, p.id, u);
      c.fillStyle = 'rgba(12,10,8,.78)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${23 * u}px 'Big Shoulders Stencil'`; c.fillText(p.place, w / 2, h * 0.52);
      t.dirty = false; return;
    }
    // photo with the height chart behind
    concrete(c, 0, 0, w, h, { base: p.boss ? '#7b6a3c' : '#77715f', seed: p.id % 17, grit: 0.4, pits: 0.4, k: 0.6 });
    c.fillStyle = 'rgba(16,14,12,.35)'; for (let y = 6 * u; y < cardTop; y += 7 * u) c.fillRect(0, y, w, Math.max(0.6, 0.7 * u));
    drawMug(c, t.look, w * 0.09, h - w * 0.86 - w * 0.62, w * 0.82);
    c.fillStyle = 'rgba(16,14,12,.22)'; c.fillRect(w * 0.72, 0, w * 0.28, h);
    // the card, held up like a booking placard
    const m = w * 0.05; const s = w - m * 2; c.fillStyle = INK; c.fillRect(m - u, cardTop - u, s + 2 * u, h - cardTop); c.fillStyle = PAPER; c.fillRect(m, cardTop, s, s * 0.92);
    const big = t.big; const top = big ? 11 * u * 0.82 : 0; const ch = (s * 0.92 - top - u) / 5; const cw = (s - u) / 5;
    if (top) { c.fillStyle = INK; c.fillRect(m, cardTop, s, top - u * 0.6); c.fillStyle = PAPER; c.font = `800 ${top * 0.72}px 'Big Shoulders'`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.name.toUpperCase(), w / 2, cardTop + top * 0.45, s - 4); }
    const over = big ? this.match.falling(p) : [];
    for (let i = 0; i < 25; i++) {
      const x = m + u * 0.8 + (i % 5) * cw; const y = cardTop + top + u * 0.8 + Math.floor(i / 5) * ch; const a = cw - u * 0.8; const b = ch - u * 0.8; const st = p.card.st[i];
      if (st === SLAB) { c.fillStyle = '#3c3933'; c.fillRect(x - u * 0.3, y - u * 0.3, a + u * 0.6, b + u * 0.6); c.fillStyle = '#6b665c'; c.fillRect(x - u * 0.3, y - u * 0.3, a + u * 0.6, b * 0.3); } else {
        c.fillStyle = '#bdb29b'; c.fillRect(x, y, a, b);
        if (st === MARK) { c.fillStyle = '#8e1f1a'; c.beginPath(); c.ellipse(x + a / 2, y + b / 2, a * 0.44, b * 0.44, 0, 0, 7); c.fill(); }
        if (st === MARK && big && p.card.hard[i]) { c.strokeStyle = ACCENT; c.lineWidth = u * 0.9; c.stroke(); }
        if (st === FREE) { c.fillStyle = INK; c.fillRect(x + a * 0.25, y + b * 0.25, a * 0.5, b * 0.5); }
      }
      if (over.includes(i)) { c.fillStyle = '#c2382c'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + a, y); c.lineTo(x, y + b); c.fill(); c.strokeStyle = '#c2382c'; c.lineWidth = u * 0.9; c.strokeRect(x, y, a, b); }
    }
    if (big) {
      // lines left, as in your own life bar; red ones go when the slabs over the card drop
      const n = p.card.lines.length; const alive = p.card.alive(); const after = p.card.alive(over); const q = (w - 2 * u) / n;
      c.fillStyle = INK; c.fillRect(0, 0, w, 5.4 * u);
      for (let i = 0; i < n; i++) { c.fillStyle = i < after ? '#ece4d2' : i < alive ? '#c2382c' : '#3a362f'; c.fillRect(u + i * q + u * 0.25, u, q - u * 0.5, 3.4 * u); }
    }
    if (p.kos > 0) { const q = 13 * u; c.fillStyle = ACCENT; const ky = big ? 5.4 * u : 0; c.fillRect(w - q, ky, q, q); c.fillStyle = INK; c.font = `900 ${q * 0.9}px 'Big Shoulders'`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.kos, w - q / 2, ky + q * 0.55, q * 0.9); }
    if (big) {
      // what to watch: a loaded bingo, and whose card it looks at
      let y = 6.4 * u; const tag = (text, bg, fg) => { c.font = `900 ${6.6 * u}px 'Big Shoulders'`; const tw = c.measureText(text).width + 3.4 * u; c.fillStyle = bg; c.fillRect(0, y, tw, 8.2 * u); c.fillStyle = fg; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, 1.7 * u, y + 4.5 * u); y += 9 * u; };
      const pow = this.match.power(p); if (pow.n) tag(`${pow.total} LOADED`, ACCENT, INK);
      if (p.aimAt === this.me.id) tag('ON YOU', '#c2382c', '#ece4d2');
    } else if (p.boss) { c.fillStyle = ACCENT; c.fillRect(0, 0, w, 2.4 * u); }
    t.dirty = false;
  }

  center(id) { if (id === this.me.id) return { x: 640, y: 380 }; const t = this.byId[id]; return t ? { x: t.x + t.w / 2, y: t.y + t.h * 0.62 } : { x: 640, y: -40 }; }
  tileAt(x, y) { return this.tiles.find((t) => t.p.alive && x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h); }

  // ---------- effects ----------
  puff(x, y, n, power = 1) { for (let i = 0; i < n && this.dust.length < 500; i++) { const a = Math.random() * 7; const v = (10 + Math.random() * 60) * power; this.dust.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 12, r: (3 + Math.random() * 9) * power ** 0.5, life: 0.5 + Math.random() * 0.8, max: 1.3 }); } }
  chips(x, y, n, power = 1, color = '') { for (let i = 0; i < n && this.bits.length < 420; i++) { const a = -Math.PI * Math.random(); const v = (60 + Math.random() * 260) * power; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 7, vr: (Math.random() - 0.5) * 16, s: 2 + Math.random() * 6 * power ** 0.4, life: 0.6 + Math.random() * 0.7, color: color || ['#6a665d', '#4b4740', '#87826f'][i % 3] }); } }
  fromCeiling(n) { for (let i = 0; i < n; i++) { const x = Math.random() * W; this.dust.push({ x, y: 50, vx: 0, vy: 60 + Math.random() * 200, r: 1.5 + Math.random() * 4, life: 1.6 + Math.random(), max: 2.2 }); if (i % 3 === 0) this.bits.push({ x, y: 46, vx: 0, vy: Math.random() * 80, r: 0, vr: 6, s: 1.5 + Math.random() * 4, life: 1.6, color: '#6a665d' }); } }
  jolt(n) { this.shake = Math.min(26, Math.max(this.shake, n)); }

  shoot(from, to, n, own, done) {
    const count = own ? Math.min(6, 1 + n) : 1;
    for (let i = 0; i < count; i++) {
      this.shots.push({ x0: from.x + (Math.random() - 0.5) * (own ? 200 : 8), y0: from.y + (Math.random() - 0.5) * (own ? 120 : 8), to, t: -i * 0.035 - (own ? 0.08 : 0), dur: own ? 0.42 + Math.random() * 0.1 : 0.55, bend: (Math.random() - 0.5) * 160 - 90, size: own ? 20 + Math.random() * 14 : 9, r: Math.random() * 6, img: this.chunks[i % 4], own, done: i === count - 1 ? done : null });
    }
  }

  handle(events) {
    const me = this.me.id;
    for (const e of events) {
      const t = this.byId[e.id];
      if (e.type === 'turn') { for (const q of this.tiles) if (q.p.alive) q.dirty = true; this.layout(); }
      if (t && t.big) t.dirty = true;
      if (e.type === 'attack') {
        const own = e.from === me; const at = e.to === me; const near = this.byId[own ? e.to : e.from];
        if (this.byId[e.to] && this.byId[e.to].big) this.byId[e.to].dirty = true;
        if (at) for (const i of e.cells) this.shoot(this.center(e.from), cellAt(i), 1, false, null);
        else if (own) this.shoot(this.center(me), { id: e.to }, e.n, true, () => { const q = this.byId[e.to]; if (q) { q.hit = 1; q.dirty = true; const c = this.center(e.to); this.puff(c.x, c.y, 7, 0.9); this.chips(c.x, c.y, 5, 0.6); } });
        else if ((near && near.big) || this.ambient < 5) { this.ambient += near && near.big ? 0 : 1; this.shoot(this.center(e.from), { id: e.to }, 1, false, null); }
      } else if (e.type === 'ko' && t) {
        t.dirty = true; t.bump = 1; const c = this.center(e.id); const mine = e.by === me;
        this.puff(c.x, c.y, mine ? 22 : 9, mine ? 1.8 : 1); this.chips(c.x, c.y, mine ? 26 : 8, mine ? 1.2 : 0.6);
        if (mine) { this.rings.push({ x: c.x, y: c.y, t: 0, color: '240,180,0' }); this.words.push({ x: c.x, y: c.y, t: 0, text: 'KO', name: t.p.name.toUpperCase() }); this.jolt(9); const by = this.byId[e.by]; if (by) by.dirty = true; } else if (this.byId[e.by]) this.byId[e.by].dirty = true;
      } else if (e.type === 'ceiling') { this.fromCeiling(70); this.jolt(7 + e.n * 2); this.press = 1; }
      if (e.id !== me) continue;
      if (e.type === 'land') { e.cells.forEach((i) => { const c = cellAt(i); this.puff(c.x, c.y + 24, 9, 1.3); this.chips(c.x, c.y + 20, 6, 0.7); }); if (e.cells.length) this.jolt(5 + e.cells.length * 3); }
      if (e.type === 'land') for (const i of e.held) { const c = cellAt(i); this.chips(c.x, c.y, 16, 1.1); this.puff(c.x, c.y, 6, 1); this.rings.push({ x: c.x, y: c.y, t: 0.3, color: '240,180,0' }); }
      if (e.type === 'play') {
        const broke = e.what === 'smash' || e.what === 'blast';
        if (broke) for (const i of e.cells) { const c = cellAt(i); this.puff(c.x, c.y, 12, 1.4); this.chips(c.x, c.y, 18, 1.1); }
        if (broke) this.jolt(e.what === 'blast' ? 14 : 7); else this.jolt(e.fresh ? 6 : 1.5);
        if (e.what === 'exact') { const c = cellAt(e.cell); this.rings.push({ x: c.x, y: c.y, t: 0.2, color: '240,180,0' }); this.chips(c.x, c.y, 8, 0.8, ACCENT); }
      }
      if (e.type === 'smash' || e.type === 'rites') { e.cells.forEach((i) => { const c = cellAt(i); this.chips(c.x, c.y, 10, 0.9); this.puff(c.x, c.y, 5, 1); }); this.jolt(6); }
      if (e.type === 'bingo') {
        for (const i of e.cells) { const c = cellAt(i); this.chips(c.x, c.y, 5, 1, i % 2 ? PAPER : '#8e1f1a'); }
        for (const i of e.blocked) { const c = cellAt(i); this.chips(c.x, c.y - 10, 12, 1.1); this.puff(c.x, c.y, 6, 1.1); }
        for (const i of e.smashed) { const c = cellAt(i); this.chips(c.x, c.y, 12, 1); this.puff(c.x, c.y, 6, 1.2); }
        this.rings.push({ x: 640, y: 365, t: 0, color: '240,180,0', big: e.n }); this.jolt(9 + e.n * 5); if (e.n > 1) this.fromCeiling(20 * e.n);
      }
    }
  }

  update(dt) {
    this.t += dt; this.ambient = Math.max(0, this.ambient - dt * 14);
    this.shake = Math.max(0, this.shake - dt * 42); this.press = Math.max(0, this.press - dt * 1.4);
    if (this.inset < this.insetTo) { this.inset = Math.min(this.insetTo, this.inset + dt * 17); this.shake = Math.max(this.shake, 3); if (Math.random() < 0.5) this.puff(Math.random() < 0.5 ? this.inset : W - this.inset, 60 + Math.random() * 650, 1, 1.2); }
    const e = 1 - Math.exp(-dt * 9);
    for (const t of this.tiles) { for (const k of ['x', 'y', 'w', 'h']) t[k] += (t[`t${k}`] - t[k]) * e; t.bump = Math.max(0, t.bump - dt * 2.4); t.hit = Math.max(0, t.hit - dt * 3.5); }
    for (const s of this.shots) { s.t += dt / s.dur; if (s.t >= 1 && s.done) s.done(); }
    this.shots = this.shots.filter((s) => s.t < 1);
    for (const d of this.dust) { d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - dt * 2.4; d.vy = d.vy * (1 - dt * 2) + 14 * dt; d.r += dt * 9; }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt; b.r += b.vr * dt; }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < H + 20);
    for (const r of this.rings) r.t += dt * 2.2;
    this.rings = this.rings.filter((r) => r.t < 1);
    for (const q of this.words) q.t += dt * 0.95;
    this.words = this.words.filter((q) => q.t < 1);
  }

  // Is anything moving besides the lamp? If not, main.js redraws less often.
  busy() {
    return this.shake > 0 || this.press > 0 || this.inset < this.insetTo || this.flying()
      || this.tiles.some((t) => !t.gone && (t.dirty || t.bump > 0 || t.hit > 0 || Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) + Math.abs(t.tw - t.w) > 0.3));
  }
  flying() { return this.shots.length + this.dust.length + this.bits.length + this.rings.length + this.words.length > 0; }

  // aimed = the rival your next bingo hits; hover = id under the pointer
  draw(aimed = -1, hover = -1) {
    const b = this.b; const f = this.f; const k = this.k; this.draws += 1;
    const amp = this.shakeOn ? this.shake : 0; const sx = (Math.random() - 0.5) * amp; const sy = (Math.random() - 0.5) * amp;
    this.offset = [sx, sy];
    b.setTransform(1, 0, 0, 1, 0, 0); if (this.wall) b.drawImage(this.wall, 0, 0);
    b.setTransform(k, 0, 0, k, sx * k * 0.6, sy * k * 0.6);
    let budget = 14; // repainting every tile at once would drop frames
    for (const t of this.tiles) {
      if (t.gone) continue;
      if (t.dirty && budget > 0) { budget -= 1; this.drawTile(t); }
      if (!t.cv) continue;
      const j = t.hit * 5; const x = t.x + (Math.random() - 0.5) * j; const y = t.y + (Math.random() - 0.5) * j; const g = 1 + t.bump * 0.25;
      b.fillStyle = 'rgba(0,0,0,.45)'; b.fillRect(x + 2.5, y + 3.5, t.w, t.h);
      b.drawImage(t.cv, x - (t.w * (g - 1)) / 2, y - (t.h * (g - 1)) / 2, t.w * g, t.h * g);
      if (!t.big && t.p.alive) { b.fillStyle = 'rgba(12,10,8,.42)'; b.fillRect(x, y, t.w, t.h); }
      if (t.hit > 0.02) { b.fillStyle = `rgba(255,240,200,${t.hit * 0.4})`; b.fillRect(x, y, t.w, t.h); }
      if (t.p.alive && t.big && (aimed === t.p.id || hover === t.p.id)) {
        const q = Math.max(7, t.w * 0.2); const o = 2 + Math.sin(this.t * 6) * 1.2; b.strokeStyle = aimed === t.p.id ? ACCENT : PAPER; b.lineWidth = aimed === t.p.id ? 5 : 3; b.beginPath();
        for (const [cx, cy, dx, dy] of [[x - o, y - o, 1, 1], [x + t.w + o, y - o, -1, 1], [x - o, y + t.h + o, 1, -1], [x + t.w + o, y + t.h + o, -1, -1]]) { b.moveTo(cx + dx * q, cy); b.lineTo(cx, cy); b.lineTo(cx, cy + dy * q); } b.stroke();
      }
    }
    if (this.inset > 0) for (const i of [0, 1]) {
      const x = i ? W - this.inset : this.inset - 100; b.drawImage(this.sides[i], x, 0, 100, H);
      const g = b.createLinearGradient(i ? x : x + 100, 0, i ? x - 34 : x + 134, 0); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = g; b.fillRect(i ? x - 34 : x + 100, 0, 34, H);
    }
    // the swinging work light
    const a = 0.05 + Math.sin(this.t * 13) * 0.006 + (Math.sin(this.t * 0.7) > 0.985 ? -0.03 : 0); const swing = Math.sin(this.t * 0.8) * 60;
    b.save(); b.globalCompositeOperation = 'screen'; b.globalAlpha = Math.max(0, a) * 2; b.fillStyle = LEVELS[this.level].light; b.beginPath(); b.moveTo(610, 40); b.lineTo(670, 40); b.lineTo(1010 + swing, 720); b.lineTo(270 + swing, 720); b.closePath(); b.fill(); b.restore();

    // the front canvas is empty most of the time: clear it once, then leave it alone
    const fly = this.flying(); if (!fly && !this.used) return; this.used = fly;
    f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, f.canvas.width, f.canvas.height); f.setTransform(k, 0, 0, k, 0, 0);
    for (const r of this.rings) { const q = 1 - (1 - r.t) ** 3; f.strokeStyle = `rgba(${r.color},${(1 - r.t) * 0.8})`; f.lineWidth = (r.big ? 14 + r.big * 4 : 7) * (1 - r.t); const s = (r.big ? 230 + r.big * 90 : 62) * q; f.strokeRect(r.x - s, r.y - s, s * 2, s * 2); }
    for (const s of this.shots) {
      if (s.t < 0) continue;
      const to = s.to.id !== undefined ? this.center(s.to.id) : s.to; const q = s.t * s.t * (3 - 2 * s.t); const x = s.x0 + (to.x - s.x0) * q; const y = s.y0 + (to.y - s.y0) * q + Math.sin(s.t * Math.PI) * s.bend;
      if (s.own && Math.random() < 0.6) this.dust.push({ x, y, vx: 0, vy: 0, r: 4, life: 0.35, max: 0.5 });
      f.save(); f.globalAlpha = s.own || s.to.id === undefined ? 1 : 0.6; f.translate(x, y); f.rotate(s.r + s.t * 9); f.drawImage(s.img, -s.size / 2, -s.size / 2, s.size, s.size); f.restore();
    }
    for (const d of this.dust) { f.globalAlpha = Math.min(0.6, (d.life / d.max) * 0.7); const s = d.r * 3.4; f.drawImage(this.soft, d.x - s / 2, d.y - s / 2, s, s); }
    f.globalAlpha = 1;
    for (const q of this.bits) { f.save(); f.globalAlpha = Math.min(1, q.life * 3); f.translate(q.x, q.y); f.rotate(q.r); f.fillStyle = q.color; f.fillRect(-q.s / 2, -q.s / 2, q.s, q.s * 0.8); f.restore(); }
    for (const q of this.words) {
      const pop = q.t < 0.12 ? 2 - q.t / 0.12 : 1; f.save(); f.globalAlpha = Math.min(1, (1 - q.t) * 3); f.translate(Math.max(90, Math.min(W - 90, q.x)), q.y - q.t * 26); f.rotate(-0.08); f.scale(pop, pop); f.textAlign = 'center'; f.lineJoin = 'round'; f.strokeStyle = INK; f.fillStyle = ACCENT; f.lineWidth = 10; f.font = "900 66px 'Big Shoulders Stencil'"; f.strokeText(q.text, 0, 0); f.fillText(q.text, 0, 0); f.font = "900 21px 'Big Shoulders'"; f.lineWidth = 6; f.fillStyle = PAPER; f.strokeText(q.name, 0, 23); f.fillText(q.name, 0, 23); f.restore();
    }
  }
}
export { makeLook };
