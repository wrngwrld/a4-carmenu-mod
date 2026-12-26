#!/bin/sh
# Screenshots of the MMI for the Tools page (tools.html), with Audi's own display manager tool, as in screenshot_card/.
# custom.sh starts it beside the server. The two talk through files in LOOK: the server writes shoot.txt ("COUNT PAUSE end")
# and stop.txt, this script says in shots.txt what it does. It ends when LOOK/shots.on no longer has its number.
# It changes nothing on the MMI: the only file it writes there is a temporary picture in /tmp.
# usage: shots.sh CARD LOOK NUMBER         QNX 6.5 /bin/sh is ksh (pdksh): portable subset only.
set -u
OUT=$1/a4screens; L=$2; ME=$3; T=${A4_TMP:-/tmp}
DMDT=${A4_DMDT:-/eso/bin/apps/dmdt}
[ -f "$DMDT" ] || DMDT=/mnt/app/eso/bin/apps/dmdt
export LD_LIBRARY_PATH=/eso/lib:/mnt/app/eso/lib:${LD_LIBRARY_PATH:-}
export IPL_CONFIG_DIR=/etc/eso/production
on() { n=; [ -f "$L/shots.on" ] && read -r n < "$L/shots.on"; [ "$n" = "$ME" ]; }
state() { on && echo "$* end" > "$L/shots.txt"; }
size() { set -- $(ls -l "$1" 2>/dev/null); echo "${5:-0}"; }

# shot FILE: dmdt only asks for the picture: wait until the file is there and has stopped growing
shot() {
    P=$T/a4screen.png
    rm -f "$P"
    "$DMDT" ts 0 "$P" >> "$OUT/dmdt.txt" 2>&1
    last=0; w=0
    while [ $w -lt 6 ]; do
        sleep 1
        now=$(size "$P")
        [ "$now" -gt 0 ] && [ "$now" = "$last" ] && break
        last=$now; w=$((w + 1))
    done
    [ "$(size "$P")" -gt 0 ] || return 1
    echo "${1##*/}" > "$L/shots.new"            # not whole yet: the server leaves it out
    cp "$P" "$1" 2>/dev/null                    # no mv on the card: the MMI writes the new name in capitals (0001.PNG)
    ok=$?
    [ $ok = 0 ] || rm -f "$1"
    rm -f "$P" "$L/shots.new"
    return $ok
}
# next: sets FILE, one after the highest number there is
next() {
    i=0
    for f in "$OUT"/[0-9][0-9][0-9][0-9].[pP][nN][gG]; do
        [ -f "$f" ] || continue
        i=${f##*/}; i=${i%.*}
        while :; do case $i in 0?*) i=${i#0} ;; *) break ;; esac; done
    done
    FILE=$OUT/$(printf %04d $((i + 1))).png
}

mkdir -p "$OUT" 2>/dev/null
if [ ! -f "$DMDT" ] || [ ! -d "$OUT" ]; then state none 0 0; exit 1; fi
state idle 0 0
while on; do
    count=; pause=; e=
    [ -f "$L/shoot.txt" ] && read -r count pause e < "$L/shoot.txt"
    if [ "$e" != end ]; then sleep 1; continue; fi
    rm -f "$L/shoot.txt" "$L/stop.txt"
    k=0; how=idle
    while on && [ $k -lt "$count" ] && [ ! -f "$L/stop.txt" ]; do
        state running $k "$count"
        [ $k -gt 0 ] && sleep "$pause"
        next
        shot "$FILE" || { how=failed; break; }
        k=$((k + 1))
    done
    rm -f "$L/stop.txt"
    state $how $k "$count"
done
exit 0
