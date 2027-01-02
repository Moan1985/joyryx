# Changelog

## 0.3.12

- **New console pictures.** The Wikipedia photos from 0.3.11 were sometimes the wrong device (a PC for the SNES, an iPod for the N64). JOYRYX now uses [system_images](https://github.com/dmmarti/system_images), a community collection of console pictures with see-through backgrounds made for game front ends. Every console JOYRYX supports has one. The wrong photos are cleared out by themselves.
- **Your own console picture.** On a console's page, **Console picture** lets you pick any PNG, JPG, WebP or GIF with the controller. JOYRYX keeps a copy, so it stays even if you move the original. **Default picture** goes back.
- **Find games quicker on a console's page:**
  - **Search:** type part of a name with the controller's on-screen keyboard or a real keyboard. "mega x" finds Mega Man X and X2;
  - **Filters:** All, Favorites, Played, Not played yet;
  - **Sort:** A to Z, Recently played or Most played;
  - **A to Z:** pick a letter to show only games starting with it (# for numbers). Only letters that have games are shown;
  - **Clear** shows every game again, and the heading says how many are showing ("12 of 608").
- A real keyboard now types into every JOYRYX typing box (search, rename, notes), instead of its letters acting as shortcuts.

## 0.3.11

- **Console photos show on the Arcade's console cards again.** JOYRYX took each console's main picture from its Wikipedia article. Some articles now show two photos side by side, which gives no main picture, so JOYRYX kept its drawing and never tried again. Now:
  - if the main picture doesn't work, JOYRYX tries a known free photo of the console, then the other photos in the article, and only uses freely licensed ones;
  - a console without a photo is looked up again after a week instead of never, and consoles marked "no photo" by earlier versions are looked up again once.

## 0.3.10

- **Zipped retro games are found.** A zip can hold a game for any console, so JOYRYX only counted zips inside a folder named exactly after a console, like `snes`. Whole sets in folders such as `snes-romset-ultra-us` were skipped. Now:
  - JOYRYX looks inside each zip (only its list of files, not the whole game), so a zip with a .sfc or .smc file in it counts as SNES wherever it is;
  - a console's name anywhere in a folder's name counts, like `snes-romset-ultra-us`, `Super Nintendo ROMs` or `[PS1] collection`.
- **Add SNES games (and every other console's Add button) now asks for your folder** and copies every game in it into JOYRYX, even when the folder's name doesn't say which console. Before, the button only opened JOYRYX's own empty folder. **Open folder** is next to it.

## 0.3.9

- **Every controller works in retro games, wired or Bluetooth.** Some controllers, often over Bluetooth, report their buttons in an unusual order. The pause menu's D-pad didn't work with them (only the stick did), and Start never reached the game, so games sat on their title screen. JOYRYX Retro now reads every connected controller itself and translates each one to the standard layout:
  - PlayStation (DualShock 4, DualSense), Switch Pro and 8BitDo controllers are recognized in their Bluetooth and DirectInput layouts, including the D-pad "hat" many controllers report;
  - when Windows lists the same controller twice (a virtual copy, from Steam for example), the copy follows the real one instead of taking player 1;
  - each other controller that presses a button joins as the next player, up to 4.
- **Pause › Controls is new:**
  - **Button layout:** pick any console button and press the controller button you want for it. Saved for each console.
  - **Layout style:** by position (like the original controller) or by letter (like an Xbox controller).
  - **Left stick:** moves the D-pad, or works as the analog stick (the N64 default).
  - **Set up my controller:** press each button as it's shown, for controllers JOYRYX doesn't know. It's remembered for every console.

## 0.3.8

- **Store spotlight redesigned.** The featured game's text no longer runs into the row below it. Its logo, short description, price and "In your library" tag now stack upward from a fixed gap above the rows, with a soft shade behind them so they read on any background.
- A game's name no longer shows twice when it has a logo, and long names get a smaller size so they fit on two lines.

## 0.3.7

- **Deals show again.** JOYRYX was asking the deals service (CheapShark) for too many prices while you browsed the Store, so it told JOYRYX to slow down and Deals came back empty. Now:
  - the Store only looks up every store's price on a game's own page, not while you move around;
  - JOYRYX spaces out its requests to CheapShark, remembers the answers, and waits when CheapShark says it's busy;
  - while CheapShark is busy, Deals show the last prices JOYRYX got, or Steam's own sales, and say so.
- **Wishlist on sale** now uses Steam's own prices for your Steam wishlist, in one request.
- **Every Store game has art.** JOYRYX now asks Steam for each game's exact pictures, so new games (EA SPORTS FC, Madden, Battlefield and others) show their covers. When a store has no picture, JOYRYX tries SteamGridDB fan art, then IGDB, then makes a JOYRYX cover from the title. This works on every store tab.

## 0.3.6 – Every store's catalog, inside JOYRYX

### Added
- **The JOYRYX Store.** Browse Steam, Epic, GOG, Xbox (with PC Game Pass), EA, Ubisoft and Battle.net from one place, made for the TV and a controller. Open it from **Store › Shop every store**, or a store's own tile.
  - **Store tabs** (LB/RB) and rows like Top sellers, On sale, New, Coming soon, Free to play, PC Game Pass, Epic's free games this week, GOG classics and genres. **See all** opens a whole list, page after page.
  - **A spotlight** follows whatever you're on: the game's art fills the screen, and after a moment its trailer plays silently behind everything.
  - **Search every store at once** (Y). The same game from several stores shows once, with all its stores.
  - **Game pages:** trailers, screenshots, a description, reviews, Metacritic, Game Pass and DRM-free badges, developer, release date, features, system requirements, and **Where to buy**: every store's price side by side, with the lowest price ever.
  - **Buy** opens the game in the store's own app (Steam, Epic, the Microsoft Store), or the store's official page in JOYRYX's browser. You buy there as usual; JOYRYX never takes or sees a payment. When you come back, JOYRYX checks your library and turns **Buy** into **Install** or **Play**.
  - **A wishlist for every store** (X). JOYRYX checks prices every few hours and tells you when something on it goes on sale, anywhere. Your wishlist is also the first row in the Store.
- **Deals** now open the game's full page.

### Fixed
- **Steam trailers didn't play.** Steam now streams its trailers instead of offering video files; JOYRYX plays the streams (with hls.js) on game pages and in the Store.

## 0.3.5 – Real controllers in the tour, fan art for every game

### Added
- **Real controllers in the welcome tour.** The controller step now shows real photos of a PlayStation and an Xbox controller. Each button lights up on the real controller as the tour explains it. JOYRYX starts with the kind of controller you're using and switches to the other one after each full cycle.
- **Every game gets art.** When libretro has no box art for a game, the Scraper now finds fan art from SteamGridDB (using your free SteamGridDB key) and, if there's none, makes a cover itself: the game's title in big type on the console's colours. A new **When nothing is found** setting chooses between fan art then a JOYRYX cover, a JOYRYX cover only, or leaving it empty.
- **Pick art** now shows fan art (with the artist's name) and a **Make a JOYRYX cover** option next to libretro's matches, and the Scraper's results list lets you change fan art or covers too.

### Fixed
- **The BIOS page couldn't scroll.** Each console is now a card you can move to with the d-pad, so the page scrolls all the way down. Consoles that still need a BIOS are listed first, with a count at the top.
- **The Library's launcher bar was hidden under the status icons** (so you couldn't see Emulators when it was chosen). The bar now sits in the Library's own header and slides so the chosen launcher is always in view, and the page tabs at the top have their full width again.

## 0.3.4 – RetroArch and PCSX2 inside JOYRYX, console photos fixed

### Added
- **RetroArch and PCSX2 live inside JOYRYX.** The first time you play a GameCube, Dreamcast, PSP or PlayStation 2 game, JOYRYX downloads the official portable RetroArch (from libretro.com) or PCSX2 (from PCSX2's GitHub), unpacks it into its own emulators folder and starts your game. Nothing is installed in Windows: no setup windows, and no extra entries in Settings › Apps. Uninstalling JOYRYX removes them too.
- **Ready for the TV and a controller.** JOYRYX's PCSX2 skips its setup wizard, starts full screen, uses your PS2 BIOS automatically and has your controller mapped like a PS2 pad. JOYRYX's RetroArch gets your BIOS files and, the first time you play GameCube or PSP, the support files those emulators need.
- **Saves stay safe.** Memory cards and saves from these emulators are kept in Documents\JOYRYX ROMs\saves, so removing JOYRYX or updating an emulator never deletes them.
- **Emulators inside JOYRYX** (Arcade › tools): see which versions you have, check for updates, or remove them. Updates keep your settings and RetroArch's downloaded cores. If you already have RetroArch or PCSX2 installed, JOYRYX keeps using it until you get its own copy.

### Fixed
- **Console photos didn't show** on the console picker. Wikimedia now refuses non-standard picture sizes from apps, and JOYRYX asked for one. It now asks for a standard size, every console card asks for its own photo, and a console that couldn't get one tries again later.

## 0.3.3 – N64 games start, the Scraper's list scrolls

### Fixed
- **Nintendo 64 games failed with "Error loading EmulatorJS runtime".** EmulatorJS misread the N64 core's details when they came from JOYRYX, asked for a version of the core that doesn't exist, and tried to run the "not found" reply as the emulator. It now reads them correctly and loads the right core. The same fix applies to PlayStation and Nintendo DS games, which use the same kind of core. If a PC's graphics can't run these cores, JOYRYX now says so in place of a confusing error.
- **The Scraper's results list didn't scroll.** Moving down the "Not found" list with the d-pad took the highlight off the screen. The list now follows the highlight both ways, wraps from the bottom to the top, fades at the edges to show there's more, and lists every game it couldn't match (not just the first 40). The Pick art grid scrolls the same way.

## 0.3.2 – PlayStation 2, the Scraper and console photos

### Added
- **PlayStation 2.** PS2 games play through PCSX2, the free PS2 emulator, started full screen from JOYRYX. JOYRYX can download PCSX2's official installer for you, and walks you through it on the TV (Arcade › PlayStation 2).
- **Smart disc detection.** JOYRYX reads each disc image to tell which console it's for (PS2, PlayStation, PSP, Saturn, Sega CD, Dreamcast, GameCube), so a PS2 game is found wherever it is in your games folder, even loose or in the wrong console's folder.
- **Add BIOS files the easy way.** Pick a folder or USB stick and JOYRYX copies every BIOS it recognises, including PS2 BIOS files by their contents, whatever they're called.
- **The Scraper**, like Batocera's. Box art, screenshots, title screens and game logos for your retro games from libretro's free art collection, matched the smart way (by cleaned-up title and region, not just the exact file name). Choose what to get, missing art only or everything, one console or all. A scanner screen shows the art as it arrives, and it can keep going in the background. Everything is saved on your PC.
- **Pick art yourself.** For any game the Scraper couldn't match, see the closest boxes and pick one, or search by name (also in a game's Customize › Retro art).
- **Console photos** on the console picker and console pages, from Wikipedia's freely licensed pictures, saved on your PC.

### Fixed
- **The pause menu skipped items** when a controller showed up twice (for example a PlayStation controller plus Steam's copy of it). Every press now moves exactly one item, holding a direction scrolls steadily, and every item, Quit to JOYRYX included, is easy to reach.
- **Game covers are never cut off.** The whole box shows over a soft blur of itself, and a game with no art shows a cartridge-style label with its name.

## 0.3.1 – Pictures that always show

### Fixed
- **Discover's Top pick for you** no longer shows a broken picture when Steam has no banner for a game you own but haven't installed. It uses the game's Steam header, then its cover, and otherwise a clean colored card.
- **No broken-picture icons anywhere.** A picture that can't load tries its backups and then hides, everywhere in JOYRYX.

## 0.3.0 – JOYRYX Retro: a retro console built in

### Added
- **JOYRYX Retro, on the Arcade page.** Play your own retro games inside JOYRYX, the way Batocera and EmulationStation do it. The emulators are built in, so there's nothing else to install and you never see an emulator window. Games open full screen in JOYRYX's own player.
- **Pick a console, then a game.** Retro games get their own library, apart from the normal Library. The Arcade page shows each console you have games for (28 are supported, from Atari 2600 to PlayStation and Saturn). Pick one to see its games.
- **Console art in the black bars.** When a game is narrower than your TV, the bars on each side show the console you're playing: its picture, maker, name and year on one side, and the game's cover and name on the other. You can switch to the game's cover blurred, a simple strip, or plain black.
- **Easy setup with step-by-step help.** **Add games** walks you through it in three steps. **Import games** lets you pick any folder or USB stick, works out which console each file belongs to, and copies it to the right place. BIOS files found in the folder are sorted too. A table shows which file types go with which console.
- **BIOS files page.** Shows which consoles need a BIOS, the exact file names, and a green light when JOYRYX finds them. If you start a game that needs a missing BIOS, JOYRYX tells you and takes you there. JOYRYX never downloads BIOS files or games: use files from consoles and games you own.
- **Pause menu.** Press Home, or hold Select + Start, any time. Resume, save to 3 slots, load (with a picture of each save), change the screen and art, see the controls, restart, or quit. Quitting saves where you are, so **Continue** on the Arcade page picks up right there.
- **Retro settings for every console or just one.** Bars beside the game, picture style (sharp pixels, smooth, CRT TV with scanlines, handheld LCD grid), shape (original or stretched), save on quit, and the pause hint. Change them in Arcade › Retro settings, or while playing; one console's own settings win over the rest.
- **Save states page** listing every retro save, ready to resume.
- If you already use RetroArch, you can still pick it per console in Retro settings. GameCube, Dreamcast and PSP need RetroArch.

- **Connections** in Settings: RetroAchievements, ScreenScraper, IGDB + Twitch and IsThereAnyDeal. Each one can be added from your phone (scan a code, paste), by signing in on the PC, or by typing with the controller.
- **RetroAchievements**: badges on your retro games, an Achievements view in the Arcade, a game's achievements on its page and in the retro pause menu, and a recap of what you unlocked when you finish playing. Games are matched by ROM hash, then by name.
- **Attract mode**: rest on a retro game and its video, logo and story play beside the console's games (ScreenScraper).
- **Deals across every store** (CheapShark): best deals, under $5, biggest discounts, big games, just added, and your Steam wishlist on sale. Every store's price for a game and its lowest ever; with an IsThereAnyDeal key, prices in your own currency.
- **Media & Live** tab on every game page: about the game, trailers, screenshots in a full-screen gallery, and who's streaming it on Twitch right now.
- **Home trailers**: rest on a game and its trailer (or a slow screenshot slideshow) fades in behind it. It can be switched off in Settings.

- **A new look for the Store**: a living JOYRYX backdrop (your own game covers drifting on a tilted wall, an ember grid floor, floating controller symbols and the JOYRYX slash), and real art on every tile: your games from each launcher, the games actually on sale, and a shine across the one you're on.
- **Deals open the store's own page**, never the deal site's "verify you are human" check: Steam deals open the game's Steam page, other stores open straight to the game (or the store's search for it), and anything else opens in your normal web browser.
- **Deal art is always whole.** Every deal picture is fitted in full (never cropped or stretched) over a soft blur of itself, broken pictures fall back to the store's own thumbnail, and the grid scrolls a whole row at a time.
- **Open in your web browser.** In JOYRYX's browser, View opens the page in your normal web browser, and a notice says so when a site blocks built-in browsers.

### Changed
- JOYRYX is now licensed under the **GNU GPL v3** (see LICENSE), because the built-in emulator (EmulatorJS) is GPL v3. Some of the emulator cores are for non-commercial use only, so JOYRYX stays free. Credits and sources are in `emulator/SOURCES.md`.
- The Home dock tile "Emulators" is now **Retro**.
- **One official logo everywhere.** The approved JOYRYX logo (the symbol and the JOYRYX wordmark with the orange slash across the X) is now used throughout: the boot screen, a new startup video, the welcome tour, the rest screen, the Arcade page, the retro player and the new animated installer.
- **New animated installer and uninstaller** for Windows, with controller support.
- **Open the Guide the same way on every controller:** hold the middle button and press the bottom button. PS + ✕ on PlayStation, Xbox button + A on Xbox, Home + B on Nintendo-style controllers. It works in games too, and the middle button alone no longer clashes with Steam or the Windows Game Bar. (In a retro game, the middle button alone still opens the pause menu.)
- **Menus wrap round.** In every list and menu, Up on the first item jumps to the last and Down on the last jumps back to the first, on pages, the dashboard, the Library, Store, Deals, Settings and the Guide.
- **Updates from inside JOYRYX.** JOYRYX checks GitHub for a new version, asks first, downloads and checks it, then updates itself in the same folder and reopens. Settings › About › Check for updates does it any time.
- **The Guide keeps your place.** Opening and closing the Guide from the Store, Downloads, Deals, Settings, a game page or any other screen brings you back to that screen, right where you were, instead of the dashboard.
- **Adding a SteamGridDB or Steam Web API key works fully by controller.** A new screen offers three ways: scan a code and paste the key on your phone (easiest), sign in on the PC, or type it with the on-screen keyboard. The SteamGridDB art picker's "Add key" button works with the controller too.
- **Missing game art is filled in for you, once.** The first time a SteamGridDB key is connected, JOYRYX looks for games with a missing cover, banner or logo and adds art from SteamGridDB, just that one time. Art that's already there isn't touched, and after that all art changes are yours to make.
- **Home › Launchers:** the selected launcher tile is never cut off at the top any more. The row has room above and below for the tile to lift and glow, on every screen size from 720p to 4K.
- **Smoother installer with new sounds.** The animated installer now draws its pictures once and reuses them, waits for the screen's refresh before showing each frame, and gets the processor ahead of the file copying, so the animation stays smooth. New original sounds: a deep power-up, low button clicks, a servo-like engage when the install starts, and a resolved chord with a glassy shimmer at the end.
- **The web browser goes by button position on every controller:** left stick moves the pointer, right stick scrolls, the bottom button selects and the right button goes back.

## 0.2.4 – Live download progress

### Fixed
- **Download bar moves live.** Steam only saves how much of a download is done now and then, often only at the start and the end, so the bar sat at 0% and then jumped to 100%. JOYRYX now also measures the files Steam is writing as the download happens, so the bar and the "MB of MB" count move along with it, every second and a half. It shows 99% until Steam says the game is ready.

### Added
- **Settings › About › Capture screenshots.** Takes a picture of each main JOYRYX screen and saves them to Documents › JOYRYX Screenshots, for sharing or the website. Social Hub and Friends are left out because they show other people's names.

## 0.2.3 – Art picker fix

### Fixed
- **SteamGridDB art picker (Covers, Banners, Logos):** artwork now shows in full. The tiles were collapsing, so pictures overlapped each other and got cut off, and logos could look empty. Covers are 2:3, banners are wide, and logos sit on a checkerboard so white logos are easy to see.
- Thumbnails that won't load now fall back to the full image. If that fails too, the tile says "No preview" instead of showing a broken picture.
- Logos are shown four per row, and the D-pad moves through them correctly.

## 0.2.2 – Page transitions

### Added
- **Parallax stack page transition.** When you switch pages with LB or RB, or by clicking a page name, the new page slides in over the old one from the side you pressed. The old page drifts away, dims and fades. Home takes part too. The slide takes about a third of a second, and pressing again finishes it at once, so quick LB/RB tapping never waits.
- Calm motion (Settings › Appearance) and Windows' reduced-motion setting turn it off.

### Fixed
- Pages no longer fade in again every time they refresh their own information, such as live stats on Command. That repeated fade could look like a flicker.

## 0.2.1 – Smoother Home screen

### Fixed
- **Jump back in:** the selected game grows without its artwork being cut off at the top. The row has more room above it, and the glow shows all the way around.
- **Hero title flicker:** moving between games no longer flashes the game's plain name before its logo appears. Logos for Jump back in games load ahead of time. When a logo isn't ready yet, the previous title stays up until it is.
- **No jumping buttons:** the title area keeps the same height whether a game shows a logo or a name, so Play and Game details stay in place.
- **720p:** Play and Game details no longer overlap the Jump back in label on smaller screens.

## 0.2.0 – Welcome tour

### Added
- **Welcome tour for first-time users.** The first time JOYRYX opens, a 13-step animated tour starts after the intro and controller setup. It explains:
  - controller basics and the hint bar
  - Home and the seven pages (Discover, Playroom, My Journey, Command, Workshop, Arcade, Social Hub)
  - the Library
  - game pages and game profiles
  - the Guide
  - Quick Tune and its restore point
  - emulators and the Arcade
  - friends, phone remote and Guest mode
  - themes and plugins
  - console mode, with an emergency exit
- **Skip tour.** Press X, or click Skip tour, on any step. On the first step, B or Esc also skips.
- **Watch it again.** Go to Settings › About › Welcome tour.
- People updating from 0.1.0 don't get the tour automatically. A one-time message tells them where to find it.

### Details
- The tour is controller-first:
  - A, D-pad right or RB moves forward.
  - B, D-pad left or LB goes back.
  - It also works with arrow keys, Enter and Esc, or a mouse.
- It uses your current theme colors and scales for 720p, 1080p and 4K TVs.
- **Calm motion** (Settings › Appearance) turns off its animations.
- If controller setup or another prompt appears during the tour, the tour waits and comes back at the same step.

## 0.1.0 – First public beta
- First public release on GitHub.
