# Extreme Bingo

You are trapped in a concrete bunker, standing on a giant bingo card. Called numbers drop out of the floor, so you move, and shove the other four onto them. The last one standing goes up a floor. Turn-based, no timer. Plain JavaScript, HTML and CSS, no build step. Design in `GAME.md`, module contract in `docs/ARCHITECTURE.md`.

## Commands
```bash
npm run dev                  # serve game/ on http://127.0.0.1:8080/ (?seed=123 fixed run, ?level=0..4, ?mute=1)
node tests/playtest.mjs      # rule checks, every tool, bot runs and balance
node tests/smoke.mjs         # the bot plays a whole run in Chromium by clicking; screenshots in build/screens
tools/verify.sh              # everything above + the web build in build/web
node tools/balance.mjs        # how far each bot gets
node tools/cover.mjs         # itch.io cover to itch/cover.png, from tools/cover.html
node tools/import_icons.mjs  # icons named in data.js to game/js/icons.js
python3 tools/voice.py ...   # record the announcer again (see the file)
```

Pushing a `claude/*` branch ships it: a green build merges into `main`, and `main` goes to itch.io (`mibingy/extreme-bingo`). Open the branch as a draft PR, or label its PR `hold`, to stop that. The studio PC sets the cover, embed size and store page from `itch/`.
