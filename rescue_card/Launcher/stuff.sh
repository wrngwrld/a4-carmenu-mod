#!/bin/ksh

# change this file to run any command, script or binary from SD
# no need to touch metainfo2.txt as this is outside of its reach
# final script run time is set to 300s in metainfo2.txt
# if you need more time extend FinalScriptMaxTime = XX
# add echo to output debugging information to RCC log on UART

. /net/mmx/fs/sda0/config/BASICS

echo -ne "[stuffScript] Cool stuff found and executing...\n" | $TEE -i -a $LOG

export GEM=1
export SWDLAUTORUN=1 # allows Swdlautorun.txt in root of SD during SWDL process

# A4 Avant car menu rescue (and the other cars): put Audi's original .kzb files back so the HMI boots: those that are on
# this card.
# Only files of exactly the original's size are copied; written under a temporary name first.
# Direct over /net/mmx first, then on the MMX itself; errors ignored (the MMX may keep rebooting).
echo -ne "\n--- A4 car menu rescue: restoring the original car files --\n" | $TEE -i -a $LOG
A4D=/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh
A4LIST="MAINWIZARD_AU492:1539571 CARMENU_AU492:6339462 MEKKA_COMPASS_AU492:125906 OPS_AU492:732139 ARA_AU492:1077474 MAINWIZARD_AU491:1536667 CARMENU_AU491:5840283 MEKKA_COMPASS_AU491:125261 OPS_AU491:739628 ARA_AU491:1076515 MAINWIZARD_AU496:1539166 CARMENU_AU496:6370166 MEKKA_COMPASS_AU496:126089 ARA_AU496:1081447 MAINWIZARD_AU493:1545883 CARMENU_AU493:5637170 MEKKA_COMPASS_AU493:127580 OPS_AU493:747017 ARA_AU493:858993 MAINWIZARD_AU494:1545522 CARMENU_AU494:5364825 MEKKA_COMPASS_AU494:127150 OPS_AU494:744429 ARA_AU494:858993 MAINWIZARD_AU495:1544271 CARMENU_AU495:5845790 MEKKA_COMPASS_AU495:98293 OPS_AU495:733926 ARA_AU495:858993 MAINWIZARD_AU276:1410330 CARMENU_AU276:5861565 MEKKA_COMPASS_AU276:123447 OPS_AU276:743219 MAINWIZARD_AU426:1382331 CARMENU_AU426:7107914 MEKKA_COMPASS_AU426:125789 OPS_AU426:751080 ARA_AU426:1021420 MAINWIZARD_AU736:1397493 CARMENU_AU736:6385177 MEKKA_COMPASS_AU736:126858 OPS_AU736:734317 ARA_AU736:1074758"
mount -uw /net/mmx/mnt/app 2>/dev/null
for f in $A4LIST; do
    A4N=${f%%:*}; A4SIZE=${f##*:}; A4K=$A4D/$A4N.kzb
    for c in ${2} /net/mmx/fs/sda0 /net/mmx/fs/sdb0; do
        A4S=$c/a4carmenu/$A4N.orig.kzb
        [ -f "$A4S" ] || continue
        A4SZ=$(set -- $(ls -l "$A4S"); echo "$5"); [ "$A4SZ" = "$A4SIZE" ] || continue   # subshell: keeps ${2}
        cp "$A4S" /net/mmx$A4K.a4new 2>/dev/null && mv -f /net/mmx$A4K.a4new /net/mmx$A4K 2>/dev/null && break
    done
done
on -f mmx /bin/sh -c "mount -uw /mnt/app; for f in $A4LIST; do N=\${f%%:*}; Z=\${f##*:}; K=$A4D/\$N.kzb; for c in /fs/sda0 /fs/sdb0; do S=\$c/a4carmenu/\$N.orig.kzb; [ -f \$S ] || continue; set -- \$(ls -l \$S); [ \"\$5\" = \$Z ] || continue; cp \$S \$K.a4new && mv -f \$K.a4new \$K && break; done; done; sync" 2>/dev/null
# The boot animation: if it is not one of Audi's (by size), Audi's own black one from the firmware takes its place.
A4B='A=$P/mnt/app/eso/hmi/splashscreen; [ -d $A ] || A=$P/eso/hmi/splashscreen; B=$P/mnt/persist/var/splash.canim; K=$A/animated_black_800_480.canim
z() { set -- $(ls -l "$1" 2>/dev/null); echo "${5:-none}"; }
if [ -f $B ] && [ "$(z $K)" = 40 ]; then
    n=$(z $B); for a in $A/*.canim; do [ "$(z $a)" = "$n" ] && n=audi && break; done
    [ $n = audi ] || { mount -uw $P/mnt/persist; cp $K $B.a4new && mv -f $B.a4new $B; }
fi'
( P=/net/mmx; eval "$A4B" ) 2>/dev/null
on -f mmx /bin/sh -c "P=; $A4B; sync" 2>/dev/null
# The background of the menus, if Audi's is on this card (menu_background.png, from the installer's backup).
A4M='M=$P/mnt/app/eso/hmi/lsd/images/HMISystemEvoHigh/27.png
for c in $C; do
    S=$c/a4carmenu/menu_background.png; [ -f "$S" ] || continue
    set -- $(ls -l "$S"); [ "$5" = 163230 ] || continue
    cp "$S" $M.a4new && mv -f $M.a4new $M && break
done'
( P=/net/mmx; C="${2} /net/mmx/fs/sda0 /net/mmx/fs/sdb0"; eval "$A4M" ) 2>/dev/null
on -f mmx /bin/sh -c "P=; C='/fs/sda0 /fs/sdb0'; $A4M; sync" 2>/dev/null
sync 2>/dev/null
ls -l /net/mmx/mnt/persist/var/splash.canim 2>&1 | $TEE -i -a $LOG
ls -l /net/mmx$A4D/*_AU*.kzb* 2>&1 | $TEE -i -a $LOG

echo -ne "\n--- Load PNG to display during finalscript --\n" | $TEE -i -a $LOG
${2}/apps/showimage -load 0 ${2}/mod/images/showimage/ finalscript.png SWDL
echo -ne "\n--- Running basic backup --------------------\n" | $TEE -i -a $LOG
${2}/apps/backup -b
echo -ne "\n--- Running Launcher script -----------------\n" | $TEE -i -a $LOG
${2}/apps/launcher -all
echo -ne "\n--- Unload PNG ------------------------------\n" | $TEE -i -a $LOG
${2}/apps/showimage -unload

echo -ne "[stuffScript] Cool stuff DONE\n" | $TEE -i -a $LOG
