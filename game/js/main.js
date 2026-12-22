// Wires the rules (logic.js), the wall (scene.js), the page (ui.js) and the sound together.
import { AIMS, LEVELS, MARKERS, ROUNDS } from './data.js';
import { Match } from './logic.js';
import { SLAB } from './card.js';
import { Scene } from './scene.js';
import { Ui, $, letter } from './ui.js';
import { audio } from './audio.js';
import { makeLook } from './mugs.js';
import { save, loadSave, store, record, unlocked, levelOpen } from './save.js';

const STEP = 1 / 60; const ME = 0;
const params = new URLSearchParams(location.search);
const manual = params.has('manual'); // the smoke test drives the clock itself
const state = { phase: 'title', match: null, paused: false }; // title | play | over
let scene; let ui; let looks = []; let hover = -1; let heart = 0; let slow = 0; let news = null;

function start() {
  audio.init();
  const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
  state.match = new Match({ seed, level: save.level, names: { 0: 'You' } });
  looks = state.match.players.map((p) => makeLook(p.id === ME ? save.look : (seed % 9973) * 100 + p.id));
  state.phase = 'play'; state.paused = false; slow = 0; news = null;
  ui.close(); ui.hideTitle(); scene.setLevel(save.level); scene.start(state.match, looks); ui.start(state.match, ME); $('play').classList.toggle('first', coaching());
  audio.say(save.stats.games ? 'wake' : 'nobody', 2);
}

function toTitle() { state.phase = 'title'; state.match = null; state.paused = false; ui.close(); scene.tiles = []; scene.setLevel(save.level); ui.title(); }

// ---------- what you do ----------
const you = () => state.match && state.match.players[ME];
const act = {
  mark(i) {
    const g = state.match; if (!g || state.phase !== 'play' || state.paused) return;
    const p = you();
    if (p.card.st[i] === SLAB) { if (g.hammer(ME, i)) flush(); else audio.play('hit', { gain: 0.4 }); return; }
    g.mark(ME, i); flush();
  },
  slam() { const g = state.match; if (!g || state.phase !== 'play' || state.paused) return; if (g.slam(ME)) flush(); else audio.play('click', { gain: 0.6 }); },
  defuse(id) { const g = state.match; if (g && !state.paused && g.defuse(ME, id)) flush(); },
  aim(mode, at = -1) { const g = state.match; if (g && you().alive) { g.aim(ME, mode, at); audio.play('click'); } },
  pick(i) { const g = state.match; if (g && g.pick(ME, i)) { audio.play('stamp'); flush(); } },
};

// ---------- what happened ----------
let seen = 0; // events of this step already shown (commands add to the same list)
function flush() {
  const g = state.match; const list = g.events.slice(seen); seen = g.events.length;
  if (!list.length) return;
  scene.handle(list, g, ME);
  for (const e of list) react(e, g);
  ui.sync();
}

const WORDS = ['', 'BINGO!', 'DOUBLE', 'TRIPLE', 'QUAD', 'MASSACRE'];
function react(e, g) {
  const p = g.players[ME]; const mine = e.id === ME; const on = p.alive || mine;
  if (!on && !['ko', 'over', 'round'].includes(e.type)) return;
  switch (e.type) {
    case 'call':
      audio.play(e.ball.kind === 'bomb' ? 'alarm' : 'clack', { gain: 0.8 });
      audio.beat(g.duel ? 4 : g.round, g.every());
      audio.say(e.ball.kind === 'num' ? `n${e.ball.n}` : e.ball.kind, 0, Math.min(1.35, Math.max(1, 1.12 / g.every())));
      break;
    case 'round': {
      if (!p.alive) break;
      const r = ROUNDS[e.round];
      ui.banner(r.name, `${e.alive} CARDS LEFT`); audio.say(`r${e.round}`, 2); audio.play('rumble', { gain: 0.9 }); scene.jolt(10); scene.fromCeiling(60);
      break;
    }
    case 'break': if (e.round) { audio.play('alarm'); audio.say('walls', 2); audio.play('rumble'); scene.closeIn(e.round); scene.layout(); } break;
    case 'duel': scene.layout(); ui.banner('LAST TWO', 'FINISH IT'); audio.say('duel', 2); audio.play('alarm'); break;
    case 'mark':
      if (!mine) break;
      if (e.how === 'hammer') break;
      audio.play(e.fresh ? 'line' : e.quick ? 'quick' : 'stamp', { rate: 1 + Math.min(p.streak, 24) * 0.012 });
      break;
    case 'wrong': if (mine) { audio.play('wrong'); ui.wrong(e.cell); scene.jolt(5); } break;
    case 'miss': if (mine) audio.play('miss'); break;
    case 'hammer': if (mine) audio.play('ready', { gain: 0.8 }); break;
    case 'swing': if (mine) audio.play('swing'); break;
    case 'smash': if (mine) audio.play('smash', { gain: 0.8 }); break;
    case 'bingo':
      if (!mine) break;
      audio.play(`bingo${Math.min(4, e.n)}`); if (e.smashed.length) audio.play('smash', { gain: 0.8 });
      audio.say(`b${Math.min(5, e.n)}`, 1);
      ui.word(WORDS[Math.min(5, e.n)], e.blocked ? `${e.blocked} BLOCKED${e.sent ? `, ${e.sent} POURED` : ''}` : `${e.sent} SLABS POURED`);
      slow = 0.16 + e.n * 0.04;
      break;
    case 'attack': if (e.from === ME) audio.play('hit', { gain: 0.5, rate: 0.9 + Math.random() * 0.3 }); else if (e.to === ME) audio.play('pour', { gain: 0.8 }); break;
    case 'land': if (mine && e.cells.length) { audio.play('slab', { rate: 1.05 - e.cells.length * 0.05 }); if (p.card.alive() <= 3 && p.card.alive() > 0) audio.say('danger', 1); } break;
    case 'boom': if (mine) audio.play('smash'); break;
    case 'defuse': if (mine) audio.play('defuse'); break;
    case 'rites': if (mine) { audio.play('swing'); audio.say('rites', 2); ui.word('NOT YET', 'EVERY SLAB BROKEN'); } break;
    case 'ceiling': audio.play('rumble'); audio.say('ceiling', 1); break;
    case 'ko': {
      if (g.aliveCount === 5) setTimeout(() => scene.layout(), manual ? 0 : 900);
      const who = g.players[e.id]; const by = e.by >= 0 ? g.players[e.by] : null;
      if (mine) { finish(p, by); break; }
      if (!p.alive) break;
      ui.tick(by ? `${by.name} buried ${who.name}` : `The ceiling got ${who.name}`, e.by === ME);
      if (e.by === ME) { audio.play('ko'); audio.say(`ko${1 + (p.kos % 4)}`, 1); } else audio.play('hit', { gain: 0.14, rate: 0.7, pan: scene.center(e.id).x < 640 ? -0.7 : 0.7 });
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
  save.coached += p.place <= 50 ? 2 : 1;
  news = record(p, LEVELS.indexOf(state.match.level)); ui.coach('');
  const m = state.match;
  setTimeout(() => { if (state.phase !== 'over' || state.match !== m) return; if (news.out) { audio.say('out', 2); ui.story([`Day ${save.stats.games}. The last door opens.`, 'You had forgotten what daylight looks like.', `You buried ${save.stats.kos === 1 ? 'one person' : `${save.stats.kos} people`} to see it.`, 'Behind you, the machine starts to roll again.'], 'WALK OUT', 'outside', true); return; } if (news.level >= 0) audio.say('door', 2); ui.results(p, news, by ? { name: by.name, look: looks[by.id] } : null); }, manual ? 50 : 1700);
}

// The first match: one line of help at a time, only while it is true. It takes the place of the target
// buttons, which can wait for the second match.
const coaching = () => save.coached < 2;
function coach(g, p) {
  if (!coaching() || !p.alive || g.phase !== 'play') return '';
  const lines = p.card.complete().length; const live = g.belt.slice(0, g.beltFor(p));
  if (p.inbox.length && lines) return 'Slabs incoming. SLAM now and your bingo cancels them first.';
  if (lines) return p.bingos ? 'SLAM it, or hold for a second line: that hits much harder.' : 'You finished a line. SLAM BINGO (or press Space).';
  if (p.hammers && p.card.slabs()) return 'You have a hammer. Click a slab on your card to break it.';
  const bomb = live.find((b) => b.kind === 'bomb' && !p.used[b.id]); if (bomb) return 'Click the bomb before it drops off the belt.';
  if (live.some((b) => g.wild(p, b) > 0)) return 'Gold ball: mark any cell you want.';
  const b = live.slice().reverse().find((x) => x.kind === 'num' && !p.used[x.id] && p.card.st[p.card.find(x.n)] === 0);
  if (b && p.marks < 14) return `${letter(b.n)} ${b.n} is on the belt and on your card. Click it on your card.`;
  if (p.inbox.length) return 'Slabs in your inbox land in a few seconds. A bingo cancels them.';
  return '';
}

// ---------- the clock ----------
function advance(dt) {
  const g = state.match; if (!g || state.paused) return;
  g.step(dt); seen = 0; flush();
  const p = you();
  if (state.phase === 'over' && g.over) return;
  if (p.alive && g.phase === 'play' && p.card.alive() <= 4) { heart -= dt; if (heart <= 0) { heart = p.card.alive() <= 2 ? 0.6 : 0.95; audio.play('heart', { gain: 1 }); } }
}

let last = performance.now(); let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const g = state.match;
  if (g && !manual && !state.paused && !(state.phase === 'over' && (g.over || $('modal').classList.contains('on')))) {
    // a big bingo stops the world for a moment, for you only
    if (slow > 0) { slow -= dt; acc += dt * 0.08; } else acc += dt;
    while (acc >= STEP) { acc -= STEP; advance(STEP); if (!state.match) break; }
  }
  view(state.paused ? 0 : dt);
  requestAnimationFrame(frame);
}

function view(dt) {
  const g = state.match;
  scene.update(dt);
  let aimed = [];
  if (g && state.phase === 'play') {
    ui.sync(); ui.coach(coach(g, you()));
    const p = you(); const others = g.players.filter((x) => x.alive && x !== p);
    if (p.aim === 'one') aimed = [p.aimAt];
    else if (p.aim === 'weakest') { const v = others.map((x) => [x.id, x.card.alive()]).sort((a, b) => a[1] - b[1]); aimed = v.filter((x) => x[1] === v[0][1]).slice(0, 3).map((x) => x[0]); } else if (p.aim === 'leader') { const top = Math.max(...others.map((x) => x.kos)); aimed = top ? others.filter((x) => x.kos === top).slice(0, 3).map((x) => x.id) : []; } else if (p.aim === 'payback') { const from = new Set(p.inbox.map((e) => e.from)); if (p.hitBy >= 0) from.add(p.hitBy); aimed = others.filter((x) => from.has(x.id)).map((x) => x.id); }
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
  slam: () => act.slam(),
  settings: () => { if (state.phase === 'play') pause(true); else { audio.init(); ui.settings(false); } },
  resume: () => { store(); if (state.phase === 'play') pause(false); else ui.close(); },
  quit: () => { audio.pause(false); toTitle(); },
  face: () => { save.look = 1 + Math.floor(Math.random() * 1e6); store(); ui.title(); },
  shake: () => { save.settings.shake = !save.settings.shake; scene.shakeOn = save.settings.shake; store(); ui.settings(state.phase === 'play'); },
};
let scale = 1; let left = 0; let top = 0;
const point = (ev) => [(ev.clientX - left) / scale, (ev.clientY - top) / scale];
// Play controls answer to the press, not the release: every millisecond counts here.
document.addEventListener('pointerdown', (ev) => {
  if (ev.button) return;
  const t = ev.target.closest('[data-cell],[data-ball],[data-aim],#slam,[data-pick]');
  if (t) {
    if (t.dataset.cell !== undefined) act.mark(Number(t.dataset.cell));
    else if (t.dataset.ball) act.defuse(Number(t.dataset.ball));
    else if (t.dataset.aim) act.aim(t.dataset.aim);
    else if (t.dataset.pick) act.pick(Number(t.dataset.pick));
    else act.slam();
    return;
  }
  if (state.phase === 'play' && !state.paused && ['back', 'play'].includes(ev.target.id)) { const q = scene.tileAt(...point(ev)); if (q) act.aim('one', q.p.id); }
});
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act],[data-level],[data-ink]'); if (!t || t.disabled) return;
  if (t.dataset.level) { const i = Number(t.dataset.level); if (levelOpen(i)) { save.level = i; store(); scene.setLevel(i); ui.title(); } } else if (t.dataset.ink) { if (unlocked(MARKERS.find((m) => m.id === t.dataset.ink))) { save.marker = t.dataset.ink; store(); ui.title(); } } else if (t.dataset.act !== 'slam') buttons[t.dataset.act]();
  if (t.dataset.act !== 'slam') { audio.init(); audio.play('click'); }
  t.blur();
});
document.addEventListener('input', (ev) => { const k = ev.target.dataset.set; if (!k) return; save.settings[k] = Number(ev.target.value); $(`set-${k}`).textContent = Math.round(save.settings[k] * 100); audio.set(save.settings); });
document.addEventListener('keydown', (ev) => {
  if (ev.repeat || ev.target.tagName === 'INPUT') return;
  if (ev.code === 'Space') { ev.preventDefault(); act.slam(); } else if (ev.code === 'Escape') { if (state.phase === 'play') { store(); pause(!state.paused); } } else if (state.phase === 'play' && !state.paused) {
    const n = Number(ev.key); if (!n) return;
    if (you().offer) { if (n <= 3) act.pick(n - 1); } else if (n <= 4 && !coaching()) act.aim(Object.keys(AIMS)[n - 1]);
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !manual) pause(true); });

const tip = $('tip');
document.addEventListener('mousemove', (ev) => {
  const el = ev.target.closest && ev.target.closest('[data-tip]'); let html = el ? el.dataset.tip : ''; hover = -1;
  if (!el && state.phase === 'play' && ['back', 'play'].includes(ev.target.id)) { const q = scene.tileAt(...point(ev)); if (q) { hover = q.p.id; html = `<h4>${q.p.name}</h4>${q.p.card.alive()} lines left, ${q.p.kos} KO${q.p.kos === 1 ? '' : 's'}. Click to aim at them.`; } }
  tip.classList.toggle('on', !!html); if (!html) return;
  if (tip.dataset.h !== html) { tip.innerHTML = html; tip.dataset.h = html; }
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, ev.clientX + 16)}px`; tip.style.top = `${Math.min(innerHeight - tip.offsetHeight - 8, ev.clientY + 18)}px`;
});

function fit() {
  scale = Math.min(innerWidth / 1280, innerHeight / 720); left = (innerWidth - 1280 * scale) / 2; top = (innerHeight - 720 * scale) / 2;
  Object.assign($('stage').style, { transform: `scale(${scale})`, left: `${left}px`, top: `${top}px` });
  scene.resize(scale, Math.min(2, devicePixelRatio || 1));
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
window.__pw = { state, act, start, save, scene, me: ME, advance(sec) { for (let t = 0; t < sec; t += STEP) advance(STEP); view(sec); } };
document.body.dataset.ready = '1';
