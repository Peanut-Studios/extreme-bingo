# Architecture

| File | Job |
| --- | --- |
| `data.js` | every number and all content: floors, rival kinds, tools, overalls, names |
| `floor.js` | `Floor`: one card. Moving, shoving, leaping, falling, bingos, tools, calling numbers. Pure |
| `ai.js` | what each rival plans, and `survivable` (is there a way out for you) |
| `logic.js` | `Run`: five floors, picking tools, the command log, `Run.replay`. Pure, no clock |
| `bot.js` | the playtest bots, from random to careful |
| `scene.js` | the canvas: wall, shaft, tiles, people, plans, previews, and the timeline that plays a turn back |
| `concrete.js`, `figures.js`, `mugs.js` | textures, people and faces, drawn in code. A face is made from one number |
| `ui.js` | the page around the canvas. Reads the run, never changes it |
| `audio.js`, `voice_index.js` | effects and beat rendered to buffers at start; announcer clips from `assets/voice.bin` |
| `save.js` | stats, overalls, sentence, settings and the run in progress (localStorage + IndexedDB) |
| `main.js` | input, previews, the line of text under the floor, and what each event sounds like |

## Rules
- Commands are the only way to change anything: `run.play(d)` (0 up, 1 right, 2 down, 3 left, -1 stay), `run.use(tool, cell)`, `run.take(k)`. `run.phase` is `floor`, `pick`, `dead` or `out`.
- Same seed and same commands give the same run. A saved run is its seed and its `log`, replayed on load, so a rules change can end a saved run in a different place.
- A turn (`Floor.resolve`): you move, the rivals carry out their plans in order, red tiles drop, a new number is called, and the rivals plan again. Nothing inside a turn is random, so `floor.peek(d)` (a copy that has made the move) is an exact preview.
- Plans: codes 0-3 step or shove, 4-7 leap. Rivals re-plan when their plans would leave you without a surviving move, unless you ended the turn on a red tile.
- `floor.events` lists what happened, in order. `scene.play` turns it into a timeline and calls `scene.on(what, event)` at the moment each thing is seen, which is where `main.js` plays its sound.

## Drawing
`main.js` draws about 60 times a second only while `scene.busy()`, 20 while only the lamp swings, 4 while paused, as an even share of the screen's own refreshes. A new animation in `scene.js` must show up in `busy()`. The canvas never goes above twice 1280x720.

## Page hooks for the smoke test
`window.__pw`: `state`, `act` (go, tool, use, take), `start`, `save`, `scene`, `cell(i)` (screen position of a tile), `advance(seconds)`. `?manual` stops the clock so that the test drives it, `?seed=` fixes the run, `?level=` starts on a higher floor (not saved).

## Online play, later
`Run` has one human in seat 0. Real players would all send a move for the same turn before it resolves. `Floor` already resolves everybody in a fixed order from commands, without a clock or `Math.random`, so a server can run it, but the order of play, hidden plans and the fairness guard would need a design of their own.
