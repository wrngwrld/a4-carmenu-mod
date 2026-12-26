#!/bin/sh
# Writes the release title and notes for TAG from release_notes/TAG.md:
# its first line is the one-line summary (part of the title), the rest the notes.
# The install section and the link to all changes are added here.
# Usage: tools/release_notes.sh TAG REPO OUTDIR   -> OUTDIR/title.txt, OUTDIR/notes.md
set -eu
TAG=${1:?tag}; REPO=${2:?owner/name}; OUT=${3:?output folder}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
V=${TAG%-beta*}                         # a test version (v1.5-beta1) has the notes of what it will be
F=$ROOT/release_notes/$V.md
[ -f "$F" ] || { echo "release_notes/$V.md is missing: write the notes before tagging" >&2; exit 1; }
SUMMARY=$(head -n 1 "$F")
[ -n "$SUMMARY" ] || { echo "release_notes/$V.md: the first line must be the one-line summary" >&2; exit 1; }
mkdir -p "$OUT"
printf 'MMI car customizer %s - %s\n' "$TAG" "$SUMMARY" > "$OUT/title.txt"
prev=$(git -C "$ROOT" describe --tags --abbrev=0 --exclude '*-beta*' "$TAG^" 2>/dev/null || true)      # the last finished one
DL=https://github.com/$REPO/releases/download/$TAG
{
    [ "$V" = "$TAG" ] || printf '\n> **A test version** of what will be %s. Not tried much yet. The page offers it only with *Offer test versions* switched on.\n' "$V"
    tail -n +2 "$F"
    cat <<T

## 📲 How to install or update

**You install this at your own risk:** [what can go wrong, and how to prepare](https://github.com/$REPO#before-you-start). No warranty, and no liability as far as the law allows.

**📱 From your phone (the easy way)**

1. Download [a4carmenu-wifi-card-$TAG.zip]($DL/a4carmenu-wifi-card-$TAG.zip) and copy the contents of its \`mod\` folder into the \`mod\` folder on your M.I.B. SD card.
2. In the car: Wi-Fi hotspot on, phone connected to it, *Run Custom Script*. It copies your car's original files, then shows an address and a PIN.
3. The first time, make the rescue card from [a4carmenu-rescue-card-$TAG.zip]($DL/a4carmenu-rescue-card-$TAG.zip) with these files before you go on (see its README).
4. Open the address on your phone, choose your look, tap *Install on the MMI*.

The [guide](https://github.com/$REPO#the-easy-way-from-your-phone) has the details. Later updates come over the phone too.

**💻 With a computer**

1. Download [a4carmenu-sd-card-$TAG.zip]($DL/a4carmenu-sd-card-$TAG.zip) and copy the contents of its \`mod\` folder into the \`mod\` folder on your M.I.B. SD card. \`MODE\` says \`backup\`: running it copies your car's original files and changes nothing.
2. Make the rescue card from [a4carmenu-rescue-card-$TAG.zip]($DL/a4carmenu-rescue-card-$TAG.zip) (see its README).
3. Choose your look in the [customizer](https://wrngwrld.github.io/mmi-car-customizer/), build the package and install it.

The [step-by-step guide](https://github.com/$REPO#step-by-step) explains every step.

**Already installed**

Use the Wi-Fi card, or build a new package in the [customizer](https://wrngwrld.github.io/mmi-car-customizer/) and install it over the one you have. Your backup stays.

Only for the Audi A4 (B9), A5 (F5), Q2, Q5 (FY) and Q7 (4M) with firmware \`MHI2Q_ER_AUG22_P5092_MU1329\`. Not made, checked or supported by Audi.
T
    if [ -n "$prev" ]; then
        printf '\n[All changes since %s](https://github.com/%s/compare/%s...%s)\n' "$prev" "$REPO" "$prev" "$TAG"
    fi
} > "$OUT/notes.md"
