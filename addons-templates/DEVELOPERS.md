# Making add-ons for JOYRYX

Joyryx has two kinds of add-ons:
- **Themes** change colors, font, corners, background and any CSS.
- **Plugins** are small web pages (HTML + JavaScript) that run in a sandbox and use the Joyryx API to add Guide items, full-screen pages and library entries.

Folders:
- `Documents/JOYRYX Add-ons/themes/<id>/` and `.../plugins/<id>/` are yours. Edit there and press **Reload add-ons** (Guide › Add-ons › Make).
- `_templates/` has a theme template, a plugin template and a ready-to-upload catalog repo.

## Themes
`theme.json`:
| key | meaning |
|---|---|
| id | lowercase letters, numbers, dashes |
| name, version, author, description | shown in the picker |
| colors.accent / glow / bg | highlight color, background glow, background |
| font | any font installed on Windows, e.g. "Bahnschrift", "Consolas" |
| radius | "round" (default) or "sharp" |
| background | `{ "dynamic": "stars|flow|grid|web|waves" }` or `{ "file": "bg.mp4" }` |
| css | file name of extra CSS (default theme.css) |
Add `preview.png` (640×360). Joyryx can also make a theme for you: Add-ons › Make › Make a theme.

## Plugins
`plugin.json`: `id`, `name`, `version`, `author`, `description`, `main` (an .html file), `permissions`.

Permissions (users approve them when they turn the plugin on):
| permission | lets the plugin |
|---|---|
| ui | add Guide items and show its own full-screen page |
| games:read | read the game list and play time |
| games:launch | start games |
| games:add | add entries to the library (web links or launcher links) |
| web | open web pages in Joyryx's browser |
| net | use the internet from its page (fetch, WebSocket; https only) |

Include the SDK: `<script src="rally-plugin://sdk/joyryx.js"></script>`

### API (all calls return Promises)
- `Joyryx.info()` → `{ version, plugin, theme }`
- `Joyryx.toast(text)`
- `Joyryx.guide.add({ id, title, desc })`, `Joyryx.guide.remove(id)` (ui)
- `Joyryx.page.show()`, `Joyryx.page.close()` (ui). While showing, the page fills the screen and gets controller input.
- `Joyryx.games.list()` → `[{ id, title, launcher, minutes, lastPlayed, cover, installed }]` (games:read)
- `Joyryx.games.launch(id)` (games:launch)
- `Joyryx.games.add([{ id, title, url | uri, cover, hero }])` (games:add). `url` (https) opens in Joyryx's browser; `uri` opens a launcher link like `steam://run/570`.
- `Joyryx.web.open(url, title)` (web)
- `Joyryx.storage.get(key)`, `Joyryx.storage.set(key, value)`: saved per plugin (up to 100 KB)

### Events: `Joyryx.on(name, fn)`
- `input` `{ key }`: up, down, left, right, a, b, x, y, lb, rb, menu, view (only while your page shows). The Home/Guide button always belongs to Joyryx.
- `guide` `{ id }`: one of your Guide items was picked
- `page` `{ visible }`
- `theme` `{ accent, glow, bg }`: sent at start and when the theme changes

### The sandbox
Your page has no access to the PC, Joyryx's settings or other plugins. It can only load files from its own folder and the SDK, and reach the internet only with `net`. Keep pages fast: they stay loaded in the background while the plugin is on.

## Sharing
Press **Share** on any add-on in Joyryx to zip it into `Documents/JOYRYX Add-ons`. Anyone can install the zip with Add-ons › Get more › Install from a zip. To list it in Joyryx's catalog, see `_templates/catalog-repo/README.md`.

## Compatibility with add-ons made for Rally
JOYRYX was called Rally while it was in testing. Add-ons made then keep working: the `rally-plugin://` address, `rally-plugin://sdk/rally.js` and `window.Rally` are kept as aliases of `window.Joyryx`. If you already had a `Documents/Rally Add-ons` folder, JOYRYX keeps using it instead of making `Documents/JOYRYX Add-ons`.
