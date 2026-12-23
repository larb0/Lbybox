# LarbyBox app (4.5)

Upload every file in this folder to the web host (GitHub Pages), then close
and reopen the installed app so it loads the new cached version. No build step.

Four sections: **Control** (a remote for the speaker's panel: volume
knob, media, Bluetooth pairing, EQ profile, effect picker and lights on/off), **Sound** (EQ, adaptive bass, protection, ceilings, sounds), **Lights**
(effect, on/off, tuning) and **Power** (battery, warnings, panel lock, music
devices, system, diagnostics, firmware update, restore, activity).
Phone: bottom bar. 1000 px and wider: sidebar, two columns, everything open.

Files: `index.html` (markup, BLE link, state and commands), `gold.js`
(look, navigation, volume dial), `layout.js` (which card goes on which page,
save bar), `panel.js` (panel lock, music devices), `curves.js` (curve
editors, Wi-Fi update card), `calib.js` (sag calibration), `fwupdate.js`
(firmware update from a .bin file), `gold.css`, `sw.js` (offline cache).
