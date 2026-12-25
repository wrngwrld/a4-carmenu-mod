#!/bin/sh
# Checks that work without Audi's files (also run by the release workflow):
# script syntax, the release zips, and backup mode of the zipped installer on a unit with unknown files.
# Usage: tests/test_release.sh [SHELL ...]   (default: dash and sh)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SHELLS=${*:-"dash sh"}
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL $1: got '$2', want '$3'"; fi; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
NAMES="MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492 CARMENU_AU492 MAINWIZARD_AU492"

for sh in $SHELLS; do
    command -v "$sh" >/dev/null || { echo "skip $sh (not installed)"; continue; }
    for f in sd_package/mod/custom.sh sd_package/mod/command.sh rescue_card/Launcher/stuff.sh tools/make_release.sh; do
        "$sh" -n "$ROOT/$f"; check "$sh -n $f" $? 0
    done
done

"$ROOT/tools/make_release.sh" vTEST "$T/out" >/dev/null; check "make_release" $? 0
mkdir -p "$T/card" "$T/rescue" "$T/unit"
(cd "$T/card" && unzip -q "$T/out/a4carmenu-sd-card-vTEST.zip"); check "sd zip" $? 0
(cd "$T/rescue" && unzip -q "$T/out/a4carmenu-rescue-card-vTEST.zip"); check "rescue zip" $? 0
mkdir "$T/wifi"; (cd "$T/wifi" && unzip -q "$T/out/a4carmenu-wifi-card-vTEST.zip"); check "wifi zip" $? 0
check "wifi zip: MODE, VERSION" "$(cat "$T/wifi/mod/a4carmenu/MODE" "$T/wifi/mod/a4carmenu/VERSION" | tr '\n' ' ')" "wifi vTEST "
check "wifi zip: page and server" "$(ls "$T/wifi/mod/custom.sh" "$T/wifi/mod/a4carmenu/server.py" "$T/wifi/mod/a4carmenu/web/index.html" >/dev/null && echo yes)" yes
check "MODE is backup" "$(cat "$T/card/mod/a4carmenu/MODE")" backup
check "VERSION" "$(cat "$T/card/mod/a4carmenu/VERSION")" vTEST
check "no Audi files in zips" "$(find "$T/card" "$T/rescue" "$T/wifi" \( -name '*.kzb' -o -name '*.canim' -o -name 'menu_background*' \) | wc -l | tr -d ' ')" 0
check "rescue files" "$(ls "$T/rescue/Swdlautorun.txt" "$T/rescue/Launcher/stuff.sh" >/dev/null && echo yes)" yes

for n in $NAMES; do echo "not audi $n" > "$T/unit/$n.kzb"; done
rm "$T/unit/ARA_AU492.kzb"
for sh in $SHELLS; do
    command -v "$sh" >/dev/null || continue
    rm -f "$T/card/a4carmenu_log.txt"
    A4_TDIR="$T/unit" A4_MP=$(command -v python3) A4_SYNC=true "$sh" "$T/card/mod/command.sh" >"$T/o" 2>&1
    check "$sh backup on unknown files rc" $? 1
    check "$sh lists checksums" "$(grep -c '_AU492 sha256 [0-9a-f]\{64\}$' "$T/card/a4carmenu_log.txt")" 4
    check "$sh lists the sedan" "$(grep -c '_AU491 not found' "$T/card/a4carmenu_log.txt")" 5
    check "$sh lists missing file" "$(grep -c 'ARA_AU492 not found' "$T/card/a4carmenu_log.txt")" 1
    check "$sh logs version" "$(grep -c '=== a4carmenu backup vTEST' "$T/card/a4carmenu_log.txt")" 1
    check "$sh unit untouched" "$(cat "$T/unit/CARMENU_AU492.kzb")" "not audi CARMENU_AU492"
    check "$sh no backup made" "$(ls "$T/card/a4carmenu_backup" 2>/dev/null | wc -l | tr -d ' ')" 0
done

for f in "$ROOT"/release_notes/*.md; do
    t=$(basename "$f" .md)
    "$ROOT/tools/release_notes.sh" "$t" o/r "$T/notes" >/dev/null 2>&1; check "notes $t" $? 0
    check "notes $t: install section" "$(grep -c "a4carmenu-sd-card-$t.zip" "$T/notes/notes.md")" 1
done
"$ROOT/tools/release_notes.sh" v1.4-beta2 o/r "$T/notes" >/dev/null 2>&1; check "test version: notes of the finished one" $? 0
check "test version: says so" "$(grep -c 'A test version' "$T/notes/notes.md")" 1
check "test version: its own zips" "$(grep -c 'a4carmenu-sd-card-v1.4-beta2.zip' "$T/notes/notes.md")" 1
"$ROOT/tools/release_notes.sh" v0.0-missing o/r "$T/notes" >/dev/null 2>&1; check "notes missing" $? 1
for f in "$ROOT"/web/js/*.js; do node --check "$f" 2>/dev/null; check "node --check ${f##*/}" $? 0; done

for sh in $SHELLS; do
    command -v "$sh" >/dev/null || continue
    python3 "$ROOT/tests/test_wifi.py" "$(command -v "$sh")"; check "$sh Wi-Fi card" $? 0
done

echo "release: $pass passed, $failn failed"
[ "$failn" = 0 ]
