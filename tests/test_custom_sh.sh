#!/bin/sh
# Host test of sd_package/mod/custom.sh: fake card + fake unit files, CPython as micropython.
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SHELL_UNDER_TEST=${1:-/bin/sh}
NAMES="MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492 CARMENU_AU492 MAINWIZARD_AU492"
F=$ROOT/files
T=$(mktemp -d); trap 'chmod -R u+w "$T"; rm -rf "$T"' EXIT
cp -R "$ROOT/sd_package" "$T/card"
PKG=$T/card/mod/a4carmenu; BK=$T/card/a4carmenu_backup; LOG=$T/card/a4carmenu_log.txt
U=$T/unit; mkdir "$U"
export A4_TDIR=$U A4_MP=$(command -v python3) A4_WAIT=0
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
run() { echo "$1" > "$PKG/MODE"; "$SHELL_UNDER_TEST" "$T/card/mod/command.sh" >"$T/out" 2>&1; echo $?; }
stock() { for n in $NAMES; do rm -f "$U/$n.kzb"; cp "$F/$n.orig.kzb" "$U/$n.kzb"; chmod 444 "$U/$n.kzb"; done
    if [ -f "$F/CARMENU_AU493.orig.kzb" ] && [ ! -f "$U/CARMENU_AU493.kzb" ]; then cp "$F/CARMENU_AU493.orig.kzb" "$U/CARMENU_AU493.kzb"; chmod 444 "$U/CARMENU_AU493.kzb"; fi; }
ours() { ls "$U" | grep -v '^CARMENU_AU493.kzb$' | wc -l | tr -d ' '; }    # files in the unit folder besides the A5 one
# all KIND: yes if every unit file is files/NAME.KIND.kzb and nothing else is in the folder
all() { for n in $NAMES; do cmp -s "$U/$n.kzb" "$F/$n.$1.kzb" || { echo "no: $n"; return; }; done; [ "$(ours)" = 5 ] && echo yes || echo leftovers; }
logged() { grep -q "$1" "$LOG" && echo yes || echo no; }

stock
check "test run rc" "$(run restore)" 0
check "test run: originals" "$(all orig)" yes
for n in $NAMES; do cmp -s "$BK/$n.kzb" "$F/$n.orig.kzb"; check "backup $n" $? 0; done
check "install rc" "$(run install)" 0
check "installed" "$(all mod)" yes
check "mode kept" "$(ls -l "$U/OPS_AU492.kzb" | cut -c1-10)" "-r--r--r--"
check "install again rc" "$(run install)" 0
check "install again skips" "$(grep -c 'already up to date' "$T/out")" 5
check "restore rc" "$(run restore)" 0
check "restored" "$(all orig)" yes
check "log install" "$(logged 'DONE: modified A4 Avant installed on all screens.')" yes
check "log restore" "$(logged 'DONE: original A4 Avant in place on all screens.')" yes

# the car as it is now: only CARMENU modified (1st version, if a copy is in files/), the rest original
V1=$F/CARMENU_AU492.mod.v1.kzb; [ -f "$V1" ] || V1=$F/CARMENU_AU492.mod.kzb
rm -f "$U/CARMENU_AU492.kzb"; cp "$V1" "$U/CARMENU_AU492.kzb"
check "upgrade rc" "$(run install)" 0
check "upgraded" "$(all mod)" yes
# an earlier build on the unit (if copies are in files/)
if [ -f "$F/CARMENU_AU492.mod.v2.kzb" ]; then
    for n in CARMENU OPS ARA MEKKA_COMPASS; do rm -f "$U/${n}_AU492.kzb"; cp "$F/${n}_AU492.mod.v2.kzb" "$U/${n}_AU492.kzb"; done
    check "upgrade from 2 rc" "$(run install)" 0
    check "upgraded from 2" "$(all mod)" yes
fi
# another earlier build on the unit (if copies are in files/)
if [ -f "$F/CARMENU_AU492.mod.v3.kzb" ]; then
    for n in CARMENU OPS ARA MEKKA_COMPASS MAINWIZARD; do rm -f "$U/${n}_AU492.kzb"; cp "$F/${n}_AU492.mod.v3.kzb" "$U/${n}_AU492.kzb"; done
    check "upgrade from 3 rc" "$(run install)" 0
    check "upgraded from 3" "$(all mod)" yes
fi
# a package with other hashes (as the customizer makes them), then this one again: the card remembers
stock
cp "$T/card/mod/custom.sh" "$T/custom.keep"; cp "$PKG/CARMENU_AU492.mod.kzb" "$T/car.keep"
printf 'other colour' >> "$PKG/CARMENU_AU492.mod.kzb"
X=$(python3 "$PKG/sha256.py" "$PKG/CARMENU_AU492.mod.kzb"); M=$(python3 "$PKG/sha256.py" "$T/car.keep")
sed "s/MSHA=$M/MSHA=$X/" "$T/custom.keep" > "$T/card/mod/custom.sh"
check "other package rc" "$(run install)" 0
check "other package installed" "$(python3 "$PKG/sha256.py" "$U/CARMENU_AU492.kzb")" "$X"
check "recorded" "$(grep -c "^CARMENU_AU492 $X\$" "$BK/installed_sha256.txt")" 1
cp "$T/custom.keep" "$T/card/mod/custom.sh"; cp "$T/car.keep" "$PKG/CARMENU_AU492.mod.kzb"
check "back from other package rc" "$(run install)" 0
check "back from other package" "$(all mod)" yes
rm -f "$BK/installed_sha256.txt"
stock

# restore uses the card backup when a shipped original is damaged
run install >/dev/null
printf x >> "$PKG/MAINWIZARD_AU492.orig.kzb"
check "restore from backup rc" "$(run restore)" 0
check "restored from backup" "$(all orig)" yes
cp "$F/MAINWIZARD_AU492.orig.kzb" "$PKG/"

# one damaged file on the card: refuse, no file touched
printf x >> "$PKG/MAINWIZARD_AU492.mod.kzb"
check "damaged package rc" "$(run install)" 1
check "untouched (damaged)" "$(all orig)" yes
cp "$F/MAINWIZARD_AU492.mod.kzb" "$PKG/"

# one unknown file on the unit: refuse, no file touched
rm -f "$U/MAINWIZARD_AU492.kzb"; printf other > "$U/MAINWIZARD_AU492.kzb"
check "unknown unit file rc" "$(run install)" 1
check "untouched (unknown)" "$(cat "$U/MAINWIZARD_AU492.kzb")" other
cmp -s "$U/OPS_AU492.kzb" "$F/OPS_AU492.orig.kzb"; check "others untouched (unknown)" $? 0
rm -f "$U/MAINWIZARD_AU492.kzb"
check "missing unit file rc" "$(run install)" 1
stock
# backup: works with no .kzb in the package, copies the originals, changes nothing on the unit
stock; rm -rf "$BK"; mkdir "$T/away"; mv "$PKG"/*.kzb "$T/away/"
check "backup rc" "$(run backup)" 0
for n in $NAMES; do cmp -s "$BK/$n.kzb" "$F/$n.orig.kzb"; check "backup copy $n" $? 0; done
check "backup: unit untouched" "$(all orig)" yes
check "log backup" "$(logged 'DONE: the original files of the A4 Avant are in')" yes
if [ -f "$F/CARMENU_AU493.orig.kzb" ]; then
    cmp -s "$BK/CARMENU_AU493.kzb" "$F/CARMENU_AU493.orig.kzb"; check "backup copies the A5 file" $? 0
    check "A5 file stays on the unit" "$(cmp -s "$U/CARMENU_AU493.kzb" "$F/CARMENU_AU493.orig.kzb" && echo yes)" yes
fi
rm -rf "$BK"; rm -f "$U/CARMENU_AU492.kzb"; cp "$F/CARMENU_AU492.mod.kzb" "$U/CARMENU_AU492.kzb"
check "backup of a modified unit rc" "$(run backup)" 1
check "backup of a modified unit: untouched" "$(cmp -s "$U/CARMENU_AU492.kzb" "$F/CARMENU_AU492.mod.kzb" && echo yes)" yes
# backup on another firmware: all five checksums are listed before it stops
stock; rm -rf "$BK"; rm -f "$U/OPS_AU492.kzb" "$U/ARA_AU492.kzb"; echo other > "$U/OPS_AU492.kzb"
: > "$LOG"
check "backup other firmware rc" "$(run backup)" 1
check "lists unknown file" "$(logged "OPS_AU492 sha256 $(python3 -c 'import hashlib;print(hashlib.sha256(b"other\n").hexdigest())')")" yes
check "lists missing file" "$(logged 'ARA_AU492 not found')" yes
check "lists the rest" "$(logged "MAINWIZARD_AU492 sha256 $(python3 -c 'import hashlib,sys;print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$F/MAINWIZARD_AU492.orig.kzb")")" yes
mv "$T/away"/*.kzb "$PKG/"; rm -rf "$BK"
stock
check "bad MODE rc" "$(run nonsense)" 1
check "untouched (MODE)" "$(all orig)" yes

# the restart: after install and restore, never after backup or a failure
printf '#!/bin/sh\necho x >> "%s"\n' "$T/restarts" > "$T/restart"; chmod +x "$T/restart"; export A4_RESTART=$T/restart
restarts() { [ -f "$T/restarts" ] && wc -l < "$T/restarts" | tr -d ' ' || echo 0; }
stock; check "restart: install rc" "$(run install)" 0; check "restart after install" "$(restarts)" 1
check "restart: restore rc" "$(run restore)" 0; check "restart after restore" "$(restarts)" 2
check "restart: backup rc" "$(run backup)" 0; check "no restart after backup" "$(restarts)" 2
rm -f "$U/OPS_AU492.kzb"; echo other > "$U/OPS_AU492.kzb"
check "restart: failure rc" "$(run install)" 1; check "no restart after a failure" "$(restarts)" 2
rm -f "$U/OPS_AU492.kzb"; stock; export A4_RESTART=false
check "restart fails: rc" "$(run install)" 0; check "restart fails: said" "$(logged 'It could not be restarted from here')" yes
unset A4_RESTART; stock
check "saving is announced" "$(logged 'Saving: please wait')" yes

# no sync on the unit
export A4_SYNC=$T/no-such-sync
check "install without sync rc" "$(run install)" 0
check "installed without sync" "$(all mod)" yes
unset A4_SYNC

# read-only card that cannot be remounted: no shell error messages, still works (backup already there)
chmod a-w "$T/card" "$LOG"; echo restore > "$PKG/MODE"
"$SHELL_UNDER_TEST" "$T/card/mod/command.sh" >"$T/out" 2>&1; check "read-only card rc" $? 0
check "read-only card: no noise" "$(grep -c -i 'create\|denied' "$T/out")" 0
check "read-only card: restored" "$(all orig)" yes
chmod u+w "$T/card" "$LOG"

# main menu file swapped in but not verifying afterwards: its original must be put back
cat > "$T/liar" <<LIAR
#!/bin/sh
# python3 stand-in: the 4th hash of the main menu file (right after the swap) is reported wrong
if [ "\$2" = "$U/MAINWIZARD_AU492.kzb" ]; then
    n=\$(cat "$T/liar.n" 2>/dev/null || echo 0); n=\$((n+1)); echo \$n > "$T/liar.n"
    [ \$n = 4 ] && { echo 0000; exit 0; }
fi
exec $(command -v python3) "\$@"
LIAR
chmod +x "$T/liar"; A4_MP=$T/liar
check "bad swap rc" "$(run install)" 1
cmp -s "$U/MAINWIZARD_AU492.kzb" "$F/MAINWIZARD_AU492.orig.kzb"; check "bad swap rolled back" $? 0
check "bad swap: no temp left" "$(ours)" 5
check "bad swap logged" "$(logged 'its original is back in place')" yes

echo "$SHELL_UNDER_TEST: $pass passed, $failn failed"
[ $failn = 0 ]
