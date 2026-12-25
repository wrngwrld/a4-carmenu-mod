#!/bin/sh
# Rebuilds the .kzb files (not in git: they are Audi's) from the MHI2Q_ER_AUG22_P5092 firmware archive
# and copies them into files/, sd_package/ and rescue_card/. Checks both SHA-256 values.
#   ./make_files.sh "/path/to/MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z"
# Needs 7zz (brew install sevenzip) and python3 with numpy and Pillow 11.3.0 (another version can compress
# the pictures differently: then the checksums differ). Uses about 1 GB of temporary space.
set -eu
cd "$(dirname "$0")"
FW=${1:?usage: ./make_files.sh FIRMWARE.7z}
K=eso/hmi/lsd/kzbs/HMISystemEvoHigh
NAMES="MAINWIZARD_AU492 CARMENU_AU492 MEKKA_COMPASS_AU492 OPS_AU492 ARA_AU492"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

echo "Extracting app.img…"
7zz e -y -o"$T" "$FW" MMX2QC/app/10/default/app.img >/dev/null
python3 tools/qnx6_extract.py "$T/app.img" extract '/(MAINWIZARD|CARMENU|MEKKA_COMPASS|OPS|ARA)_AU(49[1-6]|276|426|736)\.kzb$|/(A4_|A4_avant_|A5_|Q2_|Q5_)(quattro_)?NavigationPlus\.canim$|/(A4_allroad|Q7)_quattro_NavigationPlus\.canim$|/images/HMISystemEvoHigh/27\.png$' "$T/out" >/dev/null
python3 tools/build_images_mod.py "$T/out/$K" "$T/mod" >/dev/null
python3 tools/build_au492_mod.py files/dir_AU492.json "$T/out/$K/CARMENU_AU492.kzb" "$T/mod/CARMENU_AU492.kzb" >/dev/null
mkdir -p rescue_card/a4carmenu
for n in $NAMES; do
    cp "$T/out/$K/$n.kzb" "files/$n.orig.kzb"
    cp "$T/mod/$n.kzb" "files/$n.mod.kzb"
done
for f in "$T/out/$K"/*_AU*.kzb; do n=${f##*/}; cp "$f" "files/${n%.kzb}.orig.kzb"; done      # all cars, for the customizer
cp "$T/out/eso/hmi/splashscreen"/*_NavigationPlus.canim files/                      # the boot animations, for the customizer
cp "$T/out/eso/hmi/lsd/images/HMISystemEvoHigh/27.png" files/menu_background.png     # the background of the menus, for the customizer
(cd files && shasum -a 256 -c SHA256SUMS)
for n in $NAMES; do
    cp "files/$n.orig.kzb" "files/$n.mod.kzb" sd_package/mod/a4carmenu/
    cp "files/$n.orig.kzb" rescue_card/a4carmenu/
done
cp files/menu_background.png rescue_card/a4carmenu/
echo "Done: files/, sd_package/mod/a4carmenu/ and rescue_card/a4carmenu/ are complete."
