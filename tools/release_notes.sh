#!/bin/sh
# Writes the release title and notes for TAG from release_notes/TAG.md:
# its first line is the one-line summary (part of the title), the rest the notes.
# The install section and the link to all changes are added here.
# Usage: tools/release_notes.sh TAG REPO OUTDIR   -> OUTDIR/title.txt, OUTDIR/notes.md
set -eu
TAG=${1:?tag}; REPO=${2:?owner/name}; OUT=${3:?output folder}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
F=$ROOT/release_notes/$TAG.md
[ -f "$F" ] || { echo "release_notes/$TAG.md is missing: write the notes before tagging" >&2; exit 1; }
SUMMARY=$(head -n 1 "$F")
[ -n "$SUMMARY" ] || { echo "release_notes/$TAG.md: the first line must be the one-line summary" >&2; exit 1; }
mkdir -p "$OUT"
printf 'A4 MMI %s - %s\n' "$TAG" "$SUMMARY" > "$OUT/title.txt"
prev=$(git -C "$ROOT" describe --tags --abbrev=0 "$TAG^" 2>/dev/null || true)
DL=https://github.com/$REPO/releases/download/$TAG
{
    tail -n +2 "$F"
    cat <<T

## 📲 How to install or update

**New here**

1. Download [a4carmenu-sd-card-$TAG.zip]($DL/a4carmenu-sd-card-$TAG.zip) and copy the contents of its \`mod\` folder into the \`mod\` folder on your M.I.B. SD card. \`MODE\` says \`backup\`: running it copies your car's original files and changes nothing.
2. Make the rescue card from [a4carmenu-rescue-card-$TAG.zip]($DL/a4carmenu-rescue-card-$TAG.zip) (see its README).
3. Choose your look in the [customizer](https://wrngwrld.github.io/a4-carmenu-mod/), build the package and install it.

The [step-by-step guide](https://github.com/$REPO#step-by-step) explains every step.

**Already installed**

Build a new package in the [customizer](https://wrngwrld.github.io/a4-carmenu-mod/) and install it over the one you have. Your backup stays.

Only for the A4 B9 (Avant or sedan) with firmware \`MHI2Q_ER_AUG22_P5092_MU1329\`. Unofficial, at your own risk.
T
    if [ -n "$prev" ]; then
        printf '\n[All changes since %s](https://github.com/%s/compare/%s...%s)\n' "$prev" "$REPO" "$prev" "$TAG"
    fi
} > "$OUT/notes.md"
