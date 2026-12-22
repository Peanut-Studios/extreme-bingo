// Bot runs: how far each kind of player gets. Usage: node tools/balance.mjs [runs] [floor 0..4]
import { Run } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';
import { LEVELS } from '../game/js/data.js';

const N = Number(process.argv[2] || 100); const only = process.argv[3];
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? '-';
for (const kind of ['think', 'greedy', 'camper', 'random']) {
  const reach = LEVELS.map(() => 0); let out = 0; const kos = []; const turns = []; const bingos = [];
  for (let s = 1; s <= N; s++) { const r = playOut(new Run({ seed: s * 7919 }), new Bot({ seed: s, kind })); for (let i = 0; i <= r.at; i++) reach[i] += 1; if (r.phase === 'out') out += 1; kos.push(r.kos); turns.push(r.turns); bingos.push(r.bingos); }
  console.log(`${kind.padEnd(8)} reached ${reach.join(' ')} out ${out} of ${N}; KOs ${med(kos)}, bingos ${med(bingos)}, turns ${med(turns)}`);
}
for (let L = 0; L < LEVELS.length; L++) {
  if (only !== undefined && Number(only) !== L) continue;
  let win = 0; const t = []; let kos = 0; let bingo = 0; let all = 0; let pit = 0; let drop = 0; let forced = 0; let turns = 0; let good = 0; let mine = 0;
  for (let s = 1; s <= N; s++) {
    const r = new Run({ seed: s * 104729 + L, level: L }); const b = new Bot({ seed: s }); const f = r.floor;
    while (!f.over && f.turn < 60) {
      const live = [-1, 0, 1, 2, 3].filter((d) => f.can(d) && f.peek(d).you.alive).length; const legal = [-1, 0, 1, 2, 3].filter((d) => f.can(d)).length;
      turns += 1; if (!live) forced += 1; good += live / legal;
      r.play(b.decide(r).move ?? -1); for (const e of f.events) { if (e.type === 'fall') { all += 1; if (e.how === 'pit') pit += 1; else drop += 1; if (e.by === 0) mine += 1; } if (e.type === 'bingo') bingo += 1; } f.events = [];
    }
    if (f.over === 'won') win += 1; t.push(f.turn); kos += f.you.kos;
  }
  console.log(`${LEVELS[L].name.padEnd(16)} thinker wins ${win}/${N}, turns ${med(t)} (max ${Math.max(...t)}), your KOs ${(kos / N).toFixed(2)}, bingos a floor ${(bingo / N).toFixed(2)}, falls: ${pit} shoved or walked in, ${drop} dropped; moves that survive ${(100 * good / turns).toFixed(0)}%, no way out ${forced}/${turns}`);
}
