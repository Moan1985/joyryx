# JOYRYX Add-ons catalog
This repository is the list Joyryx shows under **Add-ons › Get more**. Joyryx reads `catalog.json` from it.

## Add your theme or plugin
1. Make your add-on and test it in `Documents/JOYRYX Add-ons`.
2. In Joyryx, open it in Add-ons and press **Share**. Joyryx makes a zip in `Documents/JOYRYX Add-ons`.
3. Upload the zip to a GitHub release (yours or this repo's) and copy its download link.
4. Get its SHA-256: in PowerShell, `Get-FileHash .\my-addon-1.0.0.zip`.
5. Open a pull request that adds an entry to `catalog.json` (and a 640×360 preview in `previews/`).

## Rules
- Plugins run in Joyryx's sandbox and only get the permissions they list. Ask for as few as you can.
- No malware, tracking, adult content, or other people's art you don't have rights to.
- Bump `version` and update `download` and `sha256` for updates. Joyryx shows Update when the version changes.
