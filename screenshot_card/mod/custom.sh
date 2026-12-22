#!/bin/sh
# Takes screenshots of the MMI's screen with Audi's own display manager tool (dmdt ts) and puts them on the
# card, one every few seconds in the background, while you go through the menus. Start it again to stop it.
# It changes nothing on the MMI: the only file it writes there is a temporary picture in /tmp.
# QNX 6.5 /bin/sh is ksh (pdksh): portable subset only.
set -u
PATH=/proc/boot:/bin:/usr/bin:/usr/sbin:/sbin:/mnt/app/armle/bin:/mnt/app/armle/usr/bin:/mnt/app/armle/sbin:/mnt/app/armle/usr/sbin:$PATH
export PATH
unset LD_PRELOAD

SHOTS=${A4_SHOTS:-90}        # pictures, about 6 minutes
PAUSE=${A4_PAUSE:-3}         # seconds between them (plus the time a picture takes)

case $0 in */*) D=${0%/*} ;; *) D=. ;; esac
D=$(cd "$D" && pwd) || exit 1
DMDT=${A4_DMDT:-/eso/bin/apps/dmdt}

# The display manager runs on the MMX. Forward a launch on the RCC.
if [ -z "${A4_DMDT:-}" ] && [ ! -d /mnt/app/eso/hmi/lsd ] && [ -d /net/mmx/mnt/app/eso/hmi/lsd ]; then
    exec on -f mmx /bin/sh "$D/custom.sh" ${1+"$@"}
fi
[ -f "$DMDT" ] || DMDT=/mnt/app/eso/bin/apps/dmdt
export LD_LIBRARY_PATH=/eso/lib:/mnt/app/eso/lib:${LD_LIBRARY_PATH:-}
export IPL_CONFIG_DIR=/etc/eso/production

CARD=${D%/mod}
can_write() { ( : > "$1/.a4screens_write_test" ) 2>/dev/null && rm -f "$1/.a4screens_write_test"; }
if ! can_write "$CARD"; then
    for m in "$CARD" /fs/sda0 /fs/sdb0 /net/mmx/fs/sda0 /net/mmx/fs/sdb0; do
        [ -d "$m/mod/a4screens" ] || continue
        mount -uw "$m" 2>/dev/null
        can_write "$m" && { CARD=$m; break; }
    done
fi
OUT=$CARD/a4screens
LOG=$OUT/log.txt
T=${A4_TMP:-/tmp}
RUN=$T/a4screens.run          # there while the background part runs; removing it stops that

can_write "$CARD" || { echo "FAILED: the card cannot be written"; exit 1; }
mkdir -p "$OUT" 2>/dev/null
[ -d "$OUT" ] || { echo "FAILED: cannot create $OUT"; exit 1; }
say() { echo "$*"; ( echo "$*" >> "$LOG" ) 2>/dev/null; }

if [ -f "$RUN" ]; then
    rm -f "$RUN"
    say "Stopped. The pictures are in a4screens on the card."
    exit 0
fi
[ -f "$DMDT" ] || { say "FAILED: dmdt not found on this unit"; exit 1; }

size() { set -- $(ls -l "$1" 2>/dev/null); echo "${5:-0}"; }

# shot FILE: one picture. dmdt only asks for it: wait until the file is there and has stopped growing.
shot() {
    P=$T/a4screen.png
    rm -f "$P"
    "$DMDT" ts 0 "$P" >> "$OUT/dmdt.txt" 2>&1
    last=0; n=0
    while [ $n -lt 6 ]; do
        sleep 1
        now=$(size "$P")
        [ "$now" -gt 0 ] && [ "$now" = "$last" ] && break
        last=$now; n=$((n + 1))
    done
    [ "$(size "$P")" -gt 0 ] || return 1
    cp "$P" "$1" 2>/dev/null
    ok=$?
    rm -f "$P"
    return $ok
}

# number on from earlier runs
i=1
while [ -f "$OUT/$(printf %04d $i).png" ]; do i=$((i + 1)); done

say "=== a4screens $(date 2>/dev/null)"
"$DMDT" gs > "$OUT/displays.txt" 2>&1
if ! shot "$OUT/$(printf %04d $i).png"; then
    say "FAILED: no picture from the display manager (details: a4screens/dmdt.txt on the card)"
    exit 1
fi
say "The first picture is on the card: a4screens/$(printf %04d $i).png"

: > "$RUN"
(
    k=1
    while [ $k -lt "$SHOTS" ] && [ -f "$RUN" ]; do
        sleep "$PAUSE"
        k=$((k + 1)); i=$((i + 1))
        shot "$OUT/$(printf %04d $i).png" || { [ -d "$OUT" ] || break; }
    done
    rm -f "$RUN"
    sync 2>/dev/null
    echo "finished after $k pictures" >> "$LOG"
) < /dev/null > /dev/null 2>&1 &

say "Running in the background: leave this menu and go through the screens slowly (6 seconds each)."
say "It stops after $SHOTS pictures. To stop it earlier, run this script again. Then take the card out."
