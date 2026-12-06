# Crusader Modern

**Play Crusader: No Remorse (1995) and Crusader: No Regret (1996) with modern controls, HD artwork, HD cutscenes and widescreen on Windows 10/11.**

A free, unofficial fan project. You need your own copy of the game(s) from [GOG.com](https://www.gog.com/). No game files are included.

![No Remorse: original vs HD](screenshots/no-remorse-before-after.png)
![No Regret: original vs HD](screenshots/no-regret-before-after.png)

## Install (about 5 minutes)

1. **Install the game from GOG** (GOG Galaxy or the offline installer, either works).
2. **Download** the Crusader Modern zip for your game from [Releases](../../releases):
   - `CrusaderModern-NoRemorse-1.0.zip` for *Crusader: No Remorse*
   - `CrusaderModern-NoRegret-1.0.zip` for *Crusader: No Regret*
3. **Unzip it** (right-click > Extract All) and run **`Install Crusader Modern.exe`** from the unzipped folder.
   - It finds your GOG game automatically, or asks you where it is.
   - If Windows SmartScreen appears, click *More info > Run anyway* (the installer isn't code-signed).
4. **Play** from the new desktop shortcut **Crusader No Remorse** / **Crusader No Regret**.

Your GOG game is never changed, and no admin rights are needed. To remove it, use Windows *Settings > Apps > Crusader Modern* (it offers to keep your saves).

## Features

### Controls
- **Modern movement:** walk and run smoothly in any direction with WASD, the arrow keys or a stick, instead of the original "tank" controls.
- **Mouse aiming:** you face the mouse pointer; left click fires (and draws your weapon if needed).
- **Run-and-gun:** firing while moving keeps you moving, with the legs side-stepping or back-pedalling to match.
- **Smart targeting reticle:** the lock-on marker follows the mouse and snaps onto the enemy nearest the pointer.
- **Controller support:** move, aim with the right stick, fire with the right trigger, and use every menu with the d-pad.
- **Rebindable keys** in a Crusader-style Controls screen. **Classic** controls are one option away.

### Visuals
- **HD artwork:** every sprite, the HUD, menus, mouse cursor and fonts were AI-upscaled to double resolution, tuned separately for each game (No Remorse's heavily dithered art needed a de-dither pass and seamless floor tiles). Lettering uses a pixel-art scaler so it stays sharp. You can switch back to the original pixels at any time.
- **HD cutscenes:** every cutscene AI-upscaled, with subtitles still in sync.
- **Widescreen:** more of the game world on 16:9 and wider screens, with menus kept centred.
- **Optional extras:** a light sharpen and colour boost, a soft glow around lights and explosions, and smooth in-between frames.

### Menus, saving and sound
- **Crusader-style Save/Load screens:** 100 slots with a picture and date for each save, plus quick-save (F1).
- **Crusader-style Options and Controls screens.**
- **Smoother music playback** (cubic interpolation removes the gritty edge).
- **Starts straight into the game:** full screen, no launcher, no extra branding.

See [`tools/release/docs/README.txt`](tools/release/docs/README.txt) for the full player guide and controls.

## How it's built

- **Engine:** a modified [ScummVM](https://www.scummvm.org) (its Ultima 8 / Crusader engine). The changes are in [`engine/patches`](engine/patches) as a patch series on top of ScummVM tag `v2026.4.0`; see [`engine/README.md`](engine/README.md) to build it.
- **HD art:** [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (ncnn-vulkan) plus, for No Remorse, the OpenModelDB models *1x DitherDeleterV3 Smooth* (Mutin Choler, WTFPL) and *4x Lollypop* (LyonHrt, CC BY-NC-SA 4.0). The scripts in [`tools/hd`](tools/hd) rebuild everything from your own game files (see [`tools/README.md`](tools/README.md)).
- **Installer and launchers:** small Win32 programs in [`tools/installer`](tools/installer) and `tools/launcher-*`, built with `tools/build/build_win32.sh`.

## Licences

- Engine, installer, launchers and tools: **GNU GPL v3** (see [`LICENSE`](LICENSE)). ScummVM is © The ScummVM Team.
- HD pack: a free, non-commercial fan pack for owners of the game, made with CC BY-NC-SA models. Please don't sell it.
- *Crusader: No Remorse* and *Crusader: No Regret* are © Electronic Arts / Origin Systems. This project is not affiliated with or endorsed by EA, Origin or GOG.
