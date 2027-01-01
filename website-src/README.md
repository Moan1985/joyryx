# JOYRYX website source

The website at https://moan1985.github.io/joyryx/ lives in `docs/` and is served by GitHub Pages.

- `build.js` turns the website design into `docs/index.html` and, with `SHOW_HELP=1`, the Help build page `docs/help.html` plus the homepage button that links to it.
- `app.js` runs the homepage (page carousel, controller buttons, color picker, download link to the newest release).
- `app-help.js` runs the Help build page and sends messages through Web3Forms. Its access key is a public key, made for website code.
