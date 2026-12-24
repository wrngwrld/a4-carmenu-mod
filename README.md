# Audi A4, A5, Q2, Q5 and Q7: your own car on the MMI screens

Changes how the car looks on the MMI screens: paint colour, black optic trim, rim design, ride height,
window tint. Audi's car model in the MMI is silver, at standard height. With this, it can look like
yours, for example (an A4 Avant) gloss black, black optic, the A5's rims and lowered:

![Screenshots from the car: main menu and drive select](screens.jpg)

## 📱 Design your car on your phone, tap once, and the MMI wears it

Set it up once. From then on: **no computer, no carrying SD cards around, no app.** The MMI itself opens the customizer
on your phone, over the car's own Wi-Fi:

![On the phone: enter the PIN from the MMI, design the car in 3D, tap Install, done](wifi.jpg)

1. Leave the SD card in the car and start the script. The MMI shows an address and a PIN.
2. Open the address on your phone. **The customizer comes straight from your car, with your car's own files already in it.**
3. Pick paint, rims, ride height, tint and boot animation on the MMI's real 3D model.
4. Tap **Install on the MMI**. Your phone builds the new files and sends them over; the MMI checks every one of them,
   installs them and **restarts by itself, in your new look.**

Changed your mind? Do it again from the driver's seat, as often as you like, or tap *Put Audi's originals back*. And when
there is a new version of this project, the page offers it: **the phone downloads the update and puts it on the SD card in
the car.**

The **Tools** page (link at the top) takes screenshots of the MMI, shows and downloads them and the logs, says what is
installed, makes a report for an issue, and restarts the MMI. No internet
in your garage? Download the Wi-Fi card's zip of the new version at home; Tools puts it on the card.

Tried in a car: A4 Avant, iPhone, from the PIN to the restart. It is as careful as the installer on the SD card, because it is the
same one: nothing is written unless every file has arrived whole and the MMI's own files are safely copied. Without the PIN
nobody gets in. [How to set it up](#the-easy-way-from-your-phone) · [How it works inside](wifi_card/README.md)

## What changes

Which cars, all with the same firmware:

| Car | Code | State |
|---|---|---|
| **A4 Avant** (B9) | `AU492` | tried in a car |
| A4 sedan (B9) | `AU491` | not tried in a car yet |
| A4 allroad (B9) | `AU496` | not tried in a car yet |
| A5 Sportback, Coupé, Cabriolet (F5) | `AU493`, `AU494`, `AU495` | not tried in a car yet |
| Q2 | `AU276` | not tried in a car yet |
| Q5 (FY), Q7 (4M) | `AU426`, `AU736` | not tried in a car yet; not the plug-in hybrids (e-tron): they have a car menu file of their own |

S line and RS4 bumpers are made for the A4 Avant and the sedan only; everything else is there for every car, also Audi's rims of the other cars.
**If you try a car that nobody has tried yet, please [tell us how it went](https://github.com/wrngwrld/mmi-car-customizer/issues).**

It changes five files of the MMI's user interface: the 3D model (car menu, Audi drive select) and the pictures
of the car on four other screens. If you choose it, it also replaces the boot animation. Nothing else is changed: no coding, no adaptations, no other software.

| Screen | File on the MMI | What changes |
|---|---|---|
| Car menu, Audi drive select | `CARMENU_AU492.kzb` | 3D model: paint, trim, rims, ride height, glass |
| Main menu | `MAINWIZARD_AU492.kzb` | picture, drawn from the 3D model: everything as in the car menu |
| Navigation compass | `MEKKA_COMPASS_AU492.kzb` | picture, drawn from the 3D model |
| Parking aid | `OPS_AU492.kzb` | 3 pictures from above, drawn from the 3D model (the tiny cars in the parking icons stay silver) |
| Trailer assist | `ARA_AU492.kzb` | picture: the car drawn from the 3D model, the floor is Audi's |
| Boot animation (optional) | `/mnt/persist/var/splash.canim` | the car drawn from the 3D model: paint, trim, wheels, ride height, window tint |

The files are the Avant's; every car has its own with its code instead of `AU492`. The allroad shares the Avant's parking aid, the Q2 has no trailer assist.

The virtual cockpit (the screen behind the steering wheel) is a separate unit with its own software and is
**not** changed.

## Before you start: read this

- **Unofficial, at your own risk.** Not made, checked or supported by Audi or Volkswagen. Changing files on
  the MMI can, in the worst case, leave it unable to start until it is repaired (see *If something goes
  wrong*). Read the whole guide first.
- **Only this exact software:** MMI **MIB2 High (MHI2Q)** with firmware
  **`MHI2Q_ER_AUG22_P5092_MU1329`**, in one of the cars listed above, left- or right-hand drive.
  Other firmware versions or models have different files. The installer checks every file by its SHA-256
  checksum before it changes anything and stops, without changing anything, if a single file is not
  exactly the expected one. That check is the guarantee that it only runs where it was made for.
  **Different car or firmware?** Run only the backup step (step 2). It changes nothing; it lists the
  checksums of the files in `a4carmenu_log.txt` on the card. Post them in a
  [new issue](https://github.com/wrngwrld/mmi-car-customizer/issues/new?template=my-car.yml) to find out
  whether your car can be supported.
- **Audi's files are not in this repository.** They are Audi's copyright. You use the ones from your own
  car (the installer can copy them to the SD card for you, see step 2) or from the firmware archive.
- **You need M.I.B.** ("More Incredible Bash", https://github.com/Mr-MIBonk/M.I.B._More-Incredible-Bash) on an
  SD card and access to the Green Engineering Menu. Setting that up is described by M.I.B., not here.
- **Not affiliated** with Audi, Volkswagen, M.I.B. or anyone else.

## How it works, in short

1. The installer (`sd_package/mod/`, in each release as `a4carmenu-sd-card-….zip`) is a script for M.I.B.'s *Run Custom Script*. It can copy the MMI's original files to
   the SD card (`backup`), install modified files (`install`), and put the originals back (`restore`).
2. `web/` is the **customizer** (online at https://wrngwrld.github.io/mmi-car-customizer/): a web page that runs in your browser. You load the original files,
   choose the look while watching a preview of the MMI's real 3D model and pictures, and it makes a zip
   for the SD card.
3. `wifi_card/` joins the two: installer and customizer on one SD card that stays in the car, used from your phone.
4. `rescue_card/` is a second SD card that puts the original files back even if the MMI no longer starts.

What the installer does to stay safe:

- It checks **all five** files on the MMI and on the card before it touches anything. Each file on the
  MMI must be exactly Audi's original or exactly a file this project made (by SHA-256). Anything else:
  it stops, changes nothing, and says why.
- Before the first change it copies the MMI's own original files to the card (`a4carmenu_backup/`).
- It writes each file to a temporary name next to the real one, checks it, and only then swaps it in.
  If the result does not check out, it puts the original back straight away.
- Every run is logged to `a4carmenu_log.txt` on the card.
- It remembers on the card what it installed (`a4carmenu_backup/installed_sha256.txt`), so you can switch
  from one look to another without restoring in between.

## The easy way: from your phone

You need: your M.I.B. SD card, a phone, and the car with the engine running or a battery charger connected. A computer only
once, to prepare the two SD cards.

1. From [**Releases**](https://github.com/wrngwrld/mmi-car-customizer/releases/latest) (v1.3 or later) download
   `a4carmenu-wifi-card-….zip`, unzip it and copy the **contents** of its `mod` folder into the `mod` folder on the M.I.B. card
   (replace files when asked).
2. In the car: switch on the MMI's Wi-Fi hotspot and connect your phone to it. Card in, Green Engineering Menu → **m.i.b.** →
   **Advanced Settings** → **Run Custom Script** (older M.I.B.: *Run individual script*).
3. The script first copies the original files of the A4 to the card (a minute or two, only the first time). Then it shows an
   address, `http://10.173.189.1:49152` on the car it was tried in, and a PIN. Nothing on the MMI has been changed so far.
4. **Another car than an A4 Avant or sedan?** Go on to step 5 and choose your car on the page: that copies its original files to the card.
   **The first time, stop there and make the [rescue card](#3-make-the-rescue-card-do-not-skip)** with the files that are now in
   `a4carmenu_backup/`. Then start the script again.
5. Open the address on your phone, with the `http://` and the number at the end, and enter the PIN. If the phone complains that
   this Wi-Fi has no internet: stay connected.
6. Choose your car and your look, tap **Install on the MMI** and leave the page open until it says *Your look is on its way*.
   Building takes the phone two to three minutes there (Safari runs pages from the MMI without its fast mode); the bar shows how far it is.
7. Watch the MMI: `written and checked` for every file, 20 seconds of saving, `DONE`, restart. If it says `FAILED`, do not
   restart; read the message (see *If something goes wrong*).

The page stays open for 30 minutes at most; after that, start the script again.

## Step by step

The way with a computer: the customizer in its browser makes a package for the SD card.

You need: a computer (macOS, Linux or Windows) with a current **Chrome, Edge, Safari or Firefox**; your M.I.B. SD card; the car with the engine running or a battery charger connected (the MMI
must not switch off during a run); about 30 minutes.

### 1. Download the latest release

From [**Releases**](https://github.com/wrngwrld/mmi-car-customizer/releases/latest) download these two zips and
unzip them:
- `a4carmenu-sd-card-….zip`: the installer for your M.I.B. card.
- `a4carmenu-rescue-card-….zip`: the rescue card (step 3).

Neither contains Audi's files.

### 2. Copy the original files from your car (backup mode)

1. On the M.I.B. SD card there is a folder `mod`. Copy the **contents** of the `mod` folder from
   `a4carmenu-sd-card-….zip` into it: `command.sh`, `custom.sh` and the folder `a4carmenu`. If it asks, replace `command.sh` and
   `custom.sh` (other mods that use these two files, such as a CarPlay activation script, are replaced on
   the **card** only; what they installed on the car stays).
2. `mod/a4carmenu/MODE` already says `backup`. (To change it later: open it with a plain text editor,
   TextEdit: *Format* → *Make Plain Text*, Windows: Notepad, and make it say exactly one word.)
3. In the car: engine running (or a charger on), phone unplugged, card in the MMI's SD slot that M.I.B. uses.
4. Green Engineering Menu → **m.i.b.** → **Advanced Settings** → **Run Custom Script**.
   (Older M.I.B. releases, up to 3.7.1, call it *Run individual script*; both work.)
5. Wait for `DONE: the original files of the A4 Avant, A4 sedan, … are in …/a4carmenu_backup`: every MMI has the files of all cars, so it copies them all (about 90 MB, a few minutes). Nothing on the MMI was changed.
   Every MMI with this firmware has the files of both cars, and both are copied (the script cannot tell which one it is in).
   It also copies `CARMENU_AU493.kzb`, the A5 Sportback's car menu file that every MMI with this firmware
   has (`A5 wheels saved: …`): the customizer takes the A5 rim design from it. It is only read, never changed.
   The boot animations (`A4_avant_NavigationPlus.canim`, `A4_avant_quattro_NavigationPlus.canim`, for the sedan without `avant_`)
   are copied as well, for the customizer's boot animation.
   If it says `FAILED`, read the line before it; it tells you what is wrong. The most likely: your
   firmware is a different version, so these files do not fit your car.
6. Take the card out and put it in your computer. Keep `a4carmenu_backup/` safe (copy it to your computer
   too): it is Audi's original files from your car.

### 3. Make the rescue card (do not skip)

It puts the original files back if the MMI does not start any more. Make it now, while everything works:
unzip `a4carmenu-rescue-card-….zip` and follow its `README.md` (also here:
[`rescue_card/README.md`](rescue_card/README.md)). It needs a second SD card and your car's five files from step 2.

### 4. Choose your look in the customizer

![The customizer: 3D preview of the car on the left, settings on the right](customizer.jpg)

1. Open **https://wrngwrld.github.io/mmi-car-customizer/** in your browser.

   Or run it from a copy of this repository: open a terminal in its folder, start a small local web
   server with `python3 -m http.server 8000` (Windows: `py -m http.server 8000`), leave it running and open
   **http://localhost:8000/web/**. Both are the same page.
2. The page runs entirely in your browser.
3. **1 Audi's original files:** choose your car at the top, then choose or drop the files from the
   card's `a4carmenu_backup/`: all of them, or only your car's five `.kzb`, `CARMENU_AU493.kzb` for the A5 rim design and its
   two `.canim` for the boot animation.
   Each one gets a ✓ when it is recognised (by its checksum; names do not matter). They stay on your
   computer: the page does not upload anything. The browser keeps them for the next visit.
   The button below the preview saves what it shows as a picture to share.
4. **2 Look:** paint (presets or any colour), gloss, black optic, rim design (Audi's of every car, or four own ones) and size,
   track width, how much lower, window tint, boot animation (left as it is unless you choose one). The 3D preview shows the drive select and car menu views, or turn the car freely; hold
   **Hold: stock** to compare with Audi's original. Below are the pictures of the other screens.
5. **3 SD card package:** *Build package* (a few seconds on a computer, about half a minute on a phone), then *Download zip*.

### 5. Install

1. Unzip the download. It contains a folder `mod`.
2. Copy the **contents** of that `mod` folder into the `mod` folder on the M.I.B. card (replace files when
   asked; this replaces the files from step 2). `mod/a4carmenu/MODE` already says `install`.
3. In the car, as in step 2: engine running, Green Engineering Menu → m.i.b. → Advanced Settings →
   Run Custom Script.
4. Expected: one line per file (`… written and checked`), 20 seconds in which it saves (do not restart yet), then
   `DONE: modified A4 Avant installed on all screens.` (or `A4 sedan`)
5. The MMI restarts by itself. If it does not within a minute: press and hold the volume knob (on/off) until it does.
6. Open the car menu (CAR button), the main menu and drive select.

**If it says `FAILED`:** do not restart the MMI. Read the message. The script stops before it changes
anything when a check fails; if a write fails halfway, the file it was writing is put back and the files
after it are not touched. Run it again, or switch to `restore` (below).

To change the look later: make a new package in the customizer and install it the same way. No restore
needed in between.

## Undo

- **Normal way:** set `mod/a4carmenu/MODE` on the card to `restore`, Run Custom Script; the MMI restarts by itself, or hold the volume knob.
  It uses the originals in the package or the card's `a4carmenu_backup/`. A boot animation from the customizer is
  replaced by the one that was there before (saved on the card as `a4carmenu_backup/boot_before_….canim`).
- **The MMI does not start any more** (Audi logo over and over): the rescue card (step 3).
- **Last resort:** a full firmware update of the MMI through its software update mode (SWDL) restores
  everything; other mods would have to be installed again.

## Limits

- **Rim designs:** Audi's A4 rim or the A5's (tyre and rim taken from the A5 Sportback's file of the same
  firmware). Audi's main menu picture shows the A5 rim on the A4 as well; the customizer puts the chosen design there. The Q models'
  rims do not fit the wheel mesh.
- **Own designs:** a five Y-spoke wheel (polished on black), a five-spoke rotor (matt grey, polished ends), five twin
  spokes (polished and grey) and ten Y-spokes (matt silver), modelled for this project. They need no extra file.
- **Rim size:** 17 to 23 inch (Q2 to 22, Q5 and Q7 to 24) for every design, Audi's too (as they come, those are about 19 inch in the model). The
  tyre's side wall gets taller or flatter; its outside stays, so the car keeps its height.
- **Boot animation:** Audi's animation with your paint, black optic, ride height and window tint, with the lettering *A4* or
  *A4 quattro*. If the MMI shows no animation at the moment, it may show this one. The rescue card replaces it
  with Audi's black one.
  Changing the start-up screen's coding can bring back Audi's. Tried in a car with both letterings.
- The pictures (main menu, compass, parking aid, trailer assist) have their light baked in: the gloss does not change
  them. The paint only goes on the painted panels (`NOT_PAINT` in `web/js/build.js`).
- Every paint is made the same way: it is in the body texture, so that the headlights and reflections, which share
  its material, stay white. Coloured paints need a colour version of Audi's grey texture for that. Tried in a car
  in blue. Black, silver and white keep a grey one.
- The pictures must keep their exact size in bytes (the MMI's file index is not rewritten). Busy colours
  can need slightly coarser colour steps in the small parking aid and trailer assist pictures; the build
  log says when.
- The preview is the MMI's own model, materials, reflection images, lights and positions, drawn in the browser.
  Drive select and 23 of the car menu's pages were compared with screenshots of the MMI: the car, the pictures and
  the light on the paint match, nearly pixel for pixel. The pages are the left-hand drive ones.
- Drive select's floor is calculated: on the MMI it is a picture of the menus that is not in the car's files. The tracks,
  raised tiles and shadow are Audi's own. The menu itself is not shown.
- Many pictures the car menu lays over the car (headlight glow, seats, garage door with a hole in the car's shape ...)
  are drawn for the stock ride height. Packages from the customizer raise the car on those pages by as much as it
  is lowered, together with the floor, so that it fits; the body still sits lower over the wheels. With the
  ready-made look the pictures sit about 10 pixels too high.
- Some of these pictures contain bits of the stock car's silver paint or chrome. Packages from the customizer take
  them out or give them your look, on nine pages (listed in `doors` in `web/js/models.js`; the other cars have their own, fewer); chrome trim only with
  black optic. The ready-made look leaves them. The see-through car on *Tyre pressure* stays grey, and the silver
  cars on the parking aid, cruise control, distance warning and traffic jam pages are other cars.
- Not shown: the plug-in hybrid's consumption page (no A4 has it) and the right-hand drive pictures.

## The ready-made look

The repository also has a fixed look, made by the Python scripts in `tools/`: gloss black, black optic,
Audi's silver rims, about 9 cm lower, darker windows. The customizer's
defaults give the same look, but with the 20 inch rotor wheels.

| | |
|---|---|
| ![Stock against a black look](preview.png) | Stock (left) and black with 75 % gloss, black optic, 20 inch rotor wheels and 9 cm lower (right): the main menu picture and Audi drive select, both from the customizer's preview. |

To install it without the customizer you need the firmware archive (see *For developers*): it builds the
modified files into `sd_package/mod/a4carmenu/`. Then use `install` as in step 5 with `sd_package/mod/`.

## What's in the repository

| Path | What |
|---|---|
| `sd_package/mod/` | the M.I.B. script (`custom.sh`; `command.sh` forwards to it for older M.I.B. releases), `a4carmenu/MODE`, `a4carmenu/sha256.py` (checksums with M.I.B.'s micropython) |
| `web/` | the customizer (static HTML and JavaScript, no build step; uses [fflate](https://github.com/101arrowz/fflate), MIT) |
| `wifi_card/` | the Wi-Fi card: `server.py` (runs on the MMI), `update.sh` (updates over the phone), `web/tools.html` and `web/shots.sh` (Tools page and its screenshots), `files.txt` (what is on the card); `tools/make_wifi_card.sh` makes it |
| `rescue_card/` | SWDL rescue card (see its README) |
| `files/` | `SHA256SUMS` (the original and the ready-made files), `dir_AU492.json` (file directory of the car menu file, input for the build); after setup also the `.kzb` files |
| `make_files.sh` | builds all `.kzb` files from the firmware archive and checks them |
| `tools/` | `qnx6_extract.py` (reads the firmware image), `build_au492_mod.py` (3D model), `build_images_mod.py` (pictures), `render_car.py` and `render_screens.py` (preview image) |
| `screenshot_card/` | a second M.I.B. script that takes screenshots of the MMI while you go through the menus (its own README) |
| `tests/` | host tests of the script, the rescue card and the customizer |

`.kzb` and `.canim` files are never committed (`.gitignore`).

**Releases:** write `release_notes/v1.1.md` (first line: a one-line summary for the title; then the notes,
like `release_notes/v1.0.md`; the install section is added by `tools/release_notes.sh`), commit it, then
`git tag v1.1 && git push origin v1.1`. The workflow `.github/workflows/release.yml` runs
`tests/test_release.sh` (the checks that need no Audi files; they also run on every push to `main`), builds
both zips with `tools/make_release.sh` and publishes the release with those notes.
The installer logs its release (`a4carmenu/VERSION`) in `a4carmenu_log.txt`. `index.html` and `.nojekyll` in the root are for GitHub
Pages (the root redirects to `web/`).

## License

MIT (see `LICENSE`), for the code in this repository. It does not cover Audi's files, which are not included
and which you need from your own car. `web/vendor/fflate.js` is fflate, MIT (`web/vendor/fflate.LICENSE`).

## For developers

### Build from the firmware archive

Needs `python3` with numpy and **Pillow 11.3.0** (another version compresses differently and the checksums
will not match), `7zz` (`brew install sevenzip`) and the firmware archive
`MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z`.

```sh
./make_files.sh "/path/to/MHI2Q_ER_AUG22_P5092_MU1329 (A4-A5-Q5-Q7).7z"
```

It extracts `app.img`, takes the five `.kzb` files out of it, builds the ready-made look, checks everything against
`files/SHA256SUMS` and copies the files into `sd_package/` and `rescue_card/`. With `files/` filled, the
customizer shows *Load from this repo*.

To change the ready-made look: edit `tools/build_au492_mod.py` or `tools/build_images_mod.py`, rebuild, and update
the SHA-256 in `files/SHA256SUMS` and `sd_package/mod/custom.sh` (`MSHA`; move the previous value to `OLD`,
or the script refuses to update a car that has it).

### How the files are changed

Everything is changed in place: every file keeps its size and its directory, so nothing else in the MMI
has to know about the change.

- **Materials** (floats in the material records): paint, `B9_Alu` (rings, badges, window trim, roof rails,
  grille frame: full chrome reflection in stock), plastics, glass opacity.
- **Texture** `AU492_Atlas_BW.png`: the headlights are painted in the same texture as the body and share
  its material, so the material stays bright and the body is made dark (or the paint's brightness) in the
  texture; grille frame and roof rails black. The rims
  are in the tyre mesh (`AU492_Tires`), the rest in `AU492_Exterior`.
- **Reflection images** (`Cubemap/*`, `Cubemap_Window/*`): the paint's are Audi's own, blurred below 55 % gloss, with
  harder edges above it; the
  flat grey haze on all glass removed.
- **Ride height**: translation y of the Exterior, Glas and Interior nodes (left- and right-hand drive).
- **Pictures**: the car in them is drawn anew from the 3D model. Every PNG is replaced by one with the same
  header and exactly the same byte length, padded with a private PNG chunk (`paDd`) that readers skip.

Format notes: material property ids (car_cubeMapShader): 0x728 Ambient, 0x72f Diffuse, 0x20 CubemapColor, 0x733 SpecularColor,
0x734 SpecularExponent, 0x97 ReflectionAdjustment; GlassShader 0x729 BlendIntensity.
Node transform: 0x6b2 = [flags, sx, sy, sz, rx, ry, rz, tx, ty, tz]; 0x6b4/5/6 = TranslateX/Y/Z, 0x6ba/b/c = RotateX/Y/Z.
Meshes: half-float positions, normals and UVs, one index list per material.
KZB format and tools: Toprr's database,
https://github.com/Toprr/audi-a6-a7-c7-mib2-high-diy-info-database-carplay-cockpit-overlay-vehicle-data-3d-car-model-kzb-mods (GPL-3.0).

**Rim design (`web/js/wheels.js`).** The firmware has five rim designs, one per model family (A4, A5, Q2, Q5,
Q7). The A5's wheel mesh (`AU493_Wheels` in `CARMENU_AU493.kzb`: 13520 vertices, 1280 tyre and 5176 rim
triangles) fits into `AU492_Tires` (14140 vertices, 1536 and 5260): its vertices are copied in, each wheel moved
onto the A4 wheel's centre, the rest filled with copies of the last vertex and empty triangles. Its texture
coordinates stay: in the body texture the A5 wheel only uses the A4 wheel's own area and texels that nothing
else in that texture uses (the overlaps are parts drawn with the colour texture or the glass shader), so its
texels are copied over and the A4 wheel's leftover texels set to black, which keeps the texture within its
size. The Q rims have 1420 to 1620 triangles per wheel against 1315 and do not fit without simplifying.

The own wheels come from `tools/make_wheels.py`, which models them from measured outlines and paints their
texture (no Audi data) into `web/data/wheels.json`: 860 to 1182 triangles per wheel. `resize` scales any rim around its hub and
lets the tyre's side wall give way. The rim's texture in the body
texture is a plain front view of the wheel, so any design can be painted there. `ownWheels` puts mesh and texture in
place, moves the tyre's inner rings outwards and keeps the hub cap's texels from the car's own file.

**S line bumpers (`web/js/bumpers.js`).** Front and rear bumper of model year 2019, modelled by `tools/make_bumpers.mjs` from
outlines measured on photos. Audi's grille slats stay; each gets a new front edge with the 2019 car's inserts and creases, and
there are ribs between them (`tools/bumpers/sline_grille.mjs`). The mesh in the file has a fixed number of triangles per material, and
Audi's has no hidden ones to spare: the new parts take the old bumpers' place, matt ones go to the plastic (which has
room), and about 1400 more come from merging triangles where the body is nearly flat (normals within 1 degree, texture
within 1 texel). `web/data/sline.json` has no Audi data: which triangles change, the new parts' own points, and for cuts
in Audi's surface only between which three of the file's points they lie. The intakes' honeycomb and the diffuser are
painted into places of the body texture that nothing uses.

**RS4.** Front, rear, sills and body of the 2018 car, modelled in Blender from photos: the same points and edges were found
on several photos at once, which gives their place in space, and the surfaces were drawn between them
(`tools/bumpers/rs4_parts.json`). Honeycomb grille and intakes are pictures with depth, drawn by following
the view into every cell (`tools/bumpers/comb.mjs`), in the place of the old grille's picture; there are black grilles beside the lamps and no A4
badge. From the lamps to the doors the body is wider, up to the real car's 1866 mm, and the wheels move out with it.
The new panels have their own picture in a place of the body texture that nothing uses, as fine as
Audi's own: `tools/bumpers/bake.mjs` works out how much sky and ground each point sees, and the rule from that to a
brightness is fitted to Audi's bumpers, so that the shading matches; gaps, lids and sensors are drawn in. The light
directions of the large panels are one low polynomial each, which cannot have waves.
`tools/bumpers/refine.mjs` splits Audi's triangles only where the new shape bends, then the flat ones are merged until all
fits. In `web/data/rs4.json` a point of the wider body is three of the file's points, two weights and how far it moves, so
there is no Audi data in it either. With the black optic the trims stay a dark grey, or a black car would show nothing of
them; the tailpipes' rings stay silver.

**The pictures of the car (`web/js/carpics.js`, `web/js/draw.js`).** Audi's pictures on the other screens are renders of the
same 3D model. Their cameras (`views` in `models.js`) were found by fitting the model's outline to them, so the car in its
chosen look is drawn in the same place, with the MMI's own shading (light per vertex, reflection per pixel) but without a
graphics card. Light and reflections are those of the car menu, placed for each view. The main menu's headlights are
Audi's own, fitted into the model's; in the trailer assist everything below the bumper's trim is Audi's. The parking aid
and the trailer assist keep the car's stock height, because signs are drawn around it. The ready-made look still recolours
Audi's pictures.

**Boot animation (`web/js/boot.js`).** A `.canim` file is a zlib-packed list of drawing commands with six RGBA pictures; the
format was worked out by HightowerxXXx (https://github.com/HightowerxXXx/MHI2Q_Startanimation, MIT). The car is drawn from
the 3D model as in the other pictures; the lit lamps and their glow move down with it. The floor behind the car comes from
the quattro's animation, where the same car stands further left; that is why both files are needed.

**The car menu's pages (`web/js/pages.js`).** Every page has an animation clip in `/Animation Clips` that
refers to one-key entries in `/Animation Data`: position and rotation (Z·Y·X) of `CarmenueObjects`, position and
strength of the two lights (they move with the car) and the two reflection points. The shaders'
`ReflectionAdjustment` is that point, or the car's `ReflectionAdjustment_DS` in drive select, plus
(18.2, 3.6, 4.5). `Textures/Car_Cube_Map` has a side light (`minus_z.png`) on one face only, -x, a light above
(`plus_y.png`) and four black faces. The pictures are stored with their alpha multiplied in. The scene is 1024 pixels wide; the pictures in `/Layers/…/overlays` lie in a 650 x 480 frame
at its right edge. The floor (`newGrid`, 92 % opaque) lies over the mirrored car (`AU492_Reflection`); the
horizon tilts with the car but does not turn with it.

### Customizer internals

`web/js/build.js` is a port of the two Python build scripts with the options as parameters; `kzb.js` reads
the `.kzb` files, `png.js` decodes and writes PNGs of an exact length, `render.js` is the WebGL preview (a
port of the MMI's car_cubeMapShader and GlassShader with the scenes' cameras and lights), `pack.js` makes the
zip with `sd_package/mod/custom.sh` and the new checksums (the ready-made files go into its accepted list).

Everything in the files is found by its name: the directory lists every part, and references in the data (materials,
properties, pictures) are 1-based numbers, first all files, then the property names. That was worked out by HightowerxXXx
(https://github.com/HightowerxXXx/MHI2Q_CarMenu_Editor, MIT). The numbers differ from car to car, the names hardly.
`web/js/models.js` has what a car needs beside that: the names of its parts, the originals' checksums, and outlines
measured in its pictures. A new car is a new entry there, and its files' checksums in `custom.sh` (`info`, `CARS`).

### Preview image

`preview.png` is made of screenshots of the customizer: *Hold for stock* and the default look. An older way to draw the
ready-made files without a browser:

```sh
python3 tools/render_screens.py OBJ_DIR out.png
```

`OBJ_DIR`: the meshes as OBJ, made with `kzb_extract.py` from Toprr's repository on `CARMENU_AU492.kzb`.

### Tests

```sh
tests/all.sh                         # all of these at the same time, one line per test
tests/test_custom_sh.sh /bin/ksh     # the M.I.B. script against a fake card and MMI (also /bin/dash)
tests/test_rescue_block.sh           # the rescue card block against a fake /net/mmx
node tests/test_web_build.mjs        # customizer build (defaults) against the Python build
tests/test_screens.sh /bin/ksh       # the screenshot script with a stand-in for the MMI's tool
tests/test_web_package.sh /bin/ksh   # a customizer package (red, 6 cm) with the real script
tests/test_boot.sh /bin/ksh          # a customizer package with a boot animation; needs both .canim files in files/
tests/test_release.sh dash ksh       # no Audi files needed: syntax, release zips, backup on unknown files
```

All but the last need the `.kzb` files (build them first); the customizer's tests need Node.
