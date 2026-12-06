CRUSADER MODERN
===============
A modernised way to play Crusader: No Remorse (1995) and Crusader: No Regret
(1996) on Windows 10/11: smooth modern controls, HD artwork and cutscenes,
widescreen, controller support and new menus. It's a fan project, free and
unofficial, and you need your own copy of the game from GOG.com.


HOW TO INSTALL (about 5 minutes)
--------------------------------
1. Buy and install the game from GOG.com (GOG Galaxy or the offline installer,
   either works). Install it normally; you don't need to run it.
     - Crusader: No Remorse  -> use "Crusader Modern - No Remorse"
     - Crusader: No Regret   -> use "Crusader Modern - No Regret"
2. Unzip this download (right-click the zip > Extract All). Run the installer
   from the unzipped folder, not from inside the zip.
3. Double-click "Install Crusader Modern.exe".
     - It finds your GOG game by itself. If it can't, it asks you to point
       at the folder you installed the game to (the one with GAME.GOG in it).
     - Click Yes to install. It takes a minute or two.
     - If Windows SmartScreen says "Windows protected your PC", click
       "More info" > "Run anyway" (the installer isn't code-signed).
4. Play using the new desktop shortcut "Crusader No Remorse" or
   "Crusader No Regret" (also in the Start menu under Crusader Modern).

  * Your GOG game is never changed. You can still play the original
    version from GOG as before.
  * No admin rights needed. It installs to
    %LOCALAPPDATA%\Programs\Crusader Modern\ unless you choose another folder.
  * Both games can be installed side by side.

To remove it: Windows Settings > Apps > "Crusader Modern (...)" > Uninstall
(or run Uninstall.exe in the install folder). It offers to keep your saves.


FEATURES AND WHAT THEY DO
-------------------------
Controls
  * Modern movement: walk and run smoothly in any direction with WASD, the
    arrow keys or a controller stick, instead of the original "tank"
    controls and fixed animation steps.
  * Mouse aiming: your character faces the mouse pointer while standing or
    firing. Left click fires (and draws your weapon if needed).
  * Run-and-gun: firing while moving keeps you moving. You keep facing your
    aim and the legs side-step or back-pedal to match.
  * Smart targeting reticle: the lock-on marker follows your mouse, snaps
    onto the enemy nearest the pointer and sits on the middle of the target.
    Objects like explosive barrels are marked when no enemy is near.
  * Controller support: move, aim with the right stick, fire with the
    right trigger, and use every menu with the d-pad and A/B buttons.
  * Rebindable keys: Esc > Options > Controls and keys. Every action can
    have a main and an alternate key or controller button.
  * Classic option: Options > Movement > Classic restores the original
    controls if you prefer them.

Visuals
  * HD artwork: every sprite, the HUD, menus, mouse cursor and fonts were
    redrawn at double resolution with AI upscaling, tuned separately for
    each game. Wall signs and menu lettering use a pixel-art scaler so the
    text stays sharp. Options > HD artwork switches back to the original
    pixels at any time.
  * HD cutscenes: every cutscene upscaled with AI, in sync with the
    subtitles. (The Origin logo intro is left original on purpose.)
  * Widescreen: fills a 16:9 (or wider) screen with more of the game world;
    menus and screens stay centred. Can be turned off in Options.
  * Sharpen and colour: an optional light sharpen with slightly richer
    colour.
  * Glowing lights: an optional soft glow around explosions, fire, sparks,
    muzzle flashes and blinking lights.
  * Smooth motion (optional, off by default): draws in-between frames on
    high refresh-rate screens.

Menus and saving
  * Crusader-style Save and Load screens: 100 slots over 10 pages, each with
    a picture and the date it was saved. Type a name and press Enter.
    Saving over an existing save asks first: press again to overwrite.
  * Quick keys: F1 quick-saves (to slot 01), F5 saves, F7 loads. Slot 00
    holds the autosave.
  * Crusader-style Options and Controls screens, instead of a generic PC
    settings window.
  * Settings marked * take effect the next time you start the game.

Sound
  * Music is played with smooth (cubic) blending, which removes the gritty
    edge of the original playback.

Other
  * Starts straight into the game, full screen, with no launcher. Alt+Enter
    switches to a window, and Esc opens the game menu.
  * Everything (settings and saves) stays in the install folder.


CONTROLS (Modern movement)
--------------------------
  Action                     Keyboard / mouse           Controller
  Move (any direction)       W A S D or arrow keys      Left stick / d-pad
  Aim                        Mouse                      Right stick (draws weapon)
  Fire                       Left mouse button / Space  Right trigger
  Walk instead of run        Hold Shift                 Hold left trigger
  Draw / holster weapon      C                          X
  Game menu                  Esc                        Start or Y
  Next weapon                Q
  Search / select item       F
  Use selected item          Enter
  Jump (while moving)        Ctrl
  Roll left / right          Insert / Page Up
  Crouch                     Numpad 5
  Quick save / Save / Load   F1 / F5 / F7

  In menus: d-pad to move, A to select, B to go back, LB/RB to change page.
  In other screens (keypads, shops) the left stick moves the pointer and
  A clicks.


TROUBLESHOOTING
---------------
  * "Couldn't find the game": choose the GOG install folder yourself. It
    contains GAME.GOG and a STATIC folder (for example
    C:\GOG Games\Crusader No Remorse).
  * Black screen or no window: press Alt+Enter, or update your graphics
    driver. The game needs OpenGL.
  * Want the original look? Esc > Options > HD artwork: OFF.
  * Reinstalling over an existing install keeps your settings and saves.


CREDITS AND LICENCES
--------------------
  * Crusader: No Remorse and Crusader: No Regret (c) Electronic Arts /
    Origin Systems. This project isn't affiliated with or endorsed by EA or
    GOG. No game files are included; you need your own copy.
  * Engine: a modified build of ScummVM (https://www.scummvm.org), whose
    Ultima 8 / Crusader engine was written by the ScummVM and Pentagram
    teams. Licensed under the GNU GPL v3 (see LICENSES\COPYING.txt). The
    source code of this build is in the separate "source" download and on
    the project page.
  * HD artwork made with Real-ESRGAN (BSD 3-Clause, Xintao Wang et al.) and,
    for No Remorse, the community models "1x DitherDeleterV3 Smooth" by
    Mutin Choler (WTFPL) and "4x Lollypop" by LyonHrt (CC BY-NC-SA 4.0),
    from OpenModelDB. The HD pack is a free fan pack for owners of the game;
    please don't sell it.
  * Libraries: SDL2, FreeType, HarfBuzz, libpng, zlib, libjpeg, libogg,
    libvorbis, libtheora, FLAC, libmad, FriBidi and others, under their own
    licences (see LICENSES\THIRD-PARTY.txt).
