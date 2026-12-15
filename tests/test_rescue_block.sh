#!/bin/ksh
# Host test of the rescue block in rescue_card/Launcher/stuff.sh: /net/mmx is a temp dir,
# `on` and `mount` are stubs, ${2} is the card.
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
OSHA=9f218ed70c5608857b677989610db9e411e436a54948cbcba6bf65e8e34be91f
K=$T/mmx/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh/CARMENU_AU492.kzb
mkdir -p "${K%/*}" "$T/card"; cp -R "$ROOT/rescue_card/a4carmenu" "$T/card/"
blk=$(sed -n '/^# A4 Avant car menu rescue/,/^ls -l \/net\/mmx/p' "$ROOT/rescue_card/Launcher/stuff.sh" | sed "s#/net/mmx#$T/mmx#g")
pass=0; failn=0
check() { if [ "$2" = "$3" ]; then pass=$((pass+1)); else failn=$((failn+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
run() {
    cat > "$T/run.sh" <<SH
mount() { :; }
on() { :; }
TEE=tee LOG=$T/log
set -- launcher "$T/card"
$blk
echo "after: \${2}"
SH
    ksh "$T/run.sh"
}
printf 'broken modified file' > "$K"
out=$(run)
check "restored" "$(shasum -a 256 "$K" | cut -d' ' -f1)" "$OSHA"
check "\${2} kept" "$(echo "$out" | grep '^after:')" "after: $T/card"
check "no temp left" "$(ls "${K%/*}" | wc -l | tr -d ' ')" 1
printf 'x' >> "$T/card/a4carmenu/CARMENU_AU492.orig.kzb"
printf 'broken' > "$K"
run >/dev/null
check "wrong-size source skipped" "$(cat "$K")" "broken"
echo "rescue block: $pass passed, $failn failed"
[ $failn = 0 ]
