// The player's record (every match is a day in the bunker): stats, bolts, marker, settings. Saved in localStorage with an IndexedDB mirror
// (itch.io iframes can block or clear one of them); the newer one wins when the page loads.
import { MARKERS, LEVELS, BOLTS } from './data.js';

const KEY = 'extreme-bingo.save.v1';
const DB = 'extreme-bingo';
const fresh = () => ({ at: 0, bolts: 0, level: 0, look: 1 + Math.floor(Math.random() * 1e6), marker: 'oxblood', coached: 0, woke: 0, stats: { games: 0, wins: 0, kos: 0, bingos: 0, triples: 0, top10: 0, bestStreak: 0, bestPlace: 0, biggest: 0, mostKos: 0, escapes: 0, outOn: 0 }, settings: { sfx: 0.8, music: 0.6, voice: 0.9, shake: true } });
export const save = fresh();
let db = null;

function merge(rec) {
  if (!rec || typeof rec !== 'object') return;
  for (const k of ['at', 'bolts', 'level', 'look', 'coached', 'woke']) if (Number.isFinite(rec[k])) save[k] = rec[k];
  if (MARKERS.some((m) => m.id === rec.marker)) save.marker = rec.marker;
  for (const k of Object.keys(save.stats)) if (rec.stats && Number.isFinite(rec.stats[k])) save.stats[k] = rec.stats[k];
  if (rec.settings) for (const k of Object.keys(save.settings)) if (typeof rec.settings[k] === typeof save.settings[k]) save.settings[k] = rec.settings[k];
  save.level = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(save.level)));
}
const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };

export async function loadSave() {
  let a = null; let b = null;
  try { a = parse(localStorage.getItem(KEY)); } catch { /* blocked */ }
  try {
    db = await new Promise((ok) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      setTimeout(() => ok(null), 1500);
    });
    if (db) b = await new Promise((ok) => { const r = db.transaction('s').objectStore('s').get(KEY); r.onsuccess = () => ok(parse(r.result)); r.onerror = () => ok(null); });
  } catch { /* blocked */ }
  merge([a, b].filter(Boolean).sort((x, y) => (y.at || 0) - (x.at || 0))[0]);
  return save;
}

export function store() {
  save.at = Date.now();
  const text = JSON.stringify(save);
  try { localStorage.setItem(KEY, text); } catch { /* blocked */ }
  try { if (db) db.transaction('s', 'readwrite').objectStore('s').put(text, KEY); } catch { /* blocked */ }
}

export const unlocked = (m) => !m.need || save.stats[m.need[0]] >= m.need[1];
export const today = () => save.stats.games + 1;
export const levelOpen = (i) => save.bolts >= LEVELS[i].bolts;
export const boltsFor = (place, kos) => BOLTS.find(([p]) => place <= p)[1] + kos;

// Books a finished match. Returns what is new: {bolts, best, out, level, markers}; level = the door that just opened, or -1.
export function record(p, level) {
  const before = { open: LEVELS.filter((_, i) => levelOpen(i)).length, marks: MARKERS.filter(unlocked).map((m) => m.id) };
  const s = save.stats; const bolts = boltsFor(p.place, p.kos);
  const best = !s.bestPlace || p.place < s.bestPlace;
  s.games += 1; s.kos += p.kos; s.bingos += p.bingos; s.triples += p.triples;
  if (p.place === 1) s.wins += 1;
  if (p.place <= 10) s.top10 += 1;
  s.bestStreak = Math.max(s.bestStreak, p.bestStreak); s.biggest = Math.max(s.biggest, p.biggest); s.mostKos = Math.max(s.mostKos, p.kos);
  if (best) s.bestPlace = p.place;
  const out = p.place === 1 && level === LEVELS.length - 1; // won on the top level: outside
  if (out) { s.escapes += 1; if (!s.outOn) s.outOn = s.games; }
  save.bolts += bolts;
  store();
  const open = LEVELS.filter((_, i) => levelOpen(i)).length;
  const door = open > before.open ? open - 1 : -1;
  if (door >= 0) { save.level = door; store(); }
  return { bolts, best, out, level: door, markers: MARKERS.filter((m) => unlocked(m) && !before.marks.includes(m.id)) };
}
