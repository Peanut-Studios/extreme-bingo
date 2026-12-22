// Automated playtest. Run: node tests/playtest.mjs
// Rule checks on the pure logic, then the bot plays whole matches on every level.
// Exit code 0 = pass, 1 = fail. Update the bot when the mechanic changes; never delete checks to make it pass.
import { RULES, ROUNDS, LEVELS, PERKS, MARKERS, NUMBERS, PER_COL, CENTER } from '../game/js/data.js';
import { Match } from '../game/js/logic.js';
import { Card, BASE_LINES, OPEN, MARK, SLAB, FREE } from '../game/js/card.js';
import { makeRng } from '../game/js/rng.js';
import { Bot } from '../game/js/bot.js';
import { VOICE } from '../game/js/voice_index.js';
import { ICONS } from '../game/js/icons.js';

const STEP = 1 / 30;
const failures = [];
function check(ok, what) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); }

// A match past the first break with only seat 0 acting, so a check controls everything.
function quiet(perks = [], seed = 5) {
  const m = new Match({ seed });
  for (const p of m.players) { p.offer = null; p.perks = {}; p.mind = null; p.human = true; }
  const p = m.players[0];
  for (const k of perks) { p.offer = [k]; m.pick(0, 0); }
  m.startRound(); m.hold = 0; m.ceilAt = 1e9; m.nextCall = 1e9;
  for (const q of m.players) q.card.st = q.card.st.map((v) => (v === MARK ? OPEN : v));
  return { m, p, q: m.players[1] };
}
const ball = (m, n, kind = 'num') => { const b = { id: ++m.calls, n, kind, at: m.time }; m.belt.unshift(b); return b; };
const run = (m, s) => { for (let t = 0; t < s; t += STEP) m.step(STEP); };
const fill = (p, cells) => { for (const i of cells) if (p.card.st[i] !== FREE) p.card.st[i] = MARK; };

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
  while (c.alive() > 0 && n < 25) { c.pour(1); n += 1; }
  check(c.st[CENTER] === FREE && n >= 5 && n <= 20, `slabs never land on the free space and can block every line (${n} slabs)`);
}

function checkRules() {
  {
    const { m, p } = quiet(); const n = p.card.num[3];
    check(m.mark(0, 3) === 'wrong' && p.jam > 0 && m.mark(0, 3) === 'no', 'marking a number that was not called jams the marker');
    run(m, 1); ball(m, n);
    check(m.mark(0, 3) === 'ok' && p.card.st[3] === MARK && p.streak === 1, 'marking a called number works and starts a streak');
    check(p.charge === 2, 'a mark on the newest ball charges the hammer twice as fast');
  }
  {
    const { m, p } = quiet(); p.streak = 9; m.dropOff(p, ball(m, p.card.num[0]));
    check(p.streak === 9 - RULES.missCost, 'a ball that drops off unmarked costs streak');
  }
  {
    const { m, p, q } = quiet(); fill(p, BASE_LINES[0]);
    check(p.card.complete().length === 1, 'five in a row is a line');
    const old = p.card.num.slice(0, 5).join(); p.aim = 'one'; p.aimAt = 1;
    const r = m.slam(0);
    check(r.n === 1 && r.sent === RULES.power[1] && p.card.num.slice(0, 5).join() !== old && p.card.st[0] === OPEN, 'a slam cashes the line and deals new numbers');
    run(m, RULES.fuse + 0.2);
    check(q.card.slabs() === RULES.power[1], 'the slabs land on the target after the fuse');
    check(m.slam(0) === null, 'no line, no slam');
  }
  {
    const { m, p } = quiet(); fill(p, [...BASE_LINES[0], ...BASE_LINES[1]]); const two = m.power(p, 2);
    check(two > 2 * RULES.power[1] && m.power(p, 3) > two, `holding pays: a double pours ${two}, two singles ${2 * RULES.power[1]}`);
  }
  {
    const { m, p, q } = quiet(); m.send(q, p, 2); fill(p, BASE_LINES[0]); const r = m.slam(0);
    check(r.blocked === 2 && r.sent === RULES.power[1] - 2 && !p.inbox.length, 'a bingo cancels slabs in the inbox before it pours');
  }
  {
    const { m, p } = quiet(); p.card.st[5] = SLAB; p.card.st[24] = SLAB; fill(p, BASE_LINES[0]); m.slam(0);
    check(p.card.st[5] === OPEN, 'a bingo smashes the slabs that touch it');
    p.card.st[7] = SLAB; p.hammers = 1;
    check(m.hammer(0, 7) && p.card.st[7] === MARK && p.hammers === 0 && !m.hammer(0, 7), 'a hammer turns a slab into a mark');
  }
  {
    const { m, p, q } = quiet(); q.card.st = q.card.st.map((v, i) => (i === CENTER ? FREE : SLAB)); q.card.st[0] = OPEN; q.card.st[1] = OPEN; q.card.st[2] = OPEN; q.card.st[3] = OPEN; q.card.st[4] = OPEN;
    m.send(p, q, 3); run(m, RULES.fuse + 0.2);
    check(!q.alive && q.place === 100 && p.kos === 1 && p.hammers === 1 && m.aliveCount === 99, 'a card with no lines left is entombed, and the KO pays a hammer');
  }
  {
    const { m, p } = quiet(); const b = ball(m, 0, 'bomb');
    check(m.defuse(0, b.id) && !m.defuse(0, b.id), 'a bomb can be clicked once');
    const { m: m2, p: p2 } = quiet(); m2.dropOff(p2, ball(m2, 0, 'bomb')); check(p2.card.slabs() === 1, 'a bomb that drops off puts a slab on your card');
    const { m: m3, p: p3 } = quiet(); ball(m3, 0, 'gold'); check(m3.mark(0, 9) === 'ok' && m3.mark(0, 10) === 'wrong' && p3.marks === 1, 'a gold ball marks one cell, any cell');
    check(p.alive, 'defusing hurts nobody');
  }
  {
    const { m, p, q } = quiet(); m.send(q, p, 9); run(m, RULES.fuse + 0.1); const first = p.card.slabs(); run(m, 1); const same = p.card.slabs(); run(m, RULES.rest);
    check(first === RULES.load && same === first && p.card.slabs() === 2 * RULES.load, 'big loads land in parts, so there is time to answer');
  }
  {
    const m = new Match({ seed: 4 }); const seen = new Set(); let fresh = true; for (const p of m.players) p.offer = null; m.startRound(); m.ceilAt = 1e9;
    for (let i = 0; i < NUMBERS * 3; i++) { const n = m.drawNumber(); if (i < NUMBERS) seen.add(n); if (m.recent.slice(1).includes(n)) fresh = false; }
    check(seen.size === NUMBERS && fresh, 'every number is called once per bag, and never while it is still on the belt');
  }
}

function checkPerks() {
  const t = {};
  t.corners = () => { const { m, p } = quiet(['corners']); fill(p, [0, 4, 20, 24]); return m.slam(0)?.n === 1; };
  t.stamp = () => { const { m, p } = quiet(['stamp']); fill(p, [3, 4, 8, 9]); return m.slam(0)?.n === 1; };
  t.loophole = () => quiet(['loophole']).p.card.cellsOf(FREE).length === 2;
  t.knuckles = () => { const { m, p } = quiet(['knuckles']); return m.power(p, 1) === RULES.power[1] + 2; };
  t.marker = () => { const { m, p } = quiet(['marker']); fill(p, BASE_LINES[0]); m.slam(0); return p.card.cellsOf(MARK).length === 2; };
  t.jackhammer = () => { const { m, p } = quiet(['jackhammer']); p.card.st[0] = SLAB; p.card.st[1] = SLAB; p.hammers = 1; m.hammer(0, 0); return p.card.st[1] === OPEN && p.card.st[0] === MARK; };
  t.scaffold = () => { const { m, p, q } = quiet(['scaffold']); m.send(q, p, 1); return p.inbox[0].t === RULES.fuse + 4; };
  t.rebar = () => { const { m, p, q } = quiet(['rebar']); m.send(q, p, 1); run(m, RULES.fuse + 0.2); return q.inbox.reduce((s, e) => s + e.n, 0) === 2; };
  t.robber = () => { const { m, p, q } = quiet(['robber']); p.card.pour(6); q.hitBy = 0; q.hitAt = m.time; m.entomb(q); return p.card.slabs() === 1; };
  t.sevens = () => { const { m, p } = quiet(['sevens']); p.card.num[0] === 7 && p.card.deal(0); const i = p.card.st.findIndex((s, k) => s === OPEN && p.card.num[k] !== 7); ball(m, 7); return m.mark(0, i) === 'ok'; };
  t.inside = () => { let n = 0; for (let s = 1; s <= 60; s++) { const { m, p } = quiet(['inside'], s); m.dropOff(p, ball(m, p.card.num[0])); if (p.card.st[0] === MARK) n += 1; } return n > 15 && n < 45; };
  t.dip = () => { const { m, p } = quiet(['dip']); for (const i of [0, 1, 2, 3, 4]) { if (p.card.st[i] !== OPEN) continue; ball(m, p.card.num[i]); m.mark(0, i); } return p.marks >= 5 && p.card.cellsOf(MARK).length === p.marks; };
  t.belt = () => { const { m, p, q } = quiet(['belt']); return m.beltFor(p) === m.beltFor(q) + 2; };
  t.salts = () => { const { m, p } = quiet(['salts']); ball(m, p.card.num[0]); m.mark(0, 0); return p.streak === 2; };
  t.allin = () => { const { m, p } = quiet(['allin']); return m.power(p, 3) === Math.ceil(RULES.power[3] * 1.5) && m.power(p, 2) === RULES.power[2]; };
  t.rites = () => { const { m, p, q } = quiet(['rites']); p.card.st = p.card.st.map((v) => (v === FREE ? v : SLAB)); p.card.st[0] = OPEN; m.land(p, 1, q.id, 'rival'); const saved = p.alive && p.card.slabs() === 0; p.card.st = p.card.st.map((v) => (v === FREE ? v : SLAB)); p.card.st[0] = OPEN; m.land(p, 1, q.id, 'rival'); return saved && !p.alive; };
  t.bombsquad = () => { const { m, p } = quiet(['bombsquad']); m.defuse(0, ball(m, 0, 'bomb').id); return p.poured === 3; };
  t.shrapnel = () => { const { m, p } = quiet(['shrapnel']); fill(p, BASE_LINES[0]); m.slam(0); return p.poured === RULES.power[1] + 3; };
  t.hardhat = () => { const { m, p, q } = quiet(['hardhat']); m.land(p, 3, q.id, 'rival'); return p.card.slabs() === 2; };
  t.tooth = () => { const { m } = quiet(['tooth']); ball(m, 0, 'gold'); return [0, 1, 2].every((i) => m.mark(0, i) === 'ok') && m.mark(0, 3) === 'wrong'; };
  for (const k of Object.keys(PERKS)) check(t[k] && t[k]() === true, `contraband: ${PERKS[k].name} does what it says`);
}

function checkContent() {
  const need = [...Array.from({ length: NUMBERS }, (_, i) => `n${i + 1}`), 'gold', 'bomb', 'pick', 'r0', 'r1', 'r2', 'r3', 'duel', 'b1', 'b2', 'b3', 'b4', 'b5', 'ceiling', 'danger', 'ko1', 'ko2', 'ko3', 'ko4', 'dead', 'win', 'rites', 'nobody', 'wake', 'door', 'out', 'walls'];
  check(need.every((k) => VOICE[k]), 'the announcer has a clip for every ball and moment');
  check(Object.values(PERKS).every((p) => ICONS[p.icon]), 'every contraband has an icon');
  check(MARKERS.every((m) => ICONS[m.shape] || ['blot', 'x', 'scribble', 'ring'].includes(m.shape)), 'every marker has a shape');
}

function play(seed, level, bot) {
  const m = new Match({ seed, level }); const rounds = [];
  while (!m.over && m.time < 1500) { m.step(STEP); for (const e of m.events) if (e.type === 'round') rounds.push(m.aliveCount); bot.act(m, bot.decide(m, STEP)); }
  return { m, rounds };
}
const log = (m) => m.players.map((p) => `${p.place}:${p.kos}:${p.bingos}`).join();

checkCards(); checkRules(); checkPerks(); checkContent();

const a = play(12345, 0, new Bot()); const b = play(12345, 0, new Bot()); const c = play(12346, 0, new Bot());
check(a.m.over && a.m.players.filter((p) => p.place === 1).length === 1, 'a match ends with one last card');
check(new Set(a.m.players.map((p) => p.place)).size === RULES.seats, 'every seat gets its own place');
check(a.rounds.length === ROUNDS.length, `a match has ${ROUNDS.length} rounds (${a.rounds.join(' > ')})`);
check(log(a.m) === log(b.m) && log(a.m) !== log(c.m), 'the same seed and commands replay the same match (needed for multiplayer)');

const N = 24;
function season(level, make) {
  const r = Array.from({ length: N }, (_, i) => play((i + 1) * 7919 + level, level, make(i + 1)).m);
  const places = r.map((m) => m.players[0].place).sort((x, y) => x - y); const times = r.map((m) => m.time).sort((x, y) => x - y);
  const s = { wins: places.filter((x) => x === 1).length, top10: places.filter((x) => x <= 10).length, mid: places[N >> 1], time: times[N >> 1], long: times[N - 1] };
  return s;
}
const show = (name, s) => console.log(`balance: ${name}: ${s.wins}/${N} wins, ${s.top10} top 10, median place ${s.mid}, median match ${s.time.toFixed(0)} s (longest ${s.long.toFixed(0)})`);
const sharp = (seed) => new Bot({ seed, react: 0.7, see: 0.97 });
const easy = season(0, (seed) => new Bot({ seed })); show('careful player, cells', easy);
const fast = season(0, sharp); show('sharp player, cells', fast);
const slow = season(0, (seed) => new Bot({ seed, react: 2.2, see: 0.65, hold: 1 })); show('sleepy player, cells', slow);
const deep = season(4, sharp); show('sharp player, car park', deep);
const idle = season(0, () => new Bot({ playing: false })); show('nobody at the table', idle);
check(easy.wins >= 3 && easy.wins <= N * 0.6, 'a careful player wins sometimes, not always');
check(easy.top10 >= N * 0.4, 'a careful player often reaches the final 10 on the first level');
check(fast.wins > slow.wins && fast.mid < slow.mid, 'playing better places better');
check(deep.wins < fast.wins && deep.mid > fast.mid, 'the car park is harder than the cells');
check(idle.wins === 0 && idle.mid > 60, 'doing nothing gets you buried');
check([easy, fast, deep].every((s) => s.time > 170 && s.time < 400 && s.long < 560), 'a match takes about 3 to 6 minutes');

if (failures.length) { console.log(`PLAYTEST FAIL (${failures.length})`); process.exit(1); }
console.log('PLAYTEST PASS');
