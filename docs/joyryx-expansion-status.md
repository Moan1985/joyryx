# JOYRYX expansion: implementation tracker

Source: JOYRYX Feature Expansion Master Brief. Statuses: **Already implemented**, **Implemented & tested**, **Implemented, hardware validation pending**, **Blocked by provider or prerequisite**, **Not yet implemented**.

## Phase 0 audit (what the app already has)

Stack: Electron 37, plain JavaScript. Main process modules (`main.js`, `library.js`, `launchers.js`, `processes.js`, `pcctl.js` + `ctl.cs`, `system.js`, `online.js`, `gamedetail.js`, `emulators.js`, `emuextra.js`, `discord.js`, `files.js`, `addons.js`, `remote.js`), one renderer (`ui/app.js`, `ui/style.css`, `ui/features.css`). Persistence: `settings.json` in app data (main) and localStorage keys `rally.*` (renderer; names kept for compatibility). No build step; tests are Playwright scripts against a mocked bridge plus Electron start-up checks.

Reusable pieces found:
- Library scan for Steam, Epic, GOG, Ubisoft, EA, Battle.net, Xbox; owned-not-installed Steam and GOG games; SteamGridDB art.
- Launch/exit lifecycle (`processes.js`, `game:state` events) with per-game power profile, FPS overlay and frame cap applied on launch and restored on exit (`gamedetail.js` applyProfile/restoreProfile).
- Game detail page, Quick play (time-boxed picks), Backlog roulette, Party queue, Guest mode, Couch handoff, notes for next time.
- Steam friends and achievements (with the user's own Steam Web API key), Discord local RPC (voice, party, presence).
- Control Center: power, displays and refresh rate, HDR, sound devices and app volume, Bluetooth, Wi-Fi, phone remote, running apps, files. XInput battery levels. Game Doctor, Night watch, Storage forecast.
- Emulators: RetroArch, ROM scan by system, collections, save-state browser, BIOS check, per-system button layouts and CRT/LCD shaders.
- Themes and plugins (sandboxed iframes with permissions), community catalog format, theme maker.

## Capability matrix (data sources)

| Need | Source used | Limits |
|---|---|---|
| Genres, local/online multiplayer, release dates | Steam store `appdetails` (public, rate limited, cached 30 days) | Steam games only. Other launchers: user tags, otherwise Unknown |
| Playtime | Steam's own playtime (lifetime) + JOYRYX session log (from actual launch/exit events) | Kept as separate scopes, never added together |
| Achievements | Steam Web API with the user's key (existing) | Other launchers: no permitted API wired in |
| Friends, their games | Steam Web API (friend list existing; owned games only when the friend's profile is public) | Private profiles stay Unknown |
| Free game promotions | GamerPower public API (credited) | Optional, needs internet |
| CPU, RAM | Node `os` | |
| GPU use, disk throughput | Windows performance counters | GPU temperature: not exposed without vendor tools or admin, shown as unavailable |
| Controller battery | XInput | Xbox-protocol pads only |

## Requirements

(Statuses filled in as each phase lands; see the bottom of this file for the final report.)

| ID | Status | Where / notes |
|---|---|---|
| NAV-01 Tabbed shell | Implemented & tested (controller hardware validation pending) | Tab row in the top bar (`ui/pages.js`); LB/RB on Home and pages (library keeps LB/RB for launchers); B returns to Home or closes a subpage; per-page focus, scroll and filters remembered; row scrolls with the active tab visible at small widths. Home Friends → Social Hub, Home Emulators → Arcade; the Library, Store, friends panel and emulator library are unchanged. |
| NAV-02 Page anatomy | Implemented & tested | Shared hero, buttons, rails, grids, tiles, stats; hints in the existing footer; 720p, 1080p, 4K (200%) checked; reduced motion and Calm motion respected. |
| VIS-01 Identity | Implemented & tested | Official logo untouched, Solar Ember tokens, slashes and corner wedges, semantic status colors, custom themes apply to pages. |
| DISC-01 Recommendations | Implemented & tested | Local, explained score (installed, favorites, backlog, recent play, long-unplayed favorites, genre affinity). Games are kept per launcher entry; there is no cross-launcher merging of the same title. |
| DISC-02 Gems / never played / backlog | Implemented & tested | "Never played" only for Steam games with a known 0 minutes; backlog statuses shared with My Journey (Y on any game). |
| DISC-03 Roulette | Implemented & tested | Filters (installed/owned, genre, local/online), reroll, Play/Install, Details, dismiss; never launches on its own. |
| DISC-04 Upcoming / free | Free promotions: Implemented, network validation pending. Upcoming releases: Not yet implemented | GamerPower public API, credited, cached 6 h, expired offers drop out. Needs internet on your PC (blocked in the build sandbox). |
| DISC-05 Friends discovery | Implemented, validation pending with your Steam key | "Friends are playing" from Steam presence. |
| SESSION-01..04 Gaming Session | Implemented & tested | Time, mood, options; 3 to 5 explained picks; reroll; relax filters on no match; optional reminder (never closes a game); recap after a real exit; preferences saved; history can be cleared in My Journey. |
| PLAY-01 Local multiplayer catalog | Implemented & tested | Steam store categories (Shared/Split Screen) plus your yes/no tags; online-only games excluded. Player counts only when you tag them (Steam does not publish them). |
| PLAY-02 Controllers | Partly implemented, hardware validation pending | Slots show XInput (Xbox-protocol) pads with battery; rename slots; controller test opens the existing button setup. DirectInput pads such as your 8BitDo in D-input mode are not listed in slots; no rumble "identify" yet. |
| PLAY-03 Guests | Already implemented + extended | Existing passcode guest mode; temporary guest names in Playroom with a clear button. |
| PLAY-04 Family filter | Implemented & tested | Steam age under 13 or your family tag; unrated games left out and explained; not parental control. |
| PLAY-05 Tournament | Implemented & tested | 2 to 16 entrants, byes, scores (X/Y), winner pick, corrections reset later rounds, saved and resumable, reset with confirmation. |
| PLAY-06 Quick switching | Already implemented | Party queue and the existing launch/close flow with confirmation. |
| NIGHT-01..03 Game Night | Implemented & tested | Player count, guest names, focused Playroom, queue/tournament shortcuts; exit changes nothing persistent. Session rules not yet. |
| JOUR-01 Stats | Implemented & tested | Session log from real launch/exit (`hub.js`), crash recovery to last heartbeat, sub-30-second starts ignored; Steam lifetime shown separately, never added. |
| JOUR-02 Achievements | Steam: Implemented (needs your key). Other launchers: Blocked by provider | Unlocked Steam achievements can be pinned in the Trophy Room. |
| JOUR-03 Backlog | Implemented & tested; ratings and notes: Not yet implemented | |
| JOUR-04 Screenshots | Implemented & tested; game/date filters: Not yet implemented | JOYRYX captures and Steam screenshot folders only; Recycle Bin with confirmation; favorite; show in folder. |
| JOUR-05 Recaps | Implemented & tested; export: Not yet implemented | Week, month, year from recorded sessions; honest empty states. |
| JOUR-06 Profile | Partly implemented | Local name, favorite genre, retention and privacy. Avatar not yet. |
| TROPHY-01/02 Trophy Room | Implemented & tested | Completed games, pinned real achievements, JOYRYX milestones labeled separately; X pins/unpins. |
| CMD-01 Monitoring | Implemented & tested (GPU counter needs Windows validation) | CPU, RAM, drives; GPU 3D use from Windows counters; temperatures shown as unavailable; sampled every 3 s only while Command is open and not during games. Network throughput not yet. |
| CMD-02/03 Display, audio, network | Already implemented | Control Center sections, opened from Command. |
| CMD-04 Storage | Partly implemented | Existing storage view and per-game Steam uninstall; moving installs not yet. |
| CMD-05 Performance | Already implemented | Quick Tune (restore point, reversible), Game Doctor, running apps with confirmation. |
| CMD-06 Controller info | Partly implemented; firmware: Blocked | No official firmware API is used. |
| PROFILE-01..03 Game Profiles | Implemented, hardware validation pending | Power plan, volume (new), FPS counter, frame cap; applied on actual start; undone on exit, failed start, and after a crash (`profile-restore.json`, unit tested); list, turn off all, recent results. Display presets not included. |
| WORK-01 Themes | Already implemented + Workshop | Reset to Solar Ember always on the page. Density and widget styles not yet. |
| WORK-02 Plugins | Already implemented | Sandboxed frames with declared permissions; safe mode and rollback not yet. |
| WORK-03 Boot animation / sounds | Boot video: Implemented & tested. Sound packs: Not yet implemented | MP4/WebM, muted, skippable, 8-second cap, still logo with reduced motion, official intro restored if the file fails. |
| WORK-04 Community widgets | Not yet implemented | Needs a declarative widget schema. |
| WORK-05 Layout presets / sharing | Partly implemented | Named Studio presets; theme zips with validation. Layout import/export files not yet. |
| WORK-06 Catalog source | Already implemented | Repository Moan1985/joyryx-addons still needs to be created on GitHub. |
| STUDIO-01..03 Dashboard Studio | Implemented & tested | Show/hide Home sections, swap the lower rows, named presets, save/cancel/reset; at least one Home row stays; tab row and Workshop always reachable; Home navigation skips hidden rows. Adding new widgets not yet. |
| ARCADE-01 Retro collection | Already implemented + Arcade page | |
| ARCADE-02 Platform presentation | Partly implemented | Generation timeline and scanline styling; system-specific art not yet. |
| ARCADE-03 Save states | Already implemented | |
| ARCADE-04 RetroAchievements | Blocked by prerequisite | Needs your RetroAchievements account, its web API key and ROM hashing. |
| ARCADE-05 Favorites / stats | Implemented | |
| ARCADE-06 Visual presets | Already implemented | CRT/LCD shaders per system. |
| TIME-01/02 Time Machine | Implemented & tested | By console generation (system release years); a game's year only when you set it (Y); others under Year unknown. |
| SOC-01 Friends | Already implemented + Social Hub | Steam only, labeled. |
| SOC-02 Discord | Already implemented | Local RPC voice/party controls from the Hub. |
| SOC-03 Invites | Partly implemented | Join through Steam, invite through Steam chat; no official cross-launcher invite API. |
| SOC-04 Game night planner | Implemented & tested | Local plan, reminder 30 minutes before, copy invite text; JOYRYX never messages anyone. |
| SOC-05 Shared recommendations | Implemented | Play Together and Join in. |
| SOC-06 Privacy | Partly implemented | Nothing uploaded; clear friend game cache; accounts in Settings › Accounts. |
| TOGETHER-01/02 Play Together | Implemented & tested with test data; validation pending with your key | Confirmed common ownership only from visible libraries; private libraries listed as unknown; multiplayer only when Steam info says so; crossplay not claimed. |

## Tests run (cloud build machine)
- `node --check` on every script; PowerShell parse check and C# compile of the icon helper.
- Unit tests: session log (recovery, short starts, retention), tags validation, Steam info parsing and queue, monitor, crash-safe profile restore (power plan + volume), bracket (2, 3, 5, 8, 13 entrants, corrections).
- Playwright against a mocked bridge: every page at 1280×720, 1920×1080 and 1920×1080 at 200% (4K), Gaming Session, roulette, tournament to a champion, Trophy Room pinning, Dashboard Studio save, Time Machine, Play Together; no script errors.
- Electron start-up on Linux: all eight tabs open without errors; live monitor values.

## Needs your Windows PC
Controllers (slots, battery), GPU counter, game launches with profiles (power plan, volume, restore after quit and after a forced close), free game feed, Steam friends/achievements with your key, screenshots from Steam folders.
