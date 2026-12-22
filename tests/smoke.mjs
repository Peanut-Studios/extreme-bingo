// Browser smoke test: serves the game, lets the playtest bot play a whole run through real mouse clicks,
// fails on any script error, and saves screenshots. The page runs with ?manual, so this test drives the clock
// and a slow machine plays the same run as a fast one.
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
async function open(query, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.goto(base + query);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const run = (page, fn, arg) => page.evaluate(fn, arg);
// Lets the picture catch up with the rules.
const settle = (page) => run(page, () => { const w = window.__pw; for (let i = 0; i < 80 && !w.scene.idle; i++) w.advance(0.25); w.advance(0.1); });

// The bot plays from the cell to the street, only with the mouse. Seed picked so that it gets out.
async function wholeRun() {
  const page = await open('?manual&seed=2012');
  await page.waitForTimeout(5400); await shot(page, '0-wake');
  await page.click('[data-act="wake"]'); await page.waitForTimeout(200); await shot(page, '1-title');
  await run(page, async () => { const { Bot } = await import('./js/bot.js'); window.bot = new Bot({ seed: 7 }); });
  await page.click('[data-act="start"]'); await settle(page); await page.waitForTimeout(1700); await shot(page, '2-start');
  const did = { moves: 0, tools: 0, picks: 0 }; let missed = 0; const want = new Set(['shove', 'bingo', 'ko', 'preview', 'tool']);
  for (let i = 0; i < 120; i++) {
    const phase = await run(page, () => window.__pw.state.run.phase);
    if (phase === 'dead' || phase === 'out') break;
    if (phase === 'pick') {
      await page.waitForSelector('#offer.on [data-pick="1"]'); await page.waitForTimeout(320); if (!did.picks) await shot(page, '6-offer');
      const k = await run(page, () => window.bot.pick(window.__pw.state.run)); await page.click(`[data-pick="${k}"]`); did.picks += 1;
      await page.waitForFunction(() => !document.querySelector('#door').classList.contains('shut')); await settle(page);
      if (did.picks === 4) { await page.waitForTimeout(1700); await shot(page, '7-top-floor'); }
      continue;
    }
    // what the bot wants, as something to click, and what it will do
    const a = await run(page, () => {
      const w = window.__pw; const r = w.state.run; const f = r.floor; const m = window.bot.decide(r); const y = f.you.at; const col = [0, 1, 0, -1]; const row = [-1, 0, 1, 0];
      if (m.tool) return { tool: m.tool, spot: w.cell(m.at), log: r.log.length };
      const way = m.move < 0 ? null : f.way(y, m.move); const n = way === null ? 0 : way > 3 ? 2 : 1; const to = m.move < 0 ? y : y + (row[m.move] * 5 + col[m.move]) * n;
      const g = f.copy(); g.resolve(m.move); return { spot: w.cell(to), log: r.log.length, events: g.events.map((e) => e.type), down: f.alive().length - g.alive().length };
    });
    if (a.tool) { await page.click(`[data-tool="${a.tool}"]`); if (want.delete('tool')) { await page.waitForTimeout(80); await shot(page, '5-tool'); } if (a.tool !== 'flash') await page.mouse.click(...a.spot); did.tools += 1; } else {
      await page.mouse.move(a.spot[0], a.spot[1] + 6);
      if (a.down && want.delete('preview')) { await page.waitForTimeout(150); await shot(page, '3-preview'); }
      await page.mouse.down(); await page.mouse.up(); did.moves += 1;
      if (a.events.includes('bingo') && want.has('bingo')) { want.delete('bingo'); for (let k = 0; k < 60 && !await run(page, () => !!window.__pw.scene.line); k++) await run(page, () => window.__pw.advance(0.07)); await run(page, () => window.__pw.advance(0.1)); await page.waitForTimeout(250); await shot(page, '4-bingo'); } else if (a.down > 1 && want.delete('ko')) { for (let k = 0; k < 60 && !await run(page, () => window.__pw.scene.falling.length); k++) await run(page, () => window.__pw.advance(0.07)); await run(page, () => window.__pw.advance(0.2)); await page.waitForTimeout(60); await shot(page, '4-falling'); }
    }
    if (await run(page, () => window.__pw.state.run.log.length) !== a.log + 1) { missed += 1; if (missed > 3) break; }
    await settle(page);
  }
  const r = await run(page, () => { const w = window.__pw; const q = w.state.run; return { phase: q.phase, floor: q.at, kos: q.kos, bingos: q.bingos, turns: q.turns, games: w.save.stats.games, escapes: w.save.stats.escapes, saved: w.save.run }; });
  console.log(`smoke: ${r.phase} on floor ${r.floor - 5}, ${r.kos} KOs, ${r.bingos} bingos, ${r.turns} turns, clicks ${JSON.stringify(did)}`);
  check(r.phase === 'out', 'the bot gets from the cells to the street by clicking the real page');
  check(missed === 0 && did.moves >= 15, `every click makes the move it shows${missed ? ` (${missed} missed)` : ''}`);
  check(did.picks === 4 && did.tools >= 1, 'tools are picked between floors and used by hand');
  check(r.games === 1 && r.escapes === 1 && r.saved === null, 'the run is recorded');
  await page.waitForSelector('#story.on.bright [data-act="outside"]'); await page.waitForTimeout(5400); await shot(page, '8-out');
  await page.click('[data-act="outside"]'); await page.waitForTimeout(200);
  check(await page.isVisible('#title.on [data-sentence="1"]'), 'a longer sentence opens after getting out'); await shot(page, '9-title-after');
  await page.close();
}

// Falling, waking up again, saving in the middle of a run, keys.
async function downAndBack() {
  const page = await open('?manual&seed=12');
  await page.click('[data-act="wake"]'); await page.click('[data-act="start"]'); await settle(page);
  check(await run(page, () => { const f = window.__pw.state.run.floor; return f.turn === 1 && f.alive().length === 5; }), 'a new day starts with five people on the card');
  const key = await run(page, () => { const f = window.__pw.state.run.floor; const d = [0, 1, 3].find((x) => f.can(x) && f.peek(x).you.alive); return ['ArrowUp', 'ArrowRight', '', 'ArrowLeft'][d]; });
  await page.keyboard.press(key); await page.waitForTimeout(80);
  check(await run(page, () => window.__pw.state.run.floor.turn === 1), 'a key shows the move first');
  await page.keyboard.press(key); await settle(page);
  check(await run(page, () => window.__pw.state.run.floor.turn === 2), 'the same key again makes it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250); await shot(page, '10-pause'); check(await page.isVisible('[data-act="leave"]'), 'Escape pauses');
  await page.click('[data-act="leave"]'); await page.reload(); await page.waitForSelector('body[data-ready="1"]');
  await page.click('[data-act="resume"]'); await settle(page);
  check(await run(page, () => window.__pw.state.run.floor.turn === 2 && window.__pw.state.run.log.length === 1), 'a run goes on after a reload');
  for (let i = 0; i < 40 && await run(page, () => window.__pw.state.run.phase === 'floor'); i++) { // walk into trouble
    await run(page, () => { const w = window.__pw; const f = w.state.run.floor; const d = [-1, 0, 1, 2, 3].filter((x) => f.can(x)); w.act.go(d.find((x) => !f.peek(x).you.alive) ?? d[0]); }); await settle(page);
  }
  await page.waitForSelector('#modal.on [data-act="start"]'); await page.waitForTimeout(350); await shot(page, '11-down');
  check(await run(page, () => window.__pw.state.phase === 'over' && window.__pw.save.stats.games === 1 && !window.__pw.save.run), 'falling ends the day');
  await page.click('#modal [data-act="start"]'); await settle(page);
  check(await run(page, () => window.__pw.state.phase === 'play' && window.__pw.state.run.at === 0), 'and the next one starts at the bottom');
  await page.close();
}

// The real clock, with a finger, on a phone-sized window.
async function phone() {
  const page = await open('?seed=7', { viewport: { width: 844, height: 390 }, hasTouch: true });
  await page.tap('[data-act="wake"]'); await page.tap('[data-act="start"]'); await page.waitForFunction(() => window.__pw.scene.idle, null, { timeout: 15000 });
  const spot = await run(page, () => { const w = window.__pw; const f = w.state.run.floor; const d = [0, 1, 3].find((x) => f.can(x) && f.way(f.you.at, x) < 4 && f.peek(x).you.alive); return w.cell(f.you.at + [-5, 1, 5, -1][d]); });
  await page.touchscreen.tap(...spot); await page.waitForTimeout(250); await shot(page, '12-phone');
  check(await run(page, () => window.__pw.state.run.floor.turn === 1), 'the first tap shows the move');
  await page.touchscreen.tap(...spot); await page.waitForFunction(() => window.__pw.state.run.floor.turn === 2 && window.__pw.scene.idle, null, { timeout: 20000 });
  check(true, 'the second tap makes it, and the turn plays by itself');
  // A resting screen must not keep a graphics card busy.
  await page.waitForFunction(() => !window.__pw.scene.busy(), null, { timeout: 15000 });
  const rate = async () => run(page, async () => { const { scene } = window.__pw; const n = scene.draws; const t = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return (scene.draws - n) / ((performance.now() - t) / 1000); });
  const rest = await rate(); await page.keyboard.press('Escape'); await page.waitForTimeout(300); const paused = await rate();
  check(rest < 25 && paused < 8, `the game rests while you think (${rest.toFixed(0)} redraws a second, ${paused.toFixed(0)} paused)`);
  await page.close();
}

await Promise.all([wholeRun, downAndBack, phone].map((f) => f().catch((e) => check(false, `${f.name}: ${e}`))));
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close(); server.close();
if (failures.length) { console.log('SMOKE FAIL'); process.exit(1); }
console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
