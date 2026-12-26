# Rescue card: MMI stuck on the Audi logo after installing the car files

Use this only if the MMI no longer starts (logo over and over, Green Engineering Menu unreachable).
It puts Audi's original car files (`MAINWIZARD`, `CARMENU`, `MEKKA_COMPASS`, `OPS`, `ARA`, all `_AU492.kzb` for the A4 Avant; other cars have another code) back through the MMI's software-update mode, which runs
even when the normal MMI does not. The same method is used by the rescue card of another M.I.B.-based mod,
where it was confirmed on a car; this card itself has not had to be used yet.
A boot animation that is not one of Audi's is replaced by Audi's black one, which the MMI has in its firmware (no file
needed on the card). The background of the menus is put back if Audi's is on the card. This also replaces boot animations from other mods. It touches nothing else (other mods stay installed).

## Prepare (now, before installing anything)

1. A FAT32 SD card with **M.I.B. 3.7.1** on it as usual
   (https://github.com/Mr-MIBonk/M.I.B._More-Incredible-Bash/releases/tag/V3.7.1).
2. Copy this folder's contents over the card root, replacing existing files:
   - `Swdlautorun.txt` -> card root (empty file; it switches on SWDL autorun)
   - `Launcher/stuff.sh` -> replaces M.I.B.'s `Launcher/stuff.sh` (M.I.B. 3.7.1's own script with one
     block added at the start)
   - a folder `a4carmenu/` in the card root with Audi's five original files, named exactly:
     `MAINWIZARD_AU492.orig.kzb`, `CARMENU_AU492.orig.kzb`, `MEKKA_COMPASS_AU492.orig.kzb`,
     `OPS_AU492.orig.kzb`, `ARA_AU492.orig.kzb`. Another car: the same names with its code
     (sedan `AU491`, allroad `AU496` with `OPS_AU492`, A5 `AU493` `AU494` `AU495`, Q2 `AU276` without `ARA`, Q5 `AU426`, Q7 `AU736`). Several cars' files can be on it.
     From the installer's backup (`a4carmenu_backup/` on your M.I.B. card, made with `MODE` = `backup`):
     copy the five files and add `.orig` before `.kzb` (`CARMENU_AU492.kzb` -> `CARMENU_AU492.orig.kzb`).
     Only if you installed coloured light with v1.5-beta5: `menu_background.png` from the same backup too, under that name.
     If you built from the firmware archive (`make_files.sh`), `rescue_card/a4carmenu/` already has them.
     The card checks each file's size before using it; a wrong file is skipped.
3. Keep this card separate from your normal M.I.B. card, labelled.

## Use

1. Battery off.
2. Insert the rescue card.
3. Battery on.
4. Ignition on, or start the engine.
5. Wait. The screen may go logo -> black -> logo a few times; a hard reset with the button combination
   may be needed.
6. The red SWDL menu appears. Press **Continue**, then **Cancel**, and remove the card.
7. The MMI starts normally, with the original car on all screens.
