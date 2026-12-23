#!/bin/sh
# The Wi-Fi card: mod/ for the M.I.B. card with the installer, the server and the customizer, MODE = wifi.
# No Audi files in it. Usage: tools/make_wifi_card.sh OUTDIR      -> OUTDIR/mod
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT=${1:?output folder}; P=$OUT/mod/a4carmenu
rm -rf "$P/web"; mkdir -p "$P/web"
cp "$ROOT/sd_package/mod/command.sh" "$ROOT/sd_package/mod/custom.sh" "$OUT/mod/"
cp "$ROOT/sd_package/mod/a4carmenu/sha256.py" "$ROOT/wifi_card/server.py" "$P/"
printf 'wifi\n' > "$P/MODE"
git -C "$ROOT" describe --always --dirty > "$P/VERSION" 2>/dev/null || echo unknown > "$P/VERSION"
(cd "$ROOT/web" && find index.html style.css js data fonts vendor -type f ! -name '.*' | sort) > "$P/web/files.txt"
while read -r f; do mkdir -p "$P/web/$(dirname "$f")"; cp "$ROOT/web/$f" "$P/web/$f"; done < "$P/web/files.txt"
echo "$P: $(wc -l < "$P/web/files.txt" | tr -d ' ') files for the page"
