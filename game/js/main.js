// Wires the rules (logic.js), the walls (scene.js), the page (ui.js) and the sound together.
import { LEVELS, MARKERS, ROUNDS, WALLS_IN } from './data.js';
import { Match } from './logic.js';
import { OPEN, SLAB } from './card.js';
import { Scene } from './scene.js';
import { Ui, $, letter } from './ui.js';
import { audio } from './audio.js';
import { makeLook } from './mugs.js';
import { save, loadSave, store, record, unlocked, levelOpen } from './save.js';

const ME = 0;
const params = new URLSearchParams(location.search);
const manual = params.has('manual'); // the smoke test drives the clock itself
const state = { phase: 'title', match: null, paused: false }; // title | play | over
let scene; let ui; let looks = []; let hover = -1; let heart = 0; let news = null;
let sel = 0; // id of the ball you picked up
let wait = 0; // seconds until the next rival plays

function start() {
  audio.init();
  const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
  state.match = new Match({ seed, level: save.level, names: { 0: 'You' } });
  looks = state.match.players.map((p) => makeLook(p.id === ME ? save.look : (seed % 9973) * 100 + p.id));
  state.phase = 'play'; state.paused = false; news = null; sel = 0; wait = 0;
  ui.close(); ui.hideTitle(); scene.setLevel(save.level); scene.start(state.match, looks, ME); state.match.events = []; ui.start(state.match, ME);
  audio.say(save.stats.games ? 'wake' : 'nobody', 2);
}

function toTitle() { state.phase = 'title'; state.match = null; state.paused = false; sel = 0; ui.close(); scene.tiles = []; scene.setLevel(save.level); ui.title(); }

// ---------- what you do ----------
const you = () => state.match && state.match.players[ME];
const live = () => state.match && state.phase === 'play' && !state.paused;
const nope = (cell = -1) => { audio.play('wrong', { gain: 0.5 }); if (cell >= 0) ui.wrong(cell); };
const act = {
  hold(id) { if (!live() || !state.match.canPlay(you()) || !you().plays) return; sel = sel === id ? 0 : id; audio.play('clack', { gain: 0.6 }); },
  // Plays the picked ball on this cell. With no ball picked, the one that fits best: its own number, then its letter.
  cell(i) {
    if (!live()) return; const g = state.match; const p = you();
    if (!g.canPlay(p) || !p.plays) { if (p.card.st[i] !== OPEN && p.card.st[i] !== SLAB) return; nope(i); return; }
    let b = p.rack.find((x) => x.id === sel);
    if (!b) { const fits = p.rack.filter((x) => x.kind === 'num' && g.effect(p, x, i)); b = fits.find((x) => g.effect(p, x, i) === 'exact') || fits.find((x) => !p.card.num.some((n, c) => n === x.n && p.card.st[c] === OPEN)) || fits[0]; }
    if (!b || !g.play(ME, b.id, i)) { nope(i); return; }
    sel = 0; flush();
  },
  slam(cover = false) { if (!live()) return; if (state.match.slam(ME, cover)) { sel = 0; flush(); } else nope(); },
  aim(at) { if (live() && state.match.aim(ME, at)) audio.play('click'); },
  respin() { if (live() && state.match.respin(ME)) { sel = 0; flush(); } else nope(); },
  undo() { if (live() && state.match.undo(ME)) { sel = 0; flush(); } },
  end() { if (live() && state.match.end(ME)) { sel = 0; wait = 0.12; audio.play('click'); flush(); } },
  pick(i) { if (live() && state.match.pick(ME, i)) { audio.play('stamp'); flush(); } },
};

// ---------- what happened ----------
function flush() {
  const g = state.match; const list = g.events; g.events = [];
  if (list.length) { scene.handle(list); for (const e of list) react(e, g); }
  ui.sync(sel);
}

const WORDS = ['', 'BINGO!', 'DOUBLE', 'TRIPLE', 'QUAD', 'MASSACRE'];
function react(e, g) {
  const p = g.players[ME]; const mine = e.id === ME;
  if (!p.alive && !mine) return;
  switch (e.type) {
    case 'round': {
      const r = ROUNDS[e.round];
      ui.banner(r.name, `${e.alive} CARDS LEFT`); audio.say(`r${e.round}`, 2); audio.play('rumble', { gain: 0.9 }); scene.jolt(10); scene.fromCeiling(60);
      break;
    }
    case 'break': if (e.round) { audio.play('alarm'); audio.say('walls', 2); audio.play('rumble'); scene.closeIn(WALLS_IN[e.round]); } break;
    case 'duel': ui.banner('LAST TWO', 'FINISH IT'); audio.say('duel', 2); audio.play('alarm'); break;
    case 'sit': if (e.table === p.table && g.turn > 1) { audio.play('hit', { gain: 0.5 }); ui.tick(`${g.players[e.id].name} sits down at your table`); } break;
    case 'play':
      if (!mine) { if (g.players[e.id].table === p.table) audio.play('stamp', { gain: 0.12, rate: 0.8, pan: scene.center(e.id).x < 640 ? -0.6 : 0.6 }); break; }
      audio.play(e.what === 'blast' ? 'smash' : e.what === 'smash' ? 'swing' : e.fresh ? 'line' : e.what === 'exact' ? 'quick' : 'stamp', { rate: 1 + (3 - p.plays) * 0.05 });
      if (e.fresh && e.what === 'exact') audio.play('quick', { gain: 0.7 });
      audio.say(e.what === 'exact' && p.exact % 3 === 1 ? 'exact' : e.ball.kind === 'num' ? `n${e.ball.n}` : e.ball.kind, 0, 1.1);
      break;
    case 'undo': audio.play('miss'); break;
    case 'respin': if (mine) { audio.play('clack'); audio.play('pour', { gain: 0.6 }); } break;
    case 'smash': if (mine) audio.play('smash', { gain: 0.8 }); break;
    case 'bingo': {
      const block = e.blocked.length + e.stacked;
      if (mine) {
        audio.play(`bingo${Math.min(4, e.n)}`); if (e.smashed.length || block) audio.play('smash', { gain: 0.8 });
        audio.say(block && e.n === 1 ? 'cover' : `b${Math.min(5, e.n)}`, 1);
        ui.word(WORDS[Math.min(5, e.n)], block ? `${block} BLOCKED${e.sent ? `, ${e.sent} POURED` : ''}` : `${e.sent} SLABS ON ${(g.players[e.to] || { name: '' }).name.toUpperCase()}`);
      } else if (g.players[e.id].table === p.table) {
        audio.play('bingo1', { gain: 0.22, rate: 1.2 });
        ui.tick(`${g.players[e.id].name} calls bingo: ${block ? `${block} blocked` : `${e.sent} on ${e.to === ME ? 'you' : g.players[e.to].name}`}`, e.to === ME && e.sent > 0);
      }
      break;
    }
    case 'attack': if (e.from === ME) audio.play('hit', { gain: 0.5, rate: 0.9 + Math.random() * 0.3 }); else if (e.to === ME) audio.play('pour', { gain: 0.9 }); break;
    case 'land': if (mine) { if (e.held.length) audio.play('swing', { gain: 0.7 }); if (e.cells.length) audio.play('slab', { rate: 1.05 - e.cells.length * 0.04 }); if (p.card.alive() <= 3 && p.card.alive() > 0) audio.say('danger', 1); } break;
    case 'rites': if (mine) { audio.play('swing'); audio.say('rites', 2); ui.word('NOT YET', 'EVERY SLAB BROKEN'); } break;
    case 'ceiling': audio.play('rumble'); audio.say('ceiling', 1); break;
    case 'ko': {
      const who = g.players[e.id]; const by = e.by >= 0 ? g.players[e.by] : null;
      if (mine) { finish(p, by); break; }
      const near = who.table === p.table || e.by === ME;
      if (near) ui.tick(by ? `${by === p ? 'You' : by.name} buried ${who.name}` : `The ceiling got ${who.name}`, e.by === ME);
      if (e.by === ME) { audio.play('ko'); audio.say(`ko${1 + (p.kos % 4)}`, 1); } else if (near) audio.play('hit', { gain: 0.4, rate: 0.7, pan: scene.center(e.id).x < 640 ? -0.7 : 0.7 });
      break;
    }
    case 'over': if (e.id === ME) finish(p, null); break;
  }
}

function finish(p, by) {
  if (state.phase !== 'play') return;
  state.phase = 'over';
  const won = p.place === 1;
  audio.play(won ? 'bingo4' : 'ko'); audio.say(won ? 'win' : 'dead', 2);
  scene.jolt(24); scene.fromCeiling(120);
  if (won) ui.banner('LAST CARD', 'THE ROOM IS YOURS'); else ui.banner('ENTOMBED', `${p.place} OF 100`);
  save.taught += p.place <= 50 ? 2 : 1; sel = 0;
  news = record(p, LEVELS.indexOf(state.match.level)); ui.status('', '');
  const m = state.match;
  setTimeout(() => { if (state.phase !== 'over' || state.match !== m) return; if (news.out) { audio.say('out', 2); ui.story([`Day ${save.stats.games}. The last door opens.`, 'You had forgotten what daylight looks like.', `You buried ${save.stats.kos === 1 ? 'one person' : `${save.stats.kos} people`} to see it.`, 'Behind you, the machine starts to roll again.'], 'WALK OUT', 'outside', true); return; } if (news.level >= 0) audio.say('door', 2); ui.results(p, news, by ? { name: by.name, look: looks[by.id] } : null); }, manual ? 50 : 1700);
}

// ---------- the line under your card ----------
// The first matches teach: one line at a time, only while it is true. After that it says what to watch out for.
const coaching = () => save.taught < 2;
function advice(g, p) {
  if (!p.alive || state.phase !== 'play') return ['', ''];
  if (g.phase === 'break') return ['', ''];
  if (g.phase === 'rivals') return ['The others play their balls.', ''];
  const lines = p.card.complete().length; const over = g.falling(p); const more = g.stacked(p); const after = p.card.alive(over);
  const ball = p.rack.find((b) => b.id === sel);
  if (coaching()) {
    if (ball && p.plays) return [ball.kind === 'num' ? `Any ${letter(ball.n)} cell. DEAD ON its number: +1 slab, and it survives a hit.` : ball.kind === 'gold' ? 'Gold goes on any cell, or breaks any slab.' : 'A bomb breaks every slab in a 3x3 block.', 'tip1'];
    if (over.length && lines) return ['COVER breaks the slabs over your card first. BINGO sends it all.', 'tip1'];
    if (lines) return [p.bingos ? 'Cash it now, or hold: two lines at once hit more than twice as hard.' : 'A finished line! Click a rival to aim, then call BINGO.', 'tip1'];
    if (over.length && p.plays) return ['Slabs drop on the red cells when your turn ends. Play around them.', 'tip1'];
    if (p.plays && p.card.slabs() && p.marks > 2) return ['A ball played on a slab in its column breaks it.', 'tip1'];
    if (p.plays && p.marks < 9) return [`Pick a ball, then a cell under its letter. ${p.plays} to play. Fill a line.`, 'tip1'];
    if (!p.plays && g.turn < 6) return ['Out of balls. End your turn, and the rivals play theirs.', 'tip1'];
  }
  if (over.length && after === 0) return ['These slabs will entomb you. Block them or break a slab.', 'bad'];
  if (more) return [`${over.length} slabs over your card, and ${more} more stacked up behind them.`, 'bad'];
  const armed = g.rivals(p).filter((x) => x.aimAt === ME && x.card.complete().length);
  if (armed.length) return [`${armed[0].name} is loaded and looking at you.`, 'bad'];
  if (over.length) return [`${over.length} ${over.length === 1 ? 'slab drops' : 'slabs drop'} on your card when you end the turn.`, 'bad'];
  const t = g.canHit(p, p.aimAt) ? g.players[p.aimAt] : null;
  return [t ? `Your next bingo hits ${t.name}. Click a rival to change it.` : '', ''];
}

// ---------- the clock: nothing waits for you, only the rivals take a moment to play ----------
function advance(dt) {
  const g = state.match; if (!g || state.paused || state.phase !== 'play') return;
  if (g.phase === 'rivals') {
    wait -= dt; let guard = 0;
    while (wait <= 0 && g.phase === 'rivals' && state.phase === 'play' && guard++ < 200) {
      const id = g.next(); const p = you();
      const loud = g.events.some((e) => ['bingo', 'ko'].includes(e.type)); const near = id === ME || (id >= 0 && g.players[id].table === p.table);
      if (id === ME && g.events.some((e) => e.type === 'land' && e.id === ME)) wait = 0.6; else if (near) wait = loud ? 0.6 : 0.2; else if (id < 0) wait = 0;
      flush();
    }
  }
  if (g.phase === 'turn' && you().alive && you().card.alive(g.falling(you())) <= 2) { heart -= dt; if (heart <= 0) { heart = 1; audio.play('heart', { gain: 1 }); } }
}

// The screen is redrawn only as often as it needs: up to 60 times a second while something moves,
// 20 while only the lamp swings, 4 while paused. Fast monitors do not cost more.
const FPS = { busy: 60, rest: 20, paused: 4 };
let last = performance.now(); let poke = true; // poke = you did something, so answer on the next frame
for (const k of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(k, () => { poke = true; });
function frame(now) {
  requestAnimationFrame(frame);
  const g = state.match; const busy = scene.busy() || (g && state.phase === 'play' && g.phase === 'rivals');
  const fps = state.paused ? FPS.paused : busy ? FPS.busy : FPS.rest;
  if (!poke && now - last < 1000 / fps - 3) return;
  const dt = Math.min(0.1, Math.max(0, now - last) / 1000); last = now; poke = false;
  if (!manual) advance(dt);
  view(state.paused ? 0 : dt);
}

function view(dt) {
  const g = state.match; let aimed = -1;
  scene.update(dt);
  if (g && state.phase === 'play') {
    const p = you(); if (sel && !p.rack.some((b) => b.id === sel)) sel = 0;
    ui.sync(sel); ui.status(...advice(g, p)); if (g.canHit(p, p.aimAt)) aimed = p.aimAt;
    if (!state.paused) audio.loop(g.duel ? 4 : g.round, [2.3, 2.05, 1.8, 1.6][g.round]);
  }
  scene.draw(aimed, hover);
  const [x, y] = scene.offset || [0, 0]; $('play').style.transform = x || y ? `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` : '';
}

// ---------- input ----------
function pause(on) { if (state.phase !== 'play') return; state.paused = on; audio.pause(on); if (on) ui.settings(true); else ui.close(); }
const buttons = {
  wake: () => { ui.hideStory(); save.woke = 1; store(); audio.say('nobody', 2); },
  outside: () => { ui.hideStory(); toTitle(); },
  start, title: toTitle,
  settings: () => { if (state.phase === 'play') pause(true); else { audio.init(); ui.settings(false); } },
  resume: () => { store(); if (state.phase === 'play') pause(false); else ui.close(); },
  quit: () => { audio.pause(false); toTitle(); },
  face: () => { save.look = 1 + Math.floor(Math.random() * 1e6); store(); ui.title(); },
  shake: () => { save.settings.shake = !save.settings.shake; scene.shakeOn = save.settings.shake; store(); ui.settings(state.phase === 'play'); },
};
const moves = { slam: () => act.slam(), cover: () => act.slam(true), respin: act.respin, undo: act.undo, end: act.end };
const tip = $('tip');
let scale = 1; let left = 0; let top = 0;
const point = (ev) => [(ev.clientX - left) / scale, (ev.clientY - top) / scale];
const at = (ev, what) => { const el = document.elementFromPoint(ev.clientX, ev.clientY); return el && el.closest(what); };

// Click a ball and then a cell, or drag the ball there. Both answer to the press.
let drag = null; // {ball, x, y, on}
document.addEventListener('pointerdown', (ev) => {
  tip.classList.remove('on');
  if (ev.button) return;
  const t = ev.target.closest('[data-cell],[data-ball],[data-pick],[data-act]');
  if (t) {
    const d = t.dataset;
    if (d.cell !== undefined) act.cell(Number(d.cell));
    else if (d.ball) { const id = Number(d.ball); drag = { ball: id, x: ev.clientX, y: ev.clientY, on: false }; act.hold(id); } else if (d.pick) act.pick(Number(d.pick));
    else if (moves[d.act] && !t.disabled) moves[d.act]();
    return;
  }
  if (live() && ['back', 'play'].includes(ev.target.id)) { const q = scene.tileAt(...point(ev)); if (q && q.big) act.aim(q.p.id); }
});
document.addEventListener('pointermove', (ev) => {
  if (!drag || !live()) return;
  if (!drag.on && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 9) {
    const b = you().rack.find((x) => x.id === drag.ball); if (!b || !state.match.canPlay(you()) || !you().plays) { drag = null; return; }
    drag.on = true; sel = b.id; $('ghost').className = `ball ghost on ${b.kind}`; $('ghost').innerHTML = ui.ballHtml(b);
  }
  if (drag.on) { const [x, y] = point(ev); $('ghost').style.transform = `translate(${x - 32}px,${y - 34}px)`; }
});
const drop = (ev) => {
  if (drag && drag.on) { $('ghost').classList.remove('on'); const c = ev.type === 'pointerup' && at(ev, '[data-cell]'); if (c) { sel = drag.ball; act.cell(Number(c.dataset.cell)); } sel = 0; }
  drag = null;
};
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act],[data-level],[data-ink]'); if (!t || t.disabled || moves[t.dataset.act]) return;
  if (t.dataset.level) { const i = Number(t.dataset.level); if (levelOpen(i)) { save.level = i; store(); scene.setLevel(i); ui.title(); } } else if (t.dataset.ink) { if (unlocked(MARKERS.find((m) => m.id === t.dataset.ink))) { save.marker = t.dataset.ink; store(); ui.title(); } } else buttons[t.dataset.act]();
  audio.init(); audio.play('click');
  t.blur();
});
document.addEventListener('input', (ev) => { const k = ev.target.dataset.set; if (!k) return; save.settings[k] = Number(ev.target.value); $(`set-${k}`).textContent = Math.round(save.settings[k] * 100); audio.set(save.settings); });
document.addEventListener('keydown', (ev) => {
  if (ev.repeat || ev.target.tagName === 'INPUT') return;
  if (ev.code === 'Escape') { if (state.phase === 'play') { store(); pause(!state.paused); } return; }
  if (!live()) return;
  const n = Number(ev.key); const p = you();
  if (n && p.offer) act.pick(n - 1);
  else if (n && p.rack[n - 1]) act.hold(p.rack[n - 1].id);
  else { const f = { Space: moves.slam, Enter: moves.end, KeyC: moves.cover, KeyR: moves.respin, KeyZ: moves.undo }[ev.code]; if (f) { ev.preventDefault(); f(); } }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !manual) pause(true); });

document.addEventListener('mousemove', (ev) => {
  const was = hover;
  const el = ev.target.closest && ev.target.closest('[data-tip]'); let html = el && !(drag && drag.on) ? el.dataset.tip : ''; hover = -1;
  if (!el && live() && ['back', 'play'].includes(ev.target.id)) {
    const q = scene.tileAt(...point(ev)); const g = state.match;
    if (q && q.big) { hover = q.p.id; const pow = g.power(q.p); const t = g.players[q.p.aimAt]; html = `<h4>${q.p.name}</h4>${q.p.card.alive()} lines left, ${q.p.kos} KO${q.p.kos === 1 ? '' : 's'}.${pow.n ? ` Holds a bingo worth ${pow.total} slabs.` : ''}${t ? ` Looks at ${t.id === ME ? 'you' : t.name}.` : ''}<br>Click to aim at them.`; } else if (q) html = `<h4>${q.p.name}</h4>At another table. They sit down here when a chair is free.`;
  }
  if (hover !== was) poke = true;
  tip.classList.toggle('on', !!html); if (!html) return;
  if (tip.dataset.h !== html) { tip.innerHTML = html; tip.dataset.h = html; }
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, ev.clientX + 16)}px`; tip.style.top = `${ev.clientY > innerHeight * 0.7 ? ev.clientY - tip.offsetHeight - 14 : ev.clientY + 18}px`;
});

function fit() {
  scale = Math.min(innerWidth / 1280, innerHeight / 720); left = (innerWidth - 1280 * scale) / 2; top = (innerHeight - 720 * scale) / 2;
  Object.assign($('stage').style, { transform: `scale(${scale})`, left: `${left}px`, top: `${top}px` });
  scene.resize(scale, Math.min(2, devicePixelRatio || 1)); poke = true;
}

await Promise.all([loadSave(), document.fonts.load("900 40px 'Big Shoulders'"), document.fonts.load("900 40px 'Big Shoulders Stencil'"), document.fonts.load("400 12px 'Martian Mono'")]);
if (params.has('level')) save.level = Math.min(LEVELS.length - 1, Number(params.get('level')));
scene = new Scene($('back'), $('front')); scene.level = save.level; scene.shakeOn = save.settings.shake;
ui = new Ui(); audio.set(save.settings);
fit(); addEventListener('resize', fit);
ui.title();
if (!save.woke) ui.story(['You wake up on concrete.', 'The door is welded shut.', '99 others are already in their seats.', 'Somewhere above you, a machine starts to roll.'], 'GET UP', 'wake');
requestAnimationFrame(frame);

// Hooks for the browser smoke test (tests/smoke.mjs). Keep these.
window.__pw = { state, act, start, flush, save, scene, me: ME, advance(sec) { for (let t = 0; t < sec; t += 1 / 30) advance(1 / 30); view(Math.min(sec, 0.1)); } };
document.body.dataset.ready = '1';
