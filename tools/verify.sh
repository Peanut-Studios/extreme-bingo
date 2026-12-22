#!/usr/bin/env bash
# Done means this passes: no script errors, the playtest passes, the web build is made
# and the bot can play it in a real browser.
# Usage: tools/verify.sh   (needs Node 20+ and Playwright's Chromium)
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== template leftovers (the sample game must not ship as this game)"
node tools/check_sample.mjs

echo "== syntax"
for f in game/js/*.js tests/*.mjs tools/*.mjs; do node --check "$f"; done

echo "== web build"
rm -rf build/web
mkdir -p build/web
cp -r game/. build/web/
size=$(du -sk build/web | cut -f1)
echo "build/web: ${size} KB"
[ "$size" -lt 10240 ] || { echo "web build over 10 MB"; exit 1; }

# The two long checks do not depend on each other, so they run side by side.
node tests/playtest.mjs > build/playtest.log 2>&1 & play=$!
node tests/smoke.mjs build/web > build/smoke.log 2>&1 & smoke=$!
ok=1
wait "$play" || ok=0
echo "== playtest (rules + bot runs)"; cat build/playtest.log
wait "$smoke" || ok=0
echo "== browser smoke test (bot clicks through a whole run)"; cat build/smoke.log
[ "$ok" = 1 ] || { echo "VERIFY FAIL"; exit 1; }

echo "VERIFY PASS"
