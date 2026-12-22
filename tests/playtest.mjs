// Checks the rules, the rivals, every tool and the balance with bot runs. No browser.
// Run: node tests/playtest.mjs
import { LEVELS, TOOLS, KINDS, SUITS, RULES, SENTENCES, UI_ICONS } from '../game/js/data.js';
import { ICONS } from '../game/js/icons.js';
import { VOICE } from '../game/js/voice_index.js';
import { makeRng } from '../game/js/rng.js';
import { Floor, SOLID, HOLE, PILLAR, STAY, UP, RIGHT, DOWN, LEFT, LINES, CELLS, away, to } from '../game/js/floor.js';
import { Run } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';

let failed = 0; let count = 0;
const check = (ok, what) => { count += 1; if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A bare floor with people where the test wants them. spots: [[cell, kind, plan]], seat 0 is you.
function board(spots, { holes = [], hot = [], next = [], tools = {}, soap = false, rope = false, pillars = [] } = {}) {
  const f = new Floor({ level: { ...LEVELS[0], pillars: 0, soap }, rng: makeRng(1), people: spots.map(([, kind = 'con'], i) => ({ kind, name: `P${i}`, look: 1 })), tools, rope });
  spots.forEach(([at, , plan = [STAY]], i) => { f.people[i].at = at; f.people[i].plan = plan; });
  for (const i of holes) f.st[i] = HOLE; for (const i of pillars) f.st[i] = PILLAR; f.hot = hot; f.next = next; f.later = []; f.events = []; return f;
}
const kinds = (f) => f.events.map((e) => e.type);

// ---------- data ----------
check(LINES.length === 12 && LINES.every((l) => new Set(l).size === 5), 'a card has 12 lines of five');
check(LEVELS.every((l, i) => l.left === 5 ** (LEVELS.length - i) && l.rivals.length === RULES.people - 1 && l.floor === i - LEVELS.length), 'five people a card, five floors: 3125 went in');
check(LEVELS.every((l) => l.rivals.every((k) => KINDS[k])), 'every rival kind exists');
check([...Object.values(TOOLS).map((t) => t.icon), ...UI_ICONS].every((n) => ICONS[n]), 'every icon is in icons.js');
check(Array.from({ length: 35 }, (_, i) => `n${i + 1}`).every((k) => VOICE[k]) && ['f1', 'f2', 'f3', 'f4', 'pick', 'up', 'duel', 'bingo', 'double', 'triple', 'ko1', 'ko2', 'ko3', 'ko4', 'dead', 'rope', 'nobody', 'wake', 'out'].every((k) => VOICE[k]), 'the announcer has a clip for every number and line');
check(SUITS[0].need === undefined && SUITS.slice(1).every((s) => s.need && s.how), 'the first overalls are free, the others are earned');

// ---------- a card ----------
{
  let ok = true; let far = true;
  for (let s = 1; s <= 60; s++) for (const level of LEVELS) {
    const f = new Run({ seed: s, level: LEVELS.indexOf(level) }).floor;
    ok = ok && f.num.every((n, i) => Math.floor((n - 1) / 7) === i % 5) && new Set(f.num).size === CELLS;
    far = far && new Set(f.people.map((p) => p.at)).size === 5 && f.people.every((p) => f.st[p.at] === SOLID) && f.st.filter((x) => x === PILLAR).length === level.pillars;
  }
  check(ok, 'the numbers stand under their letters and never repeat'); check(far, 'everybody starts on their own solid tile');
}

// ---------- moving and shoving ----------
{
  let f = board([[12], [0]]); f.play(RIGHT); check(f.you.at === 13, 'a step moves you one tile');
  f = board([[4], [20]]); check(!f.can(RIGHT) && !f.can(UP) && f.can(LEFT) && f.can(STAY) && !f.play(UP) && f.turn === 1, 'walls stop you, and a move that is not possible costs nothing');
  f = board([[12], [20]], { holes: [13] }); f.play(RIGHT); check(f.you.at === 14 && kinds(f).includes('leap'), 'you leap over a hole');
  f = board([[12], [20]], { holes: [13, 14] }); check(!f.can(RIGHT), 'two holes are too wide');
  f = board([[12], [20]], { pillars: [13] }); check(!f.can(RIGHT), 'a pillar is in the way');
  f = board([[12], [13], [0]]); f.resolve(RIGHT); check(f.you.at === 13 && f.people[1].at === 14, 'walking into somebody shoves them on, and you take their place');
  f = board([[12], [13], [0]], { holes: [14] }); f.resolve(RIGHT); check(!f.people[1].alive && f.you.kos === 1 && f.you.at === 13, 'a shove into a hole is a KO');
  f = board([[11], [12], [13], [0]], { holes: [14] }); f.resolve(RIGHT); check(f.you.at === 12 && f.people[1].at === 13 && !f.people[2].alive && f.you.kos === 1, 'a shove goes through a row of people');
  f = board([[13], [14, 'con', [LEFT]], [0]]); f.resolve(RIGHT); check(f.you.at === 13 && f.people[1].at === 14 && kinds(f).includes('stun'), 'somebody against the wall is winded and loses the move');
  f = board([[12], [13, 'slab', [UP]], [0]]); f.resolve(RIGHT); check(f.people[1].at === 13 && f.you.at === 12, 'a slab cannot be shoved, but loses the move');
  f = board([[12], [11, 'bruiser', [RIGHT]], [0]]); f.resolve(STAY); check(f.you.at === 14 && f.people[1].at === 12, 'a bruiser shoves you two tiles');
  f = board([[12], [0, 'runner', [RIGHT, DOWN]]]); f.resolve(STAY); check(f.people[1].at === 6, 'a runner moves twice');
  f = board([[10], [11], [24]], { soap: true }); f.resolve(RIGHT); check(f.people[1].at === 14 && f.you.at === 11, 'on soap a shove slides until something stops it');
  f = board([[12], [11, 'con', [RIGHT]], [0]], { holes: [13] }); f.resolve(UP); check(f.people[1].at === 12 && f.you.alive, 'step aside and the shove hits nothing');
  f = board([[17], [12, 'con', [RIGHT]], [0]], { holes: [8] }); f.resolve(UP); check(!f.people[1].alive && f.you.kos === 1, 'a rival you moved carries out the plan anyway, straight into a hole');
  f = board([[12], [13, 'con', [LEFT + 4]], [0]], { holes: [12 - 1] }); f.people[0].at = 22; f.resolve(STAY); check(!f.people[1].alive, 'a leap that lands on a hole is a fall');
}

// ---------- the floor going ----------
{
  let f = board([[12], [0], [4]], { hot: [0, 7], next: [8] }); f.play(STAY); check(f.st[0] === HOLE && f.st[7] === HOLE && !f.people[1].alive && f.people[2].alive, 'red tiles drop at the end of the turn with whoever stands on them');
  check(f.hot.includes(8) && f.turn === 2, 'the next numbers become the red ones');
  f = board([[12], [0]], { hot: [12] }); f.play(STAY); check(f.over === 'dead' && f.you.place > 1, 'you can fall too');
  f = board([[12], [0]], { hot: [0] }); f.play(STAY); check(f.over === 'won' && f.you.place === 1, 'the last one standing wins the card');
  f = board([[12], [13]], { holes: [14], hot: [13] }); f.play(RIGHT); check(f.over === 'won' && f.you.alive, 'when the last rival is gone, the floor stops');
  f = board([[12], [0], [4]], { hot: [0] }); f.people[1].by = 0; f.people[1].byTurn = 0; f.turn = 1; f.play(STAY); check(f.you.kos === 1, 'a fall in the turn after your shove is still your KO');
}

// ---------- bingo ----------
{
  const row2 = [10, 11, 13, 14];
  let f = board([[7], [2], [17], [6]], { holes: row2 }); check(f.gold().has(12), 'the last tile of a line is a bingo tile');
  f.resolve(DOWN); check(f.you.bingos === 1 && f.people[1].at === 2 && f.you.at === 12, 'stepping on it calls BINGO');
  check(f.people[2].at === 22, 'BINGO shoves whoever is in the way first, then throws everybody back');
  f = board([[7], [16], [18], [2]], { holes: [...row2, 15, 19] }); f.resolve(DOWN); check(!f.people[1].alive && !f.people[2].alive && f.you.kos === 2, 'thrown into a hole is a KO');
  check(!f.gold().has(12), 'a line pays once');
  f = board([[7], [0], [17, 'con', [UP]]], { holes: row2 }); f.resolve(STAY); check(f.people[2].bingos === 1 && f.you.at === 2, 'rivals can call it too');
  check(away(12, 2) === UP && away(12, 14) === RIGHT && away(12, 22) === DOWN && away(12, 15) === LEFT, 'the blast goes straight away from the caller');
}

// ---------- what you see is what happens ----------
{
  let ok = 0; let all = 0;
  for (let s = 1; s <= 40; s++) {
    const r = new Run({ seed: s * 31, level: s % 5 }); const rng = makeRng(s);
    while (r.phase === 'floor') { const f = r.floor; const d = rng.pick([STAY, 0, 1, 2, 3].filter((x) => f.can(x))); const g = f.peek(d); const before = JSON.stringify(f.st); if (JSON.stringify(f.st) !== before) break; r.play(d); all += 1; if (f.people.every((p, i) => p.alive === g.people[i].alive && p.at === g.people[i].at && p.kos === g.people[i].kos)) ok += 1; }
  }
  check(ok === all && all > 100, `the preview is exact (${ok} of ${all} random turns)`);
  const f = new Run({ seed: 3 }).floor; const copy = JSON.stringify([f.st, f.people, f.hot, f.next]); for (const d of [STAY, 0, 1, 2, 3]) f.peek(d); check(JSON.stringify([f.st, f.people, f.hot, f.next]) === copy && f.events.length === 0, 'looking changes nothing');
  let bad = 0; let turns = 0;
  for (let s = 1; s <= 80; s++) { const r = new Run({ seed: s * 101, level: s % 5 }); const bot = new Bot({ seed: s, kind: 'greedy' }); while (r.phase === 'floor') { const q = r.floor; if (!q.hot.includes(q.you.at)) { turns += 1; if (![STAY, 0, 1, 2, 3].some((d) => q.can(d) && q.peek(d).you.alive)) bad += 1; } r.play(bot.decide(r).move); } }
  check(bad / turns < 0.005, `unless you stand on a red tile, there is a way to live (${turns - bad} of ${turns} turns)`);
}

// ---------- tools ----------
{
  let f = board([[12], [0], [4]], { tools: { papers: 1 } }); check(f.use('papers', 0) && f.you.at === 0 && f.people[1].at === 12 && f.left('papers') === 0 && !f.use('papers', 4) && f.turn === 1, 'SWAPPED PAPERS swaps you with a rival, once, and costs no move');
  f = board([[12], [0]], { tools: { ball: 1 } }); f.use('ball', 0); f.play(STAY); check(f.over === 'won' && f.you.kos === 1, 'LOADED BALL drops the tile you pick, and it is your KO');
  f = board([[12], [0]], { hot: [12], tools: { whiteout: 1 } }); f.use('whiteout', 12); f.play(STAY); check(f.you.alive && f.st[12] === SOLID, 'WHITE-OUT saves a red tile');
  f = board([[12], [0]], { holes: [13], tools: { cement: 1 } }); f.use('cement', 13); check(f.st[13] === SOLID, 'QUICK CEMENT fills a hole');
  f = board([[12], [14], [0]], { holes: [13], tools: { hook: 1 } }); f.use('hook', 14); check(!f.people[1].alive && f.you.kos === 1, 'MEAT HOOK pulls a rival into the hole between you');
  f = board([[12], [0]], { tools: { springs: 1 } }); f.use('springs', 14); check(f.you.at === 14, 'BED SPRINGS jumps two tiles');
  f = board([[12], [11, 'con', [RIGHT]], [0]], { tools: { flash: 1 } }); f.use('flash', 12); f.resolve(STAY); check(f.you.at === 12 && f.people[1].at === 11, 'FLASHBULB costs every rival the move');
  f = board([[10], [11], [0]], { tools: { crowbar: 1 } }); f.resolve(RIGHT); check(f.people[1].at === 13, 'CROWBAR shoves two tiles');
  f = board([[12], [11, 'con', [RIGHT]], [0]], { tools: { boots: 1 } }); f.resolve(STAY); check(f.you.at === 12, 'STEEL TOES: staying put, you cannot be shoved');
  f = board([[12], [0], [4]], { hot: [12], rope: true, tools: { rope: 1 } }); f.play(STAY); check(f.you.alive && !f.rope && f.st[f.you.at] === SOLID && !f.over, 'BEDSHEET ROPE: you climb out once');
  f = board([[7], [12], [24]], { holes: [0, 1, 3, 4], tools: { horn: 1 } }); f.resolve(UP); check(f.you.bingos === 1 && f.people[1].at === 22, 'MEGAPHONE throws everybody two tiles');
  f = board([[12], [13], [0]], { holes: [14], tools: { pockets: 1, ball: 1 } }); f.spent.ball = 1; f.resolve(RIGHT); check(f.left('ball') === 1, 'QUICK FINGERS gives a spent tool back for a KO');
  check(Object.keys(TOOLS).every((k) => (TOOLS[k].active ? new Floor({ level: LEVELS[0], rng: makeRng(2), people: [{ kind: 'con', look: 1 }, { kind: 'con', look: 1 }], tools: { [k]: 1 } }).targets(k) instanceof Array : true)), 'every tool in your hand knows its targets');
}

// ---------- a run ----------
{
  const a = playOut(new Run({ seed: 77 }), new Bot({ seed: 2 })); const b = playOut(new Run({ seed: 77 }), new Bot({ seed: 2 }));
  check(same(a.log, b.log) && a.phase === b.phase, 'the same seed and moves give the same run');
  let r = new Run({ seed: 5 }); const bot = new Bot({ seed: 1 }); for (let i = 0; i < 14 && ['floor', 'pick'].includes(r.phase); i++) { if (r.phase === 'pick') r.take(0); else { const m = bot.decide(r); if (m.tool) r.use(m.tool, m.at); else r.play(m.move); } }
  const copy = Run.replay(JSON.parse(JSON.stringify({ seed: r.seed, look: r.look, sentence: r.sentence, log: r.log }))); check(copy && same(copy.floor.people.map((p) => [p.at, p.alive, p.plan]), r.floor.people.map((p) => [p.at, p.alive, p.plan])) && same(copy.floor.hot, r.floor.hot), 'a saved run comes back exactly as it was');
  check(Run.replay({ seed: 5, look: 1, sentence: 0, log: [9, 9] }) === null, 'a run that does not fit the rules is thrown away');
  r = new Run({ seed: 8 }); r.floor.over = 'won'; r.after(); check(r.phase === 'pick' && r.offer.length === 3 && new Set(r.offer).size === 3, 'after a floor you pick 1 of 3 tools'); r.take(1); check(r.at === 1 && r.phase === 'floor' && r.floor.people.length === 5 && r.left === 625, 'and go up one floor');
  r = new Run({ seed: 8, level: 4 }); r.floor.over = 'won'; r.after(); check(r.phase === 'out', 'winning on -1 gets you out');
  const h = new Run({ seed: 8, sentence: SENTENCES }); check(h.level.skill > LEVELS[0].skill && h.level.drops[0] === LEVELS[0].drops[0] + 1, 'a longer sentence is harder');
}

// ---------- balance: thinking has to beat clicking ----------
{
  const N = 150; const res = {};
  for (const kind of ['think', 'greedy', 'random']) { let out = 0; let past = 0; let kos = 0; const turns = []; for (let s = 1; s <= N; s++) { const r = playOut(new Run({ seed: s * 7919 }), new Bot({ seed: s, kind })); if (r.phase === 'out') { out += 1; turns.push(r.turns); } if (r.at >= 2 || r.phase === 'out') past += 1; kos += r.kos; } res[kind] = { out, past, kos: kos / N, turns: turns.sort((a, b) => a - b)[turns.length >> 1] || 0 }; console.log(`balance: ${kind}: out ${out}/${N}, past the second floor ${past}, ${res[kind].kos.toFixed(1)} KOs a run${turns.length ? `, ${res[kind].turns} turns to get out` : ''}`); }
  check(res.think.out / N > 0.35 && res.think.out / N < 0.75, 'somebody who thinks one turn ahead gets out about half the time');
  check(res.greedy.out < res.think.out * 0.6, 'only looking after yourself this turn is not enough');
  check(res.random.out === 0 && res.random.past / N < 0.04, 'clicking at random gets nowhere');
  check(res.think.kos > 4, 'falls are your doing, not only luck');
  check(res.think.turns >= 20 && res.think.turns <= 45, 'a full run is 20 to 45 turns');
}

console.log(failed ? `PLAYTEST FAIL (${failed} of ${count})` : `PLAYTEST PASS (${count} checks)`);
process.exit(failed ? 1 : 0);
