JOYRYX PROTOTYPE 0.4
===================

JOYRYX is the new name of the app that was called Rally while it was being built.
Start it with "Start JOYRYX.bat".

WHAT CARRIED OVER FROM RALLY
- Your settings, favorites, custom art, controller setup, store sign-ins, plugins and themes.
- Folders and files were renamed too: Desktop\JOYRYX 0.1\JOYRYX (the app), Documents\JOYRYX ROMs,
  and the app-data folder %APPDATA%\JOYRYX (moved from %APPDATA%\rally-prototype the first time
  JOYRYX starts). Saved folder paths are updated, and ROM games keep their play time and art.
- "Start JOYRYX when I sign in": if it was on, JOYRYX points Windows' startup entry at the new
  folder the next time you open it (open it once by hand after the rename). An old "Rally" desktop
  shortcut is replaced with a "JOYRYX" one the same way.
- Names inside the code were kept so plugins and settings keep working: the rally-plugin:// address,
  window.Rally in the plugin SDK (window.Joyryx is the new name), saved setting names, the Night
  Watch scheduled task name, and the registry key used by the OneDrive tweak.
- A Discord app you named "Rally" during Discord setup keeps that name. Rename it on Discord's
  developer site if you want your status to say JOYRYX.

LOOK
- Solar Ember is the default theme: obsidian background, warm white text, Solar Ember orange.
  Your chosen accent color and any theme you picked are kept. The old mint look is available as
  the "Classic Mint" theme in Themes & plugins.
- The startup intro is the official JOYRYX animation (any button skips it). With Calm motion on,
  or Windows' "Animation effects" off, it shows the still logo instead.

What it does
- Finds the games installed on this PC from Steam, Epic Games, GOG and Ubisoft Connect,
  with real Steam artwork, playtime and last played.
- Launches games through their own launcher and ends them from the dashboard.
- Home has three rows: Jump back in (your recent games), Library / Store / Friends / Emulators,
  and big launcher tiles. Up/down moves
  between rows, left/right moves along a row. A on a launcher tile opens its library.
- Library: a grid of that launcher's games. LB/RB switch launcher, B goes back to Home.
- Guide: a list that slides in from the left (Friends, Quick Tune, Screenshot, Perf HUD,
  Customize, Settings, Desktop, Rest mode, Downloads). Up/down to move, A to pick, B to close.

Game detail page
- A on any game (installed, not installed, downloading or an emulator game) opens its page:
  Overview, Install & Files, Launch Options, Performance and Achievements. A on PLAY starts it.
- Performance profile per game: Balanced (no changes), Quiet (Power saver plan, game at lower
  priority) or High Performance (High performance / Ultimate plan, game at high priority).
  Joyryx restores your power plan when the game closes.
- Launch arguments per game (typed with the on-screen keyboard). Steam games get them through
  Steam; Epic and Ubisoft don't accept arguments from other apps.
- Perf HUD and Sleep after playing can be turned on for just that game.
- Install & Files: size, drive and free space, Verify files, Steam properties, Uninstall.
- Guide button on a game page: the Guide opens on top of the page. Close it (B) or finish in
  Quick Tune, Friends, Customize or Settings and you land back on the same game page.
- Banner & logo: press + (Menu), or press Up from the top of the page to highlight the
  Banner & logo button and press A.
- 8BitDo controllers: + is Menu and - is View. If + doesn't work, go to Settings > Controllers >
  Set the Menu button and press + once.
- Banner: the game's art, logo, and stats (install size, last played, playtime, achievements).
  Menu (or the Banner & logo button) opens SteamGridDB: pick a new banner, logo or cover.
- Launch readiness (left side): installed, latest version, controller, cloud saves, Steam signed in.
- Install & Files: this game's update or download progress and the download queue.
- Launch Options: your controller (connection and, for Xbox controllers, battery), button setup
  and the Joyryx button.
- Performance: FPS counter and frame cap per game, through RivaTuner Statistics Server (free;
  the page links to it if it isn't installed). Joyryx sets them when the game starts and puts
  RivaTuner back when it closes.
- Saves: Steam Cloud save status, size and last save, plus Steam's page of your cloud files.
- Achievements and Steam Cloud status need your Steam key (Settings > Account).
- Controls there: LB/RB switch source (if you have the game on more than one store), Y jumps to
  Performance, X to Install & Files (or ends the game if it's running), Menu changes its art.

Store and Joyryx's built-in browser
- Store has tiles for Steam, Xbox, Epic, GOG, EA, Battle.net and Ubisoft. Each opens the real
  store website inside Joyryx, so you can sign in, browse and buy with the controller.
- Browser controls: left stick = cursor, A = click, right stick = scroll, X = on-screen keyboard,
  LB/RB = back/forward, LT/RT = zoom, Y = reload, B = back, Menu or Guide = close.
- On-screen keyboard: D-pad to move, A types, Y deletes, LB shift, RB space, Menu = Enter, B hides it.
- You type passwords and card details into the store's own page. Joyryx doesn't read or keep them.
  Store sign-ins are remembered inside Joyryx's browser.
- Launcher accounts (Store > Sign in to stores, or Settings > Account): A signs in on the web,
  X opens the launcher app (it needs you signed in once to download and play).
- API keys: Settings > Account > Get key opens the key page in the browser. When Joyryx sees your
  key on the page it asks to save it.

Downloads
- With your Steam key saved, Library > Not installed lists Steam games you own that aren't on
  this PC. A asks Steam to install. Steam opens Big Picture for a moment so you can confirm with
  the controller, then Joyryx comes back once the download starts.
- Downloads (Store, the Guide, or the chip at the top right) shows Steam download progress.
  Epic, GOG and the others download in their own apps, so Joyryx can't show them yet.

Emulators
- Emulators (Home or the launcher tile) is your library of classic games, played through
  RetroArch (free). Joyryx can install RetroArch from Steam in one press.
- Put your own game files in Documents\JOYRYX ROMs, in the folder for their system (snes, nes,
  gba, psx, n64, genesis, ...), or use Add a game folder to pick any folder with the controller.
- Joyryx finds each game, adds cover art from libretro, and downloads the right emulator the
  first time you play a system. Start + Select together quits a game back to Joyryx.
- Quick Tune side panel: live CPU / GPU / RAM, Quick Boost, and real Windows tweaks
  (Performance, Gaming, Privacy, Debloat, Power). Nothing changes until you press Apply.
  Tweaks that need admin show one Windows prompt, and Joyryx tries to save a restore point first.
- Steam friends list (needs your Steam Web API key), join / message friends.
- Customize: SteamGridDB covers, backgrounds and logos (needs a free SteamGridDB key),
  or pick an image from your PC. Dashboard background and accent color.
- Settings: Account, Console mode (start Joyryx at sign-in, keep Joyryx in front,
  switch to Windows desktop, desktop shortcut), Display & sound, Controllers,
  Appearance, Power (sleep after game, play-time reminder, wake from controller), About.
- Rest mode puts the PC to sleep. Screenshots are saved to Pictures\JOYRYX Captures.
- Joyryx never sees your launcher passwords: signing in opens each launcher's own app.
  API keys are saved only on this PC.

How to run it
1. Install Node.js (LTS) from https://nodejs.org if you don't have it.
2. Put your mouse on the monitor you want Joyryx on.
3. Double-click "Start JOYRYX.bat".

Controls
  Controller            Keyboard            Action
  D-pad / left stick    Arrow keys          Move
  A                     Enter               Play / Select
  B                     Esc                 Back / Close / Home
  X                     X or Delete         End the running game
  Y                     F                   Favorite / Apply in Quick Tune
  LB / RB               Q / E               Switch launcher (in a library)
  View (Back/Share)     G                   Guide wheel
  Menu (Start)          Tab or M            Quick Tune
  Xbox Guide button                         Guide wheel, also from inside a game
                        Ctrl+Alt+R          Bring Joyryx back from anywhere
                        C                   Controller setup (remap buttons)
                        F11                 Full screen on/off

Joyryx button: controllers without an Xbox Guide button (for example 8BitDo pads in some modes) get a
button or combo you pick, like Home + A (Settings > Controllers > Joyryx button). Press it during a game
to bring up the Guide: Back to game, End game, Quick Tune, Settings and more. Joyryx opens on the same screen as
the game, on top of it, with the controller going to Joyryx. Leaving Joyryx's menus hands focus and the
controller straight back to the game, no mouse needed.

Xbox Guide button: in Steam, turn off Settings > Controller > "Guide Button Focuses Steam",
or Steam will grab the button first.

API keys (Settings > Account)
- Steam Web API key: https://steamcommunity.com/dev/apikey  (your Steam profile's
  friends list must be visible for the Friends panel to work)
- SteamGridDB key: https://www.steamgriddb.com/profile/preferences/api

Not done yet
- Xbox app, EA app and Battle.net games are not found yet, and only Steam downloads are tracked.
- Steam installs need one confirmation in Steam (in Big Picture, with the controller).
- No clip recording or FPS counter yet.
- Console mode starts Joyryx at sign-in and keeps it in front; it doesn't replace the Windows shell.
- HDR and audio output switching, download scheduling and phone pairing are not built.
- Some sign-in pages (for example Google sign-in) may refuse built-in browsers.
- Joining a Steam friend only starts the same game; it doesn't join their session.

If something goes wrong: Alt+F4 closes Joyryx. Ctrl+Shift+Esc opens Task Manager.
Controller problems: run controller setup (C, or Settings > Controllers), then send me controller-log.json
(Settings > About > Joyryx folder opens it).


FILES (controller file manager)
- Open it from the Guide (Files), from Emulators (Manage game files) or from Settings.
- Left: places (Desktop, Downloads, Pictures, Videos, your ROMs folder, your game folders, drives with
  free space). Middle: the folder. Right: a live preview of the picture, GIF or video you're on.
- A opens a folder (or plays a game that's in your Emulators library). B goes up a folder.
- X: actions. Copy, Move, Paste here, Rename, New folder, Move to the Recycle Bin, Set as
  dashboard background, Open in its Windows app, Sort, Show hidden files.
- Y selects several files. Then X to copy, move or recycle them all at once.
- + pastes what you copied or moved. LB/RB jump between places. Left goes to the places list.
- ROMs: Joyryx recognises game files by system. "Move to ROMs folder > SNES" puts a game where
  Emulators finds it and rescans. Folders can be added to Emulators as game folders.
- Deleting always goes to the Recycle Bin. Joyryx won't change drive roots or Windows' own
  folders, and asks before running any program.

BACKGROUNDS
- Guide > Customize (or Settings > Appearance > Background).
- Presets, animated scenes (Starfield, Aurora flow, Neon grid, Constellation, Liquid waves),
  or your own picture, GIF or video picked with the file manager.
- Moving onto an option previews it live behind Joyryx. A keeps it, B goes back to what you had.
- Background dim makes text easier to read on busy pictures or videos.
- Videos play muted and loop, and pause while a game is running. Calm motion (Settings) stops the
  animated scenes.

CONTROL CENTER (TV mode, sound, Bluetooth, Wi-Fi, phone remote, power)
- Open it from the new quick bar next to the clock (press Up from the top row of Home), or the
  Guide (Control Center, Power). LB/RB switch sections, Left/Right change sliders and choices,
  X refreshes.
- Power: Sleep, Shut down, Restart, Hibernate, Lock, Sign out, Restart into BIOS/UEFI (Windows
  asks permission), Restart Joyryx, Close Joyryx. Shut down and restart count down from 10 so you
  can cancel with B. Sleep timer, and "When the game ends: sleep or shut down".
- Display & TV: which screens Windows uses (TV only, PC only, extend, duplicate), which screen
  Joyryx is on, resolution and refresh rate (keep within 15 seconds or it goes back by itself),
  HDR on/off (sends Win+Alt+B), brightness on laptops. Set things up for the TV, then
  "Save this as TV mode"; do the same for desk mode. After that, one press switches.
- Sound: volume and mute, which device plays sound (TV, speakers, headset), and volume per app.
- Bluetooth: turn it on or off, pair new controllers and headsets, remove devices. If a device
  asks for a PIN, Windows shows its own box.
- Wi-Fi: see your connection, switch between saved networks, disconnect. New networks open
  Windows' Wi-Fi settings so you can type the password there.
- Phone remote: turn it on and scan the QR code. Your phone becomes a controller, touchpad and
  keyboard. Text you send goes to the box Joyryx shows, the store page, or the app in front.
  Only phones with the secret link can use it; "Make a new secret link" locks old phones out.
  The first time, Windows may ask to let Joyryx use the network: choose Allow (private).
- Running apps: see apps with a window and end one that's frozen.
- Files: shortcuts to your folders, drives, the RetroArch BIOS folder and save states.

EMULATOR EXTRAS (Emulators bar)
- Save states: every RetroArch save state with its screenshot. A resumes the game from that
  state (needs RetroArch 1.17 or newer). From now on, Joyryx turns on screenshots for states.
- BIOS check: shows which systems need BIOS files and whether yours are there and match the
  known good copies. A opens the BIOS folder in Files so you can paste yours in. Joyryx never
  downloads BIOS files.
- Controls: per system, choose Nintendo positions (swap A/B and X/Y) and/or the left stick as
  D-pad. Saved as RetroArch remap files; Joyryx won't overwrite remaps you made yourself.
- Game page for an emulator game: Save states and Browse files buttons under Install & Files.

LAUNCHERS (Settings > Launchers, or any launcher tile on Home)
- Steam, Epic, GOG, Xbox, EA app, Ubisoft Connect, Battle.net and Discord each get a setup page:
  1 Install (one press: Windows' own installer, winget, downloads it from the maker)
  2 Sign in (Joyryx opens the app with controller mouse on)  3 Find my games.
- New: EA app, Battle.net and Xbox/PC Game Pass games show in your library and start from Joyryx.
- GOG: sign in to gog.com inside Joyryx to see GOG games you own but haven't installed.
- If Windows asks for permission while installing, that box needs a real mouse click or Alt+Y;
  Windows doesn't let any app press it for you.

CONTROLLER MOUSE (Guide > Controller mouse; also turns on for sign-in steps)
- Left stick moves the pointer (hold LT for fine moves), A clicks (hold to drag), B right-clicks,
  X is Enter, Y opens a floating keyboard that types into the app in front, right stick scrolls,
  D-pad is arrow keys, LB is Alt+Tab, View is Esc, Menu is the Start menu. Home returns to Joyryx.

DISCORD (Guide > Discord, or Control Center > Discord)
- One-time setup inside Joyryx: make a free Discord app named Joyryx on Discord's developer site,
  enter its app ID and secret, then press Authorize in Discord.
- Then: join and leave voice channels in your servers, mute (Y), deafen (X), mic and voice volume,
  see who's talking, change or mute each person's volume, and start a party in your chosen channel.
- Your Discord status shows the game you're playing through Joyryx.
- Not possible for any app but Discord: starting Go Live, creating channels, calling friends.
  "Go Live with your game" opens Discord with controller mouse so you can press it yourself.
- Quick keys work without setup: set Discord's Toggle Mute to Ctrl+Shift+M and Toggle Deafen to
  Ctrl+Shift+D, and Joyryx can press them.

PLAY IDEAS (Guide > Play ideas)
- Quick play: pick 15, 30, 60 minutes or 2 hours+, and Joyryx suggests games that fit, from how
  long you usually play each one, its genre, and whether it's a retro game.
- Backlog roulette: spins through installed games you've barely played.
- Party queue: friends scan the phone remote QR code and add games in its Queue tab.

LIVING ROOM
- Couch handoff: with TV and desk modes saved, the Guide offers "Move to the TV/desk" while a game
  runs: screen, sound and the game window move together (windowed and borderless games).
- Guest mode (Control Center > Power): games only. Settings, store, files, purchases and Discord are
  locked until you enter your 4-button passcode (A, X, Y or D-pad) from the Guide.
- Ambient screen: after 10 minutes idle on Home (change in Display & TV), a slideshow of your game
  art with the time. Any button wakes it.
- Notes for next time: after a session, Joyryx offers to save a note; it shows on the game's page
  and on Home. Edit it under Install & Files.

EMULATORS
- Collections: the System button also cycles Favorites, Most played, Never played and series it
  finds by name (for example "Super Mario series").
- Save states for one game show as a timeline.
- Controls & screen: X sets a screen filter per system. Auto gives home consoles an old-TV CRT look
  and handhelds an LCD grid (needs RetroArch's shaders: Online Updater > Update Shaders).

PC CARE (Control Center)
- Game Doctor: checks graphics driver age, free space, memory, heavy background apps, stacked
  overlays, Game Mode, power plan and pending restarts, with a fix button for each. Joyryx suggests it
  when a game closes within 2 minutes.
- Pre-game boost (Running apps): press X on apps to close when a game starts; they reopen after.
- Night watch (Power): wakes the PC at the time you pick so Steam can download updates, then sleeps
  again when downloads go quiet. Leave the PC asleep, not shut down.
- Storage: free space per drive with a forecast of when it fills up (after a few days of history),
  and big Steam games you haven't played in 3 months, with Uninstall.

THEMES AND PLUGINS (Guide > Themes & plugins)
---------------------------------------------
LB / RB switch between four tabs:
  Themes         Pick a look. A uses it, X shares it as a zip, Y removes a downloaded one.
                 Built in: Arctic, Forest, Neon Midnight, Retro CRT, plus Joyryx default.
  Plugins        Turn plugins on or off. Joyryx shows what each one is allowed to do and asks first.
                 Built in: Playtime stats (adds a Guide page) and Cloud & Web Apps (adds Xbox Cloud,
                 GeForce NOW, YouTube TV and Twitch to your library).
  Get more       Downloads from the community catalog, with Install and Update buttons, or install a zip
                 a friend shared. Downloads must be https and are checked with SHA-256.
  Make your own  Theme maker (colors, font, corners, background, live preview), your add-ons folder,
                 Reload add-ons, a how-to page, and the catalog address.
Also in Settings > Appearance and in Customize.

Your add-ons folder: Documents\JOYRYX Add-ons (themes, plugins, _templates, DEVELOPERS.md).
Put a theme or plugin folder there and press Reload add-ons. Your own copy wins over a built-in one.
Plugins run in a sandbox: they can't see your files, settings or other plugins, and only get the
permissions they list. If an update asks for more, Joyryx turns it off until you approve again.
The community catalog is read from github.com/Moan1985/joyryx-addons (catalog.json). Until that
repository exists, Get more says it isn't online yet. The files for it are in _templates\catalog-repo.
