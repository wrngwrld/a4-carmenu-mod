#!/bin/sh
# Host test of a customizer package (built in Node) with the real installer: install it, switch to the
# repo's package and back. Needs node and files/*.kzb.  usage: tests/test_web_package.sh [/bin/ksh]
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SH=${1:-/bin/sh}
NAMES="MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492 CARMENU_AU492 MAINWIZARD_AU492"
T=$(mktemp -d); trap 'chmod -R u+w "$T"; rm -rf "$T"' EXIT
mkdir -p "$T/card" "$T/unit" "$T/web"
node "$ROOT/tests/make_web_package.mjs" "$T/web" '{"paint":"#7d0c12","rims":"black","lowerCm":6}' > "$T/web.sums" || exit 1
export A4_TDIR=$T/unit A4_MP=$(command -v python3)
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
echo "$SH: web package $pass passed, $failn failed"
[ $failn = 0 ]
