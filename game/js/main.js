// Wires the rules (logic.js), the picture (scene.js), the page (ui.js) and the sound together.
import { LEVELS, TOOLS, SUITS } from './data.js';
import { Run } from './logic.js';
import { STAY, to } from './floor.js';
import { Scene, TW, TH, cx, cy } from './scene.js';
import { Ui, $, suit } from './ui.js';
import { audio } from './audio.js';
import { makeLook } from './mugs.js';
import { save, loadSave, store, record, unlocked, longest } from './save.js';

const params = new URLSearchParams(location.search);
const manual = params.has('manual'); // the smoke test drives the clock itself
const state = { phase: 'title', run: null, paused: false }; // title | play | over
let scene; let ui;
let aim = null; // the move you are looking at: a direction, or null
let preview = null; // Floor after that move
let arm = ''; // tool in your hand
let who = 0; // rival under the pointer
let seen = []; // who is still standing in the picture
let falls = 0; // rivals who fell in the turn being shown
let danger = false;

const floor = () => state.run && state.run.floor;
const ready = () => state.phase === 'play' && !state.paused && scene.idle && state.run.phase === 'floor' && !$('door').classList.contains('shut');
const poke = () => { dirty = true; };
const setAim = (d) => { if (d === aim) return; aim = d; preview = d === null || !ready() ? null : floor().peek(d); poke(); };

// ---------- a run ----------
function begin(run) {
  audio.init(); state.run = run; state.phase = 'play'; state.paused = false;
  ui.close(); ui.hideTitle(); ui.offer(null); enter();
}
function start() {
  const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
  begin(new Run({ seed, look: save.look, sentence: Math.min(save.sentence, longest()), level: Number(params.get('level') || 0) }));
  keep(); audio.say(save.stats.games ? 'wake' : 'nobody', 2);
}
function resume() { const r = save.run && Run.replay(save.run); if (!r) { save.run = null; start(); return; } begin(r); if (r.phase === 'pick') { scene.queue = []; ui.offer(r); } }
const keep = () => { const r = state.run; save.run = r.at || r.log.length ? { seed: r.seed, look: r.look, sentence: r.sentence, log: r.log } : null; if (params.has('level')) save.run = null; store(); };
function enter() {
  const r = state.run; const f = r.floor;
  for (const p of f.people) if (typeof p.look === 'number') p.look = makeLook(p.look);
  aim = null; arm = ''; who = 0; preview = null; seen = f.people.map((p) => ({ alive: p.alive }));
  scene.setLevel(r.at); scene.start(f, suit()); if (f.turn > 1) { scene.tweens = []; scene.sync(); }
  ui.enter(r); ui.banner(r.level.name, r.at ? `${r.left} STILL INSIDE` : 'LAST ONE STANDING GOES UP'); if (r.at) audio.say(`f${r.at}`, 2);
  audio.call(f.hot.map((i) => `n${f.num[i]}`)); audio.play('rumble', { gain: 0.5 }); poke();
}
function toTitle() { state.phase = 'title'; state.run = null; state.paused = false; ui.close(); ui.offer(null); scene.floor = null; scene.queue = []; scene.setLevel(0, true); ui.title(); poke(); }

// ---------- what you do ----------
const act = {
  // Make a move. Everything it does was on the screen before you clicked.
  go(d) {
    if (!ready() || !floor().can(d)) return false;
    const f = floor(); aim = null; preview = null; arm = ''; falls = 0; state.run.play(d); if (state.run.phase === 'floor' || state.run.phase === 'pick') keep(); show(f); return true;
  },
  tool(id) {
    if (!ready() || !TOOLS[id] || !floor().targets(id).length) return false;
    if (TOOLS[id].active === 'now') return act.use(floor().you.at, id);
    arm = arm === id ? '' : id; aim = null; preview = null; audio.play('clack', { gain: 0.6 }); poke(); return true;
  },
  use(i, id = arm) { const f = floor(); if (!ready() || !state.run.use(id, i)) { audio.play('wrong', { gain: 0.5 }); return false; } arm = ''; falls = 0; if (state.run.phase !== 'dead') keep(); show(f); return true; },
  take(k) { const r = state.run; if (!r || r.phase !== 'pick' || !$('offer').classList.contains('on') || !r.take(k)) return false; audio.play('stamp'); ui.offer(null); keep(); audio.play('rumble', { gain: 0.8 }); ui.lift(r.level.floor, enter); return true; },
};
function show(f) {
  const events = f.events; f.events = []; scene.speed = 1;
  scene.play(events, () => { if (!f.over) scene.gold = f.gold(); done(f); }); poke();
}
function done(f) {
  scene.speed = 1; const r = state.run; if (!r || r.floor !== f || state.phase !== 'play') return;
  if (r.phase === 'pick') { audio.say('up', 2); audio.play('bingo2', { gain: 0.6 }); ui.banner('GO UP', 'LAST ONE STANDING'); later(1300, () => { if (state.run === r && r.phase === 'pick') { ui.offer(r); audio.say('pick', 1); } }); }
  if (r.phase === 'dead' || r.phase === 'out') finish(r);
}
const later = (ms, fn) => setTimeout(fn, manual ? 30 : ms);
function finish(r) {
  state.phase = 'over'; const news = record(r); if (r.at > 0 || r.kos) save.walked += 1; store(); ui.danger(false); ui.status('');
  if (news.out) { audio.play('bingo4'); ui.banner('THE DOOR', 'IS OPEN'); later(1700, () => { audio.say('out', 2); ui.story([`Day ${save.stats.games}. The last door opens.`, 'You had forgotten what daylight looks like.', `3124 people did not make it. ${r.kos} of them met you.`, news.longer ? 'They will come for you again, and it will be a longer sentence.' : 'Behind you, the machine starts to roll again.'], 'WALK OUT', 'outside', true); }); return; }
  audio.say('dead', 2); later(1300, () => { if (state.phase === 'over' && state.run === r) ui.results(r, news); });
}

// ---------- what you see and hear, at the moment it happens ----------
function on(what, e) {
  const f = floor(); const me = e.id === 0; const pan = e.at !== undefined ? (cx(e.at) - 640) / 640 : 0;
  switch (what) {
    case 'land': audio.play('step', { gain: 0.9, rate: 0.8 }); break;
    case 'step': audio.play('step', { gain: me ? 0.9 : 0.4, rate: 0.9 + Math.random() * 0.2 }); break;
    case 'leap': case 'jump': audio.play('leap', { gain: me ? 0.9 : 0.5 }); break;
    case 'shove': audio.play('shove', { gain: e.id === 0 || e.to === 0 ? 1.1 : 0.55, rate: 0.9 + Math.random() * 0.2 }); break;
    case 'stun': audio.play('hit', { gain: 0.8 }); break;
    case 'bump': audio.play('miss', { gain: 0.6 }); break;
    case 'swap': case 'climb': audio.play('leap'); if (what === 'climb') audio.say('rope', 2); break;
    case 'tool': audio.play({ cement: 'slab', whiteout: 'pour', ball: 'crack', flash: 'defuse', hook: 'swing' }[e.tool] || 'ready', { gain: 0.8 }); break;
    case 'fall':
      seen[e.id].alive = false; audio.play('fall', { gain: me || e.by === 0 ? 1 : 0.6, rate: 0.85 + ((e.id * 37) % 10) / 28, pan });
      if (!me) { falls += 1; if (falls === 2) audio.say('double', 1); else if (falls === 3) audio.say('triple', 1); else if (e.by === 0) audio.say(`ko${1 + (f.you.kos % 4)}`, 1); }
      break;
    case 'bingo': audio.play(me ? 'bingo2' : 'bingo1', { gain: me ? 1 : 0.7 }); audio.say('bingo', 2); ui.banner('BINGO!', me ? 'EVERYBODY BACK' : `${f.people[e.id].name.toUpperCase()} GOT THERE FIRST`, true); break;
    case 'drop': audio.play('crack', { gain: 0.9 }); audio.play('slab', { gain: 0.35, rate: 0.7 }); break;
    case 'turn': { audio.play('clack', { gain: 0.5 }); audio.call(e.fresh.map((i) => `n${f.num[i]}`)); if (f.alive().length === 2 && !f.duel) { f.duel = true; audio.say('duel', 1); } break; }
  }
}

// ---------- the line under the floor ----------
const names = (f, g) => g.people.filter((p) => p.id && !p.alive && f.people[p.id].alive).map((p) => p.name);
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
function line(f) {
  if (arm) return [{ rival: 'Swap with whom?', solid: 'Which tile should drop?', hot: 'Which tile should stay?', hole: 'Which hole do you fill?', line: 'Pull whom?', jump: 'Jump where?' }[TOOLS[arm].active], 'good'];
  if (preview) {
    const down = names(f, preview); const verb = down.length === 1 ? 'falls' : 'fall';
    if (!preview.you.alive) return [`You fall.${down.length ? ` So does ${list(down)}.` : ''}`, 'bad'];
    if (preview.over === 'won') return [`${list(down)} ${verb}. <b>&nbsp;You are the last one standing.</b>`, 'good'];
    const gold = f.gold(); const landed = aim !== STAY && preview.you.bingos > f.you.bingos && gold.size;
    if (landed) return [`BINGO! Everybody is thrown back a tile.${down.length ? ` ${list(down)} ${verb}.` : ''}`, 'good'];
    if (down.length) return [`${list(down)} ${verb}.`, 'good'];
    const y = preview.you; const from = to(f.you.at, aim === STAY ? 0 : aim % 4);
    if (preview.next.includes(y.at)) return ['Safe for now. That tile drops next turn.', ''];
    return [aim === STAY ? 'You stay put. Nobody falls.' : preview.people.some((p, i) => p.at !== f.people[i].at && i) && f.who(from) ? 'Nobody falls, but it changes who goes where.' : 'Safe. Nobody falls.', ''];
  }
  // the first runs teach, one line at a time, only while it is true
  if (save.walked < 2 && state.run.at < 2) {
    if (danger) return [f.hot.includes(f.you.at) ? 'Your tile is red: it drops when this turn ends. Move, or shove somebody off a good one.' : 'Somebody is about to shove you down. Look at the red arrow, and move.', 'coach'];
    if (f.gold().size) return ['A yellow tile is the last one of its line. Step on it to call BINGO and throw everybody back.', 'coach'];
    if (f.turn === 1) return ['Point at a tile next to you to see what would happen. Click to do it.', 'coach'];
    if (f.turn === 2) return ['The arrows are their plans. They carry them out after you move, even straight into a hole.', 'coach'];
    if (f.turn === 3) return ['Walk into somebody to shove them. Shove them where the floor is about to go.', 'coach'];
    if (f.turn === 4) return ['You can leap over a hole, one tile wide. So can they.', 'coach'];
  }
  if (danger) return ['Stay here and you fall.', 'bad'];
  const n = f.alive().length - 1; return [n === 1 ? 'One left.' : `${n} rivals left. Your move.`, 'dim'];
}

// ---------- the clock ----------
// The picture is redrawn only as often as it needs: about 60 times a second while something moves,
// 20 while only the lamp swings, 4 while paused. It counts the screen's own refreshes and draws an even
// share of them, so motion stays smooth on any monitor and a fast one does not cost more.
const FPS = { busy: 60, rest: 20, paused: 4 };
let last = performance.now(); let dirty = true; let before = last; let gap = 1000 / 60; let steady = gap; let skipped = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const g = now - before; before = now; if (g > 2 && g < 40) gap += (g - gap) * 0.05;
  if (Math.abs(gap - steady) > steady * 0.08) steady = gap; // so that a rate on the edge does not flip back and forth
  const fps = state.paused ? FPS.paused : scene.busy() ? FPS.busy : FPS.rest;
  const share = Math.max(1, Math.floor(1000 / steady / fps + 0.2)); skipped += 1;
  if (!dirty && skipped < share) return;
  skipped = 0; const dt = Math.min(0.1, Math.max(0, now - last) / 1000); last = now; view(state.paused || manual ? 0 : dt);
}
let shown = '';
function view(dt) {
  dirty = false; const was = scene.idle; scene.update(dt); if (!was && scene.idle) dirty = true;
  const f = floor(); const open = !!f && ready(); const look = { hover: -1 };
  if (f && state.phase === 'play') {
    const key = open ? `${state.run.seed}/${state.run.at}/${state.run.log.length}` : ''; if (open && shown !== key) { shown = key; danger = !f.peek(STAY).you.alive; if (aim !== null) { const d = aim; aim = null; setAim(f.can(d) ? d : null); } }
    ui.sync(state.run, { busy: !open, arm, who: who && f.people[who].alive ? who : 0, seen }); ui.danger(open && danger);
    if (open) { ui.status(...line(f)); look.plans = true; look.who = who; if (arm) look.picking = f.targets(arm); else { look.can = [0, 1, 2, 3].filter((d) => f.can(d)).map((d) => cellFor(f, d)); if (aim !== null) { look.hover = cellFor(f, aim); look.peek = preview; } else if (danger) look.danger = 'MOVE'; } } else ui.status('', 'dim');
    if (!state.paused) { const n = f.solids(); const heat = n > 19 ? 0 : n > 14 ? 1 : n > 9 ? 2 : 3; audio.loop(heat, [2.3, 2.05, 1.8, 1.6][heat]); }
  }
  scene.draw(look);
}
const cellFor = (f, d) => (d === STAY ? f.you.at : to(f.you.at, d, f.way(f.you.at, d) > 3 ? 2 : 1));

// ---------- input ----------
function pause(yes) { if (state.phase !== 'play') return; state.paused = yes; audio.pause(yes); if (yes) ui.settings(true); else ui.close(); poke(); }
const buttons = {
  wake: () => { ui.hideStory(); save.woke = 1; store(); audio.say('nobody', 2); },
  outside: () => { ui.hideStory(); toTitle(); },
  start, resume, title: toTitle,
  settings: () => { if (state.phase === 'play') pause(true); else { audio.init(); ui.settings(false); } },
  back: () => { store(); if (state.phase === 'play') pause(false); else ui.close(); },
  leave: () => { audio.pause(false); toTitle(); },
  face: () => { save.look = 1 + Math.floor(Math.random() * 1e6); store(); ui.title(); },
  shake: () => { save.settings.shake = !save.settings.shake; scene.shakeOn = save.settings.shake; store(); ui.settings(state.phase === 'play'); },
};
let scale = 1; let left = 0; let top = 0; const tip = $('tip');
// The tile under the pointer. A person stands taller than a tile, so their head counts as theirs only if no nearer tile claims it.
function cellAt(ev) { const x = (ev.clientX - left) / scale; const y = (ev.clientY - top) / scale; for (let i = 0; i < 25; i++) if (Math.abs(x - cx(i)) < TW / 2 && Math.abs(y - cy(i)) < TH / 2) return i; return -1; }
const dirTo = (f, i) => (i === f.you.at ? STAY : [0, 1, 2, 3].find((d) => f.can(d) && cellFor(f, d) === i));

document.addEventListener('pointerdown', (ev) => {
  tip.classList.remove('on'); ui.quiet(); if (ev.button) return;
  const t = ev.target.closest('[data-pick],[data-tool]');
  if (t) { if (t.dataset.pick) act.take(Number(t.dataset.pick)); else if (!t.disabled) act.tool(t.dataset.tool); return; }
  if (state.phase !== 'play' || state.paused || ev.target.closest('button') || $('offer').classList.contains('on')) return;
  if (!scene.idle) { scene.speed = 3; return; } // a click hurries the turn along
  const f = floor(); const i = cellAt(ev); if (i < 0 || !ready()) { if (arm) { arm = ''; poke(); } return; }
  if (arm) { act.use(i); return; }
  const d = dirTo(f, i); if (d === undefined) { audio.play('wrong', { gain: 0.3 }); return; }
  if (ev.pointerType === 'mouse' || aim === d) act.go(d); else { setAim(d); audio.play('click'); } // a finger shows first, then does
});
document.addEventListener('pointermove', (ev) => {
  if (ev.pointerType !== 'mouse') return;
  const f = floor(); const el = ev.target.closest && ev.target.closest('[data-tip]'); let html = el ? el.dataset.tip : ''; let look = 0;
  const card = ev.target.closest && ev.target.closest('[data-who]'); if (card) look = Number(card.dataset.who);
  if (f && ready() && ['view', 'play'].includes(ev.target.id)) {
    const i = cellAt(ev); const d = i < 0 || arm ? undefined : dirTo(f, i); setAim(d === undefined ? null : d); const q = i >= 0 && f.who(i); if (q && q.id) look = q.id;
    document.body.style.cursor = d !== undefined || (arm && f.targets(arm).includes(i)) ? 'pointer' : '';
  } else { setAim(null); document.body.style.cursor = ''; }
  if (look !== who) { who = look; poke(); }
  tip.classList.toggle('on', !!html); if (!html) return;
  if (tip.dataset.h !== html) { tip.innerHTML = html; tip.dataset.h = html; }
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, ev.clientX + 16)}px`; tip.style.top = `${ev.clientY > innerHeight * 0.7 ? ev.clientY - tip.offsetHeight - 14 : ev.clientY + 18}px`;
});
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act],[data-suit],[data-sentence]'); if (!t || t.disabled) return;
  if (t.dataset.suit) { if (unlocked(SUITS.find((m) => m.id === t.dataset.suit))) { save.suit = t.dataset.suit; store(); ui.title(); } } else if (t.dataset.sentence) { save.sentence = Number(t.dataset.sentence); store(); ui.title(); } else buttons[t.dataset.act]();
  audio.init(); audio.play('click'); t.blur(); poke();
});
document.addEventListener('input', (ev) => { const k = ev.target.dataset.set; if (!k) return; save.settings[k] = Number(ev.target.value); $(`set-${k}`).textContent = Math.round(save.settings[k] * 100); audio.set(save.settings); });
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3, Space: STAY };
document.addEventListener('keydown', (ev) => {
  if (ev.repeat || ev.target.tagName === 'INPUT') return;
  if (ev.code === 'Escape') { if (arm) { arm = ''; poke(); } else if (state.phase === 'play') { store(); pause(!state.paused); } return; }
  if (state.phase !== 'play' || state.paused) return;
  const n = Number(ev.key);
  if (n && state.run.phase === 'pick') { act.take(n - 1); return; }
  if (!scene.idle) { scene.speed = 3; return; }
  if (n) { const ids = Object.keys(floor().tools).filter((k) => TOOLS[k].active); if (ids[n - 1]) act.tool(ids[n - 1]); return; }
  const d = ev.code === 'Enter' ? aim : KEYS[ev.code]; if (d === undefined || d === null) return;
  ev.preventDefault(); ui.quiet(); if (!ready() || !floor().can(d)) { audio.play('wrong', { gain: 0.3 }); return; }
  if (arm) arm = ''; if (aim === d) act.go(d); else { setAim(d); audio.play('click'); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !manual) pause(true); });

function fit() {
  scale = Math.min(innerWidth / 1280, innerHeight / 720); left = (innerWidth - 1280 * scale) / 2; top = (innerHeight - 720 * scale) / 2;
  Object.assign($('stage').style, { transform: `scale(${scale})`, left: `${left}px`, top: `${top}px` });
  scene.resize(scale, Math.min(2, devicePixelRatio || 1)); poke();
}

await Promise.all([loadSave(), document.fonts.load("900 40px 'Big Shoulders'"), document.fonts.load("900 40px 'Big Shoulders Stencil'"), document.fonts.load("400 12px 'Martian Mono'")]);
scene = new Scene($('view')); scene.shakeOn = save.settings.shake; scene.on = on; scene.bare = true;
ui = new Ui(); audio.set(save.settings);
fit(); addEventListener('resize', fit);
ui.title();
if (!save.woke) ui.story(['You wake up on concrete.', 'The door is welded shut.', 'There is a number painted under your feet.', 'Somewhere above you, a machine starts to roll.'], 'STAND UP', 'wake');
requestAnimationFrame(frame);

// Hooks for the browser smoke test (tests/smoke.mjs). Keep these.
window.__pw = { state, act, start, save, scene, LEVELS, cell: (i) => [left + cx(i) * scale, top + cy(i) * scale], advance(sec) { for (let t = 0; t < sec; t += 1 / 30) view(1 / 30); } };
document.body.dataset.ready = '1';
