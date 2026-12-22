# Architecture

| File | Job |
| --- | --- |
| `data.js` | every number and all content: rules, rounds, floors, contraband, markers, names |
| `card.js` | one card: cells, lines, where slabs aim and land, smash, cash. Pure |
| `logic.js` | `Match`: 100 seats at tables of 7, cages and racks, bingos, hanging slabs, ceiling, KOs, rounds. Pure, no clock |
| `ai.js` | the rivals. `bot.js` is the playtest bot in seat 0 |
| `scene.js` | your table, the crowd and everything that flies (two canvases, 1280x720 stage units) |
| `concrete.js`, `mugs.js` | textures and mugshots, drawn in code. A mugshot is made from one number |
| `ui.js` | the page. Reads the match, never changes it |
| `audio.js`, `voice_index.js` | effects and beat rendered to buffers at start; announcer clips from `assets/voice.bin` |
| `save.js` | stats, bolts, days, settings (localStorage + IndexedDB) |
| `main.js` | the pace of the rivals' turns, input, and what each event looks and sounds like |

Redraws: `main.js` draws up to 60 times a second only while `scene.busy()` or the rivals play, 20 while only the lamp swings, 4 while paused. A new animation in `scene.js` must show up in `busy()`. Anything that has to answer at once sets `poke`.

## Match
- `new Match({ seed, level, humans, names })`. `phase` is `break` (pick contraband), `turn` (people play) or `rivals`. `events` collects what happened; the page empties it.
- Commands, the only way a seat changes anything: `play(id, ballId, cell)`, `undo(id)`, `respin(id)`, `slam(id, cover)`, `aim(id, rival)`, `end(id)`, `pick(id, index)`.
- When every living person has called `end`, call `next()` until the phase changes. Each call runs one seat, so the page can show the rivals one at a time.
- Slabs: `send` hangs them over exact cells (`inbox`, at most `cap()`; the rest waits in `stack`), `settle` drops them at the end of that card's next turn.
- Same seed and same commands in the same order give the same match (checked in the playtest).
- Events: `break perk round turn play undo respin bingo attack land smash rites ceiling ko sit duel over`. `id` is the seat it happened to.

## Online play, later
`humans` lists the seats that are not run by `ai.js`; empty seats stay AIs. A server can run `logic.js` as it is, take commands from clients and send them out again in one order. Nothing in the rules reads the page, the clock or `Math.random`.
