// Automated playtest. Run: node tests/playtest.mjs
// Rule checks on the pure logic, then the bot plays whole matches on every level.
// Exit code 0 = pass, 1 = fail. Update the bot when the mechanic changes; never delete checks to make it pass.
import { RULES, ROUNDS, LEVELS, PERKS, MARKERS, NUMBERS, PER_COL, CENTER } from '../game/js/data.js';
import { Match } from '../game/js/logic.js';
import { Card, BASE_LINES, OPEN, MARK, SLAB, FREE } from '../game/js/card.js';
import { makeRng } from '../game/js/rng.js';
import { Bot, playOut } from '../game/js/bot.js';
import { VOICE } from '../game/js/voice_index.js';
import { ICONS } from '../game/js/icons.js';

const failures = [];
function check(ok, what) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); }

// A match past the first break where only the test acts: every seat is a person, cards and cages are clean.
function quiet(perks = [], seed = 5) {
  const m = new Match({ seed, humans: Array.from({ length: RULES.seats }, (_, i) => i) });
  for (const p of m.players) { p.offer = null; p.perks = {}; p.respins = 0; }
  m.startRound();
  for (const q of m.players) q.card.st = q.card.st.map((v) => (v === MARK ? OPEN : v));
  const p = m.players[0]; const q = m.rivals(p)[0];
  for (const k of perks) m.gain(p, k);
  p.aimAt = q.id; m.events = [];
  return { m, p, q };
}
const give = (m, p, n, kind = 'num') => { const b = m.makeBall(kind, n); p.rack.push(b); return b.id; };
const fill = (p, cells) => { for (const i of cells) if (p.card.st[i] !== FREE) p.card.st[i] = MARK; };
const other = (p, cell) => { const c = cell % 5; for (let n = c * PER_COL + 1; ; n++) if (!p.card.num.includes(n)) return n; };
const wall = (p, open) => { p.card.st = p.card.st.map((v, i) => (v === FREE ? v : open.includes(i) ? OPEN : SLAB)); };

function checkCards() {
  let good = true;
  for (let s = 1; s <= 200; s++) {
    const c = new Card(makeRng(s));
    for (let i = 0; i < 25; i++) if (i !== CENTER) { const col = i % 5; if (c.num[i] <= col * PER_COL || c.num[i] > (col + 1) * PER_COL) good = false; }
    if (new Set(c.num.filter(Boolean)).size !== 24) good = false;
  }
  check(good, 'cards have 24 different numbers, each under its own letter');
  check(BASE_LINES.length === 12, 'a card has 12 lines');
  const c = new Card(makeRng(3)); let n = 0;
  while (c.alive() > 0 && n < 25) { c.drop(c.aimSlabs(1)); n += 1; }
  check(c.st[CENTER] === FREE && n >= 5 && n <= 20, `slabs never land on the free space and can block every line (${n} slabs)`);
}

function checkRules() {
  {
    const { m, p } = quiet();
    check(p.rack.length === RULES.rack && p.plays === RULES.plays, 'a turn starts with a full rack');
    const id = give(m, p, other(p, 2)); // an N ball
    check(!m.play(0, id, 3) && p.plays === RULES.plays, 'a ball only goes in the column of its letter');
    check(m.play(0, id, 2) === 'mark' && p.card.st[2] === MARK && p.plays === RULES.plays - 1 && !p.rack.some((b) => b.id === id), 'a ball marks any open cell of its column');
    check(m.play(0, give(m, p, p.card.num[7]), 7) === 'exact' && p.card.hard[7], 'a ball on its own number is dead on');
    m.play(0, give(m, p, 0, 'gold'), 20); const late = give(m, p, 0, 'gold');
    check(p.card.st[20] === MARK, 'a gold ball goes anywhere');
    check(!m.play(0, late, 21), 'only 3 balls a turn');
    while (m.undo(0));
    check(p.card.cellsOf(MARK).length === 0 && p.plays === RULES.plays, 'undo takes every ball of the turn back');
  }
  {
    const { m, p } = quiet(); p.card.st[2] = SLAB; const old = p.card.num[2];
    check(m.play(0, give(m, p, other(p, 2)), 2) === 'smash' && p.card.st[2] === OPEN && p.card.num[2] !== old, 'a ball breaks a slab in its column');
    for (const i of [6, 7, 8, 24]) p.card.st[i] = SLAB;
    check(m.play(0, give(m, p, 0, 'bomb'), 12) === 'blast' && p.card.slabs() === 1, 'a bomb breaks every slab in a 3x3 block');
  }
  {
    const { m, p } = quiet(); p.respins = 1; const was = p.rack.map((b) => b.id).join(); const all = p.rack.length + p.cage.length;
    check(m.respin(0) && p.rack.map((b) => b.id).join() !== was && p.rack.length + p.cage.length === all && !m.respin(0), 'a re-spin swaps the rack and loses no ball');
  }
  {
    const { m, p, q } = quiet(); fill(p, BASE_LINES[0]); p.card.hard[1] = true;
    check(p.card.complete().length === 1 && m.power(p).total === RULES.power[1] + 1, 'five in a row is a line, and dead-on marks add a slab each');
    const old = p.card.num.slice(0, 5).join(); const r = m.slam(0);
    check(r.n === 1 && p.card.num.slice(0, 5).join() !== old && p.card.st[0] === OPEN && !p.card.hard[1], 'a bingo cashes the line and deals new numbers');
    check(q.card.slabs() === 0 && m.falling(q).length === r.sent, 'the slabs hang over the target first');
    const cells = m.falling(q); m.settle(q);
    check(cells.every((i) => q.card.st[i] === SLAB) && !m.falling(q).length, 'they land on exactly those cells at the end of its turn');
    check(m.slam(0) === null, 'no line, no bingo');
  }
  {
    const { m, p, q } = quiet(); q.card.hard[0] = true; q.card.st[0] = MARK; q.inbox.push({ from: 0, cells: [0], wait: 0 }); m.settle(q);
    check(q.card.st[0] === MARK && !q.card.hard[0], 'a dead-on mark shrugs off one slab');
  }
  check(RULES.power.every((v, i) => i < 2 || v > RULES.power[i - 1] * (i / (i - 1))), `holding pays: a double pours ${RULES.power[2]}, two singles ${2 * RULES.power[1]}`);
  {
    const { m, p, q } = quiet(); m.send(q, p, 4); fill(p, BASE_LINES[0]); const r = m.slam(0, true);
    check(r.blocked === 4 && !m.falling(p).length && r.sent === RULES.power[1] - 4 / RULES.shield, 'cover breaks the slabs over your own card first, 2 for each point');
    const b = quiet(); b.m.send(b.q, b.p, 4); fill(b.p, BASE_LINES[0]); b.m.slam(0);
    check(b.m.falling(b.p).length === 4, 'a plain bingo leaves them hanging');
  }
  {
    const { m, p, q } = quiet(); const cap = m.cap(); m.send(q, p, cap + 5);
    check(m.falling(p).length === cap && m.stacked(p) === 5, `at most ${cap} slabs hang over a card at once`);
    m.settle(p); check(p.card.slabs() === cap && m.falling(p).length === 5 && !m.stacked(p), 'the rest comes down a turn later');
    m.entomb(q); check(!m.falling(p).length, 'the slabs of a buried rival never land');
  }
  {
    const { m, p, q } = quiet(); p.card.st[5] = SLAB; p.card.st[24] = SLAB; fill(p, BASE_LINES[0]); m.slam(0);
    check(p.card.st[5] === OPEN && p.card.st[24] === SLAB, 'a bingo smashes the slabs that touch it');
    q.inbox = []; wall(q, [0, 1, 2, 3, 4]); m.send(p, q, 4); m.settle(q);
    check(!q.alive && q.place === 100 && p.kos === 1 && m.aliveCount === 99 && p.cage[p.cage.length - 1].kind === 'gold', 'a card with no lines left is entombed, and the KO pays a gold ball');
    fill(p, BASE_LINES[1]); p.card.hard.fill(false); check(m.power(p).total === RULES.power[1] + 1, 'every KO adds a slab to your bingos');
  }
  {
    const m = new Match({ seed: 10 }); m.pick(0, 0); const p = m.players[0]; const seen = new Set(); let full = true;
    while (!m.over && p.alive) { if (m.phase === 'break') m.pick(0, 0); else if (m.phase === 'rivals') m.next(); else { if (m.rivals(p).length !== Math.min(RULES.table, m.aliveCount) - 1) full = false; for (const q of m.rivals(p)) seen.add(q.id); m.end(0); } }
    check(full && seen.size > 6, 'an empty chair at your table is filled before your next turn');
  }
  {
    const { m, p } = quiet(); const got = []; p.rack = []; p.cage = [];
    for (let i = 0; i < 7; i++) { m.fillRack(p); got.push(...p.rack.splice(0)); }
    check(new Set(got.filter((b) => b.kind === 'num').slice(0, 33).map((b) => b.n)).size === 33, 'no number comes twice before the cage is empty');
  }
}

function checkPerks() {
  const t = {};
  t.corners = () => { const { m, p } = quiet(['corners']); fill(p, [0, 4, 20, 24]); return m.slam(0)?.n === 1; };
  t.stamp = () => { const { m, p } = quiet(['stamp']); fill(p, [3, 4, 8, 9]); return m.slam(0)?.n === 1; };
  t.loophole = () => quiet(['loophole']).p.card.cellsOf(FREE).length === 2;
  t.knuckles = () => { const { m, p } = quiet(['knuckles']); fill(p, BASE_LINES[0]); return m.power(p).total === RULES.power[1] + 2; };
  t.marker = () => { const { m, p } = quiet(['marker']); fill(p, BASE_LINES[0]); m.slam(0); return p.card.cellsOf(MARK).length === 2; };
  t.jackhammer = () => { const { m, p } = quiet(['jackhammer']); p.card.st[0] = SLAB; p.card.st[1] = SLAB; m.play(0, give(m, p, 1), 0); return p.card.slabs() === 0; };
  t.scaffold = () => { const { m, p, q } = quiet(['scaffold']); m.send(q, p, 1); m.settle(p); const kept = p.card.slabs() === 0; m.settle(p); return kept && p.card.slabs() === 1; };
  t.rebar = () => { const { m, p, q } = quiet(['rebar']); m.send(q, p, 1); m.settle(p); return m.falling(q).length === 2; };
  t.robber = () => { const { m, p, q } = quiet(['robber']); p.card.drop(p.card.aimSlabs(6)); m.entomb(q, 0); return p.card.slabs() === 1; };
  t.sevens = () => { const { m, p } = quiet(['sevens']); return m.play(0, give(m, p, 17), 4) === 'mark'; };
  t.inside = () => { const { m, p } = quiet(['inside']); const was = p.respins; for (let i = 0; i < 3; i++) m.newTurn(); return p.respins === was + 1; };
  t.dip = () => { const { m, p } = quiet(['dip']); p.plays = 9; for (const i of [0, 1, 2, 3]) m.play(0, give(m, p, 0, 'gold'), p.card.cellsOf(OPEN)[i]); return p.card.cellsOf(MARK).length === 5; };
  t.belt = () => { const { m, p } = quiet(['belt']); m.newTurn(); return p.rack.length === RULES.rack + 1; };
  t.salts = () => { const { m, p } = quiet(['salts']); const seen = []; for (let i = 0; i < 3; i++) { m.newTurn(); seen.push(p.plays); } return seen.filter((x) => x === RULES.plays + 1).length === 1; };
  t.allin = () => { const { m, p } = quiet(['allin']); fill(p, [...BASE_LINES[0], ...BASE_LINES[1]]); const two = m.power(p).base; fill(p, BASE_LINES[2]); return two === RULES.power[2] && m.power(p).base === Math.ceil(RULES.power[3] * 1.5); };
  t.rites = () => { const { m, p, q } = quiet(['rites']); wall(p, [0]); m.send(q, p, 1); m.settle(p); const saved = p.alive && p.card.slabs() === 0; wall(p, [0]); m.send(q, p, 1); m.settle(p); return saved && !p.alive; };
  t.bombsquad = () => quiet(['bombsquad']).p.cage.filter((b) => b.kind === 'bomb').length >= 3;
  t.shrapnel = () => { const { m, p, q } = quiet(['shrapnel']); fill(p, BASE_LINES[0]); m.slam(0); return m.rivals(p).every((x) => m.falling(x).length === (x === q ? RULES.power[1] : 1)); };
  t.hardhat = () => { const { m, p, q } = quiet(['hardhat']); m.send(q, p, 3); m.settle(p); return p.card.slabs() === 2; };
  t.tooth = () => quiet(['tooth']).p.cage.filter((b) => b.kind === 'gold').length >= 3;
  for (const k of Object.keys(PERKS)) check(t[k] && t[k]() === true, `contraband: ${PERKS[k].name} does what it says`);
}

function checkContent() {
  const need = [...Array.from({ length: NUMBERS }, (_, i) => `n${i + 1}`), 'gold', 'bomb', 'pick', 'r0', 'r1', 'r2', 'r3', 'duel', 'b1', 'b2', 'b3', 'b4', 'b5', 'ceiling', 'danger', 'ko1', 'ko2', 'ko3', 'ko4', 'dead', 'win', 'rites', 'nobody', 'wake', 'door', 'out', 'walls', 'exact', 'cover'];
  check(need.every((k) => VOICE[k]), 'the announcer has a clip for every ball and moment');
  check(Object.values(PERKS).every((p) => ICONS[p.icon]), 'every contraband has an icon');
  check(MARKERS.every((m) => ICONS[m.shape] || ['blot', 'x', 'scribble', 'ring'].includes(m.shape)), 'every marker has a shape');
}

const play = (seed, level, bot, all = false) => playOut(new Match({ seed, level }), bot, all);
const log = (m) => m.players.map((p) => `${p.place}:${p.kos}:${p.bingos}`).join();

checkCards(); checkRules(); checkPerks(); checkContent();

const a = play(12345, 0, new Bot(), true); const b = play(12345, 0, new Bot(), true); const c = play(12346, 0, new Bot(), true);
// with seat 0 out the others play on when their turns are run
for (const m of [a, b, c]) while (!m.over) { if (m.phase === 'rivals') m.next(); else if (m.phase === 'break') m.startRound(); else { m.phase = 'rivals'; m.queue = m.living().map((x) => x.id); } }
check(a.over && a.players.filter((p) => p.place === 1).length === 1, 'a match ends with one last card');
check(new Set(a.players.map((p) => p.place)).size === RULES.seats, 'every seat gets its own place');
check(a.round === ROUNDS.length - 1, `a match has ${ROUNDS.length} rounds`);
check(log(a) === log(b) && log(a) !== log(c), 'the same seed and commands replay the same match (needed for multiplayer)');

const N = 50;
function season(name, level, options = {}) {
  const r = Array.from({ length: N }, (_, i) => { const m = play((i + 1) * 7919 + level, level, new Bot({ seed: i + 1, ...options })); if (m.players[0].alive) m.players[0].place = 1; return m; });
  const places = r.map((m) => m.players[0].place).sort((x, y) => x - y); const turns = r.filter((m) => m.players[0].place <= 10).map((m) => m.turn).sort((x, y) => x - y);
  const s = { wins: places.filter((x) => x === 1).length, top10: places.filter((x) => x <= 10).length, mid: places[N >> 1], turns: turns[turns.length >> 1] || 0, long: Math.max(0, ...turns) };
  console.log(`balance: ${name}: ${s.wins}/${N} wins, ${s.top10} top 10, median place ${s.mid}${s.turns ? `, ${s.turns} turns to the end (longest ${s.long})` : ''}`);
  return s;
}
const plan = season('plans ahead, cells', 0);
const half = season('every other ball at random, cells', 0, { sloppy: 0.5 });
const dice = season('all balls at random, cells', 0, { sloppy: 1 });
const bare = season('never covers, cells', 0, { cover: false });
const top = season('plans ahead, car park', 4);
const idle = season('nobody at the table', 0, { playing: false });
check(plan.wins >= N * 0.12 && plan.wins <= N * 0.6, 'a player who plans wins sometimes, not always');
check(plan.top10 >= N * 0.45, 'a player who plans often reaches the final 10 on the first level');
check(plan.wins > half.wins && half.mid < dice.mid && dice.wins === 0, 'thinking beats clicking: random play never wins');
check(bare.mid > plan.mid * 2, 'blocking matters');
check(top.wins < plan.wins && top.wins > 0 && top.mid > plan.mid, 'the car park is harder than the cells, and can be won');
check(idle.wins === 0 && idle.mid > 60, 'doing nothing gets you buried');
check(plan.turns >= 25 && plan.turns <= 50 && plan.long < 80, 'a full match takes 25 to 50 turns');

if (failures.length) { console.log(`PLAYTEST FAIL (${failures.length})`); process.exit(1); }
console.log('PLAYTEST PASS');
