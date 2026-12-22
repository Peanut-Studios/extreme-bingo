// The player's record (every run is a day in the bunker): stats, overalls, settings and the run in progress. Saved in localStorage with an IndexedDB mirror
// (itch.io iframes can block or clear one of them); the newer one wins when the page loads.
import { SUITS, SENTENCES } from './data.js';

const KEY = 'extreme-bingo.save.v1';
const DB = 'extreme-bingo';
const fresh = () => ({ at: 0, look: 1 + Math.floor(Math.random() * 1e6), suit: 'hazard', walked: 0, woke: 0, sentence: 0, run: null, stats: { games: 0, kos: 0, bingos: 0, deepest: 0, escapes: 0, outOn: 0, mostKos: 0, sentence: 0 }, settings: { sfx: 0.8, music: 0.6, voice: 0.9, shake: true } });
export const save = fresh();
let db = null;

function merge(rec) {
  if (!rec || typeof rec !== 'object') return;
  for (const k of ['at', 'look', 'walked', 'woke', 'sentence']) if (Number.isFinite(rec[k])) save[k] = rec[k];
  if (SUITS.some((m) => m.id === rec.suit)) save.suit = rec.suit;
  if (rec.run && Array.isArray(rec.run.log)) save.run = rec.run;
  for (const k of Object.keys(save.stats)) if (rec.stats && Number.isFinite(rec.stats[k])) save.stats[k] = rec.stats[k];
  if (rec.settings) for (const k of Object.keys(save.settings)) if (typeof rec.settings[k] === typeof save.settings[k]) save.settings[k] = rec.settings[k];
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
// How long you can be sent down for: one sentence more than you have already served.
export const longest = () => (save.stats.escapes ? Math.min(SENTENCES, save.stats.sentence + 1) : 0);

// Books a finished run. Returns what is new: { out, best, suits, longer }.
export function record(run) {
  const s = save.stats; const had = SUITS.filter(unlocked).map((m) => m.id); const long = longest(); const out = run.phase === 'out'; const floors = run.at + (out ? 1 : 0);
  s.games += 1; s.kos += run.kos; s.bingos += run.bingos; s.mostKos = Math.max(s.mostKos, run.kos);
  const best = run.at + 1 > s.deepest || (out && !s.escapes); s.deepest = Math.max(s.deepest, run.at + 1);
  if (out) { s.escapes += 1; if (!s.outOn) s.outOn = s.games; s.sentence = Math.max(s.sentence, run.sentence); }
  save.run = null; store();
  return { out, best, floors, suits: SUITS.filter((m) => unlocked(m) && !had.includes(m.id)), longer: longest() > long ? longest() : 0 };
}
