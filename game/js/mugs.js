// Mugshots, drawn in code: mean old people under one hard light. Everything is in a 100x100 box
// (chin near y 84, shoulders run off the bottom), so a mug works at 24 px on the wall and at 400 px on a poster.
import { makeRng } from './rng.js';

const INK = '#100e0c';
const SKIN = ['#cdbba2', '#bda58a', '#d6c8b4', '#a88a6c', '#8a6a50', '#6d5140', '#c4ae98', '#b79c86'];
const HAIR = ['#dcd8ce', '#b9b4aa', '#8d887f', '#5b5751', '#e6e0d0', '#c9c1b2', '#33302c', '#a79c8a'];
const CLOTH = ['#3a3833', '#4b4338', '#2c2d2b', '#5a4a3c', '#46504a', '#5d5a52', '#3d3440', '#6a5b46'];
const LADY = ['curlers', 'bun', 'perm', 'bob', 'scarf', 'perm', 'visor', 'mohawk', 'curlers', 'long'];
const GENT = ['bald', 'sides', 'cap', 'beanie', 'slick', 'comb', 'mohawk', 'sides', 'bald', 'visor'];

// A look is plain data made from a seed, so any seat (or a remote player) can send just a number.
export function makeLook(seed) {
  const r = makeRng(seed * 2654435761 % 4294967291 + 1);
  for (let i = 0; i < 3; i++) r.next();
  const lady = r.next() < 0.58;
  return {
    seed, lady,
    skin: r.pick(SKIN), hair: r.pick(HAIR), cloth: r.pick(CLOTH),
    head: r.int(0, 3), top: r.pick(lady ? LADY : GENT),
    eyes: r.pick(['none', 'none', 'round', 'cat', 'thick', 'shades', 'patch', 'round', 'aviator', 'none']),
    mouth: r.pick(['frown', 'grit', 'gap', 'flat', 'smirk', 'frown', 'flat', 'pucker']),
    nose: r.int(0, 3), brow: r.int(3, 9), bags: r.next() < 0.7,
    face: lady ? r.pick(['lips', 'lips', 'mole', '', 'tube', 'scar']) : r.pick(['tache', 'beard', 'stubble', 'scar', 'tube', '', 'walrus', 'stubble']),
    wear: r.pick(lady ? ['cardigan', 'pearls', 'fur', 'gown', 'pearls', 'vest'] : ['vest', 'shirt', 'gown', 'cardigan', 'braces', 'fur']),
    ear: r.next() < 0.5, jx: r.next() * 4 - 2, scale: 0.94 + r.next() * 0.1,
  };
}

const HEADS = [
  // half widths at brow, cheek, jaw, chin and the chin height
  { brow: 21, cheek: 23, jaw: 17, chin: 8, y: 80 },
  { brow: 21, cheek: 22, jaw: 21, chin: 14, y: 80 },
  { brow: 20, cheek: 26, jaw: 25, chin: 14, y: 79 },
  { brow: 19, cheek: 19, jaw: 13, chin: 7, y: 85 },
];

function headPath(c, h) {
  c.beginPath();
  c.moveTo(50 - h.brow, 42);
  c.bezierCurveTo(50 - h.brow - 1, 14, 50 + h.brow + 1, 14, 50 + h.brow, 42);
  c.bezierCurveTo(50 + h.brow + 1, 48, 50 + h.cheek, 52, 50 + h.cheek - 1, 58);
  c.bezierCurveTo(50 + h.cheek - 1, 66, 50 + h.jaw, 70, 50 + h.jaw - 2, 73);
  c.quadraticCurveTo(50 + h.chin, h.y, 50, h.y);
  c.quadraticCurveTo(50 - h.chin, h.y, 50 - h.jaw + 2, 73);
  c.bezierCurveTo(50 - h.jaw, 70, 50 - h.cheek + 1, 66, 50 - h.cheek + 1, 58);
  c.bezierCurveTo(50 - h.cheek, 52, 50 - h.brow - 1, 48, 50 - h.brow, 42);
  c.closePath();
}

const shape = (c, fill, w = 3) => { c.fillStyle = fill; c.fill(); if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); } };
const oval = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
const poly = (c, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
const line = (c, w, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.strokeStyle = INK; c.lineWidth = w; c.stroke(); };

function body(c, L) {
  c.beginPath();
  c.moveTo(4, 112); c.bezierCurveTo(4, 88, 22, 86, 38, 80); c.lineTo(62, 80); c.bezierCurveTo(78, 86, 96, 88, 96, 112); c.closePath();
  shape(c, L.wear === 'shirt' ? '#8b8577' : L.cloth);
  poly(c, 39, 66, 61, 66, 63, 84, 50, 93, 37, 84); shape(c, L.skin); // neck
  c.fillStyle = 'rgba(16,14,12,.5)'; poly(c, 39, 70, 61, 70, 61, 78, 50, 84, 40, 78); c.fill();
  if (L.wear === 'vest') { poly(c, 37, 83, 50, 104, 63, 83, 72, 86, 66, 112, 34, 112, 28, 86); shape(c, '#c9c0ae'); }
  if (L.wear === 'cardigan' || L.wear === 'gown') {
    poly(c, 36, 82, 50, 106, 64, 82, 72, 85, 54, 112, 46, 112, 28, 85); shape(c, L.wear === 'gown' ? '#7a6f5e' : '#2a2825');
  }
  if (L.wear === 'shirt') { poly(c, 37, 82, 50, 95, 40, 102, 29, 86); shape(c, '#a29b8b'); poly(c, 63, 82, 50, 95, 60, 102, 71, 86); shape(c, '#6f6a5e'); }
  if (L.wear === 'braces') { c.fillStyle = INK; poly(c, 26, 86, 33, 84, 37, 112, 29, 112); c.fill(); poly(c, 74, 86, 67, 84, 63, 112, 71, 112); c.fill(); }
  if (L.wear === 'fur') for (let i = 0; i < 9; i++) { const a = i / 8; oval(c, 16 + a * 68, 91 - Math.sin(a * Math.PI) * 4, 8, 7); shape(c, i % 2 ? '#9a917f' : '#857c6b', 2.4); }
  if (L.wear === 'pearls') for (let i = 0; i < 8; i++) { const a = i / 7; oval(c, 37 + a * 26, 82 + Math.sin(a * Math.PI) * 9, 2.9, 2.9); shape(c, '#e4dcc9', 1.6); }
}

function hairBack(c, L) {
  const t = L.top;
  if (t === 'bob' || t === 'long') {
    const b = t === 'long' ? 88 : 72;
    c.beginPath(); c.moveTo(24, b); c.bezierCurveTo(18, 40, 20, 12, 50, 11); c.bezierCurveTo(80, 12, 82, 40, 76, b); c.closePath(); shape(c, L.hair);
  }
  if (t === 'perm') for (let i = 0; i < 11; i++) { const a = Math.PI * (0.92 + (i / 10) * 1.16); oval(c, 50 + Math.cos(a) * 26, 38 + Math.sin(a) * 23, 10, 10); shape(c, L.hair); }
  if (t === 'bun') { oval(c, 50, 12, 12, 9.5); shape(c, L.hair); line(c, 2.6, 35, 5, 65, 17); }
}

function hairFront(c, L, h) {
  const t = L.top; const w = h.brow;
  const cap = (low, fill = L.hair) => {
    c.beginPath(); c.moveTo(50 - w - 2, 42); c.bezierCurveTo(50 - w - 4, 10, 50 + w + 4, 10, 50 + w + 2, 42);
    c.quadraticCurveTo(50 + w - 4, low, 50 + 4, low - 3); c.quadraticCurveTo(50 - w + 5, low - 1, 50 - w - 2, 42); c.closePath(); shape(c, fill);
  };
  if (t === 'bun') { cap(28); line(c, 1.6, 50, 14, 40, 27); line(c, 1.6, 55, 14, 62, 27); }
  if (t === 'perm') { for (let i = 0; i < 6; i++) { oval(c, 31 + i * 7.6, 23 - Math.sin((i / 5) * Math.PI) * 6, 7.5, 7.5); shape(c, L.hair, 2.4); } }
  if (t === 'bob' || t === 'long') { c.beginPath(); c.moveTo(50 - w - 3, 48); c.bezierCurveTo(50 - w - 3, 10, 50 + w + 3, 10, 50 + w + 3, 48); c.bezierCurveTo(50 + w - 2, 34, 62, 26, 40, 24); c.bezierCurveTo(34, 32, 50 - w + 2, 36, 50 - w - 3, 48); c.closePath(); shape(c, L.hair); }
  if (t === 'curlers') {
    cap(29);
    for (const [x, y, r] of [[32, 24, -0.5], [44, 17, -0.15], [57, 17, 0.15], [69, 24, 0.5]]) {
      c.save(); c.translate(x, y); c.rotate(r); c.beginPath(); c.roundRect(-6.5, -7, 13, 14, 3); shape(c, '#8d7f6d', 2.6); line(c, 1.6, -6, -2.4, 6, -2.4); line(c, 1.6, -6, 2.4, 6, 2.4); c.restore();
    }
  }
  if (t === 'scarf') {
    c.beginPath(); c.moveTo(50 - w - 5, 72); c.bezierCurveTo(50 - w - 16, -4, 50 + w + 16, -4, 50 + w + 5, 72); c.bezierCurveTo(50 + w - 1, 44, 66, 27, 50, 27); c.bezierCurveTo(34, 27, 50 - w + 1, 44, 50 - w - 5, 72); c.closePath(); shape(c, L.cloth);
    c.fillStyle = 'rgba(230,220,200,.5)'; for (const [x, y] of [[38, 23], [50, 19], [62, 23], [29, 33], [71, 33], [25.5, 46], [74.5, 46], [25, 60], [75, 60]]) { oval(c, x, y, 1.9, 1.9); c.fill(); }
  }
  if (t === 'sides' || t === 'comb') {
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(50 + s * (w - 1), 28); c.quadraticCurveTo(50 + s * (w + 9), 34, 50 + s * (w + 4), 52); c.lineTo(50 + s * (w - 2), 50); c.closePath(); shape(c, L.hair, 2.6); }
    if (t === 'comb') for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(29 + i, 32 - i * 1.6); c.quadraticCurveTo(48, 14 + i * 2.2, 71, 31 - i); c.strokeStyle = i % 2 ? INK : L.hair; c.lineWidth = 2.4; c.stroke(); }
  }
  if (t === 'slick') { cap(24, L.hair); line(c, 1.5, 38, 15, 36, 25); line(c, 1.5, 50, 13, 49, 23); line(c, 1.5, 61, 15, 63, 25); }
  if (t === 'mohawk') { poly(c, 40, 23, 38, 4, 44, 11, 47, -1, 51, 9, 56, 0, 57, 11, 63, 5, 60, 23, 50, 19); shape(c, L.hair); c.fillStyle = 'rgba(16,14,12,.28)'; for (const s of [-1, 1]) { poly(c, 50 + s * 12, 22, 50 + s * w, 34, 50 + s * w, 44, 50 + s * (w - 5), 36); c.fill(); } }
  if (t === 'cap') { c.beginPath(); c.moveTo(24, 30); c.bezierCurveTo(24, 8, 74, 6, 77, 28); c.lineTo(80, 34); c.quadraticCurveTo(50, 24, 20, 36); c.closePath(); shape(c, L.cloth); line(c, 1.8, 26, 29, 75, 26); }
  if (t === 'beanie') { c.beginPath(); c.moveTo(27, 30); c.bezierCurveTo(28, 6, 72, 6, 73, 30); c.closePath(); shape(c, L.cloth); c.beginPath(); c.roundRect(25, 25, 50, 9, 3); shape(c, L.cloth); for (let x = 31; x < 74; x += 6) line(c, 1.4, x, 27, x, 33); }
  if (t === 'visor') { cap(26); c.beginPath(); c.moveTo(25, 33); c.quadraticCurveTo(50, 20, 75, 33); c.lineTo(86, 40); c.quadraticCurveTo(50, 27, 14, 40); c.closePath(); shape(c, '#d0a21c'); }
}

function eyes(c, L, dead) {
  const y = 47;
  for (const s of [-1, 1]) {
    const x = 50 + s * 9.5;
    if (dead) { line(c, 3, x - 4, y - 4, x + 4, y + 4); line(c, 3, x + 4, y - 4, x - 4, y + 4); continue; }
    oval(c, x, y, 5.2, 3.6); shape(c, '#e9e1cf', 1.8);
    oval(c, x + 0.8, y + 0.6, 2, 2.3); c.fillStyle = INK; c.fill();
    c.fillStyle = L.skin; c.fillRect(x - 6.4, y - 4.6, 12.8, 2.8); line(c, 2, x - 6, y - 1.8, x + 6, y - 1.8); // heavy lids
    if (L.bags) { c.beginPath(); c.moveTo(x - 5, y + 5); c.quadraticCurveTo(x, y + 9, x + 5, y + 5); c.strokeStyle = 'rgba(16,14,12,.6)'; c.lineWidth = 1.5; c.stroke(); }
  }
  if (!dead) for (const s of [-1, 1]) line(c, 4, 50 + s * 3.6, 43.4, 50 + s * 17, 43 - L.brow * 0.8);
  const rim = (fill, draw, w = 2.8) => { for (const s of [-1, 1]) { c.save(); c.translate(50 + s * 10, y); c.scale(s, 1); draw(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = w; c.stroke(); c.restore(); } line(c, 2.6, 46, 45, 54, 45); };
  const g = L.eyes;
  if (g === 'round') rim('rgba(235,235,215,.22)', () => oval(c, 0, 0, 8.4, 8.4));
  if (g === 'thick') rim('rgba(235,235,215,.3)', () => { c.beginPath(); c.roundRect(-8.5, -7.5, 17.5, 14.5, 4); }, 4.6);
  if (g === 'cat') rim('rgba(235,235,215,.25)', () => poly(c, -8, -4, 9, -9.5, 14, -10.5, 8, 5, -4, 6), 3.2);
  if (g === 'shades' || g === 'aviator') { rim(INK, () => { if (g === 'shades') { c.beginPath(); c.roundRect(-9, -6.5, 20, 12, 2); } else poly(c, -8, -6, 10, -6, 9, 5, 2, 9, -5, 5); }); c.fillStyle = 'rgba(235,225,200,.65)'; poly(c, 34, 43, 40, 43, 36, 50, 33, 49); c.fill(); poly(c, 55, 43, 60, 43, 56, 50, 53.5, 49); c.fill(); }
  if (g === 'patch' && !dead) { line(c, 2.4, 28, 30, 72, 52); poly(c, 33, 41, 48, 41, 47, 50, 40, 55, 33, 50); shape(c, INK, 1); }
}

function lower(c, L, h, dead) {
  // nose
  c.beginPath();
  const nw = [5, 7, 6, 4.4][L.nose]; const ny = [58, 59, 61, 60][L.nose];
  c.moveTo(49, 46); c.lineTo(50 - nw - 1, ny - 2); c.quadraticCurveTo(50 - nw, ny + 3, 50 - 1, ny + 2); c.quadraticCurveTo(50 + nw, ny + 3, 50 + nw, ny - 2); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
  // cheeks and forehead
  c.strokeStyle = 'rgba(16,14,12,.65)'; c.lineWidth = 1.7;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(50 + s * 10, 58); c.quadraticCurveTo(50 + s * 15, 64, 50 + s * 13, 71); c.stroke(); }
  if (['bald', 'sides', 'comb', 'mohawk', 'slick'].includes(L.top)) { c.lineWidth = 1.5; for (const y of [30, 34.5]) { c.beginPath(); c.moveTo(40, y); c.quadraticCurveTo(50, y - 2.5, 60, y); c.stroke(); } }
  const f = L.face; const my = 69;
  if (f === 'beard') { c.beginPath(); c.moveTo(50 - h.cheek + 1, 57); c.quadraticCurveTo(42, 62, 50, 63.5); c.quadraticCurveTo(58, 62, 50 + h.cheek - 1, 57); c.quadraticCurveTo(50 + h.jaw + 4, 84, 50, 95); c.quadraticCurveTo(50 - h.jaw - 4, 84, 50 - h.cheek + 1, 57); c.closePath(); shape(c, L.hair); }
  if (f === 'stubble') { c.save(); headPath(c, h); c.clip(); c.fillStyle = 'rgba(16,14,12,.35)'; for (let i = 0; i < 90; i++) { const a = (i * 137.5) % 360; const x = 50 + Math.cos(a) * ((i * 7) % 24); const y = 66 + ((i * 11) % 17); c.fillRect(x, y, 1.2, 1.2); } c.restore(); }
  // mouth
  if (dead) { oval(c, 50, my + 1, 5.5, 4.5); shape(c, INK, 1); } else if (L.mouth === 'grit' || L.mouth === 'gap') {
    c.beginPath(); c.moveTo(39, my - 2); c.quadraticCurveTo(50, my - 5, 61, my - 2); c.lineTo(60, my + 4); c.quadraticCurveTo(50, my + 2, 40, my + 4); c.closePath(); shape(c, '#d9cda9', 2.4);
    for (const x of [44, 48, 52, 56]) line(c, 1.4, x, my - 4, x, my + 3);
    if (L.mouth === 'gap') { c.fillStyle = INK; c.fillRect(48, my - 3.8, 4, 6.4); c.fillRect(56, my - 3, 3, 6); } else { c.fillStyle = '#cf9f1e'; c.fillRect(52.7, my - 3, 2.8, 5.2); }
  } else if (L.mouth === 'pucker') { oval(c, 50, my, 4, 3); shape(c, f === 'lips' ? '#7e2a26' : L.skin, 2.2); for (const a of [-2, 0, 2]) line(c, 1.2, 50 + a, my - 5.5, 50 + a * 1.5, my - 8); } else {
    const d = { frown: 4, flat: 0, smirk: -3 }[L.mouth];
    if (f === 'lips') { c.beginPath(); c.moveTo(41, my + d); c.quadraticCurveTo(50, my - 5, 59, my + d); c.quadraticCurveTo(50, my + 4, 41, my + d); c.closePath(); shape(c, '#7e2a26', 2); }
    c.beginPath(); c.moveTo(40, my + d); c.quadraticCurveTo(50, my - d, 60, my + (L.mouth === 'smirk' ? -5 : d)); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
  }
  if (f === 'tache' || f === 'walrus') { const b = f === 'walrus' ? 73 : 67; c.beginPath(); c.moveTo(50, 62.5); c.bezierCurveTo(60, 61, 64, 66, 65, b); c.quadraticCurveTo(56, 68, 50, 67.5); c.quadraticCurveTo(44, 68, 35, b); c.bezierCurveTo(36, 66, 40, 61, 50, 62.5); c.closePath(); shape(c, L.hair, 2.4); }
  if (f === 'scar') { line(c, 2.2, 34, 50, 40, 66); for (const k of [0, 1, 2]) line(c, 1.5, 33 + k * 2, 56 + k * 4, 39 + k * 2, 54 + k * 4); }
  if (f === 'mole') { oval(c, 61, 65, 1.9, 1.9); c.fillStyle = INK; c.fill(); }
  if (f === 'tube') { c.beginPath(); c.moveTo(50 - h.cheek, 50); c.quadraticCurveTo(38, 63, 50, 62.5); c.quadraticCurveTo(62, 63, 50 + h.cheek, 50); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#c8c7b8'; c.lineWidth = 1.9; c.stroke(); }
}

// Draws a mug with its 100x100 box at x, y, size.
export function drawMug(c, L, x, y, size, { dead = false } = {}) {
  const h = HEADS[L.head];
  c.save();
  c.translate(x, y); c.scale(size / 100, size / 100);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); c.rect(0, -8, 100, 108); c.clip();
  c.translate(50 + L.jx, 60); c.scale(L.scale, L.scale); c.translate(-50, -60);
  hairBack(c, L);
  body(c, L);
  for (const s of [-1, 1]) { oval(c, 50 + s * (h.brow + 2.4), 50, 4.6, 7.4, s * 0.15); shape(c, L.skin, 2.6); if (L.ear) { oval(c, 50 + s * (h.brow + 3), 60, 2.7, 2.7); shape(c, L.lady ? '#e4dcc9' : '#cf9f1e', 1.8); } }
  headPath(c, h); shape(c, L.skin, 3.4);
  // one hard light from the upper left: the far side of the face goes dark
  c.save(); headPath(c, h); c.clip();
  c.fillStyle = 'rgba(16,14,12,.46)';
  c.beginPath(); c.moveTo(60, 10); c.lineTo(58, 40); c.lineTo(65, 52); c.lineTo(56, 60); c.lineTo(62, 70); c.lineTo(52, 90); c.lineTo(90, 90); c.lineTo(90, 10); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,244,215,.2)'; poly(c, 28, 24, 40, 18, 36, 40, 30, 46); c.fill();
  c.restore();
  lower(c, L, h, dead);
  eyes(c, L, dead);
  hairFront(c, L, h);
  c.restore();
}
