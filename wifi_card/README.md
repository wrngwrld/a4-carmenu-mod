# Wi-Fi card: the customizer from the MMI on your phone

The SD card stays in the car. The script copies your car's original files, then opens a page in the car's Wi-Fi: the
customizer with your files already loaded. Choose a look, tap *Install on the MMI*; the phone builds the files and sends
them back, and the normal installer checks and writes them and restarts the MMI.

How to use it is in the [main README](../README.md#the-easy-way-from-your-phone); this page is about how it works.

Make it: `tools/make_wifi_card.sh OUTDIR` (each release has it as `a4carmenu-wifi-card-….zip`), copy the contents of `OUTDIR/mod` into `mod` on the M.I.B. card.

Updates: if the phone has internet in the car's Wi-Fi, the page looks for a newer release on GitHub and offers it. The phone
downloads the files listed in `files.txt` of that release and sends them to the card; `update.sh` checks them, keeps the
version before in `a4carmenu_previous/` and puts the new one in place. The MMI itself is not touched. Without internet in the car,
the Tools page does the same with a release's `a4carmenu-wifi-card-….zip` from the phone. If a new version should
not start: copy the contents of `a4carmenu_previous/` over `mod/` on a computer.

- `server.py` runs in M.I.B.'s MicroPython for at most 30 minutes, on the hotspot's address only. Without the PIN it gives
  out nothing; after five wrong ones it is locked. It writes only into `a4carmenu_look/` on the card.
- Nothing is installed unless every file has arrived with the right checksum. The checks, the backup and the way back
  are those of the installer (`sd_package/mod/custom.sh`, `MODE` = `wifi`).
- The connection is not encrypted beyond the Wi-Fi's own password.
- Port 49152 is the one that Audi's firewall lets in from the hotspot. One of the MMI's programs uses it too; the phone
  does not reach that one while the page is open.
