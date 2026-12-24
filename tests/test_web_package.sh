#!/bin/sh
# Host test of a customizer package (built in Node) with the real installer: install it, switch to the
# repo's package and back. Needs node and files/*.kzb.  usage: tests/test_web_package.sh [/bin/ksh]
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SH=${1:-/bin/sh}
NAMES="MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492 CARMENU_AU492 MAINWIZARD_AU492"
T=$(mktemp -d); trap 'chmod -R u+w "$T"; rm -rf "$T"' EXIT
mkdir -p "$T/card" "$T/unit" "$T/web"
node "$ROOT/tests/make_web_package.mjs" "$T/web" '{"paint":"#7d0c12","lowerCm":6}' > "$T/web.sums" || exit 1
export A4_TDIR=$T/unit A4_WAIT=0 A4_MP=$(command -v python3)
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
use() { rm -rf "$T/card/mod"; cp -R "$1" "$T/card/mod"; echo install > "$T/card/mod/a4carmenu/MODE"; }
run() { "$SH" "$T/card/mod/command.sh" > "$T/out" 2>&1; echo $?; }
# all DIR: every unit file equals DIR/a4carmenu/NAME.mod.kzb
all() { for n in $NAMES; do cmp -s "$T/unit/$n.kzb" "$1/a4carmenu/$n.mod.kzb" || { echo "no: $n"; return; }; done; echo yes; }
for n in $NAMES; do cp "$ROOT/files/$n.orig.kzb" "$T/unit/$n.kzb"; chmod 444 "$T/unit/$n.kzb"; done

check "package checksums" "$(cd "$T/web/mod/a4carmenu" && shasum -a 256 *.mod.kzb | sort | diff - "$(sort "$T/web.sums" > "$T/s"; echo "$T/s")" >/dev/null && echo ok)" ok
check "made-with line" "$(grep -c '^# Made with the a4carmenu customizer' "$T/web/mod/custom.sh")" 1
use "$T/web/mod"
check "web install rc" "$(run)" 0
check "web installed" "$(all "$T/web/mod")" yes
use "$ROOT/sd_package/mod"
check "repo over web rc" "$(run)" 0
check "repo installed" "$(all "$ROOT/sd_package/mod")" yes
use "$T/web/mod"
check "web over repo rc" "$(run)" 0
check "web installed again" "$(all "$T/web/mod")" yes
# a fresh card (no record) still takes the web package over the repo version: repo MSHA is in OLD
rm -rf "$T/card/a4carmenu_backup"; use "$ROOT/sd_package/mod"; run >/dev/null; rm -f "$T/card/a4carmenu_backup/installed_sha256.txt"
use "$T/web/mod"
check "web over repo, fresh card rc" "$(run)" 0
echo restore > "$T/card/mod/a4carmenu/MODE"
check "restore rc" "$(run)" 0
check "restored" "$(for n in $NAMES; do cmp -s "$T/unit/$n.kzb" "$ROOT/files/$n.orig.kzb" || echo no; done)" ""
# the sedan: only its files change, and the Avant's package does not touch them
if [ -f "$ROOT/files/CARMENU_AU491.orig.kzb" ]; then
    SEDAN="MEKKA_COMPASS_AU491 OPS_AU491 ARA_AU491 CARMENU_AU491 MAINWIZARD_AU491"
    node "$ROOT/tests/make_web_package.mjs" "$T/sedan" '{"paint":"#1f4f9a"}' AU491 > /dev/null || exit 1
    rm -rf "$T/card/a4carmenu_backup"
    for n in $NAMES $SEDAN; do rm -f "$T/unit/$n.kzb"; cp "$ROOT/files/$n.orig.kzb" "$T/unit/$n.kzb"; done
    orig() { for n in $1; do cmp -s "$T/unit/$n.kzb" "$ROOT/files/$n.orig.kzb" || { echo "no: $n"; return; }; done; echo yes; }
    use "$ROOT/sd_package/mod"; rm -f "$T/card/mod/a4carmenu"/*.kzb; echo backup > "$T/card/mod/a4carmenu/MODE"
    check "backup of both cars rc" "$(run)" 0
    check "backup has both" "$(for n in $NAMES $SEDAN; do cmp -s "$T/card/a4carmenu_backup/$n.kzb" "$ROOT/files/$n.orig.kzb" || echo no; done)" ""
    check "backup names both" "$(grep -c 'A4 Avant, A4 sedan' "$T/out")" 1
    use "$T/sedan/mod"
    check "sedan install rc" "$(run)" 0
    check "sedan installed" "$(NAMES=$SEDAN; all "$T/sedan/mod")" yes
    check "Avant's files untouched" "$(orig "$NAMES")" yes
    check "sedan install again rc" "$(run)" 0
    use "$T/web/mod"
    check "Avant package rc" "$(run)" 0
    check "sedan still installed" "$(NAMES=$SEDAN; all "$T/sedan/mod")" yes
    use "$T/sedan/mod"; echo restore > "$T/card/mod/a4carmenu/MODE"
    check "sedan restore rc" "$(run)" 0
    check "sedan restored" "$(orig "$SEDAN")" yes
    check "Avant still installed" "$(all "$T/web/mod")" yes
    # one car's file is unknown: the other car is still saved
    rm -rf "$T/card/a4carmenu_backup"; echo other > "$T/unit/OPS_AU491.kzb"
    for n in $NAMES; do cp "$ROOT/files/$n.orig.kzb" "$T/unit/$n.kzb"; done
    echo backup > "$T/card/mod/a4carmenu/MODE"
    check "backup, sedan unknown rc" "$(run)" 1
    check "Avant saved anyway" "$(for n in $NAMES; do cmp -s "$T/card/a4carmenu_backup/$n.kzb" "$ROOT/files/$n.orig.kzb" || echo no; done)" ""
    check "says which car" "$(grep -c 'FAILED for the A4 sedan' "$T/out")" 1
    # the repo's own package has no ready-made sedan
    for n in $SEDAN; do cp "$ROOT/files/$n.orig.kzb" "$T/unit/$n.kzb"; done
    use "$ROOT/sd_package/mod"; sed 's/^CAR=AU492$/CAR=AU491/' "$ROOT/sd_package/mod/custom.sh" > "$T/card/mod/custom.sh"
    check "no sedan look rc" "$(run)" 1
    check "no sedan look: untouched" "$(orig "$SEDAN")" yes
fi
# the cars that came later: the Q5 with its own five files, and the allroad, which shares one with the Avant
for car in AU426 AU496; do
    [ -f "$ROOT/files/CARMENU_$car.orig.kzb" ] || continue
    MINE="MEKKA_COMPASS_$car OPS_$car ARA_$car CARMENU_$car MAINWIZARD_$car"; [ $car = AU496 ] && MINE="MEKKA_COMPASS_$car OPS_AU492 ARA_$car CARMENU_$car MAINWIZARD_$car"
    node "$ROOT/tests/make_web_package.mjs" "$T/$car" '{"paint":"#1f4f9a","boot":"quattro"}' $car > /dev/null || exit 1
    rm -rf "$T/card/a4carmenu_backup" "$T/unit"; mkdir -p "$T/unit" "$T/persist"; printf before > "$T/persist/splash.canim"; export A4_BOOTPLAY=$T/persist/splash.canim
    for n in $NAMES $MINE; do cp "$ROOT/files/$n.orig.kzb" "$T/unit/$n.kzb"; done
    use "$T/$car/mod"
    check "$car install rc" "$(run)" 0
    check "$car installed" "$(NAMES=$MINE; all "$T/$car/mod")" yes
    check "$car: the Avant's other files stay" "$(for n in MEKKA_COMPASS ARA CARMENU MAINWIZARD; do cmp -s "$T/unit/${n}_AU492.kzb" "$ROOT/files/${n}_AU492.orig.kzb" || echo no; done)" ""
    check "$car boot animation" "$(cmp -s "$T/persist/splash.canim" "$T/$car/mod/a4carmenu/boot.canim" && echo yes)" yes
    echo restore > "$T/card/mod/a4carmenu/MODE"
    check "$car restore rc" "$(run)" 0
    check "$car restored" "$(for n in $MINE; do cmp -s "$T/unit/$n.kzb" "$ROOT/files/$n.orig.kzb" || echo no; done; cat "$T/persist/splash.canim")" before
done
echo "$SH: web package $pass passed, $failn failed"
[ $failn = 0 ]
