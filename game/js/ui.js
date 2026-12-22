// The page: card, belt, gauges, buttons, contraband, title and results. It reads the match and
// never changes it; clicks go through the `on` callbacks that main.js passes in.
import { LETTERS, PER_COL, LEVELS, PERKS, AIMS, MARKERS, ROUNDS, RULES } from './data.js';
import { ICONS } from './icons.js';
import { concrete, slab, canvas } from './concrete.js';
import { drawMug, makeLook } from './mugs.js';
import { OPEN, MARK, SLAB, FREE } from './card.js';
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
const letter = (n) => LETTERS[Math.floor((n - 1) / PER_COL)];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// Days scratched into the wall, in fives.
const tally = (n) => {
  const shown = Math.min(n, 60); let h = '';
  for (let i = 0; i < shown; i++) { const g = Math.floor(i / 5); const x = (g % 6) * 36 + (i % 5) * 7 + 4; const y = Math.floor(g / 6) * 34; const j = (i * 37) % 5 - 2; h += i % 5 === 4 ? `<path d="M${x - 33} ${y + 22 + j}L${x + 1} ${y + 8 - j}"/>` : `<path d="M${x + j / 2} ${y + 3}L${x - j / 2} ${y + 28 + j}"/>`; }
  return `<svg viewBox="0 0 220 70">${h}</svg>`;
};
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

export class Ui {
  constructor(on) {
    this.on = on; this.cells = []; this.balls = new Map(); this.shown = {}; this.jamT = 0;
    const root = document.documentElement.style;
    const tex = (w, h, fn) => { const c = canvas(w, h); fn(c.getContext('2d')); return `url(${c.toDataURL('image/jpeg', 0.86)})`; };
    root.setProperty('--conc', tex(512, 512, (c) => concrete(c, 0, 0, 512, 512, { base: '#6a665d', seed: 4, grit: 0.7 })));
    root.setProperty('--paper-tex', tex(300, 300, (c) => concrete(c, 0, 0, 300, 300, { base: '#d2c8b3', seed: 8, grit: 0.16, pits: 0.12 })));
    for (let i = 0; i < 6; i++) root.setProperty(`--slab${i}`, tex(160, 160, (c) => slab(c, 0, 0, 160, 160, i + 2, { k: 1.4 })));
    $('gear').innerHTML = icon('cog');
    $('hh').innerHTML = `${icon('flat-hammer')}<b>0</b>`;
    $('aims').innerHTML = Object.entries(AIMS).map(([k, a], i) => `<button data-aim="${k}" data-tip="<h4>${a.name}</h4>${a.text} Key ${i + 1}. You can also click a rival.">${a.name}</button>`).join('');
    for (let i = 0; i < 25; i++) {
      const el = document.createElement('button'); el.className = 'cell'; el.dataset.cell = i;
      el.innerHTML = `<b></b><i class="ink" style="transform:rotate(${(i * 47) % 40 - 20}deg)"></i><i class="block" style="background-image:var(--slab${(i * 7) % 6})"></i>`;
      $('cells').appendChild(el); this.cells.push({ el, num: el.children[0], st: -1, n: -1 });
    }
  }

  // ---------- match ----------
  start(match, me) {
    this.match = match; this.p = match.players[me]; this.me = me;
    for (const b of this.balls.values()) b.el.remove();
    this.balls.clear(); this.shown = {}; $('ticker').innerHTML = ''; $('held').innerHTML = '';
    const m = MARKERS.find((x) => x.id === save.marker);
    for (const c of this.cells) { c.el.children[1].innerHTML = markSvg(m); c.st = -1; }
    this.sync();
  }

  set(key, value, fn) { if (this.shown[key] !== value) { const old = this.shown[key]; this.shown[key] = value; fn(value, old); } }

  // Brings the page in line with the match. Runs every frame and only touches what changed.
  sync() {
    const { match: g, p } = this; const card = p.card;
    const done = card.complete(); const hot = new Set(done.flat()); const need = card.oneAway(); const live = g.belt.slice(0, g.beltFor(p));
    const hint = LEVELS.indexOf(g.level) >= 0 ? g.level.hint : 0;
    for (let i = 0; i < 25; i++) {
      const c = this.cells[i]; const st = card.st[i];
      if (c.n !== card.num[i]) { c.n = card.num[i]; c.num.textContent = st === FREE ? 'FREE' : c.n; }
      if (c.st !== st) { c.el.classList.toggle('mark', st === MARK); c.el.classList.toggle('slab', st === SLAB); c.el.classList.toggle('free', st === FREE); if (st === FREE) c.num.textContent = 'FREE'; c.st = st; }
      const wants = st === OPEN && hint > 0 && live.some((b) => b.n === c.n && !p.used[b.id] && g.time - b.at > hint);
      const flags = (hot.has(i) ? 1 : 0) + (need.has(i) ? 2 : 0) + (wants ? 4 : 0);
      if (c.flags !== flags) { c.flags = flags; c.el.classList.toggle('hot', !!(flags & 1)); c.el.classList.toggle('need', !!(flags & 2)); c.el.classList.toggle('hint', !!(flags & 4)); }
    }
    // belt
    const slots = g.beltFor(p); const step = (536 - 62) / slots; const ids = new Set();
    live.forEach((b, i) => {
      ids.add(b.id); let q = this.balls.get(b.id);
      if (!q) {
        const el = document.createElement('button'); el.className = `ball ${b.kind}`; el.dataset.ball = b.id; el.style.transform = 'translateX(-70px)';
        el.innerHTML = b.kind === 'num' ? `<span>${letter(b.n)}<b>${b.n}</b></span>` : b.kind === 'gold' ? '<span>ANY<br>CELL</span>' : icon('rolling-bomb');
        $('balls').appendChild(el); void el.offsetWidth; q = { el, at: -1 }; this.balls.set(b.id, q); replay(document.querySelector('.rollers'), 'roll');
      }
      if (q.at !== i || q.step !== step) { q.at = i; q.step = step; q.el.style.transform = `translateX(${12 + i * step}px) rotate(0deg)`; q.el.classList.toggle('new', i === 0); q.el.classList.toggle('last', i === slots - 1); }
      const used = p.used[b.id] && !(b.kind === 'gold' && g.wild(p, b) > 0); if (q.used !== !!used) { q.used = !!used; q.el.classList.toggle('used', q.used); }
    });
    for (const [id, q] of this.balls) if (!ids.has(id)) { this.balls.delete(id); q.el.classList.remove('new'); q.el.style.transform = 'translate(560px, 30px) rotate(120deg)'; setTimeout(() => q.el.remove(), 320); }
    // gauges
    this.set('alive', g.aliveCount, (v, o) => { $('alive').textContent = v; if (o !== undefined) replay($('alive'), 'bump'); });
    this.set('round', `${g.round}${g.duel}`, () => { $('roundName').textContent = g.duel ? 'LAST TWO' : ROUNDS[g.round].name; const u = ROUNDS[g.round].until; $('roundGoal').textContent = u > 1 ? `until ${u} are left` : 'last card standing'; });
    this.set('kos', p.kos, (v) => { $('kos').textContent = v; });
    const inbox = p.inbox.reduce((s, e) => s + e.n, 0);
    this.set('inbox', p.inbox.map((e) => `${e.from < 0 ? 'c' : 'r'}${e.n}${e.t < 1.7 ? 's' : ''}`).join(), () => {
      let h = ''; let k = 0;
      for (const e of p.inbox) for (let i = 0; i < e.n && k < 16; i++, k++) h += `<i class="${e.t < 1.7 ? 'soon' : ''} ${e.from < 0 ? 'roof' : ''}"></i>`;
      $('pile').innerHTML = h; $('inboxN').textContent = inbox; $('inbox').classList.toggle('hot', inbox > 0);
    });
    const alive = card.alive(); const total = card.lines.length;
    this.set('life', `${alive}/${total}`, () => { $('bars').innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < alive ? '' : 'gone'}"></i>`).join(''); $('lifeN').textContent = alive; const low = alive <= 4 && p.alive; $('life').classList.toggle('low', low); $('vignette').classList.toggle('on', low); });
    this.set('hammers', p.hammers, (v) => { $('hh').lastChild.textContent = v; $('hh').classList.toggle('on', v > 0); $('card').classList.toggle('swinging', v > 0); });
    this.set('charge', p.charge, (v) => { $('charge').style.width = `${(v / RULES.charge) * 100}%`; });
    this.set('streak', p.streak, (v) => { $('streakN').textContent = v; const b = g.streakBonus(p); $('streakB').textContent = b ? `+${b} SLAB${b > 1 ? 'S' : ''}` : 'STREAK'; $('streak').classList.toggle('up', b > 0); });
    const n = done.length; const pow = g.power(p, n); const next = g.power(p, n + 1);
    this.set('slam', `${n}/${pow}/${next}`, () => {
      $('slam').classList.toggle('on', n > 0);
      $('slamText').textContent = ['BINGO', 'BINGO', 'DOUBLE', 'TRIPLE', 'QUAD'][Math.min(n, 4)] + (n > 4 ? ` +${n - 4}` : '');
      $('slamInfo').innerHTML = n ? `${plural(pow, 'slab')}<br>1 more line: ${next}` : 'finish a line to load it';
    });
    this.set('jam', p.jam > 0, (v) => $('card').classList.toggle('jam', v));
    this.set('aim', `${p.aim}${p.aimAt}`, () => { $('aims').classList.toggle('one', p.aim === 'one'); for (const b of $('aims').children) b.classList.toggle('on', b.dataset.aim === p.aim); });
    this.set('held', Object.keys(p.perks).join(), () => { $('held').innerHTML = Object.keys(p.perks).map((k) => `<i data-tip="<h4>${PERKS[k].name}</h4>${PERKS[k].text}">${icon(PERKS[k].icon)}</i>`).join(''); });
    this.set('offer', p.offer ? p.offer.join() : '', () => this.offer(p.offer));
    if (p.offer) $('offerTime').style.width = `${Math.max(0, g.breakLeft / RULES.breakTime) * 100}%`;
  }

  offer(list) {
    const el = $('offer'); el.classList.toggle('on', !!list);
    if (!list) return;
    el.innerHTML = `<h2>PICK YOUR CONTRABAND</h2><p>Keep it for the rest of the match. ${this.match.round ? `${this.match.aliveCount} cards left.` : 'One now, one more after every round.'}</p><div class="timer"><i id="offerTime"></i></div>
      <div class="picks">${list.map((k, i) => `<button class="perk" data-pick="${i}"><kbd>${i + 1}</kbd>${icon(PERKS[k].icon)}<b>${PERKS[k].name}</b><span>${PERKS[k].text}</span></button>`).join('')}</div>`;
  }

  word(text, small) { $('stampword').style.fontSize = `${Math.min(170, 980 / text.length)}px`; $('stampword').innerHTML = `${text}<small>${small}</small>`; replay($('stampword'), 'show'); }
  banner(a, b) { $('banner').innerHTML = `<b>${a}</b><span>${b}</span>`; replay($('banner'), 'show'); }
  wrong(i) { replay(this.cells[i].el, 'wrong'); }
  tick(html, me) { const d = document.createElement('div'); d.innerHTML = html; if (me) d.className = 'me'; $('ticker').prepend(d); while ($('ticker').children.length > 2) $('ticker').lastChild.remove(); }
  coach(text) { this.set('coach', text || '', (v) => { $('coach').classList.toggle('on', !!v); if (v) { $('coach').textContent = v; replay($('coach'), 'on'); } }); }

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
      <div class="how"><em>MARK</em> the numbers on your card before the balls drop off the belt. <em>SLAM</em> BINGO when you finish a line, or hold for a bigger hit. Bingos pour concrete on rivals. <em>LINES LEFT</em> is your life: when all 12 are blocked, you are entombed.</div>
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
      <div class="nums"><div><b>${p.kos}</b>KOs</div><div><b>${p.bingos}</b>bingos</div><div><b>${p.poured}</b>slabs poured</div><div><b>${p.bestStreak}</b>best streak</div></div>
      <div class="news">${lines.join('<br>')}</div>
      <div class="acts"><button class="go" data-act="start">${news.level >= 0 ? 'GO UP' : `WAKE UP, DAY ${today()}`}</button><button class="small" data-act="title">BACK TO YOUR CELL</button></div></div></div>`);
    this.photo('overMug', killer && !won ? killer.look : makeLook(save.look), !won && !killer);
  }

  settings(inMatch) {
    const s = save.settings; const row = (k, name) => `${name}<input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"><span id="set-${k}">${Math.round(s[k] * 100)}</span>`;
    this.modal(`<h2>${inMatch ? 'PAUSED' : 'SETTINGS'}</h2><div class="set">${row('voice', 'ANNOUNCER')}${row('sfx', 'EFFECTS')}${row('music', 'BEAT')}SCREEN SHAKE<span style="text-align:left"><button class="small" data-act="shake">${s.shake ? 'ON' : 'OFF'}</button></span><span></span></div>
      <div class="acts"><button class="go" data-act="resume">${inMatch ? 'BACK TO IT' : 'DONE'}</button>${inMatch ? '<button class="small" data-act="quit">GIVE UP</button>' : ''}</div>
      <div class="credits">Keys: Space slams, 1 to 4 pick a target, 1 to 3 pick contraband, Esc pauses.<br>Icons: game-icons.net by Lorc, Delapouite and contributors (CC BY 3.0). Announcer: Kokoro (Apache 2.0). Type: Big Shoulders, Martian Mono (OFL).</div>`);
  }
}
export { letter };
