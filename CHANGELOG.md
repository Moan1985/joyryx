# Changelog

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
