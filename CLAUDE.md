# CLAUDE.md

Guidance for Claude Code when working in this repo.

## What this project is

GlobeProject: a static website with an interactive globe (three.js/WebGL with an orthographic camera, plus D3/TopoJSON for geography data and lookups) that lets you view "events" by date, plus a mock AI chat panel. No backend, no build step, no dependencies beyond the vendored scripts in `src/vendor/`. The project has a zero-dollar budget: don't add paid services or APIs.

`app.js` is an ES module, so the site must be served over HTTP; opening `index.html` straight from disk (`file://`) won't work.

## Running and testing locally

Use the repo's own server, the same one the humans use (steps for people are in `README.md`):

1. From the repo root, run `npm start` (= `node serve.js`). Run it **in the background**, because it doesn't exit until stopped. No `npm install` is needed: there are no dependencies, and none should be added just to serve files.
2. Wait for the line `GlobeProject running at http://localhost:5173`, then open that URL in a browser to test (Claude's built-in browser, Playwright, etc.).
3. If port 5173 is taken, a server is probably already running (yours from earlier, or the user's): check whether `http://localhost:5173` already responds and reuse it rather than starting another. Otherwise set `PORT` (e.g. `PORT=5174 npm start`).
4. Stop the server you started when you're done testing, and say in `log.md` what you actually checked in the browser.

Don't replace `serve.js` with a third-party server package (`serve`, `http-server`, Vite…) without asking: the "nothing to install" setup is deliberate. Don't add a "build" script to `package.json` either: Vercel would start running it on deploy.

## Layout

- `index.html` — thin shell: links `src/css/style.css`, loads `src/js/data.js`, `src/vendor/*`, `src/data/*` (TopoJSON) as classic scripts, then an import map plus `src/js/app.js` as a module.
- `serve.js` + `package.json` — local dev server only (`npm start`). Not part of the deployed site's behaviour.
- `src/css/style.css` — all styling.
- `src/js/app.js` — all app logic (globe rendering, timeline, mock chat). The globe is a three.js `Group` whose matrix is the view rotation; every layer (body, dots, lines) is drawn on the GPU. Wind particles are still a separate 2D canvas overlay.
- `src/js/data.js` — encoded land/light data consumed by `app.js`.
- `src/vendor/` — third-party libraries, unmodified: D3, TopoJSON client, and `three/` (three.js 0.187.0 `three.module.js` + `three.core.js`, plus the `addons/lines/` fat-line classes, MIT).
- `src/data/` — TopoJSON geography datasets (`topo110m.js`, `topo50m.js` loaded eagerly; `topo10m.js` loaded lazily on deep zoom).

## The log protocol

Keep `log.md` updated on your own after any real change, build step, or decision — not only when the user asks you to. Follow the same format already used in `log.md`: a numbered entry with a date and who asked, then:

- **What I asked for** — the actual request, briefly.
- **What changed** — files touched and what changed in them, plus anything surprising you found along the way.
- **What I checked** — what you actually verified (ran, curled, tested) versus what you didn't get to check.
- **Decisions** — anything you chose between options on, and why, especially if it's not locked in or needs sign-off.

State facts as facts and open/undecided things as open — don't invent team agreement or test results that didn't happen.
