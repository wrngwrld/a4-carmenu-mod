#!/bin/sh
# Rebuilds the .kzb files (not in git: they are Audi's) from the MHI2Q_ER_AUG22_P5092 firmware archive
# and copies them into files/, sd_package/ and rescue_card/. Checks both SHA-256 values.
#   ./make_files.sh "/path/to/MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z"
# Needs 7zz (brew install sevenzip) and python3. Uses about 1 GB of temporary space.
set -eu
cd "$(dirname "$0")"
FW=${1:?usage: ./make_files.sh FIRMWARE.7z}
K=eso/hmi/lsd/kzbs/HMISystemEvoHigh/CARMENU_AU492.kzb
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

echo "Extracting app.img…"
7zz e -y -o"$T" "$FW" MMX2QC/app/10/default/app.img >/dev/null
python3 tools/qnx6_extract.py "$T/app.img" extract 'CARMENU_AU492\.kzb$' "$T/out" >/dev/null
cp "$T/out/$K" files/CARMENU_AU492.orig.kzb
python3 tools/build_au492_mod.py files/dir_AU492.json files/CARMENU_AU492.orig.kzb files/CARMENU_AU492.mod.kzb >/dev/null
(cd files && shasum -a 256 -c SHA256SUMS)

cp files/CARMENU_AU492.orig.kzb files/CARMENU_AU492.mod.kzb sd_package/mod/a4carmenu/
cp files/CARMENU_AU492.orig.kzb rescue_card/a4carmenu/
echo "Done: files/, sd_package/mod/a4carmenu/ and rescue_card/a4carmenu/ are complete."
