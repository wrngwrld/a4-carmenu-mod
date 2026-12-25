#!/bin/sh
# Makes the three release zips (no Audi files in any):
#   a4carmenu-wifi-card-VERSION.zip    mod/ for the M.I.B. card, MODE = wifi: customizer on the phone
#   a4carmenu-sd-card-VERSION.zip      mod/ for the M.I.B. card, MODE = backup
#   a4carmenu-rescue-card-VERSION.zip  rescue card without the five original files
# Usage: tools/make_release.sh VERSION OUTDIR
set -eu
V=${1:?version}; OUT=${2:?output folder}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT

mkdir -p "$W/sd/mod/a4carmenu"
cp "$ROOT/sd_package/mod/command.sh" "$ROOT/sd_package/mod/custom.sh" "$W/sd/mod/"
cp "$ROOT/sd_package/mod/a4carmenu/sha256.py" "$W/sd/mod/a4carmenu/"
printf 'backup\n' > "$W/sd/mod/a4carmenu/MODE"
printf '%s\n' "$V" > "$W/sd/mod/a4carmenu/VERSION"
cat > "$W/sd/README.txt" <<T
Audi MMI car files (A4, A5, Q2, Q5, Q7), $V
https://github.com/wrngwrld/mmi-car-customizer

Copy the contents of the folder "mod" into the folder "mod" on your M.I.B. SD card.
MODE already says "backup": running it copies the original files (of all cars) to
a4carmenu_backup/ on the card and changes nothing on the MMI.
Then load those files in the customizer: https://wrngwrld.github.io/mmi-car-customizer/
The full guide is in the README on GitHub (link above).
T

mkdir -p "$W/wifi"
"$ROOT/tools/make_wifi_card.sh" "$W/wifi" "$V" > /dev/null
cat > "$W/wifi/README.txt" <<T
Audi MMI car files (A4, A5, Q2, Q5, Q7), $V: the customizer on your phone, over the car's Wi-Fi
https://github.com/wrngwrld/mmi-car-customizer

Copy the contents of the folder "mod" into the folder "mod" on your M.I.B. SD card.
In the car: Wi-Fi hotspot on, phone connected to it, Run Custom Script, then open the
address that the MMI shows on your phone and enter the PIN.
Make the rescue card before you install anything. Guide: README on GitHub (link above).
T

mkdir -p "$W/rescue/Launcher" "$W/rescue/a4carmenu"
cp "$ROOT/rescue_card/Swdlautorun.txt" "$W/rescue/"
cp "$ROOT/rescue_card/Launcher/stuff.sh" "$W/rescue/Launcher/"
cp "$ROOT/rescue_card/README.md" "$W/rescue/README.md"
cat > "$W/rescue/a4carmenu/PUT_THE_FIVE_FILES_HERE.txt" <<T
Put Audi's five original files in this folder, named exactly:
MAINWIZARD_AU492.orig.kzb
CARMENU_AU492.orig.kzb
MEKKA_COMPASS_AU492.orig.kzb
OPS_AU492.orig.kzb
ARA_AU492.orig.kzb
(another car: the same names with its code instead of AU492, for example AU426 for the Q5; the allroad has
OPS_AU492, the Q2 has no ARA)
They are the files in a4carmenu_backup/ on your M.I.B. card, with ".orig" added before ".kzb".
Only if you installed coloured light with v1.5-beta5: menu_background.png from there too, under that name.
T

rm -f "$OUT/a4carmenu-wifi-card-$V.zip" "$OUT/a4carmenu-sd-card-$V.zip" "$OUT/a4carmenu-rescue-card-$V.zip"
(cd "$W/sd" && TZ=UTC find . -exec touch -t 202601010000 {} + && zip -qrX "$OUT/a4carmenu-sd-card-$V.zip" README.txt mod)
(cd "$W/wifi" && TZ=UTC find . -exec touch -t 202601010000 {} + && zip -qrX "$OUT/a4carmenu-wifi-card-$V.zip" README.txt mod)
(cd "$W/rescue" && TZ=UTC find . -exec touch -t 202601010000 {} + && zip -qrX "$OUT/a4carmenu-rescue-card-$V.zip" README.md Swdlautorun.txt Launcher a4carmenu)
ls "$OUT"/a4carmenu-*-"$V".zip
