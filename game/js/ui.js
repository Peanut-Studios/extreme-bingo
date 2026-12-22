// The page: card, rack, gauges, buttons, contraband, title and results. It reads the match and never changes it.
import { LETTERS, LEVELS, PERKS, MARKERS, ROUNDS, RULES } from './data.js';
import { ICONS } from './icons.js';
import { concrete, slab, canvas } from './concrete.js';
import { drawMug, makeLook } from './mugs.js';
import { MARK, SLAB, FREE } from './card.js';
import { column } from './logic.js';
import { save, unlocked, levelOpen, today } from './save.js';

export const $ = (id) => document.getElementById(id);
export const icon = (name) => `<svg viewBox="0 0 512 512"><path d="${ICONS[name]}"/></svg>`;
const SHAPES = {
  blot: '<path d="M50 6c16-3 26 7 33 17 9 12 13 26 7 41-5 14-18 27-35 29-18 3-33-4-42-18C4 61 4 43 13 28 21 14 34 8 50 6z"/><circle cx="92" cy="20" r="4"/><circle cx="8" cy="84" r="5"/><circle cx="90" cy="88" r="3"/>',
  x: '<path d="M10 22 24 8l27 27L77 7l15 14-27 28 28 28-15 15-27-28-28 29L8 78l28-28z"/>',
  scribble: '<path d="M12 30C30 8 70 6 86 24 98 44 70 60 44 58 14 56 10 80 38 88c24 6 50-2 52-18M16 48c18-22 60-24 70 2 4 24-50 30-62 18" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>',
  ring: '<path fill-rule="evenodd" d="M50 5a45 45 0 1 1 0 90 45 45 0 0 1 0-90zm0 17a28 28 0 1 0 0 56 28 28 0 0 0 0-56z"/>',
};
export const markSvg = (m) => (SHAPES[m.shape] ? `<svg viewBox="0 0 100 100" style="color:${m.ink}">${SHAPES[m.shape]}</svg>` : `<svg viewBox="-20 -20 552 552" style="color:${m.ink}"><path d="${ICONS[m.shape]}"/></svg>`);
export const letter = (n) => LETTERS[column(n)];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// Days scratched into the wall, in fives.
const tally = (n) => {
  const shown = Math.min(n, 60); let h = '';
  for (let i = 0; i < shown; i++) { const g = Math.floor(i / 5); const x = (g % 6) * 36 + (i % 5) * 7 + 4; const y = Math.floor(g / 6) * 34; const j = (i * 37) % 5 - 2; h += i % 5 === 4 ? `<path d="M${x - 33} ${y + 22 + j}L${x + 1} ${y + 8 - j}"/>` : `<path d="M${x + j / 2} ${y + 3}L${x - j / 2} ${y + 28 + j}"/>`; }
  return `<svg viewBox="0 0 220 70">${h}</svg>`;
};
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

export class Ui {
  constructor() {
    this.cells = []; this.balls = new Map(); this.shown = {};
    const root = document.documentElement.style;
    const tex = (w, h, fn) => { const c = canvas(w, h); fn(c.getContext('2d')); return `url(${c.toDataURL('image/jpeg', 0.86)})`; };
    root.setProperty('--conc', tex(512, 512, (c) => concrete(c, 0, 0, 512, 512, { base: '#6a665d', seed: 4, grit: 0.7 })));
    root.setProperty('--paper-tex', tex(300, 300, (c) => concrete(c, 0, 0, 300, 300, { base: '#d2c8b3', seed: 8, grit: 0.16, pits: 0.12 })));
    for (let i = 0; i < 6; i++) root.setProperty(`--slab${i}`, tex(160, 160, (c) => slab(c, 0, 0, 160, 160, i + 2, { k: 1.4 })));
    $('gear').innerHTML = icon('cog');
    $('respin').innerHTML = `${icon('clockwise-rotation')}<span></span>`;
    $('undo').innerHTML = `${icon('anticlockwise-rotation')}<span>UNDO</span>`;
    for (let i = 0; i < 25; i++) {
      const el = document.createElement('button'); el.className = 'cell'; el.dataset.cell = i;
      el.innerHTML = `<b></b><i class="ink" style="transform:rotate(${(i * 47) % 40 - 20}deg)"></i><i class="block" style="background-image:var(--slab${(i * 7) % 6})"></i><i class="hang" style="background-image:var(--slab${(i * 5) % 6});animation-delay:${-(i * 0.17) % 1}s"></i>`;
      $('cells').appendChild(el); this.cells.push({ el, num: el.children[0], st: -1, n: -1 });
    }
  }

  // ---------- match ----------
  start(match, me) {
    this.match = match; this.p = match.players[me]; this.me = me;
    for (const b of this.balls.values()) b.el.remove();
    this.balls.clear(); this.shown = {}; $('ticker').innerHTML = ''; $('held').innerHTML = '';
    const m = MARKERS.find((x) => x.id === save.marker);
    for (const c of this.cells) { c.el.children[1].innerHTML = markSvg(m); c.st = -1; c.flags = -1; }
    this.sync(0);
  }

  set(key, value, fn) { if (this.shown[key] !== value) { const old = this.shown[key]; this.shown[key] = value; fn(value, old); } }

  ballHtml(b) { return b.kind === 'num' ? `<span>${letter(b.n)}<b>${b.n}</b></span>` : b.kind === 'gold' ? '<span>ANY<br>CELL</span>' : icon('rolling-bomb'); }

  // Brings the page in line with the match. Runs every frame and only touches what changed. sel = id of the picked ball.
  sync(sel) {
    const { match: g, p } = this; const { card } = p;
    const mine = g.canPlay(p); const falling = g.falling(p); const over = new Set(falling);
    const lines = card.complete(); const hot = new Set(lines.flat()); const need = card.oneAway();
    const ball = mine && p.plays > 0 ? p.rack.find((b) => b.id === sel) : null;
    const inRack = new Set(p.rack.map((b) => b.n));
    for (let i = 0; i < 25; i++) {
      const c = this.cells[i]; const st = card.st[i];
      if (c.n !== card.num[i]) { c.n = card.num[i]; c.num.textContent = st === FREE ? 'FREE' : c.n; }
      if (c.st !== st) { c.el.classList.toggle('mark', st === MARK); c.el.classList.toggle('slab', st === SLAB); c.el.classList.toggle('free', st === FREE); if (st === FREE) c.num.textContent = 'FREE'; c.st = st; }
      const what = ball ? g.effect(p, ball, i) : '';
      const on = [hot.has(i), need.has(i), over.has(i), card.hard[i], st === 0 && inRack.has(c.n), !!what, what === 'exact'];
      const flags = on.reduce((v, x, k) => v + (x ? 1 << k : 0), 0);
      if (c.flags !== flags) { c.flags = flags; ['hot', 'need', 'over', 'hard', 'fit', 'can', 'exact'].forEach((k, j) => c.el.classList.toggle(k, on[j])); }
    }
    $('card').classList.toggle('picking', !!ball);
    // rack
    const ids = new Set(); const nums = card.num.filter((_, i) => card.st[i] === 0); const gap = p.rack.length > 5 ? 71 : 85;
    p.rack.forEach((b, i) => {
      ids.add(b.id); let q = this.balls.get(b.id);
      if (!q) {
        const el = document.createElement('button'); el.className = `ball ${b.kind}`; el.dataset.ball = b.id; el.style.transform = 'translateX(-90px) rotate(-200deg)'; el.innerHTML = this.ballHtml(b);
        if (b.kind === 'gold') el.dataset.tip = '<h4>GOLD BALL</h4>Goes on any cell, or breaks any slab.'; if (b.kind === 'bomb') el.dataset.tip = '<h4>BOMB</h4>Breaks every slab in a 3x3 block.';
        $('balls').appendChild(el); void el.offsetWidth; q = { el, x: -1 }; this.balls.set(b.id, q);
      }
      const x = 12 + i * gap; const y = b.id === sel ? -9 : 0; if (q.x !== x || q.y !== y) { q.x = x; q.y = y; q.el.style.transform = `translate(${x}px,${y}px) rotate(0deg)`; }
      const f = `${b.id === sel}${nums.includes(b.n)}`; if (q.f !== f) { q.f = f; q.el.classList.toggle('sel', b.id === sel); q.el.classList.toggle('fit', b.kind === 'num' && nums.includes(b.n)); }
    });
    for (const [id, q] of this.balls) if (!ids.has(id)) { this.balls.delete(id); q.el.style.opacity = 0; q.el.style.pointerEvents = 'none'; setTimeout(() => q.el.remove(), 220); }
    const total = Math.max(RULES.plays, p.plays + p.past.length);
    this.set('plays', `${p.plays}/${total}/${mine}`, () => { $('pips').innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < p.plays && mine ? '' : 'gone'}"></i>`).join(''); $('balls').classList.toggle('idle', !mine || !p.plays); });
    this.set('cage', p.cage.map((b) => b.id).join(), () => {
      const left = [0, 0, 0, 0, 0]; let gold = 0; let bomb = 0;
      for (const b of p.cage) if (b.kind === 'gold') gold += 1; else if (b.kind === 'bomb') bomb += 1; else left[column(b.n)] += 1;
      $('cageRows').innerHTML = LETTERS.map((l, i) => `<p class="${left[i] ? '' : 'none'}">${l}<b>${left[i]}</b></p>`).join('') + `<p class="sp ${gold ? '' : 'none'}"><i></i><b>${gold}</b></p><p class="sp ${bomb ? '' : 'none'}">${icon('rolling-bomb')}<b>${bomb}</b></p>`;
    });
    // gauges
    this.set('alive', g.aliveCount, (v, o) => { $('alive').textContent = v; if (o !== undefined) replay($('alive'), 'bump'); });
    const drop = g.ceilingIn();
    this.set('round', `${g.round}${g.duel}${drop}${g.phase === 'break'}`, () => { $('roundName').textContent = g.duel ? 'LAST TWO' : ROUNDS[g.round].name; $('roundGoal').textContent = g.phase === 'break' ? `until ${ROUNDS[g.round].until} are left` : drop ? `ceiling drops in ${plural(drop + 1, 'turn')}` : 'ceiling drops after this turn'; });
    this.set('kos', p.kos, (v) => { $('kos').textContent = v; });
    const alive = card.alive(); const after = card.alive(falling); const max = card.lines.length;
    this.set('life', `${alive}/${after}/${max}`, () => {
      $('bars').innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < after ? '' : i < alive ? 'risk' : 'gone'}"></i>`).join('');
      $('lifeN').textContent = alive; $('lifeTo').textContent = after < alive ? `to ${after}` : ''; const low = after <= 2 && p.alive; $('life').classList.toggle('low', low); $('vignette').classList.toggle('on', low);
    });
    // buttons
    const pow = g.power(p); const t = g.canHit(p, p.aimAt) ? g.players[p.aimAt] : null; const hanging = falling.length + g.stacked(p);
    const cover = pow.n > 0 && mine && hanging > 0;
    this.set('slam', `${pow.n}/${pow.total}/${t && t.id}/${cover}/${hanging}/${mine}`, () => {
      $('play').classList.toggle('covering', cover);
      $('slam').classList.toggle('on', pow.n > 0 && mine);
      $('slamText').textContent = ['BINGO', 'BINGO', 'DOUBLE', 'TRIPLE', 'QUAD'][Math.min(pow.n, 4)] + (pow.n > 4 ? ` +${pow.n - 4}` : '');
      $('slamInfo').innerHTML = pow.n ? `${plural(pow.total, 'slab')} on<br>${t ? t.name : 'nobody'}` : 'finish a line to load it';
      const bonus = [`${plural(pow.n, 'line')}: ${pow.base}`]; if (pow.exact) bonus.push(`dead on: +${pow.exact}`); if (pow.extra) bonus.push(`KOs and contraband: +${pow.extra}`);
      const next = RULES.power[Math.min(pow.n + 1, RULES.power.length - 1)];
      $('slam').dataset.tip = pow.n ? `<h4>BINGO (SPACE)</h4>${bonus.join('<br>')}<br>One more line would make it ${next + pow.exact + pow.extra}.` : `<h4>BINGO</h4>1 line pours ${RULES.power[1]} slabs, 2 lines ${RULES.power[2]}, 3 lines ${RULES.power[3]}, 4 lines ${RULES.power[4]}. Dead-on marks add 1 each.`;
      if (cover) { const block = Math.min(hanging, pow.total * RULES.shield); const rest = pow.total - Math.ceil(block / RULES.shield); $('cover').innerHTML = `<b>COVER</b><span>block ${block}, pour ${rest}</span>`; }
    });
    this.set('respin', `${p.respins}/${mine && p.plays > 0}`, () => { $('respin').lastChild.textContent = `SPIN x${p.respins}`; $('respin').disabled = !mine || !p.respins || !p.plays; });
    this.set('undo', mine && p.past.length > 0, (v) => { $('undo').disabled = !v; });
    this.set('end', `${mine}/${p.plays}/${pow.n}/${g.phase}`, () => { $('end').disabled = !mine; $('end').textContent = g.phase === 'rivals' ? 'RIVALS PLAY' : pow.n ? 'HOLD, END TURN' : 'END TURN'; $('end').classList.toggle('go1', mine && !p.plays && !pow.n); });
    this.set('held', Object.keys(p.perks).join(), () => { $('held').innerHTML = Object.keys(p.perks).map((k) => `<i data-tip="<h4>${PERKS[k].name}</h4>${PERKS[k].text}">${icon(PERKS[k].icon)}</i>`).join(''); });
    this.set('offer', p.offer ? p.offer.join() : '', () => this.offer(p.offer));
  }

  offer(list) {
    const el = $('offer'); el.classList.toggle('on', !!list);
    if (!list) return;
    el.innerHTML = `<h2>PICK YOUR CONTRABAND</h2><p>Keep it for the rest of the match. ${this.match.round ? `${this.match.aliveCount} cards left.` : 'One now, one more after every round.'}</p>
      <div class="picks">${list.map((k, i) => `<button class="perk" data-pick="${i}"><kbd>${i + 1}</kbd>${icon(PERKS[k].icon)}<b>${PERKS[k].name}</b><span>${PERKS[k].text}</span></button>`).join('')}</div>`;
  }

  word(text, small) { $('stampword').style.fontSize = `${Math.min(170, 980 / text.length)}px`; $('stampword').innerHTML = `${text}<small>${small}</small>`; replay($('stampword'), 'show'); }
  banner(a, b) { $('banner').innerHTML = `<b>${a}</b><span>${b}</span>`; replay($('banner'), 'show'); }
  wrong(i) { replay(this.cells[i].el, 'wrong'); }
  tick(html, me) { const d = document.createElement('div'); d.innerHTML = html; if (me) d.className = 'me'; $('ticker').prepend(d); while ($('ticker').children.length > 2) $('ticker').lastChild.remove(); }
  // The line under the card: help in the first matches (tip), otherwise what to watch out for.
  status(text, kind) { this.set('status', `${kind}|${text}`, () => { $('status').textContent = text; $('status').className = `status ${kind}`; }); }

  // ---------- title ----------
  photo(id, look, dead = false) { const c = $(id); if (!c) return; c.width = 356; c.height = 356; drawMug(c.getContext('2d'), look, 0, 0, 356, { dead }); }

  title() {
    const s = save.stats; const el = $('title'); el.classList.add('on'); $('play').classList.add('off');
    const at = LEVELS[save.level]; const next = LEVELS.find((l) => save.bolts < l.bolts);
    const floors = [`<button class="floor out" disabled><b>0</b><span><i>OUTSIDE</i><em>${s.escapes ? `You got out on day ${s.outOn}. They brought you back.` : 'Win on -1 and the last door opens.'}</em></span></button>`,
      ...LEVELS.map((l, i) => `<button class="floor ${i === save.level ? 'on' : ''}" data-level="${i}" ${levelOpen(i) ? '' : 'disabled'}><b>${l.floor}</b><span><i>${l.name}</i><em>${levelOpen(i) ? l.blurb : `Door shut. ${l.bolts - save.bolts} bolts to cut.`}</em></span></button>`).reverse()];
    el.innerHTML = `<div class="shade"></div>
      <div class="logo">EXTREME<b>BINGO</b></div>
      <div class="pitch">You are locked in with 99 mean old people.<br>The only way out is up. The only way up is bingo.</div>
      <button class="go" data-act="start">${s.games ? 'SIT DOWN' : 'TAKE A SEAT'}</button>
      <div class="day"><b>DAY ${today()}</b>${tally(today())}</div>
      <div class="how">Play 3 balls a turn, anywhere in their <em>LETTER</em>'s column. Finish a line, then cash it with <em>BINGO</em> or hold for a double that hits much harder. Bingos pour concrete on the rival you pick. <em>LINES LEFT</em> is your life: when all 12 are blocked, you are entombed.</div>
      <div class="lift"><h3>THE WAY OUT</h3>${floors.join('')}</div>
      <div class="you"><div class="photo"><div class="chart"></div><canvas id="myMug"></canvas><div class="plate">YOU<em>${at.name}, DAY ${today()}</em></div></div>
        <div><h3>YOUR MARKER</h3><div class="inks">${MARKERS.map((m) => `<button class="inkpick ${m.id === save.marker ? 'on' : ''} ${unlocked(m) ? '' : 'locked'}" data-ink="${m.id}" data-tip="<h4>${m.name}</h4>${unlocked(m) ? 'Yours.' : `${m.how}. (${Math.min(s[m.need[0]], m.need[1])}/${m.need[1]})`}">${markSvg(m)}</button>`).join('')}</div>
        <button class="small" data-act="face">NEW FACE</button> <button class="small" data-act="settings">SETTINGS</button>
        <div class="tiny">${s.games ? `Best place ${s.bestPlace}. ${plural(s.wins, 'win')}, ${plural(s.kos, 'KO')}. ` : ''}${next ? `${plural(next.bolts - save.bolts, 'bolt')} left on the next door.` : 'Every door is open but one.'}</div></div></div>`;
    this.photo('myMug', makeLook(save.look));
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

  results(p, news, killer) {
    const won = p.place === 1; const lines = [`${plural(news.bolts, 'bolt')} cut`];
    const next = LEVELS.find((l) => save.bolts < l.bolts);
    if (news.level >= 0) lines.push(`The door is open. Next stop: ${LEVELS[news.level].name}`); else if (next) lines.push(`${plural(next.bolts - save.bolts, 'bolt')} left on the door to ${next.name}`); else lines.push('Win in THE CAR PARK to get out');
    if (news.best) lines.push('Your best place so far');
    for (const m of news.markers) lines.push(`New marker: ${m.name}`);
    this.modal(`<div class="over"><div class="photo"><div class="chart"></div><canvas id="overMug"></canvas><div class="plate" style="font-size:${won || !killer ? 25 : Math.min(25, 300 / killer.name.length)}px">${won ? 'YOU' : killer ? killer.name.toUpperCase() : 'YOU'}<em>${won ? 'LAST CARD' : killer ? 'BURIED YOU' : 'THE CEILING GOT YOU'}</em></div></div>
      <div><h1>${won ? 'LAST CARD' : 'ENTOMBED'}</h1><div class="place">${won ? 'You buried the whole room.' : `You finished ${p.place} of ${RULES.seats}.`}</div>
      <div class="nums"><div><b>${p.kos}</b>KOs</div><div><b>${p.bingos}</b>bingos</div><div><b>${p.poured}</b>slabs poured</div><div><b>${p.exact}</b>dead on</div></div>
      <div class="news">${lines.join('<br>')}</div>
      <div class="acts"><button class="go" data-act="start">${news.level >= 0 ? 'GO UP' : `WAKE UP, DAY ${today()}`}</button><button class="small" data-act="title">BACK TO YOUR CELL</button></div></div></div>`);
    this.photo('overMug', killer && !won ? killer.look : makeLook(save.look), !won && !killer);
  }

  settings(inMatch) {
    const s = save.settings; const row = (k, name) => `${name}<input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"><span id="set-${k}">${Math.round(s[k] * 100)}</span>`;
    this.modal(`<h2>${inMatch ? 'PAUSED' : 'SETTINGS'}</h2><div class="set">${row('voice', 'ANNOUNCER')}${row('sfx', 'EFFECTS')}${row('music', 'BEAT')}SCREEN SHAKE<span style="text-align:left"><button class="small" data-act="shake">${s.shake ? 'ON' : 'OFF'}</button></span><span></span></div>
      <div class="acts"><button class="go" data-act="resume">${inMatch ? 'BACK TO IT' : 'DONE'}</button>${inMatch ? '<button class="small" data-act="quit">GIVE UP</button>' : ''}</div>
      <div class="credits">Keys: 1 to 6 pick a ball, Space calls bingo, C covers, Enter ends the turn, R re-spins, Z takes a ball back, Esc pauses.<br>Icons: game-icons.net by Lorc, Delapouite and contributors (CC BY 3.0). Announcer: Kokoro (Apache 2.0). Type: Big Shoulders, Martian Mono (OFL).</div>`);
  }
}
