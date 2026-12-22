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
  if (sel.startsWith('[data-ball')) await page.waitForTimeout(400); // it rolls onto the belt first
  const at = await page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  if (!at) return false;
  await page.mouse.click(...at); return true;
};

async function wholeMatch() {
  const page = await open('?manual&seed=4242');
  await page.waitForTimeout(5600); await shot(page, '0-wake');
  await page.click('[data-act="wake"]');
  await page.waitForTimeout(300); await shot(page, '1-title');
  await page.evaluate(async () => {
    const { Bot } = await import('./js/bot.js');
    const bot = new Bot({ seed: 9, react: 0.7, see: 0.97, aim: 'random' }); // the first match has no target buttons yet
    // Runs the clock until the bot wants to do something; returns the thing to click.
    window.__next = (until) => {
      const { state, advance } = window.__pw; const g = state.match;
      for (let i = 0; i < 600; i++) {
        if (state.phase !== 'play') return { over: true };
        const a = bot.decide(g, 1 / 30);
        if (a) return { sel: a.type === 'mark' || a.type === 'hammer' ? `[data-cell="${a.cell}"]` : a.type === 'slam' ? '#slam' : a.type === 'pick' ? `[data-pick="${a.index}"]` : a.type === 'aim' ? `[data-aim="${a.mode}"]` : `[data-ball="${a.ball}"]`, type: a.type };
        advance(1 / 30);
        if (g.time >= until) return { time: true };
      }
      return {};
    };
  });
  await page.click('[data-act="start"]');
  await page.waitForTimeout(900); await shot(page, '2-contraband');
  const shots = [[12, '3-start'], [45, '4-intake'], [110, '5-lockdown'], [165, '6-crush'], [215, '7-pit']];
  const did = {}; let missed = 0;
  for (let i = 0; i < 2000; i++) {
    const want = shots.length ? shots[0][0] : 1e9;
    const a = await page.evaluate((u) => window.__next(u), want);
    if (a.over) break;
    if (a.time) { await page.waitForTimeout(350); await shot(page, shots.shift()[1]); continue; }
    if (a.sel) { did[a.type] = (did[a.type] || 0) + 1; if (!await clickOn(page, a.sel)) missed += 1; }
  }
  await page.waitForSelector('#modal.on [data-act="start"]', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400); await shot(page, '8-over');
  const r = await page.evaluate(() => { const p = window.__pw.state.match.players[0]; return { phase: window.__pw.state.phase, place: p.place, kos: p.kos, bingos: p.bingos, marks: p.marks, games: window.__pw.save.stats.games, bolts: window.__pw.save.bolts }; });
  console.log(`smoke: place ${r.place}, ${r.kos} KOs, ${r.bingos} bingos, ${r.marks} marks, clicks ${JSON.stringify(did)}`);
  check(r.phase === 'over' && r.place >= 1, 'the bot plays a whole match by clicking the real page');
  check(r.bingos >= 3 && r.marks >= 20, 'marking and slamming work in the browser');
  check(did.pick >= 1 && did.slam === r.bingos, 'every slam click cashed a bingo');
  check(missed === 0, 'everything the bot clicks is on the page');
  check(r.games === 1 && r.bolts > 0, 'the result is recorded');
  await page.click('#modal [data-act="start"]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => window.__pw.state.phase === 'play' && window.__pw.state.match.aliveCount === 100), 'the next day starts a fresh match');
  await page.evaluate(() => { window.__pw.act.pick(0); window.__pw.advance(2.5); });
  await clickOn(page, '[data-aim="payback"]');
  const aim1 = await page.evaluate(() => window.__pw.state.match.players[0].aim);
  const t = await page.evaluate(() => { const q = window.__pw.scene.tiles[3]; return [q.tx + q.tw / 2, q.ty + q.th / 2]; });
  await page.waitForTimeout(1200); await page.mouse.click(...t);
  check(aim1 === 'payback' && await page.evaluate(() => window.__pw.state.match.players[0].aim === 'one' && window.__pw.state.match.players[0].aimAt === 4), 'target buttons and clicking a rival both aim');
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
  await last.evaluate(() => { const w = window.__pw; w.start(); w.act.pick(0); const g = w.state.match; g.startRound(); g.hold = 0;
    for (const p of g.players.slice(2)) g.entomb(p);
    const q = g.players[1]; q.card.st = q.card.st.map((v, i) => (i > 1 && i !== 12 ? 2 : v)); q.inbox = [{ from: 0, n: 3, t: 0 }];
    w.advance(3); });
  await last.waitForSelector('#story.on.bright [data-act="outside"]'); await last.waitForTimeout(2600); await shot(last, '11-out');
  check(await last.evaluate(() => window.__pw.save.stats.escapes === 1), 'winning on the top level gets you out');
  await last.close();
}

// The real clock, on a phone-sized window.
async function phoneWindow() {
  const phone = await open('?seed=7', { width: 844, height: 390 });
  await phone.click('[data-act="wake"]'); await phone.click('[data-act="start"]'); await phone.waitForTimeout(500); await phone.keyboard.press('1');
  await phone.waitForFunction(() => window.__pw.state.match.belt.length >= 2, null, { timeout: 30000 });
  await shot(phone, '10-phone');
  check(await phone.evaluate(() => window.__pw.state.match.phase === 'play'), 'the match runs by itself on a small screen');
  await phone.close();
}

await Promise.all([wholeMatch, wayOut, phoneWindow].map((f) => f().catch((e) => check(false, `${f.name}: ${e}`))));
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close(); server.close();
if (failures.length) { console.log('SMOKE FAIL'); process.exit(1); }
console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
