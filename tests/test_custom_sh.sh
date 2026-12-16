#!/bin/sh
# Host test of sd_package/mod/custom.sh: fake card + fake unit file, CPython as micropython.
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SHELL_UNDER_TEST=${1:-/bin/sh}
ORIG=$ROOT/files/CARMENU_AU492.orig.kzb
MODF=$ROOT/files/CARMENU_AU492.mod.kzb
OSHA=9f218ed70c5608857b677989610db9e411e436a54948cbcba6bf65e8e34be91f
MSHA=b554858111d6d059d00ff4e26013ee1e1c741a635f0b89532e07d5b7b376414f
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cp -R "$ROOT/sd_package" "$T/card"
mkdir -p "$T/unit"; UNIT=$T/unit/CARMENU_AU492.kzb
cp "$ORIG" "$UNIT"; chmod 444 "$UNIT"
export A4_TARGET=$UNIT A4_MP=$(command -v python3)
sh256() { shasum -a 256 "$1" 2>/dev/null | cut -d' ' -f1; }
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
run() { echo "$1" > "$T/card/mod/a4carmenu/MODE"; "$SHELL_UNDER_TEST" "$T/card/mod/command.sh" >/dev/null 2>&1; echo $?; }

check "install rc" "$(run install)" 0
check "installed" "$(sh256 "$UNIT")" "$MSHA"
check "backup made" "$(sh256 "$T/card/a4carmenu_backup/CARMENU_AU492.kzb")" "$OSHA"
check "mode kept" "$(ls -l "$UNIT" | cut -c1-10)" "-r--r--r--"
check "no temp left" "$(ls "$T/unit" | wc -l | tr -d ' ')" 1
check "install again rc" "$(run install)" 0
check "still modified" "$(sh256 "$UNIT")" "$MSHA"
check "restore rc" "$(run restore)" 0
check "restored" "$(sh256 "$UNIT")" "$OSHA"
check "restore on original (test run) rc" "$(run restore)" 0
check "still original" "$(sh256 "$UNIT")" "$OSHA"

# restore uses the card backup when the shipped original is damaged
run install >/dev/null
printf 'x' >> "$T/card/mod/a4carmenu/CARMENU_AU492.orig.kzb"
check "restore from backup rc" "$(run restore)" 0
check "restored from backup" "$(sh256 "$UNIT")" "$OSHA"
cp "$ORIG" "$T/card/mod/a4carmenu/CARMENU_AU492.orig.kzb"

# damaged modified file on the card: refuse, unit untouched
printf 'x' >> "$T/card/mod/a4carmenu/CARMENU_AU492.mod.kzb"
check "damaged package rc" "$(run install)" 1
check "unit untouched (damaged)" "$(sh256 "$UNIT")" "$OSHA"
cp "$MODF" "$T/card/mod/a4carmenu/CARMENU_AU492.mod.kzb"

# unknown file on the unit: refuse, untouched
chmod u+w "$UNIT"; printf 'other firmware' > "$UNIT"; U=$(sh256 "$UNIT")
check "unknown unit file rc" "$(run install)" 1
check "unit untouched (unknown)" "$(sh256 "$UNIT")" "$U"
chmod u+w "$UNIT"; cp "$ORIG" "$UNIT"

# no MODE: refuse
check "bad MODE rc" "$(run nonsense)" 1
check "unit untouched (MODE)" "$(sh256 "$UNIT")" "$OSHA"
# no sync on the unit (command not found): install still works
check "install without sync rc" "$(echo install > "$T/card/mod/a4carmenu/MODE"; A4_SYNC="$T/no-such-sync" "$SHELL_UNDER_TEST" "$T/card/mod/command.sh" >/dev/null 2>&1; echo $?)" 0
check "installed without sync" "$(sh256 "$UNIT")" "$MSHA"
run restore >/dev/null

# the swap happens but the target does not verify afterwards: the original must be put back automatically
cat > "$T/liar" <<LIAR
#!/bin/sh
# python3 stand-in: the 2nd hash of the unit file is reported wrong
if [ "\$2" = "$UNIT" ]; then
    n=\$(cat "$T/liar.n" 2>/dev/null || echo 0); n=\$((n+1)); echo \$n > "$T/liar.n"
    [ \$n = 2 ] && { echo 0000; exit 0; }
fi
exec $(command -v python3) "\$@"
LIAR
chmod +x "$T/liar"; rm -f "$T/liar.n"
check "bad swap rc" "$(echo install > "$T/card/mod/a4carmenu/MODE"; A4_MP="$T/liar" "$SHELL_UNDER_TEST" "$T/card/mod/command.sh" >/dev/null 2>&1; echo $?)" 1
check "bad swap rolled back" "$(sh256 "$UNIT")" "$OSHA"
check "bad swap: no temp left" "$(ls "$T/unit" | wc -l | tr -d ' ')" 1
grep -q "the original is back in place" "$T/card/a4carmenu_log.txt" && pass=$((pass+1)) || { failn=$((failn+1)); echo "FAIL: rollback log"; }

grep -q "DONE: modified car menu model installed." "$T/card/a4carmenu_log.txt" && pass=$((pass+1)) || { failn=$((failn+1)); echo "FAIL: log"; }

echo "$SHELL_UNDER_TEST: $pass passed, $failn failed"
[ $failn = 0 ]
