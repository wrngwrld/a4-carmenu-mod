#!/bin/sh
# M.I.B. -> Advanced Settings -> Run Custom Script: A4 Avant (AU492) car menu model.
#
#   mod/a4carmenu/MODE = install  -> modified model (lowered, black)
#   mod/a4carmenu/MODE = restore  -> Audi's original model
#
# Only for MHI2Q_ER_AUG22_P5092 (MU1329): the file on the unit must be exactly the original
# or exactly our modified one (SHA-256), otherwise nothing is changed.
# Before the first install the unit's own file is saved to <card>/a4carmenu_backup/.
# Writes go to a temporary name, are checked, and only then replace the real file.
# Everything is logged to <card>/a4carmenu_log.txt.
# QNX 6.5 /bin/sh is ksh (pdksh): portable subset only.
set -u
PATH=/proc/boot:/bin:/usr/bin:/usr/sbin:/sbin:/mnt/app/armle/bin:/mnt/app/armle/usr/bin:/mnt/app/armle/sbin:/mnt/app/armle/usr/sbin:$PATH
export PATH
unset LD_PRELOAD

case $0 in */*) D=${0%/*} ;; *) D=. ;; esac
D=$(cd "$D" && pwd) || exit 1

TARGET=${A4_TARGET:-/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh/CARMENU_AU492.kzb}

# The file lives on the MMX.  Forward a launch on the RCC.
if [ -z "${A4_TARGET:-}" ] && [ ! -d /mnt/app/eso/hmi/lsd ] && [ -d /net/mmx/mnt/app/eso/hmi/lsd ]; then
    exec on -f mmx /bin/sh "$D/custom.sh" ${1+"$@"}
fi

ORIG_SHA=9f218ed70c5608857b677989610db9e411e436a54948cbcba6bf65e8e34be91f
MOD_SHA=b554858111d6d059d00ff4e26013ee1e1c741a635f0b89532e07d5b7b376414f
PKG=$D/a4carmenu
CARD=${D%/mod}
MODE=$(cat "$PKG/MODE" 2>/dev/null) || MODE=
case $MODE in *restore*) MODE=restore ;; *install*) MODE=install ;; *) MODE= ;; esac

# The card may be mounted read-only: remount the mount point that holds it.
can_write() { : > "$1/.a4carmenu_write_test" 2>/dev/null && rm -f "$1/.a4carmenu_write_test"; }
if ! can_write "$CARD"; then
    for m in "$CARD" /fs/sda0 /fs/sdb0 /net/mmx/fs/sda0 /net/mmx/fs/sdb0; do
        [ -d "$m/mod/a4carmenu" ] || continue
        mount -uw "$m" 2>/dev/null
        can_write "$m" && { CARD=$m; break; }
    done
fi
LOG=$CARD/a4carmenu_log.txt
say() { echo "$*"; echo "$*" >> "$LOG" 2>/dev/null; }
fail() { say "FAILED: $*"; say "Nothing else was changed."; exit 1; }

say ""
say "=== a4carmenu $MODE $(date 2>/dev/null)"
[ -n "$MODE" ] || fail "mod/a4carmenu/MODE must say install or restore"

# M.I.B. ships micropython; the CarPlay installer uses it the same way.
mp=${A4_MP:-}
if [ -z "$mp" ]; then
    for c in "$CARD/apps/sbin/beta/micropython" /fs/sda0/apps/sbin/beta/micropython /fs/sdb0/apps/sbin/beta/micropython "$(command -v micropython 2>/dev/null)"; do
        [ -n "$c" ] && [ -f "$c" ] && { mp=$c; break; }
    done
fi
[ -n "$mp" ] || fail "micropython from M.I.B. not found on the card"
sha() { "$mp" "$PKG/sha256.py" "$1" 2>/dev/null; }

[ -f "$TARGET" ] || fail "$TARGET not found (wrong firmware?)"
now=$(sha "$TARGET")
case $now in
    "$ORIG_SHA") state=original ;;
    "$MOD_SHA") state=modified ;;
    *) fail "the car menu file on this unit is not the one this package was made for (sha256 $now)" ;;
esac
say "unit file: $state"

# Save the unit's own original to the card once (kept, never overwritten).
BK=$CARD/a4carmenu_backup
if [ "$state" = original ] && [ "$(sha "$BK/CARMENU_AU492.kzb")" != "$ORIG_SHA" ]; then
    mkdir -p "$BK" || fail "cannot create $BK"
    cp "$TARGET" "$BK/CARMENU_AU492.kzb" && sync
    [ "$(sha "$BK/CARMENU_AU492.kzb")" = "$ORIG_SHA" ] || fail "backup to $BK did not verify"
    say "original saved to $BK/CARMENU_AU492.kzb"
fi

if [ "$MODE" = install ]; then
    SRC=$PKG/CARMENU_AU492.mod.kzb
    WANT=$MOD_SHA
else
    SRC=$PKG/CARMENU_AU492.orig.kzb
    [ "$(sha "$SRC")" = "$ORIG_SHA" ] || SRC=$BK/CARMENU_AU492.kzb
    WANT=$ORIG_SHA
fi
[ "$(sha "$SRC")" = "$WANT" ] || fail "$SRC on the card is damaged or missing (copy the package again)"

# Write to a temporary name next to the target, check it, then swap it in.
mount -uw /mnt/app 2>/dev/null || true
TMP=$TARGET.a4new
rm -f "$TMP"
cp -p "$TARGET" "$TMP" || fail "cannot write next to $TARGET"      # keeps owner and mode
set -- $(ls -l "$TARGET"); tmode=$1
chmod u+w "$TMP" 2>/dev/null
cat "$SRC" > "$TMP" && sync || { rm -f "$TMP"; fail "copy to $TMP failed"; }
case $tmode in ??w*) ;; *) chmod u-w "$TMP" 2>/dev/null ;; esac
[ "$(sha "$TMP")" = "$WANT" ] || { rm -f "$TMP"; fail "written file did not verify"; }
mv -f "$TMP" "$TARGET" && sync || { rm -f "$TMP"; fail "could not replace $TARGET"; }
[ "$(sha "$TARGET")" = "$WANT" ] || fail "$TARGET did not verify after the swap: run restore"

if [ "$MODE" = install ]; then
    say "DONE: modified car menu model installed."
else
    say "DONE: original car menu model in place."
fi
say "Restart the MMI to see it."
exit 0
