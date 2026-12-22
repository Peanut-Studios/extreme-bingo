# Extreme Bingo

You are trapped in a concrete bunker with 99 mean old people, and the only way out is a turn-based bingo battle royale: 100 cards, one ball machine, last card standing. Plain JavaScript, HTML and CSS, no build step. Design in `GAME.md`, module contract in `docs/ARCHITECTURE.md`.

## Commands
```bash
npm run dev                  # serve game/ on http://127.0.0.1:8080/ (?seed=123 fixed match, ?level=0..4, ?mute=1)
node tests/playtest.mjs      # rule checks, every contraband, bot matches and balance
node tests/smoke.mjs         # the bot plays a whole match in Chromium by clicking; screenshots in build/screens
tools/verify.sh              # everything above + the web build in build/web
node tools/balance.mjs 30 2  # bot results: games, floor 0..4 (leave out for all)
node tools/cover.mjs         # itch.io cover to itch/cover.png, from tools/cover.html
node tools/import_icons.mjs  # icons named in data.js to game/js/icons.js
python3 tools/voice.py ...   # record the announcer again (see the file)
```

Pushing a `claude/*` branch ships it: a green build merges into `main`, and `main` goes to itch.io (`mibingy/extreme-bingo`). Open the branch as a draft PR, or label its PR `hold`, to stop that. The studio PC sets the cover, embed size and store page from `itch/`.
