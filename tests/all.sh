#!/bin/sh
# All tests at the same time (each has its own temporary folder), then one line per test. Needs what the single ones
# need: node, python3, ksh, dash and Audi's files in files/. Ends with 1 if one of them failed.   usage: tests/all.sh
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
n=0; start=$(date +%s)
go() { n=$((n+1)); echo "$*" > "$T/$n.name"; ( "$@" > "$T/$n.log" 2>&1; echo $? > "$T/$n.exit" ) & }
parts=$(node tests/test_web_build.mjs parts) || { echo "$parts"; exit 1; }
for p in $parts; do go node tests/test_web_build.mjs "$p"; done
go sh tests/test_custom_sh.sh ksh; go sh tests/test_custom_sh.sh dash
for t in web_package release rescue_block boot menu screens; do go sh "tests/test_$t.sh"; done
go python3 tests/test_wifi.py
wait
i=0; bad=0
while [ $i -lt $n ]; do
    i=$((i+1)); e=$(cat "$T/$i.exit" 2>/dev/null || echo none)
    if [ "$e" = 0 ]; then echo "ok    $(tail -n 1 "$T/$i.log")"
    else bad=$((bad+1)); echo "FAIL  $(cat "$T/$i.name") (exit $e)"; tail -n 15 "$T/$i.log" | sed 's/^/        /'; fi
done
echo "$((n-bad)) of $n tests passed, $(( $(date +%s) - start )) s"
[ $bad = 0 ]
