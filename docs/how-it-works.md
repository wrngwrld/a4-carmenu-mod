# How it works

For everybody who wants to know what happens inside, change something or add a car. How to install it is in the
[README](../README.md) and in [install.md](install.md).

1. The **installer** (`sd_package/mod/custom.sh`, in each release as `a4carmenu-sd-card-….zip`) is a script for M.I.B.'s *Run Custom
   Script*. It copies the MMI's original files to the SD card (`backup`), installs modified files (`install`) and puts the
   originals back (`restore`).
2. The **customizer** (`web/`) is a web page. It takes Audi's original files, shows the MMI's real 3D model and pictures in the
   chosen look, and makes a zip for the SD card.
3. The **Wi-Fi card** (`wifi_card/`) joins the two: installer and customizer on one SD card that stays in the car, used from the
   phone. It has [its own page](../wifi_card/README.md).
4. The **rescue card** (`rescue_card/`) puts the original files back even if the MMI no longer starts.

## Which files change

| Screen | File on the MMI | What changes |
|---|---|---|
| Car menu, Audi drive select | `CARMENU_AU492.kzb` | 3D model: paint, trim, rims, ride height, glass |
| Main menu | `MAINWIZARD_AU492.kzb` | picture, drawn from the 3D model: everything as in the car menu |
| Navigation compass | `MEKKA_COMPASS_AU492.kzb` | picture, drawn from the 3D model |
| Parking aid | `OPS_AU492.kzb` | 3 pictures from above, drawn from the 3D model (the tiny cars in the parking icons stay silver) |
| Trailer assist | `ARA_AU492.kzb` | picture: the car drawn from the 3D model, the floor is Audi's |
| Boot animation (optional) | `/mnt/persist/var/splash.canim` | the car drawn from the 3D model: paint, trim, wheels, ride height, window tint |
| Background of the menus (only with v1.5-beta5's coloured light) | `/mnt/app/eso/hmi/lsd/images/HMISystemEvoHigh/27.png` | the light on its horizon in colour; main menu, drive select and other menus share it |

These are the Avant's. Every car has its own files, with its code instead of `AU492`: sedan `AU491`, allroad `AU496`, A5 Sportback,
Coupé and Cabriolet `AU493`, `AU494` and `AU495`, Q2 `AU276`, Q5 `AU426`, Q7 `AU736`. The allroad shares the Avant's parking aid, the Q2 has no trailer assist.

The installer keeps the checksums of what it installed on the card (`a4carmenu_backup/installed_sha256.txt`). That is why you can go
from one look to another without restoring in between.

## What's in the repository

| Path | What |
|---|---|
| `sd_package/mod/` | the M.I.B. script (`custom.sh`; `command.sh` forwards to it for older M.I.B. releases), `a4carmenu/MODE`, `a4carmenu/sha256.py` (checksums with M.I.B.'s micropython) |
| `web/` | the customizer (static HTML and JavaScript, no build step; uses [fflate](https://github.com/101arrowz/fflate), MIT) |
| `wifi_card/` | the Wi-Fi card: `server.py` (runs on the MMI), `update.sh` (updates over the phone), `web/tools.html` and `web/shots.sh` (Tools page and its screenshots), `files.txt` (what is on the card); `tools/make_wifi_card.sh` makes it |
| `rescue_card/` | SWDL rescue card (see its README) |
| `files/` | `SHA256SUMS` (the original and the ready-made files), `dir_AU492.json` (file directory of the car menu file, input for the build); after setup also the `.kzb` files |
| `docs/` | this page, the guide for a computer and the README's pictures (`customizer.jpg` and `wifi.jpg` in the root belong to the notes of old releases) |
| `make_files.sh` | builds all `.kzb` files from the firmware archive and checks them |
| `tools/` | `qnx6_extract.py` (reads the firmware image), `build_au492_mod.py` (3D model), `build_images_mod.py` (pictures), `make_bumpers.mjs` and `make_wheels.py` (the bumpers and rims in `web/data/`), `make_release.sh`, `make_wifi_card.sh` and `release_notes.sh` (releases) |
| `screenshot_card/` | a second M.I.B. script that takes screenshots of the MMI while you go through the menus (its own README) |
| `tests/` | host tests of the script, the rescue card and the customizer |

`.kzb` and `.canim` files and the menus' background are never committed (`.gitignore`).

**Releases:** write `release_notes/v1.1.md` (first line: a one-line summary for the title; then the notes,
like `release_notes/v1.0.md`; the install section is added by `tools/release_notes.sh`), commit it, then
`git tag v1.1 && git push origin v1.1`. The workflow `.github/workflows/release.yml` runs
`tests/test_release.sh` (the checks that need no Audi files; they also run on every push to `main`), builds
the zips with `tools/make_release.sh` and publishes the release with those notes.
The installer logs its release (`a4carmenu/VERSION`) in `a4carmenu_log.txt`. `index.html` and `.nojekyll` in the root are for GitHub
Pages (the root redirects to `web/`).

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
- **Reflection images** (`Cubemap/*`, `Cubemap_Window/*`): what the paint reflects is drawn anew, see *Paint* below; the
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

**Paint (`paintModel`, `paintTable` and `surroundings` in `web/js/build.js`).** The MMI's shader adds up: body texture x light + the
lamps' spots + what the car reflects, equally strong at every angle. The car stands in a box of six pictures. Audi fills two of
them, one light from the side and one from above; the other four are the same black one, so in drive select half of the visible paint
reflects nothing, and 79 % on the car menu's first page. The customizer draws a studio instead: all around a line of light above a
dark floor, on top two long lamps, softer with less gloss. The lights are narrow, bright and have hard edges, because that is what looks like gloss:
wide soft ones looked dull. The RS4 gets them a little softer, its wide body is not as even as Audi's. The file's list of which picture is on which side
(`Textures/Car_Cube_Map`) gives the lit side's picture to the four black ones; as it is the same all around, none can be in the wrong
place. Coloured paints reflect less (the light is white, too much of it turns them milky) and get deeper, not only darker, in the shade.
As on a metallic paint there is little base light and much from the lamps, so that the colour changes over the panels. All of that is in the
body texture and in neutral material values, because the headlights share the paint's material: a coloured shine would colour them, too.

Where the reflections are looked up from in drive select (`ReflectionAdjustment_DS`) is zero in the A5 Sportback's file, and in the left-hand drive Q5
a place that shows hardly any. They get the Coupé's and the right-hand drive Q5's (`driveShine` in `web/js/models.js`). On the A4s Audi's place
draws the light lengthwise and in patches along the doors, so they get one that lays it across bonnet and roof, as on the A5.

On the A4s, the A5s and the Q2 the studio's line of light has one hard edge and fades to the other side (`light: 'across'`), and the main menu's picture reflects
as strongly as drive select (`menuShine`: the place and that it does). Q5 and Q7 keep the narrow line: with the other one their doors turned grey in the main menu.
The slider *Reflections* (`shine`) scales what the paint reflects. It is white on every paint, and on black it is all one sees, so very dark paints start at
35 % (`startShine`).

Audi keeps the colours of most pictures of the car multiplied with the alpha (`multiplied` in `web/js/carpics.js`). Kept in another way, the car's edge
is a dotted white line in the MMI.
Drive select's first lamp stands behind the car on the A4s, the Q5 and the Q7, so that the bonnet is in the shade. The A4s get the A5's place, above the
car (`driveLamp`). On the Q5 and Q7 the MMI places that lamp itself and ignores the file's place, but not its strength: there it is stronger instead. On white, the shade that Audi painted on doors and wings is taken back too (`paintTable`), or it reads as grey.

The shader itself stays as it is. Its text is in the file, but beside it is the compiled program for the MMI's graphics chip, which is
probably what runs; a mistake there could keep the MMI from starting.

**Is the preview what the MMI shows?** Five steps, two of them are tests (`tests/test_page.mjs exact`, with `tests/exact_view.js`):

1. The finished file, drawn just as it is, looks like the preview, on every page of the car menu and on all nine cars: the same in
   black, about 0.2 of 255 levels apart in colours, whose texture has to be packed a little coarser.
2. The preview's program for the car draws what Audi's own draws. Its text from the car's file runs in the browser as it is:
   fewer than one in ten thousand pixels differ, on all nine cars.
3. A file that was in a real car, rebuilt with the same checksum, against that car's screenshots (drive select and parking aid): the paint is
   0 to 1 levels apart, from black to the brightest reflection. Edges differ, because the MMI smooths them in its own way.
4. All nine cars in Audi's own MMI software running on a computer (not part of this repository), 265 pages of the car menu: 1.2 of 255
   levels apart on average, edges included. The pages for right-hand drive were looked at in the same way.
5. v1.5-beta10 in a real A4 Avant (green, S line, 20 cm lower): screenshots of drive select and 25 pages of the car menu are 1.5 of 255 levels
   apart from the preview on average, edges included; for half of all pixels it is 0 to 1.

**Rim design (`web/js/wheels.js`).** The firmware has five rim designs, one per model family (A4, A5, Q2, Q5,
Q7). The A5's wheel mesh (`AU493_Wheels` in `CARMENU_AU493.kzb`: 13520 vertices, 1280 tyre and 5176 rim
triangles) fits into `AU492_Tires` (14140 vertices, 1536 and 5260): its vertices are copied in, each wheel moved
onto the A4 wheel's centre, the rest filled with copies of the last vertex and empty triangles. Its texture
coordinates stay: in the body texture the A5 wheel only uses the A4 wheel's own area and texels that nothing
else in that texture uses (the overlaps are parts drawn with the colour texture or the glass shader), so its
texels are copied over and the A4 wheel's leftover texels set to black, which keeps the texture within its
size.

**Audi's rims of the other cars (`web/js/rims.js`).** Every other pairing takes the rim out of the other car's file and brings it
into the form of the own wheels below. The Q models' rims have 1420 to 1620 triangles per wheel, the A4 has room for 1315: edges
are drawn together where it shows least (error quadrics) until it fits. The rim's front view is taken from the other car's
texture; parts with a picture of their own, such as the drum, get their mean brightness. A brake disc that came with the rim is
left out if the car keeps its own.

**Low cars (`lean` in `web/js/wheels.js`).** When a car goes very low, its wheels lean in by up to 5 degrees around their hubs. How
far they may stand out is measured on the car's own wings, in a view from the side. The top of the tyre, which the wing hides, gives way where
the wing gets narrower, so the wheel itself stays outside.

**Own wheels.** They come from `tools/make_wheels.py`, which models them from measured outlines and paints their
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

**Coloured light: in v1.5-beta5 only, not offered for now.** Behind the menus it did not work: the MMI has a fixed list with the format of each
of its pictures, and its background is grey with transparency there. Whatever the file is, only its blue channel is taken, as grey (found with
the MMI's own program running on a computer). The calculation is still in the code, and the installer still puts Audi's background back.

**How it is made (`lightTint`, `horizon`, `menuGlow` in `web/js/build.js`).** The car menu's horizon (`Gridtexture/horizon_new.png`) is a grey
picture; in colour it only fits into its place without its fine noise, so it is smoothed (0.13 of 255 off on average). The two lit
reflection pictures get a touch of the colour (`inShine`, how much: `lightStrength`), and all six are then stored as RGB, because the graphics chip wants one format; drive
select uses the same ones, and the pictures on the other screens are drawn with them. Bright light stays nearly white and takes the
colour where it fades: the same all over painted the car. The headlights share the paint's
material, so they take a trace of it. The background of the menus is a file of
its own, `27.png` (1154 x 480, the screen shows it from x = 65; compared with screenshots of the main menu and drive select: about 0.5 of 255 off).
Its colour fades out on the floor; the boot animation's floor gets the same (`sceneLight`). The installer treats it like the boot animation: only Audi's or one of ours is replaced, and a problem
with it never stops the car's files.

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

### Tests

```sh
tests/all.sh                         # all of these at the same time, one line per test
tests/test_custom_sh.sh /bin/ksh     # the M.I.B. script against a fake card and MMI (also /bin/dash)
tests/test_rescue_block.sh           # the rescue card block against a fake /net/mmx
node tests/test_web_build.mjs        # customizer build (defaults) against the Python build
tests/test_screens.sh /bin/ksh       # the screenshot script with a stand-in for the MMI's tool
tests/test_web_package.sh /bin/ksh   # a customizer package (red, 6 cm) with the real script
tests/test_boot.sh /bin/ksh          # a customizer package with a boot animation; needs both .canim files in files/
tests/test_menu.sh /bin/ksh          # a customizer package with coloured light behind the menus
tests/test_release.sh dash ksh       # no Audi files needed: syntax, release zips, backup on unknown files
node tests/random_looks.mjs 10         # ten random looks for each car: does everything fit? (slow, not part of all.sh)
node tests/test_page.mjs             # click test of the page in Chrome, on a computer and as in the car; is the preview exact? (not part of all.sh)
```

All but `test_release.sh` need the `.kzb` files (build them first); the customizer's tests need Node, the click test also Chrome and
`npm install --no-save puppeteer-core`.

## Limits

- **Audi's rims of the other cars** are taken from those cars' files and simplified to the number of triangles that your car's
  wheels have. From very close some edges are coarser than Audi's.
- **Rim size:** 17 to 23 inch (Q2 to 22, Q5 and Q7 to 24) for every design, Audi's too (as they come, those are about 19 inch in the model). The
  tyre's side wall gets taller or flatter; its outside stays, so the car keeps its height.
- **Boot animation:** Audi's animation with your paint, black optic, ride height and window tint, with your car's
  lettering. If the MMI shows no animation at the moment, it may show this one. The rescue card replaces it
  with Audi's black one.
  Changing the start-up screen's coding can bring back Audi's. Tried in a car with both letterings.
- The pictures from above (parking aid) always have soft reflections: a panel of light with an edge would lie on the roof like a slab.
- Every paint is made the same way: it is in the body texture, so that the headlights and reflections, which share
  its material, stay white. Coloured paints need a colour version of Audi's grey texture for that. Tried in a car
  in blue. Black, silver and white keep a grey one.
- The pictures must keep their exact size in bytes (the MMI's file index is not rewritten). Busy colours
  can need slightly coarser colour steps in the small parking aid and trailer assist pictures; the build
  log says when.
- The preview is the MMI's own model, materials, reflection images, lights and positions, drawn in the browser.
  Drive select and 23 of the A4 Avant's car menu pages were compared with screenshots of the MMI: the car, the pictures and
  the light on the paint match, nearly pixel for pixel. The pages are the left-hand drive ones.
- Drive select's floor is calculated: on the MMI it is the background of the menus (`27.png`). The tracks,
  raised tiles and shadow are Audi's own. The menu itself is not shown.
- Many pictures the car menu lays over the car (headlight glow, seats, garage door with a hole in the car's shape ...)
  are drawn for the stock ride height. Packages from the customizer raise the car on those pages by as much as it
  is lowered, together with the floor, so that it fits; the body still sits lower over the wheels. The
  ready-made look does not: there the pictures sit about 10 pixels too high.
- Some of these pictures contain bits of the stock car's silver paint or chrome. Packages from the customizer take
  them out or give them your look, in the pictures for left- and for right-hand drive (measured for every car, listed in `doors` in
  `web/js/models.js`); chrome trim only with black optic. The ready-made look leaves them. The see-through car on *Tyre pressure* stays grey, and the silver
  cars on the parking aid, cruise control, distance warning and traffic jam pages are other cars.
- Not shown: the plug-in hybrid's consumption page (no A4 has it) and the right-hand drive pictures.

## The ready-made look

The repository also has a fixed look, made by the Python scripts in `tools/`: gloss black, black optic,
Audi's silver rims, about 9 cm lower, darker windows. It is older than
the customizer's paint and reflections; else the customizer's defaults are the same look, but with the 20 inch rotor wheels.

![Stock against a black look](img/ready-made.jpg)

Stock (left) and the customizer's defaults, still with the older paint (right): the main menu picture and Audi drive select.

To install it without the customizer you need the firmware archive: `make_files.sh`
([below](#build-from-the-firmware-archive)) builds the modified files into `sd_package/mod/a4carmenu/`. Then use `install` as in
[step 5](install.md#5-install) with `sd_package/mod/`.
