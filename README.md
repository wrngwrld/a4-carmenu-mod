# A4 Avant (B9) on the MMI screens: lowered, black paint and trim

Personal mod of the MMI car menu model, **only** for `MHI2Q_ER_AUG22_P5092` (MU1329), A4 Avant (AU492).
The `.kzb` files are Audi's, so they are **not in git** (`.gitignore`). After cloning, rebuild them
from the firmware archive (see *Setup*). Keep the folder and the repo private.

![In the car: main menu and drive select](screens.jpg)

In the car, version 3 (version 4 adds black window trim and rings, gunmetal rims). Stock against modified on more screens, drawn from the files: [preview.png](preview.png)
(see *Preview*).

| Screen | File | What |
|---|---|---|
| Car menu, Audi drive select | `CARMENU_AU492.kzb` | 3D model |
| Main menu | `MAINWIZARD_AU492.kzb` | picture, also lowered, black rings |
| Navigation compass | `MEKKA_COMPASS_AU492.kzb` | picture |
| Parking aid | `OPS_AU492.kzb` | 3 pictures from above (the tiny cars in the parking icons stay silver) |
| Trailer assist | `ARA_AU492.kzb` | picture |

The virtual cockpit is a separate unit with its own firmware; nothing here changes it.

## What's here

| Path | What |
|---|---|
| `sd_package/mod/` | M.I.B. "Run Custom Script" package: installs or restores the model |
| `rescue_card/` | SWDL rescue card for an MMI that no longer starts (see its README) |
| `files/` | `dir_AU492.json` (file directory, input for the build), `SHA256SUMS`; the `.kzb` files after setup |
| `make_files.sh` | rebuilds all `.kzb` files from the firmware archive and checks them |
| `tools/` | `qnx6_extract.py`, `build_au492_mod.py` (3D model), `build_images_mod.py` (pictures), `render_screens.py` and `render_car.py` (preview), `rim_sheet.py` (rims of all car menu files) |
| `web/` | customizer: colour, trim, rims, ride height in the browser, makes an SD card package (see *Customizer*) |
| `tests/` | host tests: `test_custom_sh.sh [/bin/ksh]`, `test_rescue_block.sh`, `test_web_build.mjs`, `test_web_package.sh` |

3D model: the headlights are painted in the same texture and share the paint's material, so the material
stays bright and the body, grille frame and roof rails are made black in the texture (`AU492_Atlas_BW.png`).
Black optic: rings, badges, window trim and roof rails share the `B9_Alu` material, made gloss black (it
reflected at full strength). Rims gunmetal with polished spoke faces (`B9_rim` reflection lower, texture dark
except the brightest faces); stock rim design. Gloss: studio reflection images with steep edges. Rear lights
brighter, grey haze on the glass removed, glass more opaque, body + glass + interior about 9 cm lower (LHD and
RHD). Tyres and the floor reflection unchanged. Pictures: same size, colour type and byte length as Audi's (padded with an ignorable
PNG chunk). File sizes and directories are identical in all files.

SHA-256 of all files: `files/SHA256SUMS` and `sd_package/mod/custom.sh`.

## Setup (after cloning)

Needs `python3` with numpy and Pillow 11.3.0, and `7zz` (`brew install sevenzip`), plus the firmware archive
`MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z`.

```sh
./make_files.sh "/path/to/MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z"
```

It extracts `app.img` from the archive, takes the five `.kzb` files out of it, builds the modified ones,
checks them against `files/SHA256SUMS` and copies them into `sd_package/` and `rescue_card/`.

To change the look, edit `tools/build_au492_mod.py` or `tools/build_images_mod.py`, rebuild, and update the
SHA-256 in `files/SHA256SUMS` and `sd_package/mod/custom.sh` (`MSHA`; add the previous value to `OLD`, or
the script refuses to update a car that has it).

## Preview

```sh
python3 tools/render_screens.py OBJ_DIR preview.png
```

Stock and modified side by side: the main menu pictures, and the 3D model with the cameras, lights and car
position of the drive select and car menu scenes. Material values, textures and reflection maps come from each
`.kzb`; the shading (`tools/render_car.py`) is a per-pixel port of the MMI's own shaders. Not the MMI pixel for
pixel: the MMI moves the point the reflections are calculated from while running (`ReflectionAdjustment`), here it
is the camera; cubemap face layout and glass blending are inferred.
Needs numpy and Pillow. `OBJ_DIR`: the meshes as OBJ, made with `kzb_extract.py` from Toprr's repo (linked
below) on `CARMENU_AU492.kzb`.

`tools/rim_sheet.py` renders the rim of every car menu file in the firmware (scratch paths inside;
it was a one-off check). Result: only the A4 files share our rim; the A5 rim fits our wheel mesh, the
Q-model rims are bigger. Decision: keep the stock rims (low risk).

## Customizer

`web/` is a static page that does what the two build scripts do, with choices: paint colour and gloss, black
optic (rings, badges, window trim, roof rails, grille frame), rim finish, how much lower (0 to 11 cm), window
tint and rear light brightness. It shows the MMI's own 3D model (WebGL, a port of the MMI's shaders with the
drive select and car menu camera and lights) and all pictures while you choose, then builds a zip with
`mod/` for the M.I.B. card: the five files plus this repo's installer with the new checksums.

```sh
python3 -m http.server 8000          # from the repo root, then open http://localhost:8000/web/
```

It needs Audi's five original files: drop them in (the installer's backup `a4carmenu_backup/` on the card,
or `files/*.orig.kzb`; *Load from this repo* appears when served from a clone with `files/`). They are
recognised by SHA-256, kept in the browser (IndexedDB) and never uploaded; the page contains no Audi data
(`web/data/au492.json` is checksums, offsets and sizes, made by `tools/make_web_data.py`).

The installer of a customizer package is `sd_package/mod/custom.sh` with the new checksums; the repo's own
version goes to its accepted list. The card also remembers every file it installed
(`a4carmenu_backup/installed_sha256.txt`), so switching colours needs no restore in between.

Limits: Audi painted the headlights into the body texture and they share the paint's material, so in the 3D
model a coloured paint tints the LED strips a little (the pictures are not affected). Pictures must keep their
exact byte length: busier colours can need coarser colour steps in the small parking aid and trailer assist
pictures (the build log says so). With the defaults the page gives version 4, except that the main menu
wheels follow the rim choice.

## Tests

```sh
tests/test_custom_sh.sh /bin/ksh     # install script against a fake card and unit file
tests/test_rescue_block.sh           # rescue card block against a fake /net/mmx
node tests/test_web_build.mjs        # customizer build (defaults) against files/*.mod.kzb
tests/test_web_package.sh /bin/ksh   # a customizer package (red, black rims, 6 cm) with the real installer
```

All need the `.kzb` files (run setup first); the last two need Node.

## Install

Before anything else: prepare the rescue card (`rescue_card/README.md`). A card made before the main menu was
included restores only the car menu file: copy `rescue_card/` onto it again.

1. Put `sd_package/mod/` on the M.I.B. SD card: in MIB Updater pick `sd_package` as the source (it
   shows as *Car menu* with a mode switch), or copy it in Finder, replacing `custom.sh` and `command.sh`.
   This swaps out the CarPlay package on the card for now; the CarPlay mod on the car is not affected.
2. `mod/a4carmenu/MODE` must say `restore` for the first run: a **test run** that writes the original
   over itself. It proves the script, the backup and the write path without changing anything.
   (MIB Updater: the mode switch. By hand: edit the file in TextEdit, plain text, one word.)
3. Engine running or a charger on. Phone unplugged.
   Green Engineering Menu -> m.i.b. -> Advanced Settings -> **Run Custom Script**.
   Expected: `original saved: …` for each new file, then `DONE: original car in place on all screens.`
4. Set `MODE` to `install`, run it again. Expected: `DONE: modified car installed on all screens.`
5. Restart the MMI, open the car menu.

Every run appends to `a4carmenu_log.txt` on the card; the unit's own originals are kept in
`a4carmenu_backup/` on the card.

The script refuses (and changes nothing) if any file on the MMI is neither the original nor one of
our modified ones, or if a file on the card is damaged.

## Undo

- `MODE` = `restore`, Run Custom Script, restart the MMI.
- MMI does not start: rescue card.
- Last resort: a full firmware reflash through SWDL restores everything (CarPlay mod needs reinstalling).

## Format notes

Material property ids (car_cubeMapShader): 0x728 Diffuse, 0x20 Ambient, 0x733 SpecularColor,
0x734 SpecularExponent, 0x72f CubemapColor, 0x97 ReflectionAdjustment.
Node transform: 0x6b2 = [flags, sx, sy, sz, rx, ry, rz, tx, ty, tz]; 0x6ba/0x6bb/0x6bc = translation x/y/z.
KZB format and tools: https://github.com/Toprr/audi-a6-a7-c7-mib2-high-diy-info-database-carplay-cockpit-overlay-vehicle-data-3d-car-model-kzb-mods (GPL-3.0)
