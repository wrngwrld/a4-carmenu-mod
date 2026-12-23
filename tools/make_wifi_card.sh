#!/bin/sh
# The Wi-Fi card: mod/ for the M.I.B. card with the installer, the server and the customizer, MODE = wifi.
# What is on it: wifi_card/files.txt. No Audi files. Usage: tools/make_wifi_card.sh OUTDIR [VERSION]     -> OUTDIR/mod
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); M=${1:?output folder}/mod
V=${2:-$(git -C "$ROOT" describe --tags --always --dirty 2>/dev/null || echo v0.0)}
rm -rf "$M/a4carmenu/web"; mkdir -p "$M/a4carmenu"
grep -v '^#' "$ROOT/wifi_card/files.txt" | while read -r from to; do
    case $to in */*) mkdir -p "$M/${to%/*}" ;; esac
    cp "$ROOT/$from" "$M/$to"
done
printf 'wifi\n' > "$M/a4carmenu/MODE"
printf '%s\n' "$V" > "$M/a4carmenu/VERSION"
echo "$M: $V, $(find "$M" -type f | wc -l | tr -d ' ') files"
