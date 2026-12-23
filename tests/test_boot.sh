#!/bin/sh
# Host test of the boot animation: a customizer package with one, installed, replaced, restored; and problems.
# Needs node, files/*.kzb and files/A4_avant*.canim.  usage: tests/test_boot.sh [/bin/ksh]
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SH=${1:-/bin/sh}
T=$(mktemp -d); trap 'chmod -R u+w "$T"; rm -rf "$T"' EXIT
mkdir -p "$T/card" "$T/unit" "$T/splash" "$T/persist" "$T/one" "$T/two"
node "$ROOT/tests/make_web_package.mjs" "$T/one" '{"boot":"a4"}' >/dev/null || exit 1
node "$ROOT/tests/make_web_package.mjs" "$T/two" '{"boot":"quattro","paint":"#1f4f9a"}' >/dev/null || exit 1
B=$T/persist/splash.canim
export A4_TDIR=$T/unit A4_WAIT=0 A4_MP=$(command -v python3) A4_BOOTDIR=$T/splash A4_BOOTPLAY=$B
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
use() { rm -rf "$T/card/mod"; cp -R "$1/mod" "$T/card/mod"; }
run() { echo "$1" > "$T/card/mod/a4carmenu/MODE"; "$SH" "$T/card/mod/command.sh" > "$T/out" 2>&1; echo $?; }
same() { cmp -s "$1" "$2" && echo yes || echo no; }
said() { grep -q "$1" "$T/out" && echo yes || echo no; }
for n in MEKKA_COMPASS OPS ARA CARMENU MAINWIZARD; do cp "$ROOT/files/${n}_AU492.orig.kzb" "$T/unit/${n}_AU492.kzb"; done
cp "$ROOT"/files/A4_avant*.canim "$T/splash/"
printf 'black animation' > "$T/black"; cp "$T/black" "$B"
P1=$T/one/mod/a4carmenu/boot.canim; P2=$T/two/mod/a4carmenu/boot.canim

use "$T/one"
check "backup rc" "$(run backup)" 0
for n in A4_avant_NavigationPlus A4_avant_quattro_NavigationPlus; do check "backup $n" "$(same "$T/card/a4carmenu_backup/$n.canim" "$ROOT/files/$n.canim")" yes; done
check "backup changes nothing" "$(same "$B" "$T/black")" yes
check "install rc" "$(run install)" 0
check "installed" "$(same "$B" "$P1")" yes
check "install again rc" "$(run install)" 0
use "$T/two"
check "other look rc" "$(run install)" 0
check "other look installed" "$(same "$B" "$P2")" yes
check "restore rc" "$(run restore)" 0
check "restored: the one before ours" "$(same "$B" "$T/black")" yes
check "nothing left over" "$(ls "$T/persist" | wc -l | tr -d ' ')" 1
# a package without one leaves it alone, restore as well when it is not ours
cp -R "$ROOT/sd_package/." "$T/plain"; use "$T/plain"
check "plain install rc" "$(run install)" 0
check "plain restore rc" "$(run restore)" 0
check "not ours: left alone" "$(same "$B" "$T/black")" yes
# no animation on the unit
rm -f "$B"; use "$T/one"
check "none: install rc" "$(run install)" 0
check "none: installed" "$(same "$B" "$P1")" yes
check "none: restore rc" "$(run restore)" 0
check "none: gone again" "$(ls "$T/persist" | wc -l | tr -d ' ')" 0
# damaged on the card; folder not writable; no folder: the car is installed all the same
cp "$T/black" "$B"; printf x >> "$T/card/mod/a4carmenu/boot.canim"
check "damaged rc" "$(run install)" 0
check "damaged: says so" "$(said 'boot animation: not changed (boot.canim')" yes
check "damaged: unchanged" "$(same "$B" "$T/black")" yes
check "damaged: car installed" "$(said 'DONE: modified A4 Avant')" yes
use "$T/one"; chmod a-w "$T/persist"
check "read-only rc" "$(run install)" 0
check "read-only: says so" "$(said 'boot animation: not changed')" yes
check "read-only: unchanged" "$(same "$B" "$T/black")" yes
chmod u+w "$T/persist"
# swapped in but not verifying: the one before comes back
cat > "$T/liar" <<L
#!/bin/sh
# the 2nd hash of the played file (after the swap) is reported wrong
if [ "\$2" = "$B" ]; then n=\$(cat "$T/n" 2>/dev/null || echo 0); n=\$((n+1)); echo \$n > "$T/n"; [ \$n = 2 ] && { echo 0; exit 0; }; fi
exec $(command -v python3) "\$@"
L
chmod +x "$T/liar"; A4_MP=$T/liar
check "bad swap rc" "$(run install)" 0
check "bad swap: the one before is back" "$(same "$B" "$T/black")" yes
A4_MP=$(command -v python3); rm -rf "$T/persist"
check "no folder rc" "$(run install)" 0
check "no folder: says so" "$(said 'boot animation: not changed')" yes
echo "$SH: boot animation $pass passed, $failn failed"
[ $failn = 0 ]
