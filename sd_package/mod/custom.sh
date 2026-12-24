#!/bin/sh
# M.I.B. -> Advanced Settings -> Run Custom Script: a modified A4 (Avant: AU492, sedan: AU491) on all MMI
# screens. Every MMI has the files of all cars, so the script cannot tell which one it is in: CAR below says it.
#
#   mod/a4carmenu/MODE = install  -> the modified files in this package
#   mod/a4carmenu/MODE = restore  -> Audi's original files
#   mod/a4carmenu/MODE = wifi     -> the customizer on your phone, over the car's Wi-Fi (needs the Wi-Fi card, wifi_card/)
#   mod/a4carmenu/MODE = backup   -> only copy the unit's original files to the card (changes nothing on the
#                                    unit; for the customizer, works without any .kzb on the card)
#
# Only for MHI2Q_ER_AUG22_P5092 (MU1329): every file on the unit must be exactly the original
# or exactly one of our modified ones (SHA-256), otherwise nothing is changed.
# Before the first install the unit's own files are saved to <card>/a4carmenu_backup/.
# Writes go to a temporary name, are checked, and only then replace the real file.
# Everything is logged to <card>/a4carmenu_log.txt.
# QNX 6.5 /bin/sh is ksh (pdksh): portable subset only.
set -u
PATH=/proc/boot:/bin:/usr/bin:/usr/sbin:/sbin:/mnt/app/armle/bin:/mnt/app/armle/usr/bin:/mnt/app/armle/sbin:/mnt/app/armle/usr/sbin:$PATH
export PATH
unset LD_PRELOAD

case $0 in */*) D=${0%/*} ;; *) D=. ;; esac
D=$(cd "$D" && pwd) || exit 1

TDIR=${A4_TDIR:-/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh}

# The files live on the MMX.  Forward a launch on the RCC.
if [ -z "${A4_TDIR:-}" ] && [ ! -d /mnt/app/eso/hmi/lsd ] && [ -d /net/mmx/mnt/app/eso/hmi/lsd ]; then
    exec on -f mmx /bin/sh "$D/custom.sh" ${1+"$@"}
fi

# The car this package is for (the customizer fills in the one that was chosen); backup mode copies both cars' files.
CAR=AU492
CARS="AU492 AU491"
# car C: sets NAMES and LABEL. Compass, parking aid, trailer assist, car menu + drive select, main menu (needed at
# start-up: last)
car() {
    NAMES="MEKKA_COMPASS_$1 OPS_$1 ARA_$1 CARMENU_$1 MAINWIZARD_$1"
    case $1 in AU492) LABEL="A4 Avant" ;; AU491) LABEL="A4 sedan" ;; esac
}
car $CAR
# The A5 Sportback's car menu file on the same unit: backup mode copies it (it is never changed); the
# customizer takes the A5 wheels from it.
DONOR=CARMENU_AU493
DSHA=345aae679ff08f628111e69cb6ec9bd90a8db1f5a9dd83ecedd2b33781b056a3
# Audi's boot animations for these cars (backup mode copies them for the customizer), and the one the MMI plays:
# only replaced if the package has one (boot.canim; BSHA is its SHA-256, filled in by the customizer).
BOOTS="A4_avant_NavigationPlus:e32fb21b6e5090d074f6868b05003c72c3d90cd57aa1a3e0f05c2be857db3e1c A4_avant_quattro_NavigationPlus:4f94bf4561dba8cdbb5105ddf4a1b0818dfcea75a7540804df870a9be44b407a A4_NavigationPlus:e21641490f3ae1c3951afa54db5640a6eb058d52cde86d04093c19ff848b4f5f A4_quattro_NavigationPlus:ab410373c46d6cf546698319b6df46155fe996f1a9c061179636c41c83a0122a"
BOOTDIR=${A4_BOOTDIR:-/mnt/app/eso/hmi/splashscreen}
[ -d "$BOOTDIR" ] || BOOTDIR=/eso/hmi/splashscreen
BOOTPLAY=${A4_BOOTPLAY:-/mnt/persist/var/splash.canim}
BSHA=
LOOK=              # folder of a look that came from the phone (MODE wifi)
# info NAME: sets OSHA (original), MSHA (modified), OLD (earlier modified versions that may be installed)
info() {
    OLD=
    case $1 in
        MEKKA_COMPASS_AU492) OSHA=94882add6a0fd8868cd9a9ed7a74d04c7ec1863fc02d7f79b66d81f7db01efdb
            MSHA=aa1e97bfd2f668ced33e7ffefa5956da1bdc787171cbfada5e6fa4e71efe8b92 ;;
        OPS_AU492) OSHA=a20910067f4e7b56e4b4843faedeb488bd6cda2918c0b10bf56cf9537cfe56a9
            MSHA=196c6dc19f07a3326048def79795fc867c58fe431f3659787642ad798dfffec6 ;;
        ARA_AU492) OSHA=855f1ce3c4d5dc0600aed4f1ee63fd1bc5c0d8cb9e9ea0d71cb2c2e1b175c46b
            MSHA=d71a3b17765f4328c6d1b7506cd47dc4b31436bb41abf16549776c7e21cacc32 ;;
        CARMENU_AU492) OSHA=9f218ed70c5608857b677989610db9e411e436a54948cbcba6bf65e8e34be91f
            MSHA=ebeae056ac8de21d5be0f2bca353ce7dde359cd67c72bc11f2e2752e0ffb44ce ;;
        MAINWIZARD_AU492) OSHA=68d312736968af37d683f37d8df040ec48a9ad389e3752c6422eb9f6b2d999af
            MSHA=ae936fe8da56e3791e894ea240c59786fab2114fdd28e3ad1e5de62a0021cc7a ;;
        # the sedan has no ready-made look: its MSHA are filled in by the customizer
        MEKKA_COMPASS_AU491) OSHA=07365d364e83e6cdc01599734919abdc0ac14b1b618ebfc5bd1bf56db43e1851
            MSHA= ;;
        OPS_AU491) OSHA=b1f0bc9ee135fd88047922456aa6f2d90d753b0fc08790eb4295813ae7b072e0
            MSHA= ;;
        ARA_AU491) OSHA=e1ade055d465a0675058c0f6760bdf4d73ee2dfa8f5dd5c94d9aa18988e56a7d
            MSHA= ;;
        CARMENU_AU491) OSHA=5f3e6e82c059b839061089594c62fc255a136b400245f77b566081433e6839a2
            MSHA= ;;
        MAINWIZARD_AU491) OSHA=5427468fbd17f98596656a322c85f6fb23522db1f5a78a47b189517c6cfa68ce
            MSHA= ;;
    esac
    # earlier builds of this repo, so a car that has one can be updated or restored
    # (one line each: the hashes are matched between spaces)
    case $1 in
        MEKKA_COMPASS_AU492) OLD="c96b6b993701b951059e7d2128cdfbdcfae02e2ac9f082b1d049a56bf577eaa3" ;;
        OPS_AU492) OLD="54b6fea52561003c8f87a612b8c7dbe72f33deed3a84282d994a9e3e73c84d50" ;;
        ARA_AU492) OLD="cebf24bb4cc59cd4cbed6b852f3ab0fff17b6b3c7b3592156781f5babb727e00" ;;
        CARMENU_AU492) OLD="2eb92d3b6f5c57c38d3fcfb910fcee4f930348f64b57af722848beedda9cecf5 90500439d2fc5b489db339946f24b8fb5f83650d50989d005152bd967c3fcf39 ab6d42409b687bc43a9a1efb7f161daae9292d58b5b348d5c267c1a46cbaa28c cb7f58f4424852dc3203b868cc034016b17f9e047c9584bcc716138f42cd5e77 b554858111d6d059d00ff4e26013ee1e1c741a635f0b89532e07d5b7b376414f 09829bee2968025da0c4c90bb591a5020a68e6f5b9a077dac6347aef04fc9860 b07cc769f9dc8f97bb73e0b406e18eef9fd6c60706d6eda50bbb80a14041aee6 01581b22d5224d675ccca9943f49fcd1a73caf8cfaf324c8efbba68088e524ac" ;;
        MAINWIZARD_AU492) OLD="ae11526a0ba74a6e5882baa630cb99ec1060d5ee8b14a0c5b56ec9c0bf5b2e30 004c72b7621c7e7ddadad657e8ea4eea010e81bf531f2db20d9afae063457a03" ;;
    esac
    case $1 in
        MEKKA_COMPASS_AU491) OLD="" ;;
        OPS_AU491) OLD="" ;;
        ARA_AU491) OLD="" ;;
        CARMENU_AU491) OLD="" ;;
        MAINWIZARD_AU491) OLD="" ;;
    esac
    # and whatever this card installed before (e.g. other colours made with the customizer)
    if [ -f "$INSTALLED" ]; then
        while read -r iname isha; do
            [ "$iname" = "$1" ] && OLD="$OLD $isha"
        done < "$INSTALLED"
    fi
    # a look from the phone: its checksum takes the place of the ready-made one
    if [ -n "$LOOK" ]; then
        OLD="$OLD $MSHA"; MSHA=
        while read -r ikey iname isha; do
            [ "$ikey" = MSHA ] && [ "$iname" = "$1" ] && MSHA=$isha
        done < "$LOOK/order.txt"
    fi
    return 0
}
PKG=$D/a4carmenu
CARD=${D%/mod}
MODE=$(cat "$PKG/MODE" 2>/dev/null) || MODE=
case $MODE in *wifi*) MODE=wifi ;; *restore*) MODE=restore ;; *install*) MODE=install ;; *backup*) MODE=backup ;; *) MODE= ;; esac

# The card may be mounted read-only: remount the mount point that holds it.
# Subshell: a failed redirection prints an error (and can end the shell) otherwise.
can_write() { ( : > "$1/.a4carmenu_write_test" ) 2>/dev/null && rm -f "$1/.a4carmenu_write_test"; }
if ! can_write "$CARD"; then
    for m in "$CARD" /fs/sda0 /fs/sdb0 /net/mmx/fs/sda0 /net/mmx/fs/sdb0; do
        [ -d "$m/mod/a4carmenu" ] || continue
        mount -uw "$m" 2>/dev/null
        can_write "$m" && { CARD=$m; break; }
    done
fi
LOG=$CARD/a4carmenu_log.txt
say() { echo "$*"; ( echo "$*" >> "$LOG" ) 2>/dev/null; }
fail() { say "FAILED: $*"; say "Nothing was changed."; exit 1; }

say ""
say "=== a4carmenu $MODE $(cat "$PKG/VERSION" 2>/dev/null) $(date 2>/dev/null)"
[ -n "$MODE" ] || fail "mod/a4carmenu/MODE must say install, restore, backup or wifi"

# M.I.B. ships micropython; other M.I.B. scripts use it the same way.
mp=${A4_MP:-}
if [ -z "$mp" ]; then
    for c in "$CARD/apps/sbin/beta/micropython" /fs/sda0/apps/sbin/beta/micropython /fs/sdb0/apps/sbin/beta/micropython "$(command -v micropython 2>/dev/null)"; do
        [ -n "$c" ] && [ -f "$c" ] && { mp=$c; break; }
    done
fi
[ -n "$mp" ] || fail "micropython from M.I.B. not found on the card"
sha() { "$mp" "$PKG/sha256.py" "$1" 2>/dev/null; }
# Flush to disk if the unit has sync (the RCC has none, the MMX is not confirmed): never a reason to stop.
flush() { ${A4_SYNC:-sync} 2>/dev/null; return 0; }      # A4_SYNC: host tests only

# restart_mmi: the clean way (the same command as the CarPlay mod of luka-dev/mib2q-carplay-rgi)
restart_mmi() {
    RESTART=${A4_RESTART:-}         # host tests only
    if [ -z "$RESTART" ] && [ -z "${A4_TDIR:-}" ] && [ -f /net/rcc/usr/apps/mib2_ioc_flash ]; then
        RESTART="on -f rcc /usr/apps/mib2_ioc_flash reboot"
    fi
    if [ -n "$RESTART" ]; then
        say "The MMI restarts by itself now. If it does not within a minute: hold the volume knob until it does."
        flush; sleep "${A4_WAIT:-3}"
        $RESTART >/dev/null 2>&1 || say "It could not be restarted from here: hold the volume knob until it restarts."
    else
        say "Restart the MMI${1:-}: hold the volume knob until it restarts."
    fi
}

BK=$CARD/a4carmenu_backup
STAT=$CARD/a4carmenu_status.txt         # MODE wifi: which file is Audi's and which is ours, for the Tools page
[ "$MODE" = wifi ] && ( : > "$STAT" ) 2>/dev/null
stat() { [ "$MODE" = wifi ] && ( echo "$*" >> "$STAT" ) 2>/dev/null; return 0; }
INSTALLED=$BK/installed_sha256.txt      # "NAME SHA256" of every file this card installed

# source NAME: sets SRC and WANT for this MODE, non-zero if the card has no good copy
source_for() {
    if [ "$MODE" = install ]; then
        SRC=${LOOK:-$PKG}/$1.mod.kzb; WANT=$MSHA
    else
        SRC=$PKG/$1.orig.kzb; WANT=$OSHA
        [ "$(sha "$SRC")" = "$OSHA" ] || SRC=$BK/$1.kzb
    fi
    [ "$(sha "$SRC")" = "$WANT" ]
}

# In backup mode, list all checksums first: on another car or firmware they show what it has.
if [ "$MODE" = backup ]; then
    for c in $CARS; do
        car $c
        for n in $NAMES; do
            if [ -f "$TDIR/$n.kzb" ]; then say "$n sha256 $(sha "$TDIR/$n.kzb")"; else say "$n not found in $TDIR"; fi
        done
    done
    car $CAR
fi

# 1. Check every file on the unit and on the card before touching anything.
check_all() {
    for n in $NAMES; do
        info $n
        [ -f "$TDIR/$n.kzb" ] || fail "$TDIR/$n.kzb not found (wrong firmware?)"
        now=$(sha "$TDIR/$n.kzb")
        case " $OSHA $MSHA $OLD " in
            *" ${now:-none} "*) ;;
            *) stat "$n unknown"; fail "$n on this unit is not the file this package was made for (sha256 $now)" ;;
        esac
        if [ "$now" = "$OSHA" ]; then say "$n: original"; stat "$n original"; else say "$n: modified"; stat "$n modified"; fi
        case $MODE in backup|wifi) continue ;; esac
        [ "$MODE" = install ] && [ -z "$MSHA" ] && fail "this package has no look for the $LABEL: make one with the customizer"
        source_for $n || fail "$SRC on the card is damaged or missing (copy the package again)"
    done
}

# 2. Save the unit's own originals to the card once (kept, never overwritten while good).
save_originals() {
    for n in $NAMES; do
        info $n
        [ "$(sha "$TDIR/$n.kzb")" = "$OSHA" ] || continue
        [ "$(sha "$BK/$n.kzb")" = "$OSHA" ] && continue
        mkdir -p "$BK" || fail "cannot create $BK"
        cp "$TDIR/$n.kzb" "$BK/$n.kzb"; flush
        [ "$(sha "$BK/$n.kzb")" = "$OSHA" ] || fail "backup of $n to $BK did not verify"
        say "original saved: $BK/$n.kzb"
    done
}

# backup mode, one car (run in a subshell, so that a problem with one car does not stop the other)
backup_car() {
    check_all
    save_originals
    missing=
    for n in $NAMES; do
        info $n
        [ "$(sha "$BK/$n.kzb")" = "$OSHA" ] || missing="$missing $n"
    done
    if [ -n "$missing" ]; then
        say "FAILED: no original on the unit or the card for:$missing (the unit has a modified file)."
        say "Nothing on the unit was changed."
        exit 1
    fi
}

if [ "$MODE" = backup ] || [ "$MODE" = wifi ]; then
    good=; bad=
    for c in $CARS; do
        car $c
        there=
        for n in $NAMES; do [ -f "$TDIR/$n.kzb" ] && there=1; done
        [ -n "$there" ] || continue
        if ( backup_car ); then good="$good${good:+, }$LABEL"; else bad="$bad${bad:+, }$LABEL"; fi
    done
    [ -n "$good$bad" ] || fail "no car files in $TDIR (wrong firmware?)"
    if [ -z "$good" ]; then exit 1; fi
    if [ "$(sha "$BK/$DONOR.kzb")" != "$DSHA" ] && [ "$(sha "$TDIR/$DONOR.kzb")" = "$DSHA" ]; then
        cp "$TDIR/$DONOR.kzb" "$BK/$DONOR.kzb" 2>/dev/null; flush
        if [ "$(sha "$BK/$DONOR.kzb")" = "$DSHA" ]; then
            say "A5 wheels saved: $BK/$DONOR.kzb"
        else
            rm -f "$BK/$DONOR.kzb" 2>/dev/null
            say "note: $DONOR.kzb could not be copied (only needed for the A5 wheels)"
        fi
    fi
    for b in $BOOTS; do
        n=${b%%:*}; h=${b#*:}
        [ "$(sha "$BK/$n.canim")" != "$h" ] && [ "$(sha "$BOOTDIR/$n.canim")" = "$h" ] || continue
        cp "$BOOTDIR/$n.canim" "$BK/$n.canim" 2>/dev/null; flush
        if [ "$(sha "$BK/$n.canim")" = "$h" ]; then
            say "boot animation saved: $BK/$n.canim"
        else
            rm -f "$BK/$n.canim" 2>/dev/null
            say "note: $n.canim could not be copied (only needed for the boot animation)"
        fi
    done
    if [ "$MODE" = backup ]; then
        if [ -n "$bad" ]; then
            say "FAILED for the $bad (see above). The original files of the $good are in $BK (nothing on the unit was changed)."
            exit 1
        fi
        say "DONE: the original files of the $good are in $BK (nothing on the unit was changed)."
        exit 0
    fi
fi

# MODE wifi: the phone gets the customizer and the originals from the card, and sends back a look (or asks for the
# originals). Then this script goes on as for install or restore, with all the checks below.
if [ "$MODE" = wifi ]; then
    [ -f "$PKG/server.py" ] && [ -f "$PKG/web/index.html" ] || fail "this is not the Wi-Fi card (mod/a4carmenu/web is missing)"
    addr() { ${A4_IFCONFIG:-ifconfig} "$1" 2>/dev/null | while read -r a b rest; do [ "$a" = inet ] && { echo "$b"; break; }; done; }
    IP=$(addr uap0)
    [ -n "$IP" ] || fail "the MMI's Wi-Fi hotspot is off: switch it on, connect the phone and run this again"
    L=$CARD/a4carmenu_look
    mkdir -p "$L" && rm -f "$L"/* && can_write "$L" || fail "the card cannot be written"
    b=none
    if [ -f "$BOOTPLAY" ]; then
        b=$(sha "$BOOTPLAY")
        if [ -f "$INSTALLED" ] && grep "^BOOT $b\$" "$INSTALLED" >/dev/null 2>&1; then b=modified; else b=original; fi
    fi
    stat "BOOT $b"; mv -f "$STAT" "$L/status.txt" 2>/dev/null
    # screenshots for the Tools page, beside the server; it ends when shots.on is gone
    if [ -f "$PKG/web/shots.sh" ]; then
        echo $$ > "$L/shots.on"
        /bin/sh "$PKG/web/shots.sh" "$CARD" "$L" $$ < /dev/null > /dev/null 2>&1 &
    fi
    # port 49152: the one that Audi's firewall lets in from the hotspot
    "$mp" "$PKG/server.py" "$IP" "${A4_PORT:-49152}" "${A4_SECS:-1800}" "$PKG/web" "$BK" "$L" 2>&1 | while IFS= read -r l; do say "$l"; done
    rm -f "$L/shots.on"
    MODE=; new=
    [ -f "$L/order.txt" ] && while read -r k a b; do
        case $k in CAR) new=$a ;; DO) [ "$b" = end ] && MODE=$a ;; BSHA) BSHA=$b ;; esac
    done < "$L/order.txt"
    case $MODE in
        install) LOOK=$L ;;
        restore) ;;
        update)     # a new version of this script: a copy of update.sh changes it, then it starts again
            cp "$PKG/update.sh" "$L/update.sh" 2>/dev/null || fail "the card cannot be written"
            # one line: the shell must not read on in this file once it has been replaced
            say "--- update of the card"; if /bin/sh "$L/update.sh" "$CARD" "$mp"; then flush; exec /bin/sh "$D/custom.sh"; else exit 1; fi ;;
        reboot) flush; restart_mmi; exit 0 ;;
        *) say "Nothing was sent. Nothing on the MMI was changed."; exit 0 ;;
    esac
    case " $CARS " in *" ${new:-none} "*) ;; *) fail "unknown car in the order" ;; esac
    CAR=$new; car "$CAR"
    say "--- $MODE: $LABEL. Do not switch off."
fi

check_all
save_originals

# 3. Write them one by one.
# put FILE SHA: (into $TARGET) write FILE to a temporary name next to the target, check it, then swap it in.
# Returns non-zero (with a message in ERR) if anything fails; the target is only touched by the final mv.
put() {
    TMP=$TARGET.a4new
    rm -f "$TMP"
    cp -p "$TARGET" "$TMP" || { rm -f "$TMP"; ERR="cannot write next to $TARGET"; return 1; }   # keeps owner and mode
    tmode=$(set -- $(ls -l "$TARGET"); echo "$1")
    chmod u+w "$TMP" 2>/dev/null
    cat "$1" > "$TMP" || { rm -f "$TMP"; ERR="copy to $TMP failed"; return 1; }
    flush
    case $tmode in ??w*) ;; *) chmod u-w "$TMP" 2>/dev/null ;; esac
    [ "$(sha "$TMP")" = "$2" ] || { rm -f "$TMP"; ERR="written file did not verify"; return 1; }
    mv -f "$TMP" "$TARGET" || { rm -f "$TMP"; ERR="could not replace $TARGET"; return 1; }
    flush
    [ "$(sha "$TARGET")" = "$2" ] || { ERR="$TARGET did not verify after the swap"; return 2; }
    return 0
}

mount -uw /mnt/app 2>/dev/null || true
for n in $NAMES; do
    info $n
    source_for $n || { say "FAILED: $SRC can no longer be read. $n and the files after it were not changed."; exit 1; }
    TARGET=$TDIR/$n.kzb
    # Already right: skip.  (A restore over an original still writes: that is the test run.)
    [ "$MODE" = install ] && [ "$(sha "$TARGET")" = "$WANT" ] && { say "$n: already up to date"; continue; }
    [ "$MODE" = install ] && { mkdir -p "$BK"; ( echo "$n $WANT" >> "$INSTALLED" ) 2>/dev/null; }   # before the write
    put "$SRC" "$WANT"
    case $? in
        0) say "$n: written and checked" ;;
        1)  say "FAILED: $ERR. $n and the files after it were not changed."
            say "The MMI can be used like this. Run the script again, or use MODE restore."
            exit 1 ;;
        *)  # the swap happened but the result is wrong: put the original back straight away
            say "$ERR: putting the original back"
            RS=$PKG/$n.orig.kzb
            [ "$(sha "$RS")" = "$OSHA" ] || RS=$BK/$n.kzb
            if put "$RS" "$OSHA"; then
                say "FAILED: $n did not verify; its original is back in place."
            else
                say "FAILED: $n did not verify and putting the original back failed too ($ERR)."
                say "Do not restart the MMI: run the script again with MODE restore, or use the rescue card."
            fi
            exit 1 ;;
    esac
done

# 4. The boot animation, only if this package has one or this card installed one. A problem here never touches
# the five files above. INSTALLED has "BOOT SHA256" for ours and "BOOT_BEFORE SHA256" (or none) for what was there.
boot_ours() { [ -f "$INSTALLED" ] && grep "^BOOT $1\$" "$INSTALLED" >/dev/null 2>&1; }
boot_saved() { echo "$BK/boot_before_${1%"${1#????????}"}.canim"; }
# boot_write FILE SHA
boot_write() {
    TARGET=$BOOTPLAY
    [ -f "$TARGET" ] || ( : > "$TARGET" ) 2>/dev/null || { ERR="cannot write $TARGET"; return 1; }
    put "$1" "$2"
}
boot_back() {       # what was there before ours
    was=
    while read -r iname isha; do [ "$iname" = BOOT_BEFORE ] && was=$isha; done < "$INSTALLED"
    case $was in
        '') ERR="no record of the one before"; return 1 ;;
        none) rm -f "$BOOTPLAY"; return $? ;;
    esac
    f=$(boot_saved "$was")
    [ "$(sha "$f")" = "$was" ] || { ERR="$f is damaged or missing"; return 1; }
    boot_write "$f" "$was"
}
boot_install() {
    [ "$(sha "${LOOK:-$PKG}/boot.canim")" = "$BSHA" ] || { ERR="boot.canim on the card is damaged or missing"; return 1; }
    [ -d "${BOOTPLAY%/*}" ] || { ERR="${BOOTPLAY%/*} not found"; return 1; }
    now=none
    if [ -f "$BOOTPLAY" ]; then
        now=$(sha "$BOOTPLAY")
        [ -n "$now" ] || { ERR="the present one cannot be read"; return 1; }
    fi
    [ "$now" = "$BSHA" ] && return 0
    mkdir -p "$BK" 2>/dev/null
    if ! boot_ours "$now"; then
        if [ "$now" != none ]; then
            f=$(boot_saved "$now")
            [ "$(sha "$f")" = "$now" ] || { cp "$BOOTPLAY" "$f" 2>/dev/null; flush; }
            [ "$(sha "$f")" = "$now" ] || { ERR="the present one could not be saved to the card"; return 1; }
        fi
        ( echo "BOOT_BEFORE $now" >> "$INSTALLED" ) 2>/dev/null || { ERR="the card cannot be written"; return 1; }
    fi
    ( echo "BOOT $BSHA" >> "$INSTALLED" ) 2>/dev/null || { ERR="the card cannot be written"; return 1; }
    boot_write "${LOOK:-$PKG}/boot.canim" "$BSHA" && return 0
    e=$ERR
    [ "$now" != none ] && [ "$(sha "$BOOTPLAY")" = "$now" ] || boot_back
    ERR=$e
    return 1
}
if [ "$MODE" = install ] && [ -n "$BSHA" ]; then
    mount -uw /mnt/persist 2>/dev/null || true
    if boot_install; then say "boot animation: written and checked"; else say "boot animation: not changed ($ERR)"; fi
elif [ "$MODE" = restore ] && [ -f "$BOOTPLAY" ] && boot_ours "$(sha "$BOOTPLAY")"; then
    mount -uw /mnt/persist 2>/dev/null || true
    if boot_back; then say "boot animation: the one from before is back"; else say "boot animation: not changed ($ERR)"; fi
fi

# 5. Give the unit time to write everything to its flash memory, then restart it. Only here, after success: after FAILED the MMI must not restart.
SAVE=${A4_WAIT:-20}
say "Saving: please wait $SAVE seconds, do not restart yet."
flush; sleep "$SAVE"; flush
if [ "$MODE" = install ]; then
    say "DONE: modified $LABEL installed on all screens."
else
    say "DONE: original $LABEL in place on all screens."
fi
restart_mmi " to see it"
exit 0
