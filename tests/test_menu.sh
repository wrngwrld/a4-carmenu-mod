#!/bin/sh
# Host test of the menus' background: a customizer package with coloured light, installed, replaced, restored; and problems.
# Needs node, files/*.kzb and files/menu_background.png.  usage: tests/test_menu.sh [/bin/ksh]
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SH=${1:-/bin/sh}
T=$(mktemp -d); trap 'chmod -R u+w "$T"; rm -rf "$T"' EXIT
mkdir -p "$T/card" "$T/unit" "$T/images" "$T/one" "$T/two" "$T/none"
node "$ROOT/tests/make_web_package.mjs" "$T/one" '{"light":"#4f86d8","menuLight":true}' >/dev/null || exit 1
node "$ROOT/tests/make_web_package.mjs" "$T/two" '{"light":"#d02a2a","menuLight":true}' >/dev/null || exit 1
node "$ROOT/tests/make_web_package.mjs" "$T/none" '{"light":"#d02a2a"}' >/dev/null || exit 1
O=$ROOT/files/menu_background.png; M=$T/images/27.png
export A4_TDIR=$T/unit A4_WAIT=0 A4_MP=$(command -v python3) A4_MENU=$M
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
use() { rm -rf "$T/card/mod"; cp -R "$1/mod" "$T/card/mod"; }
run() { echo "$1" > "$T/card/mod/a4carmenu/MODE"; "$SH" "$T/card/mod/command.sh" > "$T/out" 2>&1; echo $?; }
same() { cmp -s "$1" "$2" && echo yes || echo no; }
said() { grep -q "$1" "$T/out" && echo yes || echo no; }
audi() { rm -f "$M"; cp "$O" "$M"; chmod 444 "$M"; }
fresh() { rm -rf "$T/card/a4carmenu_backup"; for n in MEKKA_COMPASS OPS ARA CARMENU MAINWIZARD; do cp "$ROOT/files/${n}_AU492.orig.kzb" "$T/unit/${n}_AU492.kzb"; done; audi; }
P1=$T/one/mod/a4carmenu/menu_background.mod.png; P2=$T/two/mod/a4carmenu/menu_background.mod.png; BK=$T/card/a4carmenu_backup/menu_background.png

fresh; use "$T/one"
check "two looks differ" "$(same "$P1" "$P2")" no
check "backup rc" "$(run backup)" 0
check "backup: saved" "$(same "$BK" "$O")" yes
check "backup changes nothing" "$(same "$M" "$O")" yes
check "install rc" "$(run install)" 0
check "installed" "$(same "$M" "$P1")" yes
check "mode kept" "$(ls -l "$M" | cut -c1-10)" "-r--r--r--"
check "install again rc" "$(run install)" 0
check "still ours" "$(same "$M" "$P1")" yes
use "$T/two"
check "other light rc" "$(run install)" 0
check "other light installed" "$(same "$M" "$P2")" yes
use "$T/none"
check "switched off rc" "$(run install)" 0
check "switched off: Audi's is back" "$(same "$M" "$O")" yes
use "$T/one"; run install >/dev/null
check "restore rc" "$(run restore)" 0
check "restored" "$(same "$M" "$O")" yes
check "nothing left over" "$(ls "$T/images" | wc -l | tr -d ' ')" 1
# a package without one, over one of ours: Audi's comes from the backup
run install >/dev/null; check "ours again" "$(same "$M" "$P1")" yes
use "$T/none"; check "restore from the backup rc" "$(run restore)" 0
check "restored from the backup" "$(same "$M" "$O")" yes
# someone else's background stays, installing and restoring; the car is installed all the same
rm -f "$M"; printf 'another mod' > "$M"; use "$T/one"
check "another mod's rc" "$(run install)" 0
check "another mod's: says so" "$(said 'menu background: not changed (the present one')" yes
check "another mod's: stays" "$(cat "$M")" 'another mod'
check "another mod's: car installed" "$(said 'DONE: modified A4 Avant')" yes
check "another mod's: restore rc" "$(run restore)" 0
check "another mod's: stays again" "$(cat "$M")" 'another mod'
# damaged on the card; Audi's neither in the package nor in the backup; folder not writable; no such file
fresh; printf x >> "$T/card/mod/a4carmenu/menu_background.mod.png"
check "damaged rc" "$(run install)" 0
check "damaged: says so" "$(said 'menu_background.mod.png on the card is damaged')" yes
check "damaged: unchanged" "$(same "$M" "$O")" yes
fresh; use "$T/one"; run install >/dev/null; use "$T/two"; rm -f "$BK" "$T/card/mod/a4carmenu/menu_background.orig.png"
check "no way back: rc" "$(run install)" 0
check "no way back: not changed" "$(same "$M" "$P1")" yes
check "no way back: says so" "$(said "Audi's is not on the card")" yes
fresh; use "$T/one"; chmod a-w "$T/images"
check "read-only rc" "$(run install)" 0
check "read-only: says so" "$(said 'menu background: not changed')" yes
check "read-only: unchanged" "$(same "$M" "$O")" yes
chmod u+w "$T/images"; rm -f "$M"
check "no file rc" "$(run install)" 0
check "no file: says so" "$(said 'menu background: not changed')" yes
check "no file: none made" "$(ls "$T/images" | wc -l | tr -d ' ')" 0
# swapped in but not verifying: Audi's comes back
fresh
cat > "$T/liar" <<L
#!/bin/sh
# the hash of the background is reported wrong once, right after the swap
if [ "\$2" = "$M" ] && cmp -s "$M" "$P1" && [ ! -f "$T/lied" ]; then : > "$T/lied"; echo 0; exit 0; fi
exec $(command -v python3) "\$@"
L
chmod +x "$T/liar"; A4_MP=$T/liar
check "bad swap rc" "$(run install)" 0
check "bad swap: noticed" "$([ -f "$T/lied" ] && said 'menu background: not changed')" yes
A4_MP=$(command -v python3)
check "bad swap: Audi's is back" "$(same "$M" "$O")" yes
check "after that: restore rc" "$(run restore)" 0
check "after that: Audi's" "$(same "$M" "$O")" yes
echo "$SH: menu background $pass passed, $failn failed"
[ $failn = 0 ]
