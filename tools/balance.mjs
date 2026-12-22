// Bot games per sublevel: places, wins, round lengths. Usage: node tools/balance.mjs [games] [level]
import { Match } from '../game/js/logic.js';
import { Bot } from '../game/js/bot.js';
import { LEVELS } from '../game/js/data.js';

const N = Number(process.argv[2] || 30);
const only = process.argv[3];
const STEP = 1 / 30;
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
export function play(seed, level, bot, watch) {
  const m = new Match({ seed, level });
  const ends = [];
  let r = 0;
  while (!m.over && m.time < 1200) {
    m.step(STEP);
    if (m.round !== r) { ends.push(m.time); r = m.round; }
    const a = bot.decide(m, STEP); bot.act(m, a);
    if (watch) watch(m);
  }
  ends.push(m.time);
  return { m, ends };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  for (let L = 0; L < LEVELS.length; L++) {
    if (only !== undefined && Number(only) !== L) continue;
    const places = []; const ends = [[], [], [], []]; const kos = []; const bingos = []; const biggest = []; const lens = [];
    for (let s = 1; s <= N; s++) {
      const { m, ends: e } = play(s * 7919 + L, L, new Bot({ seed: s }));
      const p = m.players[0];
      places.push(p.place); kos.push(p.kos); bingos.push(p.bingos); biggest.push(p.biggest); lens.push(m.time);
      e.forEach((t, i) => ends[i].push(t - (i ? e[i - 1] : 0)));
    }
    console.log(`${LEVELS[L].name}: wins ${places.filter((x) => x === 1).length}/${N}, top10 ${places.filter((x) => x <= 10).length}, median place ${med(places)}, kos ${med(kos)} (max ${Math.max(...kos)}), bingos ${med(bingos)}, biggest ${med(biggest)}, rounds ${ends.map((x) => med(x).toFixed(0)).join('/')} s, total ${med(lens).toFixed(0)} s`);
  }
}
