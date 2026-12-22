# Screenshots of the MMI

Takes a picture of the MMI's screen every few seconds while you go through the menus, with the display
manager's own tool (`dmdt ts 0 file.png`), and puts the pictures on the SD card. It changes nothing on the MMI.

Tried in an A4 Avant with `MHI2Q_ER_AUG22_P5092_MU1329` and M.I.B. V3.6.0.

1. On your M.I.B. card, open the folder `mod`. Keep everything in it (M.I.B. has its own files there), but rename
   `custom.sh`, if there is one, to `custom_carmenu.sh`. Then copy the contents of `mod` from here into it.
   To get the car menu installer back, delete the new `custom.sh` and rename the old one back.
2. In the car: Green Engineering Menu → **m.i.b.** → **Advanced Settings** → **Run individual script**
   (newer M.I.B.: **Run Custom Script**).
3. Wait for `The first picture is on the card`. Leave the engineering menu and go through the screens, about six
   seconds on each. It stops by itself after 90 pictures; running the script again stops it earlier.
4. The pictures are in `a4screens/` on the card.

The pictures show whatever is on the screen: check them for names, phone numbers and places before sharing.
