// The page around the floor: calls, rivals, tools, choices, title and results. It reads the run and never changes it.
import { LETTERS, LEVELS, TOOLS, KINDS, SUITS, SENTENCES, PER_COL } from './data.js';
import { STAY, to } from './floor.js';
import { ICONS } from './icons.js';
import { concrete, canvas } from './concrete.js';
import { drawMug, makeLook } from './mugs.js';
import { drawFigure } from './figures.js';
import { save, unlocked, today, longest } from './save.js';

export const $ = (id) => document.getElementById(id);
export const icon = (name) => `<svg viewBox="0 0 512 512"><path d="${ICONS[name]}"/></svg>`;
export const letter = (n) => LETTERS[Math.floor((n - 1) / PER_COL)];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
// Days scratched into the wall, in fives.
const tally = (n) => {
  const shown = Math.min(n, 60); let h = '';
  for (let i = 0; i < shown; i++) { const g = Math.floor(i / 5); const x = (g % 6) * 36 + (i % 5) * 7 + 4; const y = Math.floor(g / 6) * 34; const j = (i * 37) % 5 - 2; h += i % 5 === 4 ? `<path d="M${x - 33} ${y + 22 + j}L${x + 1} ${y + 8 - j}"/>` : `<path d="M${x + j / 2} ${y + 3}L${x - j / 2} ${y + 28 + j}"/>`; }
  return `<svg viewBox="0 0 220 70">${h}</svg>`;
};
const suitOf = () => SUITS.find((s) => s.id === save.suit) || SUITS[0];
export const suit = () => [suitOf().a, suitOf().b];

// What a rival is about to do, in words.
export function planText(f, p) {
  let at = p.at; let text = ''; let kind = 'none';
  for (const m of p.plan) {
    if (m === STAY) continue;
    const t = to(at, m % 4, m > 3 ? 2 : 1); const q = f.who(t); const way = ['UP', 'RIGHT', 'DOWN', 'LEFT'][m % 4];
    if (q && q.id === 0) return ['SHOVES YOU', 'hit'];
    if (q && q !== p) { text = `SHOVES ${q.name.split(' ').at(-1).toUpperCase()}`; kind = 'push'; } else if (kind !== 'push') { text = m > 3 ? `LEAPS ${way}` : text ? `${text}, ${way}` : `STEPS ${way}`; kind = 'move'; }
    at = t;
  }
  return [text || 'STAYS PUT', kind];
}

export class Ui {
  constructor() {
    this.shown = {};
    const q = canvas(256, 256); concrete(q.getContext('2d'), 0, 0, 256, 256, { base: '#6a665d', seed: 4, grit: 0.6, k: 0.5 });
    document.documentElement.style.setProperty('--conc', `url(${q.toDataURL('image/jpeg', 0.85)})`);
    $('gear').innerHTML = icon('cog');
  }
  set(key, value, fn) { if (this.shown[key] !== value) { this.shown[key] = value; fn(value); } }

  // ---------- on the floor ----------
  enter(run) {
    this.shown = {}; const f = run.floor; const L = run.level;
    $('where').innerHTML = `<b>${L.floor}</b><i>${L.name}</i><p>${L.rule}</p><div class="in"><b id="left"></b>still inside</div>`;
    $('rivals').innerHTML = `<h3>THEY MOVE IN THIS ORDER</h3>${f.people.slice(1).map((p) => `<div class="rival" data-who="${p.id}" id="rival${p.id}"><div class="pic"><canvas id="pic${p.id}"></canvas></div><kbd></kbd><div class="txt"><i>${p.name.toUpperCase()}</i><div class="kind" data-tip="<h4>${KINDS[p.kind].name}</h4>${KINDS[p.kind].text}">${KINDS[p.kind].name}</div></div><div class="plan"></div></div>`).join('')}`;
    for (const p of f.people.slice(1)) { const c = $(`pic${p.id}`); c.width = 168; c.height = 196; const x = c.getContext('2d'); x.scale(1.4, 1.4); drawFigure(x, { look: p.look, kind: p.kind, label: String(p.no) }); }
    this.sync(run, {});
  }
  // busy = the last turn is still being played back. arm = tool in your hand. who = rival under the pointer.
  sync(run, { busy = false, arm = '', who = 0, seen = run.floor.people } = {}) {
    const f = run.floor; const on = !busy && !f.over;
    this.set('left', run.left, (v) => { $('left').textContent = v; });
    const ball = (i, cls = '') => `<div class="num ${cls}"><span>${letter(f.num[i])}<b>${f.num[i]}</b></span></div>`;
    if (!busy) this.set('calls', `${f.hot.join()}/${f.next.join()}/${f.tools.inside ? f.later.join() : ''}`, () => {
      $('calls').classList.toggle('wide', !!f.tools.inside); $('calls').innerHTML = `<div class="now" data-tip="<h4>DROPS NOW</h4>These tiles fall at the end of this turn. They are the red ones."><u>DROPS NOW<em>${f.hot.length ? 'the red tiles' : 'nothing'}</em></u>${f.hot.map((i) => ball(i)).join('')}</div><div data-tip="<h4>DROPS NEXT</h4>These tiles fall one turn later. They have striped edges."><u>DROPS NEXT<em>striped edges</em></u>${f.next.map((i) => ball(i)).join('')}${f.tools.inside ? f.later.map((i) => ball(i, 'mini')).join('') : ''}</div>`;
    });
    let n = 0;
    for (const p of f.people.slice(1)) {
      const alive = busy ? seen[p.id].alive : p.alive; const el = $(`rival${p.id}`); if (alive) n += 1; const [text, kind] = on && alive ? planText(f, p) : ['', 'none'];
      this.set(`r${p.id}`, `${alive}/${n}/${text}/${who === p.id}/${on}`, () => { el.className = `rival ${alive ? '' : 'gone'} ${kind === 'hit' ? 'hits' : ''} ${who === p.id ? 'look' : ''} ${!alive && p.by === 0 ? 'mine' : ''}`; el.children[1].textContent = n; const q = el.querySelector('.plan'); q.className = `plan ${kind}`; q.textContent = text; });
    }
    const mine = Object.keys(f.tools);
    this.set('tools', `${JSON.stringify(f.tools)}/${JSON.stringify(f.spent)}/${on}/${arm}/${f.hot.length}/${f.rope}/${f.flash}/${f.turn}`, () => {
      let k = 0; $('tools').classList.toggle('many', mine.length > 5);
      $('tools').innerHTML = mine.length ? `<h3>YOUR TOOLS</h3>${mine.map((id) => {
        const t = TOOLS[id]; const tip = `data-tip="<h4>${t.name}</h4>${t.text}${t.active ? `<br>${plural(f.tools[id], 'use')} on every floor. Does not cost your move.` : ''}"`;
        if (!t.active) { const gone = id === 'rope' && !f.rope; return `<div class="tool auto ${gone ? 'spent' : ''}" ${tip}>${icon(t.icon)}<b>${t.name}<em>${gone ? 'used' : 'always on'}</em></b></div>`; }
        k += 1; const left = f.left(id); const can = on && left > 0 && f.targets(id).length > 0 && !(id === 'flash' && f.flash);
        return `<button class="tool ${left ? '' : 'spent'} ${arm === id ? 'on' : ''}" data-tool="${id}" ${can ? '' : 'disabled'} ${tip}>${icon(t.icon)}<b>${t.name}<em>${left ? `${left} left` : 'used on this floor'}</em></b><kbd>${k}</kbd></button>`;
      }).join('')}` : '';
    });
  }
  status(text, kind = '') { this.set('status', `${kind}|${text}`, () => { $('status').innerHTML = text; $('status').className = `status ${kind}`; }); }
  // low: under the floor, so that it hides nobody
  banner(a, b, low = false) { $('banner').innerHTML = `<b>${a}</b><span>${b}</span>`; $('banner').classList.toggle('low', low); replay($('banner'), 'show'); }
  quiet() { $('banner').classList.remove('show'); }
  danger(on) { this.set('danger', on, () => $('vignette').classList.toggle('on', on)); }

  offer(run) {
    const el = $('offer'); el.classList.toggle('on', !!run); if (!run) return;
    const up = LEVELS[run.at + 1];
    el.innerHTML = `<h2>TAKE SOMETHING UP</h2><p>It is yours until you get out, or do not. Next: ${up.name}, floor ${up.floor}. ${up.rule}</p>
      <div class="picks">${run.offer.map((k, i) => `<button class="perk" data-pick="${i}"><kbd>${i + 1}</kbd>${icon(TOOLS[k].icon)}<b>${TOOLS[k].name}</b><span>${TOOLS[k].text}${TOOLS[k].active ? `<br><br>${run.tools[k] ? 'One more use on every floor.' : 'Once on every floor. Does not cost your move.'}` : ''}</span></button>`).join('')}</div>`;
  }
  // The steel door between floors. `then` runs while it is shut.
  lift(floor, then) { $('doorNo').textContent = floor; $('door').classList.add('shut'); setTimeout(then, 560); setTimeout(() => $('door').classList.remove('shut'), 1250); }

  // ---------- title ----------
  photo(id, look, dead = false, size = 356) { const c = $(id); if (!c) return; c.width = size; c.height = size; drawMug(c.getContext('2d'), look, 0, 0, size, { dead }); }

  title(sentence = save.sentence) {
    const s = save.stats; const el = $('title'); el.classList.add('on'); $('play').classList.add('off');
    const floors = [`<div class="floor out"><b>0</b><span><i>OUTSIDE</i><em>${s.escapes ? `You got out on day ${s.outOn}. They brought you back.` : 'Nobody has seen it.'}</em></span></div>`,
      ...LEVELS.map((l, i) => `<div class="floor ${s.deepest === i + 1 ? 'on' : ''}"><b>${l.floor}</b><span><i>${l.name}</i><em>${s.deepest > i || !i ? l.rule : `${l.left} people get this far.`}</em></span></div>`).reverse()];
    const max = longest();
    el.innerHTML = `<div class="shade"></div>
      <div class="logo">EXTREME<b>BINGO</b></div>
      <div class="pitch">The card is the floor. The numbers are the way down.<br>3125 people went in this morning. One walks out.</div>
      <button class="go" data-act="${save.run ? 'resume' : 'start'}">${save.run ? 'GET BACK IN' : 'STAND UP'}</button>
      ${save.run ? '<button class="small again" data-act="start">START A NEW DAY INSTEAD</button>' : ''}
      <div class="day"><b>DAY ${today()}</b>${tally(today())}</div>
      <div class="how"><em>MOVE</em> one tile a turn. Walk into somebody to <em>SHOVE</em> them. <em>LEAP</em> over a hole. Red tiles drop when the turn ends. The rivals show you their plans before you move, and then carry them out whatever you do. Last one standing goes up.</div>
      <div class="lift"><h3>THE WAY OUT</h3>${floors.join('')}</div>
      <div class="you"><div class="photo"><div class="chart"></div><canvas id="myMug"></canvas><div class="plate">YOU<em>DAY ${today()}</em></div></div>
        <div><h3>YOUR OVERALLS</h3><div class="suits">${SUITS.map((m) => `<button class="suit ${m.id === save.suit ? 'on' : ''} ${unlocked(m) ? '' : 'locked'}" style="--a:${m.a};--b:${m.b}" data-suit="${m.id}" aria-label="${m.name}" data-tip="<h4>${m.name}</h4>${unlocked(m) ? 'Yours.' : `${m.how}. (${Math.min(s[m.need[0]], m.need[1])}/${m.need[1]})`}"></button>`).join('')}</div>
        <button class="small" data-act="face">NEW FACE</button> <button class="small" data-act="settings">SETTINGS</button>
        ${max ? `<h3 style="margin-top:8px">SENTENCE</h3>${Array.from({ length: max + 1 }, (_, i) => `<button class="small ${i === sentence ? 'pick' : ''}" data-sentence="${i}" data-tip="<h4>${i ? `SENTENCE ${i}` : 'FIRST OFFENCE'}</h4>${i ? `Sharper rivals${i > 2 ? ', and one more number every turn' : ''}. ${SENTENCES} is the longest.` : 'The way it was the first time.'}">${i}</button>`).join(' ')}` : `<div class="tiny">${s.games ? `${plural(s.kos, 'KO')}, ${plural(s.bingos, 'bingo')}. Best: floor ${LEVELS[Math.max(0, s.deepest - 1)].floor}.` : 'Nobody here knows what you did.'}</div>`}</div></div>`;
    const c = $('myMug'); c.width = 356; c.height = 356; const x = c.getContext('2d'); x.translate(0, -8); x.scale(356 / 120, 356 / 120); drawFigure(x, { look: makeLook(save.look), suit: suit(), label: String(today()) });
  }
  // Black screen, a few lines, one button. Used when you first wake up and when you get out.
  story(lines, button, act, bright = false) {
    const el = $('story'); el.className = `story on ${bright ? 'bright' : ''}`;
    el.innerHTML = `${lines.map((l, i) => `<p style="animation-delay:${0.3 + i * 1.1}s">${l}</p>`).join('')}<button class="go" data-act="${act}" style="animation-delay:${0.3 + lines.length * 1.1}s">${button}</button>`;
  }
  hideStory() { $('story').className = 'story'; }
  hideTitle() { $('title').classList.remove('on'); $('play').classList.remove('off'); }

  // ---------- results and settings ----------
  modal(html) { $('modalCard').innerHTML = html; $('modal').classList.add('on'); }
  close() { $('modal').classList.remove('on'); }

  results(run, news) {
    const f = run.floor; const y = f.you; const by = y.by > 0 && f.turn - y.byTurn < 2 ? f.people[y.by] : null; const lines = [];
    if (news.best) lines.push('The furthest you have been');
    for (const m of news.suits) lines.push(`New overalls: ${m.name}`);
    const togo = LEVELS.length - run.at;
    this.modal(`<div class="over"><div class="photo"><div class="chart"></div><canvas id="overMug"></canvas><div class="plate" style="font-size:${by ? Math.min(25, 300 / by.name.length) : 25}px">${by ? by.name.toUpperCase() : 'YOU'}<em>${by ? 'SENT YOU DOWN' : 'THE FLOOR WENT'}</em></div></div>
      <div><h1>DOWN YOU GO</h1><div class="place">Floor ${run.level.floor}, ${run.level.name}. ${plural(togo, 'floor')} from the street.</div>
      <div class="nums"><div><b>${run.at}</b>floors climbed</div><div><b>${run.kos}</b>KOs</div><div><b>${run.bingos}</b>bingos</div><div><b>${run.turns}</b>turns</div></div>
      <div class="news">${lines.join('<br>')}</div>
      <div class="acts"><button class="go" data-act="start">WAKE UP, DAY ${today()}</button><button class="small" data-act="title">BACK TO YOUR CELL</button></div></div></div>`);
    this.photo('overMug', by ? by.look : makeLook(save.look), !by);
  }

  settings(inRun) {
    const s = save.settings; const row = (k, name) => `${name}<input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"><span id="set-${k}">${Math.round(s[k] * 100)}</span>`;
    this.modal(`<h2>${inRun ? 'PAUSED' : 'SETTINGS'}</h2><div class="set">${row('voice', 'ANNOUNCER')}${row('sfx', 'EFFECTS')}${row('music', 'BEAT')}SCREEN SHAKE<span style="text-align:left"><button class="small" data-act="shake">${s.shake ? 'ON' : 'OFF'}</button></span><span></span></div>
      <div class="acts"><button class="go" data-act="back">${inRun ? 'BACK TO IT' : 'DONE'}</button>${inRun ? '<button class="small" data-act="leave">SAVE AND LEAVE</button>' : ''}</div>
      <div class="credits">Keys: arrows or WASD show a move, press the same key again (or Enter) to make it. Space shows staying put. 1 to 9 pick up a tool, Esc puts it down.<br>Icons: game-icons.net by Lorc, Delapouite and contributors (CC BY 3.0). Announcer: Kokoro (Apache 2.0). Type: Big Shoulders, Martian Mono (OFL).</div>`);
  }
}
