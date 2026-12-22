#!/bin/sh
# The screenshot script with a stand-in for dmdt.   tests/test_screens.sh /bin/ksh
SH=${1:-/bin/sh}; R=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
p=0; f=0; check() { if [ "$2" = "$3" ]; then p=$((p+1)); else f=$((f+1)); echo "FAIL: $1 (got $2, want $3)"; fi; }
card() { rm -rf "$T/card" "$T/tmp"; mkdir -p "$T/card" "$T/tmp"; cp -R "$R/screenshot_card/mod" "$T/card/"; }
run() { A4_DMDT=$T/dmdt A4_TMP=$T/tmp A4_SHOTS=$1 A4_PAUSE=0 "$SH" "$T/card/mod/command.sh"; }
printf '#!/bin/sh\n[ "$1" = ts ] && [ "$2" = 0 ] && echo picture > "$3"\nexit 0\n' > "$T/dmdt"; chmod +x "$T/dmdt"
card; out=$(run 3); check "first picture reported" "$(echo "$out" | grep -c 'first picture')" 1
sleep 9; check "three pictures" "$(ls "$T/card/a4screens" | grep -c png)" 3
check "finished" "$(grep -c 'finished after 3' "$T/card/a4screens/log.txt")" 1
check "nothing left in tmp" "$(ls "$T/tmp" | wc -l | tr -d ' ')" 0
run 1 > /dev/null; sleep 1; check "numbers go on" "$(ls "$T/card/a4screens" | grep png | tail -1)" 0004.png
card; run 50 > /dev/null; out=$(run 50); check "second start stops" "$(echo "$out" | grep -c Stopped)" 1
sleep 5; n=$(ls "$T/card/a4screens" | grep -c png); sleep 4; check "stays stopped" "$(ls "$T/card/a4screens" | grep -c png)" "$n"
printf '#!/bin/sh\necho no\nexit 1\n' > "$T/dmdt"; card; out=$(run 3); check "no picture: says so" "$(echo "$out" | grep -c 'FAILED: no picture')" 1
check "no picture: nothing runs" "$(ls "$T/tmp" | wc -l | tr -d ' ')" 0
echo "$SH: screens $p passed, $f failed"; [ $f = 0 ]
