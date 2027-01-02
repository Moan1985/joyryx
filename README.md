<p align="center"><img src="ui/brand/joyryx-horizontal-solar-ember.svg" alt="JOYRYX" width="420"></p>

<p align="center"><b>Turn your Windows gaming PC into a living-room console.</b><br>Boot straight into JOYRYX and do everything with a controller.</p>

<p align="center"><a href="../../releases/latest"><b>⬇ Download JOYRYX for Windows</b></a> &nbsp;·&nbsp; Windows 10 and 11 (64-bit) &nbsp;·&nbsp; free and open source</p>

> **Beta.** JOYRYX is in early testing. Expect bugs, and please [report them](../../issues/new/choose).

## Install JOYRYX

1. Open the **[latest release](../../releases/latest)** and download **`JOYRYX-Setup-0.3.6.exe`** (under *Assets*).
2. Open the file you downloaded. JOYRYX Setup starts with its intro.
3. Press **Install** (or **Enter**, or **A** on a controller). Setup copies JOYRYX to your user folder, adds a Desktop and Start menu shortcut, and you're done. No administrator password is needed.
4. Press **Start** to open JOYRYX. A short welcome tour shows you around.

That's it. **You don't need Node.js, a terminal or any other download.** JOYRYX keeps itself up to date: when a new version is out it asks you on the TV, and updates itself if you say yes.

### What Windows will say, and what to press

JOYRYX is new and isn't code-signed yet, so Windows and your browser don't recognise it. That's why you may see one or more of these warnings. They're normal for new apps from small developers. Only follow these steps for the file you downloaded **from this page** (github.com/Moan1985/joyryx).

**1. Your browser, while downloading**

- **Microsoft Edge:** *"JOYRYX-Setup-0.3.6.exe isn't commonly downloaded. Make sure you trust JOYRYX-Setup-0.3.6.exe before you open it."*
  Point at the download, press the **⋯** (More actions) button, then **Keep**. If Edge asks again, press **Show more** › **Keep anyway**.
- **Google Chrome:** *"JOYRYX-Setup-0.3.6.exe isn't commonly downloaded"* or *"may be dangerous"*.
  Open the downloads list (**Ctrl + J**) and press **Keep** (or **Download suspicious file**).
- **Firefox** usually downloads it with no warning.

**2. "Windows protected your PC" (the blue window)**

When you open the installer, Windows may show a blue window:

> *Windows protected your PC. Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.*

There's only a **Don't run** button at first. To continue:

1. Press **More info** (the small link under the message).
2. Check that **App:** says `JOYRYX-Setup-0.3.6.exe`. **Publisher:** says *Unknown publisher* because JOYRYX isn't signed yet.
3. Press **Run anyway**.

Windows remembers your choice for this file, so you won't see it again for this version.

**3. "Smart App Control blocked an app that may be unsafe" (some Windows 11 PCs)**

If this message has only an **OK** button and no *Run anyway*, **Smart App Control** is on. It blocks every app that isn't signed, and there's no way to allow just one app. Your choices:

- **Don't install JOYRYX on this PC for now.** Smart App Control stays on. JOYRYX plans to be signed in the future, and then it will pass.
- **Turn Smart App Control off.** Open **Windows Security** › **App & browser control** › **Smart App Control settings** › **Off**, then open the installer again. JOYRYX needs it to stay off while you use JOYRYX. On older Windows 11 versions you can't turn it back on later without resetting Windows, so decide carefully. Microsoft explains it here: [Smart App Control](https://support.microsoft.com/windows/smart-app-control-overview-285ea03d-fa88-4d56-882e-6698afdb7003).

**4. "Windows Defender Firewall has blocked some features of this app"**

This can pop up the first time you use the **phone remote** or **add an API key from your phone**. JOYRYX shows a page your phone opens over your home Wi-Fi.
Tick **Private networks** (leave *Public* unticked) and press **Allow access**. If you press Cancel, everything else in JOYRYX still works. Only the phone features won't connect.

**5. Your antivirus**

Microsoft Defender may scan the installer for a few seconds before it opens. That's normal. If any antivirus quarantines JOYRYX, please [open an issue](../../issues/new/choose) with its name and the message it showed, and don't turn your antivirus off.

### Check your download (optional)

Each release lists the installer's **SHA-256** checksum. To compare it, open **PowerShell** in your Downloads folder and run:

```powershell
Get-FileHash .\JOYRYX-Setup-0.3.6.exe -Algorithm SHA256
```

The long code it prints should match the one on the release page exactly.

### Update, move or uninstall

- **Update:** JOYRYX checks for new versions by itself. You can also check from **Settings › About › Check for updates**. It downloads the new installer, checks it matches the release, installs it in the same folder and opens JOYRYX again. Your games, settings, art and saves stay as they are.
- **Install somewhere else:** in Setup, press **Options** to pick another folder or turn the shortcuts off.
- **Uninstall:** **Windows Settings** › **Apps** › **Installed apps** › **JOYRYX** › **Uninstall**, or run *Uninstall JOYRYX* from the install folder.

## What's new

**0.3.12:** New console pictures, your own picture for any console, and search, filters and A–Z for each console's games.

**0.3.11:** Console photos show on the Arcade's console cards again.

**0.3.10:** Zipped retro games are found wherever they are, and each console's Add games button picks your own folder.

**0.3.9:** Every controller works in retro games, wired or Bluetooth, and Pause › Controls lets you change the button layout for each console or teach JOYRYX a new controller.

**0.3.8:** A redesigned Store spotlight.

**0.3.7:** Deals work again when CheapShark is busy, and every Store game has art (Steam's own pictures, SteamGridDB fan art, IGDB or a JOYRYX-made cover).

**0.3.6:** The JOYRYX Store: every launcher's catalog inside JOYRYX, with game pages, trailers, every store's price and a wishlist. Buying happens in each store's own app or page.

**0.3.5:** Real PlayStation and Xbox controllers in the tour, fan art or a JOYRYX-made cover for every game, a scrollable BIOS page, and a fixed Library launcher bar.

**0.3.4:** RetroArch and PCSX2 now live inside JOYRYX (downloaded the first time you need them, nothing to install), and console photos show again.

**0.3.3:** Nintendo 64, PlayStation and DS games start again, and the Scraper's results list scrolls with the d-pad.

**0.3.2:** PlayStation 2 through PCSX2, smart disc detection, easy BIOS adding, a Batocera-style Scraper (box art, screenshots, title screens, logos), console photos, and a fixed pause menu.

**0.3.1:** pictures always show. Discover's Top pick no longer shows a broken picture, and no broken-picture icons appear anywhere.

**0.3.0:**

- **JOYRYX Retro:** a retro console built into the Arcade page, like Batocera or EmulationStation. Add your own game files (ROMs), pick a console, then a game, and play full screen with console art in the black bars. There's a pause menu with save states.
- **Connected services:** RetroAchievements, ScreenScraper attract-mode videos, deals across every store (CheapShark and IsThereAnyDeal), game details and live Twitch streams (IGDB), and Steam trailers behind the Home screen. Add each service's key from your phone by scanning a code.
- **A new Store look** with your own game art, and **deals that open the store's own page**.
- **Menus wrap round:** Up on the first item jumps to the last, and Down on the last jumps back to the top.
- **The Guide keeps your place:** opening the Guide never sends you back to the dashboard.
- **The animated JOYRYX installer**, and **updates from inside JOYRYX**.

See the [changelog](CHANGELOG.md) for everything in every release.

## What it does
- **One library for every launcher:** Steam, Epic, GOG, Xbox, EA, Battle.net, Ubisoft, plus retro games built in.
- **JOYRYX Store:** every launcher's catalog in one place (Steam, Epic, GOG, Xbox with PC Game Pass, EA, Ubisoft, Battle.net) with game pages, trailers, every store's price and a wishlist with sale alerts. Buy opens the store's own app or page.
- **JOYRYX Retro:** your own retro games on 29 consoles with emulators built in, GameCube, Dreamcast, PSP and PlayStation 2 through RetroArch and PCSX2 kept inside JOYRYX, a Scraper for box art and screenshots, save states, achievements and console photos.
- **Controller first:** Home + the bottom button opens the Guide over any game (PS + ✕, Xbox + A, Home + B on Nintendo-style pads). No mouse or keyboard needed.
- **Pages for everything:** Home, Discover, Playroom, My Journey, Command, Workshop, Arcade and Social Hub.
- **PC controls from the couch:** displays, sound, Wi-Fi, Bluetooth, power, and Quick Tune (with a restore point).
- **Make it yours:** themes, sandboxed plugins and a theme maker.
- **Local first:** your library, play history and settings stay on your PC.

See [docs/TESTING.md](docs/TESTING.md) for what to try and how to report problems.

## Privacy
JOYRYX keeps everything on your PC. API keys you add (Steam Web API, SteamGridDB, RetroAchievements, IGDB, IsThereAnyDeal) are stored only in your own app-data folder, never in this repository, and are sent only to the service they belong to. JOYRYX never sees store passwords or card details: you sign in and pay on each store's own page.

## For developers
Run from source (Windows 10 or 11, [Node.js](https://nodejs.org) LTS):
```
npm install
npm start
```
- Build the installer the release uses: `bash installer/build.sh` (see the comments in the script for what it needs). The output goes in `dist/installer/`.
- Themes and plugins: [addons-templates/DEVELOPERS.md](addons-templates/DEVELOPERS.md).
- Feature status: [docs/joyryx-expansion-status.md](docs/joyryx-expansion-status.md).
- Optional: copy `config.example.json` to `config.json` for start-up defaults. `config.json` is never committed.

## License
JOYRYX is free software under the GNU General Public License v3 (see `LICENSE`). The built-in emulator is [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) (GPL v3) with libretro cores; see `emulator/SOURCES.md` for each core and its license. Some cores are for non-commercial use only. JOYRYX does not include or download any games or BIOS files. Retro game art comes from the [libretro thumbnails](https://github.com/libretro-thumbnails) collection. Console pictures come from [system_images](https://github.com/dmmarti/system_images) by dmmarti, a community collection made for game front ends, and stay credited to their makers; you can also pick your own picture for any console. The controller photos in the tour are from Wikimedia Commons: "DualSense Edge Controller" by Sonson2 (CC0) and "Microsoft-Xbox-One-controller" by Evan-Amos (public domain). Fan art comes from [SteamGridDB](https://www.steamgriddb.com) and stays credited to its artists. The Store's information comes from each store's public catalog (Steam, GOG, the Microsoft Store and Epic's store data, which isn't an official public interface and can change), [IGDB](https://www.igdb.com) and prices from [IsThereAnyDeal](https://isthereanydeal.com) and [CheapShark](https://www.cheapshark.com). JOYRYX never sells games or handles payments: buying always happens in the store itself. Streaming trailers play with [hls.js](https://github.com/video-dev/hls.js) (Apache-2.0, in `ui/vendor`). [RetroArch](https://www.retroarch.com) and [PCSX2](https://pcsx2.net) are separate free software (GPL v3). JOYRYX doesn't ship them: it downloads the official portable builds, unchanged, from [libretro's build server](https://buildbot.libretro.com/stable/) and [PCSX2's GitHub releases](https://github.com/PCSX2/pcsx2/releases) the first time a game needs them, where their source code is also available. JOYRYX unpacks them with [7-Zip](https://www.7-zip.org)'s `7za.exe` (GNU LGPL), included in `bin/`.
