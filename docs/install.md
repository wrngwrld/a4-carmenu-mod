# Installing with a computer

The way without the phone: you copy the original files from your car, design your look in the browser and install the zip it
makes. You do this at your own risk, without any warranty: read [Before you start](../README.md#before-you-start) first. The
easier way is [from your phone](../README.md#the-easy-way-from-your-phone).

You need a computer (macOS, Linux or Windows) with a current **Chrome, Edge, Safari or Firefox**, your M.I.B. SD card, a second
SD card, and the car with the engine running or a battery charger connected: the MMI must not switch off during a run. The first
time takes about 30 minutes.

## 1. Download the latest release

From [**Releases**](https://github.com/wrngwrld/mmi-car-customizer/releases) download these two zips and unzip them. For a car
other than the A4 Avant and sedan take v1.5 or its test version (*v1.5-beta…*):

- `a4carmenu-sd-card-….zip`: the installer for your M.I.B. card
- `a4carmenu-rescue-card-….zip`: the rescue card (step 3)

Neither contains Audi's files.

## 2. Copy the original files from your car (backup mode)

1. On the M.I.B. SD card there is a folder `mod`. Copy the **contents** of the `mod` folder from
   `a4carmenu-sd-card-….zip` into it: `command.sh`, `custom.sh` and the folder `a4carmenu`. If it asks, replace `command.sh` and
   `custom.sh` (other mods that use these two files, such as a CarPlay activation script, are replaced on
   the **card** only; what they installed on the car stays).
2. `mod/a4carmenu/MODE` already says `backup`. (To change it later: open it with a plain text editor,
   TextEdit: *Format* → *Make Plain Text*, Windows: Notepad, and make it say exactly one word.)
3. In the car: engine running (or a charger on), phone unplugged, card in the MMI's SD slot that M.I.B. uses.
4. Green Engineering Menu → **m.i.b.** → **Advanced Settings** → **Run Custom Script**.
   (Older M.I.B. releases, up to 3.7.1, call it *Run individual script*; both work.)
5. Wait for `DONE: the original files of the A4 Avant, A4 sedan, … are in …/a4carmenu_backup`. Every MMI with this firmware has the
   files of all cars, so the script cannot tell which one it is in and copies them all: about 90 MB, a few minutes. The boot
   animations are among them. Nothing on the MMI was changed.
   If it says `FAILED`, read the line before it; it tells you what is wrong. The most likely: your firmware is a different version,
   so these files do not fit your car.
6. Take the card out and put it in your computer. Keep `a4carmenu_backup/` safe (copy it to your computer
   too): it is Audi's original files from your car.

## 3. Make the rescue card (do not skip)

It puts the original files back if the MMI does not start any more. Make it now, while everything works: unzip
`a4carmenu-rescue-card-….zip` and follow its `README.md` (also here: [`rescue_card/README.md`](../rescue_card/README.md)). It
needs a second SD card and your car's files from step 2.

## 4. Choose your look in the customizer

![The customizer: 3D preview of the car on the left, settings on the right](img/customizer.jpg)

1. Open **https://wrngwrld.github.io/mmi-car-customizer/**. The page runs entirely in your browser and uploads nothing.
2. **1 Audi's original files:** choose your car at the top, then choose or drop the files from the card's `a4carmenu_backup/`.
   The easiest is all of them: then the rims of the other cars are there too. Your car's own files, which the page lists, are
   enough for everything else. Each file gets a ✓ when it is recognised, by its checksum; names do not matter. The browser
   keeps them for the next visit.
3. **2 Look:** paint, gloss, black optic, rims and their size, bumpers, ride height, window tint and boot animation (left as it
   is unless you choose one). The preview shows drive select, every page of the car menu, or the car from all sides. Hold
   **Hold for stock** to compare with Audi's original. Below are the pictures of the other screens. *Save this view as a
   picture* saves what you see, to share it.
4. **3 SD card package:** *Build package* takes a few seconds on a computer, about half a minute on a phone. Then *Download zip*.

You can also run the page from a copy of this repository: open a terminal in its folder, start a small web server with
`python3 -m http.server 8000` (Windows: `py -m http.server 8000`) and open **http://localhost:8000/web/**.

## 5. Install

1. Unzip the download. It contains a folder `mod`.
2. Copy the **contents** of that `mod` folder into the `mod` folder on the M.I.B. card (replace files when
   asked; this replaces the files from step 2). `mod/a4carmenu/MODE` already says `install`.
3. In the car, as in step 2: engine running, Green Engineering Menu → m.i.b. → Advanced Settings →
   Run Custom Script.
4. Expected: one line per file (`… written and checked`), 20 seconds in which it saves (do not restart yet), then
   `DONE: modified A4 Avant installed on all screens.`, with your car's name.
5. The MMI restarts by itself. If it does not within a minute: press and hold the volume knob (on/off) until it does.
6. Open the car menu (CAR button), the main menu and drive select.

**If it says `FAILED`:** do not restart the MMI. Read the message. The script stops before it changes
anything when a check fails; if a write fails halfway, the file it was writing is put back and the files
after it are not touched. Run it again, or switch to `restore` (below).

To change the look later: make a new package in the customizer and install it the same way. No restore
needed in between.

## 6. Undo

- **Normal way:** leave the package you installed on the card, set `mod/a4carmenu/MODE` to `restore`, Run Custom Script. The MMI
  restarts by itself, or hold the volume knob.
  It uses the originals in the package or the card's `a4carmenu_backup/`. A boot animation from the customizer is
  replaced by the one that was there before (saved on the card as `a4carmenu_backup/boot_before_….canim`), a coloured
  background of the menus (v1.5-beta5) by Audi's (`a4carmenu_backup/menu_background.png`).
- **The MMI does not start any more** (Audi logo over and over): the rescue card (step 3).
- **Last resort:** a full firmware update of the MMI through its software update mode (SWDL) restores
  everything; other mods would have to be installed again.
