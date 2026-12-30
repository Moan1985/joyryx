<p align="center"><img src="ui/brand/joyryx-horizontal-solar-ember.svg" alt="JOYRYX" width="420"></p>

<p align="center"><b>Turn your Windows gaming PC into a living-room console.</b><br>Boot straight into JOYRYX and do everything with a controller.</p>

> **Beta.** JOYRYX is in early testing. Expect bugs, and please [report them](../../issues/new/choose).

## What's new
**0.3.0: JOYRYX Retro.** A retro console is now built into the Arcade page, like Batocera or EmulationStation. Add your own game files (ROMs) with the step-by-step Add games screen, pick a console, then a game, and it plays full screen inside JOYRYX with console art in the black bars. Press Home (or hold Select + Start) for the pause menu with save states. Nothing else to install. See the CHANGELOG for everything.

**0.2.4:** Steam download bars now move live instead of jumping from 0% to 100%.

**0.2.3:** fixed the SteamGridDB art picker. Covers, banners and logos now show in full.

**0.2.2:** pages now slide in with a parallax stack transition when you switch with LB or RB.

**0.2.1:** the Home screen is smoother. The selected Jump back in game is never cut off, and game titles no longer flicker as you move along the row.

**0.2.0:**
- **Welcome tour.** New users get a short animated tour the first time JOYRYX opens. It covers the controller basics, Home, the seven pages, the Library, game pages, the Guide, Quick Tune, emulators, playing with friends, themes and console mode.
- **Skip it any time** with X (or the Skip tour button), and **watch it again** from **Settings › About › Welcome tour**.

See the [changelog](CHANGELOG.md) for every release.

## What it does
- **One library for every launcher:** Steam, Epic, GOG, Xbox, EA, Battle.net, Ubisoft, plus retro games through RetroArch.
- **Controller first:** the Guide button opens JOYRYX over any game; no mouse or keyboard needed.
- **Pages for everything:** Home, Discover (what to play next, Gaming Session), Playroom (couch multiplayer, Game Night, tournaments), My Journey (play history, Trophy Room), Command (PC status, Game Profiles), Workshop (themes, plugins, Dashboard Studio), Arcade (retro, Time Machine) and Social Hub (friends, Play Together).
- **PC controls from the couch:** displays, sound, Wi-Fi, Bluetooth, power, Quick Tune (with a restore point).
- **Make it yours:** themes, sandboxed plugins and a theme maker.
- **Local first:** your library, play history and settings stay on your PC. Nothing is uploaded.

## Install (testers)
1. Download `JOYRYX-Setup-x.y.z.exe` from [Releases](../../releases).
2. Run it. Windows may say *"Windows protected your PC"* because the app isn't code-signed yet: choose **More info → Run anyway**.
3. JOYRYX updates itself when a new version is released.

See [docs/TESTING.md](docs/TESTING.md) for what to try and how to report problems.

## Run from source (developers)
Requires [Node.js](https://nodejs.org) LTS on Windows 10 or 11.
```
npm install
npm start
```
Build the installer: `npm run dist` (output in `dist/`). Pushing a `v*` tag builds and publishes a release with GitHub Actions.

Optional: copy `config.example.json` to `config.json` for start-up defaults. `config.json` is never committed.

## Make themes and plugins
See [addons-templates/DEVELOPERS.md](addons-templates/DEVELOPERS.md).

## Privacy
JOYRYX keeps everything on your PC. API keys you enter (Steam Web API, SteamGridDB) are stored only in your own app-data folder, never in this repository. Online lookups use public or your own authorised APIs.

## Status
Feature status by requirement: [docs/joyryx-expansion-status.md](docs/joyryx-expansion-status.md).

## License
JOYRYX is free software under the GNU General Public License v3 (see `LICENSE`). The built-in emulator is [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) (GPL v3) with libretro cores; see `emulator/SOURCES.md` for each core and its license. Some cores are for non-commercial use only. JOYRYX does not include or download any games or BIOS files.
