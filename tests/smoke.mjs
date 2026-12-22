// Browser smoke test: serves the game, lets the playtest bot play a whole match through real mouse clicks,
// fails on any script error, and saves screenshots. The page runs with ?manual, so this test drives the clock
// and a slow machine plays the same match as a fast one.
// Run: node tests/smoke.mjs [dir]   (dir defaults to game/; verify.sh passes build/web)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'build/screens';
fs.mkdirSync(OUT, { recursive: true });
const server = await serve(process.argv[2] || 'game');
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const failures = []; const errors = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
async function open(query, viewport = { width: 1280, height: 720 }) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.goto(base + query);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const clickOn = async (page, sel) => {
  const at = await page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  if (!at) return false;
  await page.mouse.click(...at); return true;
};

async function wholeMatch() {
  const page = await open('?manual&seed=4223');
  await page.waitForTimeout(5600); await shot(page, '0-wake');
  await page.click('[data-act="wake"]');
  await page.waitForTimeout(300); await shot(page, '1-title');
  await page.evaluate(async () => {
    const { Bot } = await import('./js/bot.js');
    const bot = new Bot({ seed: 9 });
    // Lets the rivals play until the bot wants to do something; returns the thing to click.
    window.__next = () => {
      const { state, advance, scene } = window.__pw; const g = state.match;
      for (let i = 0; i < 400; i++) {
        if (state.phase !== 'play') return { over: true };
        const a = bot.decide(g);
        if (a) {
          const t = a.type === 'aim' && scene.byId[a.at];
          return { ...a, turn: g.turn, spot: t ? [t.tx + t.tw / 2, t.ty + t.th / 2] : null, sel: { pick: `[data-pick="${a.index}"]`, play: `[data-ball="${a.ball}"]`, slam: a.cover ? '#cover' : '#slam', respin: '#respin', end: '#end' }[a.type] };
        }
        advance(0.2);
      }
      return {};
    };
  });
  await page.addStyleTag({ content: '.ball { transition: none !important; }' }); // the bot clicks faster than balls roll
  await page.click('[data-act="start"]');
  await page.waitForTimeout(900); await shot(page, '2-contraband');
  const shots = [[1, '3-start'], [4, '4-intake'], [12, '5-lockdown'], [20, '6-crush'], [28, '7-pit']];
  const did = {}; let missed = 0;
  const ballAt = (id) => page.evaluate((x) => { const q = document.querySelector(`[data-ball="${x}"]`); const m = /translate\((-?[\d.]+)px, ?(-?[\d.]+)px/.exec(q.style.transform); return [372 + Number(m[1]) + 32, 68 + 34]; }, id); // where it rolls to
  for (let i = 0; i < 900; i++) {
    const a = await page.evaluate(() => window.__next());
    if (a.over) break;
    if (!a.type) { check(false, 'the match goes on'); break; }
    if (shots.length && a.turn >= shots[0][0] && a.type === 'play') { await page.waitForTimeout(1900); await shot(page, shots.shift()[1]); }
    did[a.type] = (did[a.type] || 0) + 1;
    if (a.type === 'aim') { await page.waitForTimeout(500); await page.mouse.click(...a.spot); } else if (a.type === 'play') {
      const from = await ballAt(a.ball);
      if (did.play % 5 === 0) { // now and then drag the ball instead of clicking it
        const to = await page.evaluate((c) => { const q = document.querySelector(`[data-cell="${c}"]`).getBoundingClientRect(); return [q.x + 37, q.y + 37]; }, a.cell);
        await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 20, from[1] + 40); await page.mouse.move(...to); await page.mouse.up();
      } else { await page.mouse.click(...from); if (!await clickOn(page, `[data-cell="${a.cell}"]`)) missed += 1; }
      if (!await page.evaluate((id) => !window.__pw.state.match.players[0].rack.some((b) => b.id === id), a.ball)) { missed += 1; if (missed > 5) break; }
    } else if (!await clickOn(page, a.sel)) missed += 1;
  }
  await page.waitForSelector('#modal.on [data-act="start"]', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400); await shot(page, '8-over');
  const r = await page.evaluate(() => { const p = window.__pw.state.match.players[0]; return { phase: window.__pw.state.phase, place: p.place, kos: p.kos, bingos: p.bingos, marks: p.marks, turn: window.__pw.state.match.turn, games: window.__pw.save.stats.games, bolts: window.__pw.save.bolts }; });
  console.log(`smoke: place ${r.place}, ${r.kos} KOs, ${r.bingos} bingos, ${r.marks} marks, ${r.turn} turns, clicks ${JSON.stringify(did)}`);
  check(r.phase === 'over' && r.place >= 1, 'the bot plays a whole match by clicking the real page');
  check(r.bingos >= 3 && r.marks >= 20, 'playing balls and calling bingo work in the browser');
  check(did.pick >= 1 && did.slam === r.bingos, 'every bingo click cashed a bingo');
  check(missed === 0, `every ball lands where the bot puts it${missed ? ` (${missed} missed)` : ''}`);
  check(r.games === 1 && r.bolts > 0, 'the result is recorded');
  await page.click('#modal [data-act="start"]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => window.__pw.state.phase === 'play' && window.__pw.state.match.aliveCount === 100), 'the next day starts a fresh match');
  await page.keyboard.press('1'); await page.waitForTimeout(2200);
  // keys and undo: pick the first ball, play it on an open cell of its column, take it back
  const cell = await page.evaluate(() => { const { state } = window.__pw; const g = state.match; const p = g.players[0]; const k = p.rack.findIndex((b) => b.kind === 'num'); return [k + 1, [...Array(25).keys()].find((i) => g.effect(p, p.rack[k], i))]; });
  await page.keyboard.press(String(cell[0])); await clickOn(page, `[data-cell="${cell[1]}"]`);
  const two = await page.evaluate(() => window.__pw.state.match.players[0].plays); await clickOn(page, '#undo');
  check(two === 2 && await page.evaluate(() => window.__pw.state.match.players[0].plays === 3), 'keys pick a ball, and undo takes it back');
  await clickOn(page, `[data-cell="${cell[1]}"]`);
  check(await page.evaluate(() => window.__pw.state.match.players[0].plays === 2), 'clicking a cell plays the ball that fits');
  await page.keyboard.press('r'); check(await page.evaluate(() => window.__pw.state.match.players[0].respins === 1), 'the re-spin works');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await shot(page, '9-pause');
  check(await page.isVisible('[data-act="quit"]'), 'Escape pauses');
  await page.click('[data-act="quit"]');
  check(await page.isVisible('#title.on [data-act="start"]'), 'quitting goes back to the title');
  await page.reload(); await page.waitForSelector('body[data-ready="1"]');
  check((await page.evaluate(() => window.__pw.save.bolts)) === r.bolts, 'progress is still there after a reload');
  await page.close();
}

// Winning on the top level gets you out.
async function wayOut() {
  const last = await open('?manual&seed=5&level=4');
  await last.evaluate(() => { const w = window.__pw; w.start(); w.act.pick(0); const g = w.state.match;
    const [q] = g.rivals(g.players[0]); for (const p of g.players) if (p.id && p !== q && p.alive) g.entomb(p);
    q.card.st = q.card.st.map((v, i) => (i > 1 && i !== 12 ? 2 : v)); q.inbox = [{ from: 0, cells: [0, 1], wait: 0 }]; q.mind.skill = 0; q.rack = []; q.plays = 0; g.events = [];
    w.act.end(); for (let i = 0; i < 20; i++) w.advance(0.5); });
  await last.waitForSelector('#story.on.bright [data-act="outside"]'); await last.waitForTimeout(2600); await shot(last, '11-out');
  check(await last.evaluate(() => window.__pw.save.stats.escapes === 1), 'winning on the top level gets you out');
  await last.close();
}

// The real clock, on a phone-sized window.
async function phoneWindow() {
  const phone = await open('?seed=7', { width: 844, height: 390 });
  await phone.click('[data-act="wake"]'); await phone.click('[data-act="start"]'); await phone.waitForTimeout(500); await phone.keyboard.press('1');
  await phone.waitForTimeout(1800); await shot(phone, '10-phone');
  await phone.keyboard.press('Enter');
  await phone.waitForFunction(() => window.__pw.state.match.turn === 2 && window.__pw.state.match.phase === 'turn', null, { timeout: 30000 });
  check(true, 'the rivals play by themselves on a small screen');
  // A resting screen must not keep a graphics card busy.
  await phone.waitForFunction(() => !window.__pw.scene.busy(), null, { timeout: 15000 });
  const rate = async () => phone.evaluate(async () => { const { scene } = window.__pw; const n = scene.draws; const t = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return (scene.draws - n) / ((performance.now() - t) / 1000); });
  const rest = await rate(); await phone.keyboard.press('Escape'); await phone.waitForTimeout(300); const paused = await rate();
  check(rest < 25 && paused < 8, `the game rests while you think (${rest.toFixed(0)} redraws a second, ${paused.toFixed(0)} paused)`);
  await phone.close();
}

await Promise.all([wholeMatch, wayOut, phoneWindow].map((f) => f().catch((e) => check(false, `${f.name}: ${e}`))));
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close(); server.close();
if (failures.length) { console.log('SMOKE FAIL'); process.exit(1); }
console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
