# Architecture

| File | Job |
| --- | --- |
| `data.js` | every number and all content: rules, rounds, floors, contraband, markers, names |
| `card.js` | one card: cells, lines, pour, smash, cash. Pure |
| `logic.js` | `Match`: 100 seats, the ball machine, attacks, inbox, ceiling, KOs, rounds. Pure |
| `ai.js` | the rivals. `bot.js` is the playtest bot in seat 0 |
| `scene.js` | the wall of rivals and everything that flies (two canvases, 1280x720 stage units) |
| `concrete.js`, `mugs.js` | textures and mugshots, drawn in code. A mugshot is made from one number |
| `ui.js` | the page. Reads the match, never changes it |
| `audio.js`, `voice_index.js` | effects and beat rendered to buffers at start; announcer clips from `assets/voice.bin` |
| `save.js` | stats, bolts, days, settings (localStorage + IndexedDB) |
| `main.js` | the clock, input, and what each event looks and sounds like |

## Match
- `new Match({ seed, level, humans, names })`, then `step(dt)`. `events` holds what happened since the last `step`.
- Commands, the only way a seat changes anything: `mark(id, cell)`, `hammer(id, cell)`, `slam(id)`, `defuse(id, ballId)`, `aim(id, mode, target)`, `pick(id, index)`.
- Same seed and same commands at the same steps give the same match (checked in the playtest).
- Events: `call round break duel mark wrong miss hammer swing smash bingo attack land boom defuse rites ceiling ko perk over`. `id` is the seat it happened to.

## Online play, later
`humans` lists the seats that are not run by `ai.js`; empty seats stay AIs. A server can run `logic.js` as it is, take commands from clients and send back commands with their step number. Nothing in the rules reads the page, the clock or `Math.random`.
