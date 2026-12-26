#!/bin/sh
# Puts a new version of this card's script and page in place. The phone has sent the files to a4carmenu_look/ (server.py),
# custom.sh starts a copy of this file from there: a script must not be replaced while it runs.
# usage: update.sh CARD MICROPYTHON      list: CARD/a4carmenu_look/update.txt, "NUMBER SHA256 PLACE" for every file in mod/
set -u
CARD=$1; mp=$2; L=$CARD/a4carmenu_look; M=$CARD/mod; OLD=$CARD/a4carmenu_previous
LOG=$CARD/a4carmenu_log.txt
say() { echo "$*"; ( echo "$*" >> "$LOG" ) 2>/dev/null; }
sha() { "$mp" "$L/sha256.py" "$1" 2>/dev/null; }
# copy_all FROM TO: every file of the list, custom.sh last: it is what the next start needs
copy_all() {
    while read -r n h p; do [ "$p" = custom.sh ] || put "$1" "$2" "$p" "$n" || return 1; done < "$L/update.txt"
    put "$1" "$2" custom.sh "$(while read -r n h p; do [ "$p" = custom.sh ] && echo "$n"; done < "$L/update.txt")"
}
# put FROM TO PLACE NUMBER: FROM is "new" for the files that were sent
put() {
    if [ "$1" = new ]; then s=$L/$4; else s=$1/$3; [ -f "$s" ] || return 0; fi          # a file that is new has no older one
    case $3 in */*) mkdir -p "$2/${3%/*}" || return 1 ;; esac
    cp "$s" "$2/$3"                             # no mv on the card: the MMI writes the new name in capitals (APP.JS)
}
cp "$M/a4carmenu/sha256.py" "$L/sha256.py" || { say "FAILED: the card cannot be written. The old version stays."; exit 1; }
while read -r n h p; do
    [ "$(sha "$L/$n")" = "$h" ] || { say "FAILED: $p did not arrive whole. The old version stays."; exit 1; }
    case $p in *.sh) /bin/sh -n "$L/$n" 2>/dev/null || { say "FAILED: $p has an error. The old version stays."; exit 1; } ;; esac
done < "$L/update.txt"
rm -rf "$OLD"; mkdir -p "$OLD/a4carmenu" && copy_all "$M" "$OLD" && cp "$M/a4carmenu/VERSION" "$OLD/a4carmenu/VERSION" ||
    { say "FAILED: the old version could not be saved. It stays in use."; exit 1; }
good=1
copy_all new "$M" || good=
[ -n "$good" ] && while read -r n h p; do [ "$(sha "$M/$p")" = "$h" ] || { good=; break; }; done < "$L/update.txt"
if [ -z "$good" ]; then
    copy_all "$OLD" "$M"
    say "FAILED: the new version could not be written. The old one is back in place."
    exit 1
fi
cp "$L/version.txt" "$M/a4carmenu/VERSION"
${A4_SYNC:-sync} 2>/dev/null
say "Updated to $(cat "$M/a4carmenu/VERSION"). The version before is in a4carmenu_previous/."
exit 0
