// Concrete, made in code: textures for the wall, the slabs and the interface panels.
import { makeRng } from './rng.js';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

const noiseCache = {};
// Grey noise around 128: a small random tile scaled up in octaves.
function noise(size, seed) {
  const key = `${size}/${seed}`;
  if (noiseCache[key]) return noiseCache[key];
  const r = makeRng(seed); const cv = canvas(size, size); const c = cv.getContext('2d');
  c.fillStyle = '#808080'; c.fillRect(0, 0, size, size);
  for (const [n, a] of [[6, 0.55], [14, 0.4], [40, 0.32], [110, 0.26], [size, 0.24]]) {
    const t = canvas(n, n); const x = t.getContext('2d'); const d = x.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = r.next() * 255; d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    c.globalAlpha = a; c.imageSmoothingEnabled = true; c.drawImage(t, 0, 0, size, size);
  }
  noiseCache[key] = cv;
  return cv;
}

// Fills a rect with worn concrete.
export function concrete(c, x, y, w, h, { base = '#5b5750', seed = 1, grit = 0.55, pits = 1, k = 1 } = {}) {
  const r = makeRng(seed + 99);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = base; c.fillRect(x, y, w, h);
  c.globalCompositeOperation = 'overlay'; c.globalAlpha = grit;
  const n = noise(512, seed % 3); const s = 512 * k;
  const ox = r.next() * s; const oy = r.next() * s;
  for (let i = x - ox; i < x + w; i += s) for (let j = y - oy; j < y + h; j += s) c.drawImage(n, i, j, s, s);
  c.globalCompositeOperation = 'source-over';
  const count = Math.round((w * h) / (900 * k * k) * pits);
  for (let i = 0; i < count; i++) {
    const px = x + r.next() * w; const py = y + r.next() * h; const s2 = (0.4 + r.next() ** 4 * 2.6) * k;
    c.globalAlpha = 0.25 + r.next() * 0.4; c.fillStyle = '#14120f'; c.beginPath(); c.ellipse(px, py, s2, s2 * 0.8, 0, 0, 7); c.fill();
    c.globalAlpha = 0.16; c.fillStyle = '#fff'; c.fillRect(px - s2, py + s2, s2 * 2, 0.6 * k);
  }
  c.restore();
}

// A jagged crack.
export function crack(c, x, y, len, ang, seed, w = 1.6) {
  const r = makeRng(seed + 5);
  c.save(); c.strokeStyle = 'rgba(12,10,8,.85)'; c.lineCap = 'round';
  let px = x; let py = y; let a = ang; const n = 7;
  for (let i = 0; i < n; i++) {
    a += (r.next() - 0.5) * 1.3; const nx = px + Math.cos(a) * (len / n); const ny = py + Math.sin(a) * (len / n);
    c.lineWidth = w * (1 - i / n) + 0.3; c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
    if (r.next() < 0.35) { c.lineWidth *= 0.6; c.beginPath(); c.moveTo(nx, ny); c.lineTo(nx + Math.cos(a + 1) * (len / n), ny + Math.sin(a + 1) * (len / n)); c.stroke(); }
    px = nx; py = ny;
  }
  c.restore();
}

// One slab: a poured block with a lit top edge, a dark side and a crack.
export function slab(c, x, y, w, h, seed = 1, { base = '#6a665d', k = 1 } = {}) {
  concrete(c, x, y, w, h, { base, seed, grit: 0.6, pits: 2.2, k });
  const e = Math.max(1, Math.min(w, h) * 0.07);
  c.fillStyle = 'rgba(255,248,225,.26)'; c.fillRect(x, y, w, e); c.fillRect(x, y, e * 0.6, h);
  c.fillStyle = 'rgba(8,7,5,.55)'; c.fillRect(x, y + h - e * 1.5, w, e * 1.5); c.fillRect(x + w - e, y, e, h);
  crack(c, x + w * (0.2 + (seed % 5) * 0.13), y + h * 0.05, h * 0.8, 1.2 + (seed % 3) * 0.3, seed, Math.max(0.8, w * 0.022));
}

// The bunker wall: board-marked concrete, tie holes, water stains, one work light from above.
export function paintWall(c, W, H, level, index) {
  concrete(c, 0, 0, W, H, { base: level.wall, seed: 3 + index, grit: 0.75, k: 1.6 });
  const r = makeRng(40 + index);
  // boards
  for (let y = 0; y < H; y += 30) {
    c.fillStyle = r.next() < 0.5 ? `rgba(0,0,0,${r.next() * 0.16})` : `rgba(255,245,220,${r.next() * 0.06})`; c.fillRect(0, y, W, 30);
    c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(0, y, W, 1.4); c.fillStyle = 'rgba(255,245,220,.07)'; c.fillRect(0, y + 1.4, W, 1);
    for (let k = 0; k < 7; k++) { c.fillStyle = `rgba(0,0,0,${0.05 + r.next() * 0.08})`; c.fillRect(r.next() * W, y + 4 + r.next() * 22, 60 + r.next() * 260, 0.8); }
  }
  for (let x = 160; x < W; x += 320) {
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x, 0, 2.4, H); c.fillStyle = 'rgba(255,245,220,.09)'; c.fillRect(x + 2.4, 0, 1.2, H);
    for (let y = 105; y < H; y += 180) for (const dx of [-60, 60]) {
      c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.arc(x + dx, y, 6, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,245,220,.12)'; c.lineWidth = 1; c.beginPath(); c.arc(x + dx, y + 1, 7, 0.3, 2.8); c.stroke();
    }
  }
  // water and rust running down
  for (let i = 0; i < 38; i++) {
    const x = r.next() * W; const y = r.next() * H * 0.5; const h = 120 + r.next() * 420; const w = 3 + r.next() * 26;
    const g = c.createLinearGradient(0, y, 0, y + h); const col = r.next() < 0.22 ? '74,40,20' : '10,9,7';
    g.addColorStop(0, `rgba(${col},${0.16 + r.next() * 0.26})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x, y, w, h);
  }
  // the sublevel number, stencilled over the whole wall
  c.save(); c.globalAlpha = 0.17; c.fillStyle = '#0c0b09'; c.font = "900 760px 'Big Shoulders Stencil'"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`-${index + 1}`, W / 2 - 40, H / 2 + 40); c.restore();
  // light
  c.save(); c.globalCompositeOperation = 'overlay';
  let g = c.createRadialGradient(W / 2, -40, 20, W / 2, 60, W * 0.62); g.addColorStop(0, level.light); g.addColorStop(0.35, `${level.light}88`); g.addColorStop(1, `${level.light}00`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'multiply';
  g = c.createRadialGradient(W / 2, H * 0.3, 160, W / 2, H * 0.42, W * 0.66); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#8d8880'); g.addColorStop(1, '#2b2824'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.restore();
}
