// Bot games per floor: places, wins, turns. Usage: node tools/balance.mjs [games] [level]
import { Match } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';
import { LEVELS } from '../game/js/data.js';

const N = Number(process.argv[2] || 60); const only = process.argv[3];
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const KINDS = {
  planner: {}, 'cashes at once': { hold: 1 }, 'waits for 3': { hold: 3, patience: 4 }, 'never blocks': { cover: false }, 'half random': { sloppy: 0.5 }, random: { sloppy: 1 },
};
if (import.meta.url) for (let L = 0; L < LEVELS.length; L++) {
  if (only !== undefined && Number(only) !== L) continue;
  for (const [name, o] of Object.entries(KINDS)) {
    if (L && name !== 'planner') continue;
    const r = []; const len = [];
    for (let s = 1; s <= N; s++) { const m = playOut(new Match({ seed: s * 7919 + L, level: L }), new Bot({ seed: s, ...o })); const p = m.players[0]; if (p.alive) p.place = 1; r.push(p); if (p.place <= 10) len.push(m.turn); }
    console.log(`${LEVELS[L].name.padEnd(16)} ${name.padEnd(15)} wins ${r.filter((p) => p.place === 1).length}/${N}, top 10 ${r.filter((p) => p.place <= 10).length}, median place ${med(r.map((p) => p.place))}, KOs ${med(r.map((p) => p.kos))}, bingos ${med(r.map((p) => p.bingos))}, biggest ${med(r.map((p) => p.biggest))}, turns when top 10 ${med(len)}`);
  }
}
