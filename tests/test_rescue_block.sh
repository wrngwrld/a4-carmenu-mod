#!/bin/ksh
# Host test of the rescue block in rescue_card/Launcher/stuff.sh: /net/mmx is a temp dir, `mount` is a stub,
# ${2} is the card. Both ways are tested: directly over /net/mmx, and on the MMX itself (`on -f mmx`).
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
NAMES="MAINWIZARD_AU492 CARMENU_AU492 MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492"
K=$T/mmx/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh
mkdir -p "$K" "$T/card" "$T/mmx/fs"; mkdir "$T/card/a4carmenu"; for n in $NAMES; do cp "$ROOT/files/$n.orig.kzb" "$T/card/a4carmenu/"; done
blk=$(sed -n '/^# A4 Avant car menu rescue/,/^ls -l \/net\/mmx\$A4D/p' "$ROOT/rescue_card/Launcher/stuff.sh" | sed "s#/net/mmx#$T/mmx#g")
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
# run CARD: the launcher passes CARD as ${2}; `on -f mmx /bin/sh -c CMD` runs CMD inside the fake MMX
run() {
    cat > "$T/run.sh" <<SH
mount() { return 1; }          # remounting may fail, the copy is tried all the same
on() { c=\$(echo "\$5" | sed "s#mount -uw /mnt/app;##; s#/mnt/app/eso#$T/mmx/mnt/app/eso#g; s#/mnt/persist#$T/mmx/mnt/persist#g; s#/fs/sd#$T/mmx/fs/sd#g"); /bin/sh -c "\$c"; }
TEE=tee LOG=$T/log
set -- launcher "$1"
$blk
echo "after: \${2}"
SH
    ksh "$T/run.sh" 2>&1
}
break_all() { for n in $NAMES; do printf broken > "$K/$n.kzb"; done; }
good() { for n in $NAMES; do cmp -s "$K/$n.kzb" "$ROOT/files/$n.orig.kzb" || { echo "no: $n"; return; }; done; echo yes; }

break_all; out=$(run "$T/card")
check "restored directly" "$(good)" yes
check "\${2} kept" "$(echo "$out" | grep '^after:')" "after: $T/card"
check "no temp left" "$(ls "$K" | wc -l | tr -d ' ')" 5
# the sedan's files on the card are put back too, others stay
for n in MAINWIZARD CARMENU MEKKA_COMPASS OPS ARA; do cp "$ROOT/files/${n}_AU491.orig.kzb" "$T/card/a4carmenu/"; printf broken > "$K/${n}_AU491.kzb"; done
rm "$T/card/a4carmenu/OPS_AU491.orig.kzb"; run "$T/card" >/dev/null
check "sedan restored" "$(for n in MAINWIZARD CARMENU MEKKA_COMPASS ARA; do cmp -s "$K/${n}_AU491.kzb" "$ROOT/files/${n}_AU491.orig.kzb" || echo no; done)" ""
check "sedan: not on the card, left alone" "$(cat "$K/OPS_AU491.kzb")" broken
rm -f "$K"/*_AU491.kzb "$T/card/a4carmenu"/*_AU491.orig.kzb
# only the MMX-side copy can find the card
blk0=$blk; blk=$(echo "$blk" | sed "s#for c in \${2} .*; do\$#for c in /nowhere; do#")
mv "$T/card" "$T/mmx/fs/sda0"; break_all; run /nowhere >/dev/null
check "restored on the MMX" "$(good)" yes
blk=$blk0; mv "$T/mmx/fs/sda0" "$T/card"
printf x >> "$T/card/a4carmenu/CARMENU_AU492.orig.kzb"; break_all; run "$T/card" >/dev/null
check "wrong-size source skipped" "$(cat "$K/CARMENU_AU492.kzb")" broken
cmp -s "$K/MAINWIZARD_AU492.kzb" "$ROOT/files/MAINWIZARD_AU492.orig.kzb"; check "others still restored" $? 0
mv "$T/card" "$T/mmx/fs/sda0"
# the boot animation: another one becomes Audi's black one, Audi's own stay; directly and on the MMX itself
A=$T/mmx/mnt/app/eso/hmi/splashscreen; V=$T/mmx/mnt/persist/var; B=$V/splash.canim; mkdir -p "$A" "$V"
dd if=/dev/zero of="$A/animated_black_800_480.canim" bs=40 count=1 2>/dev/null
printf 'an animation of Audi' > "$A/A4_avant_NavigationPlus.canim"
for way in directly 'on the MMX'; do
    [ "$way" = directly ] || blk=$(echo "$blk" | sed 's/^( P=.*$/:/')
    printf 'one from the customizer' > "$B"; run /nowhere >/dev/null
    cmp -s "$B" "$A/animated_black_800_480.canim"; check "own boot animation, $way" $? 0
    : > "$B"; run /nowhere >/dev/null
    cmp -s "$B" "$A/animated_black_800_480.canim"; check "empty boot animation, $way" $? 0
    cp "$A/A4_avant_NavigationPlus.canim" "$B"; run /nowhere >/dev/null
    cmp -s "$B" "$A/A4_avant_NavigationPlus.canim"; check "Audi's stays, $way" $? 0
    rm -f "$B"; run /nowhere >/dev/null
    check "none stays none, $way" "$(ls "$V" | wc -l | tr -d ' ')" 0
done
# the menus' background: Audi's from the card, both ways; a file of another size is not used, none on the card: left alone
M=$T/mmx/mnt/app/eso/hmi/lsd/images/HMISystemEvoHigh; mkdir -p "$M"; PIC=$ROOT/files/menu_background.png
blk=$blk0; printf ours > "$M/27.png"; run /nowhere >/dev/null
check "background: not on the card" "$(cat "$M/27.png")" ours
cp "$PIC" "$T/mmx/fs/sda0/a4carmenu/"; run /nowhere >/dev/null
cmp -s "$M/27.png" "$PIC"; check "background restored" $? 0
printf ours > "$M/27.png"; blk=$(echo "$blk0" | sed 's/^( P=.*$/:/'); run /nowhere >/dev/null
cmp -s "$M/27.png" "$PIC"; check "background restored on the MMX" $? 0
printf x >> "$T/mmx/fs/sda0/a4carmenu/menu_background.png"; printf ours > "$M/27.png"; run /nowhere >/dev/null
check "background: wrong size not used" "$(cat "$M/27.png"; ls "$M" | wc -l | tr -d ' ')" ours1
printf 'one from the customizer' > "$B"; rm -f "$A/animated_black_800_480.canim"; run /nowhere >/dev/null
check "no black one: left alone" "$(cat "$B")" 'one from the customizer'
echo "rescue block: $pass passed, $failn failed"
[ $failn = 0 ]
