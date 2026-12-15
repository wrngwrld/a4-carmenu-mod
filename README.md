# A4 Avant (B9) car menu: lowered, black paint and trim

Personal mod of the MMI car menu model, **only** for `MHI2Q_ER_AUG22_P5092` (MU1329), A4 Avant (AU492).
The `.kzb` files are Audi's, so they are **not in git** (`.gitignore`). After cloning, rebuild them
from the firmware archive (see *Setup*). Keep the folder and the repo private.

![preview](preview.png)

## What's here

| Path | What |
|---|---|
| `sd_package/mod/` | M.I.B. "Run Custom Script" package: installs or restores the model |
| `rescue_card/` | SWDL rescue card for an MMI that no longer starts (see its README) |
| `files/` | `dir_AU492.json` (file directory, input for the build), `SHA256SUMS`; the `.kzb` files after setup |
| `make_files.sh` | rebuilds all `.kzb` files from the firmware archive and checks them |
| `tools/` | `qnx6_extract.py`, `build_au492_mod.py`, `render_car.py` (preview), `rim_sheet.py` (rims of all car menu files) |
| `tests/` | host tests: `test_custom_sh.sh [/bin/ksh]`, `test_rescue_block.sh` |

Changes: paint, window trim/roof rails/grille frame ("B9_Alu") black, plastic darker, rear lights
smoked, body + glass + interior about 9 cm lower (LHD and RHD Avant). Rims, wheels and the floor
reflection unchanged. 145 bytes in 23 values; size, directory and all meshes identical.

SHA-256: original `9f218ed7…be91f`, modified `b5548581…6414f` (full values in `sd_package/mod/custom.sh`).

## Setup (after cloning)

Needs `python3` and `7zz` (`brew install sevenzip`), plus the firmware archive
`MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z`.

```sh
./make_files.sh "/path/to/MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z"
```

It extracts `app.img` from the archive, takes `CARMENU_AU492.kzb` out of it, builds the modified file
with `tools/build_au492_mod.py`, checks both against `files/SHA256SUMS` and copies them into
`sd_package/` and `rescue_card/`.

To change the look, edit the values in `tools/build_au492_mod.py`, run
`python3 tools/build_au492_mod.py files/dir_AU492.json files/CARMENU_AU492.orig.kzb files/CARMENU_AU492.mod.kzb`
and update the modified file's SHA-256 in `files/SHA256SUMS` and `sd_package/mod/custom.sh` (`MOD_SHA`).

## Preview

```sh
python3 tools/render_car.py files/dir_AU492.json OBJ_DIR files/CARMENU_AU492.orig.kzb files/CARMENU_AU492.mod.kzb preview.png
```

Renders stock and modified side by side (3/4 front, side, 3/4 rear) from the files themselves: material
values, textures, reflection maps, the car menu's lights and the ride height come from each `.kzb`; the
shading is a per-pixel port of the MMI's own shaders stored in the file. Not the MMI pixel for pixel (own
camera angles; cubemap face layout and glass blending inferred). `SS=3` for smoother edges (default 2).
Needs numpy and Pillow. `OBJ_DIR`: the meshes as OBJ, made with `kzb_extract.py` from Toprr's repo (linked
below) on `CARMENU_AU492.kzb`.

`tools/rim_sheet.py` renders the rim of every car menu file in the firmware (scratch paths inside;
it was a one-off check). Result: only the A4 files share our rim; the A5 rim fits our wheel mesh, the
Q-model rims are bigger. Decision: keep the stock rims (low risk).

## Tests

```sh
tests/test_custom_sh.sh /bin/ksh     # install script against a fake card and unit file
tests/test_rescue_block.sh           # rescue card block against a fake /net/mmx
```

Both need the `.kzb` files (run setup first).

## Install

Before anything else: prepare the rescue card (`rescue_card/README.md`).

1. Put `sd_package/mod/` on the M.I.B. SD card: in MIB Updater pick `sd_package` as the source (it
   shows as *Car menu* with a mode switch), or copy it in Finder, replacing `custom.sh` and `command.sh`.
   This swaps out the CarPlay package on the card for now; the CarPlay mod on the car is not affected.
2. `mod/a4carmenu/MODE` must say `restore` for the first run: a **test run** that writes the original
   over itself. It proves the script, the backup and the write path without changing anything.
   (MIB Updater: the mode switch. By hand: edit the file in TextEdit, plain text, one word.)
3. Engine running or a charger on. Phone unplugged.
   Green Engineering Menu -> m.i.b. -> Advanced Settings -> **Run Custom Script**.
   Expected: `unit file: original`, `original saved to …/a4carmenu_backup/…`, `DONE: original car menu model in place.`
4. Set `MODE` to `install`, run it again. Expected: `DONE: modified car menu model installed.`
5. Restart the MMI, open the car menu.

Every run appends to `a4carmenu_log.txt` on the card; the unit's own original is kept in
`a4carmenu_backup/` on the card.

The script refuses (and changes nothing) if the file on the MMI is neither the original nor the
modified one, or if a file on the card is damaged.

## Undo

- `MODE` = `restore`, Run Custom Script, restart the MMI.
- MMI does not start: rescue card.
- Last resort: a full firmware reflash through SWDL restores everything (CarPlay mod needs reinstalling).

## Format notes

Material property ids (car_cubeMapShader): 0x728 Diffuse, 0x20 Ambient, 0x733 SpecularColor,
0x734 SpecularExponent, 0x72f CubemapColor, 0x97 ReflectionAdjustment.
Node transform: 0x6b2 = [flags, sx, sy, sz, rx, ry, rz, tx, ty, tz]; 0x6ba/0x6bb/0x6bc = translation x/y/z.
KZB format and tools: https://github.com/Toprr/audi-a6-a7-c7-mib2-high-diy-info-database-carplay-cockpit-overlay-vehicle-data-3d-car-model-kzb-mods (GPL-3.0)
