// The people on the floor, drawn in code: a mugshot head on a short body in overalls. One figure fits a 120x140 box
// with the feet at (60, 128). Kinds are told apart by shape: a bruiser has fists, a slab stands in a block of cement,
// a runner has bare legs and running shoes, the Warden wears a uniform.
import { drawMug } from './mugs.js';
import { concrete } from './concrete.js';

const INK = '#100e0c';
export const FW = 120; export const FH = 140; export const FEET = 128;
const poly = (c, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
const put = (c, fill, w = 3) => { c.fillStyle = fill; c.fill(); if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); } };
const box = (c, x, y, w, h, fill, lw = 3) => { c.beginPath(); c.rect(x, y, w, h); put(c, fill, lw); };

export const CLOTH = { con: ['#6f7568', '#6f7568'], bruiser: ['#7a3a2c', '#7a3a2c'], slab: ['#565c63', '#565c63'], runner: ['#d8cfbd', '#4b6f7c'], warden: ['#23262b', '#23262b'] };

// suit = [color, stripe color]; label = what is on the bib
export function drawFigure(c, { look, kind = 'con', suit, label = '', dead = false }) {
  const [a, b] = suit || CLOTH[kind]; const big = kind === 'bruiser' || kind === 'warden' || kind === 'slab'; const w = big ? 30 : 23; const top = 74;
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  // legs
  const legs = kind === 'runner' ? '#b79c86' : a;
  for (const s of [-1, 1]) { box(c, 60 + s * (w * 0.5) - 8, 104, 16, 20, legs); poly(c, 60 + s * (w * 0.5) - 9, 120, 60 + s * (w * 0.5) + 9, 120, 60 + s * (w * 0.5) + 9 + (s > 0 ? 4 : 0), 129, 60 + s * (w * 0.5) - 9 - (s < 0 ? 4 : 0), 129); put(c, kind === 'runner' ? '#c2382c' : INK, 2.4); }
  // arms
  for (const s of [-1, 1]) {
    poly(c, 60 + s * (w - 2), top + 3, 60 + s * (w + 11), top + 14, 60 + s * (w + 10), top + 32, 60 + s * (w - 1), top + 32); put(c, a);
    const r = kind === 'bruiser' ? 10.5 : 6.5; c.beginPath(); c.arc(60 + s * (w + 5), top + 35, r, 0, 7); put(c, look.skin);
    if (kind === 'bruiser') { c.strokeStyle = '#d6ccb7'; c.lineWidth = 3; for (const y of [-4, 1, 6]) { c.beginPath(); c.moveTo(60 + s * (w + 5) - 8, top + 35 + y); c.lineTo(60 + s * (w + 5) + 8, top + 33 + y); c.stroke(); } }
  }
  // trunk
  poly(c, 60 - w, top, 60 + w, top, 60 + w - 2, 112, 60 - w + 2, 112); put(c, a);
  if (b !== a) { c.save(); poly(c, 60 - w + 1.5, top, 60 + w - 1.5, top, 60 + w - 3.500, 110, 60 - w + 3.500, 110); c.clip(); c.fillStyle = b; for (let y = top + 4; y < 112; y += 13) c.fillRect(0, y, FW, 6); c.restore(); }
  c.fillStyle = 'rgba(16,14,12,.28)'; c.fillRect(62, top + 2, w - 5, 108 - top);
  // head and shoulders: the mugshot, cut off at the chest by the bib
  c.save(); c.beginPath(); c.rect(0, -10, FW, top + 18); c.clip(); const m = big ? 92 : 86; drawMug(c, look, 60 - m / 2, top + 20 - m, m, { dead }); c.restore();
  if (kind === 'warden') { // peaked cap and badge
    poly(c, 33, 30, 36, 10, 60, 3, 84, 10, 87, 30); put(c, '#1b1d21'); poly(c, 30, 31, 90, 31, 84, 39, 60, 42, 36, 39); put(c, INK); c.beginPath(); c.arc(60, 19, 6, 0, 7); put(c, '#f0b400', 2);
  }
  if (label && kind !== 'warden') { box(c, 60 - w + 5, top + 13, w * 2 - 10, 18, '#ece4d2', 2.4); c.fillStyle = INK; c.font = "900 16px 'Big Shoulders'"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 60, top + 23, w * 2 - 14); }
  if (kind === 'slab') { c.save(); poly(c, 22, 110, 98, 110, 102, 132, 18, 132); c.clip(); concrete(c, 16, 108, 90, 26, { base: '#8d887b', seed: 5, k: 0.5 }); c.restore(); poly(c, 22, 110, 98, 110, 102, 132, 18, 132); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.fillStyle = 'rgba(255,245,220,.35)'; c.fillRect(24, 111.5, 72, 3); }
  if (kind === 'warden') { c.fillStyle = '#f0b400'; for (const y of [82, 91]) { c.beginPath(); c.arc(60, y, 2.4, 0, 7); c.fill(); } box(c, 34, 104, 52, 7, '#0c0b0a', 2); box(c, 55, 102.5, 10, 9, '#f0b400', 2); }
  c.restore();
}
