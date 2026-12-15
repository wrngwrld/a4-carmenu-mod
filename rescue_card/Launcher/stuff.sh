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

# A4 Avant car menu rescue: put Audi's original CARMENU_AU492.kzb back so the HMI boots.
# Only a file of exactly the original's size is copied; written under a temporary name first.
# Direct over /net/mmx first, then on the MMX itself; errors ignored (the MMX may keep rebooting).
echo -ne "\n--- A4 car menu rescue: restoring original CARMENU_AU492.kzb --\n" | $TEE -i -a $LOG
A4K=/mnt/app/eso/hmi/lsd/kzbs/HMISystemEvoHigh/CARMENU_AU492.kzb
A4SIZE=6339462
mount -uw /net/mmx/mnt/app 2>/dev/null
for c in ${2} /net/mmx/fs/sda0 /net/mmx/fs/sdb0; do
    A4S=$c/a4carmenu/CARMENU_AU492.orig.kzb
    [ -f "$A4S" ] || continue
    A4SZ=$(set -- $(ls -l "$A4S"); echo "$5"); [ "$A4SZ" = "$A4SIZE" ] || continue   # subshell: keeps ${2}
    cp "$A4S" /net/mmx$A4K.a4new 2>/dev/null && mv -f /net/mmx$A4K.a4new /net/mmx$A4K 2>/dev/null && break
done
on -f mmx /bin/sh -c "mount -uw /mnt/app; for c in /fs/sda0 /fs/sdb0; do S=\$c/a4carmenu/CARMENU_AU492.orig.kzb; [ -f \$S ] || continue; set -- \$(ls -l \$S); [ \"\$5\" = $A4SIZE ] || continue; cp \$S $A4K.a4new && mv -f $A4K.a4new $A4K && break; done; sync" 2>/dev/null
sync 2>/dev/null
ls -l /net/mmx$A4K* 2>&1 | $TEE -i -a $LOG

echo -ne "\n--- Load PNG to display during finalscript --\n" | $TEE -i -a $LOG
${2}/apps/showimage -load 0 ${2}/mod/images/showimage/ finalscript.png SWDL
echo -ne "\n--- Running basic backup --------------------\n" | $TEE -i -a $LOG
${2}/apps/backup -b
echo -ne "\n--- Running Launcher script -----------------\n" | $TEE -i -a $LOG
${2}/apps/launcher -all
echo -ne "\n--- Unload PNG ------------------------------\n" | $TEE -i -a $LOG
${2}/apps/showimage -unload

echo -ne "[stuffScript] Cool stuff DONE\n" | $TEE -i -a $LOG
