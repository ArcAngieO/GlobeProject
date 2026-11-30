# CLAUDE.md

Guidance for Claude Code when working in this repo.

## What this project is

GlobeProject: a static website with an interactive globe (three.js/WebGL with an orthographic camera, plus D3/TopoJSON for geography data and lookups) that lets you view "events" by date, plus a mock AI chat panel. A second page, `weather.html`, shows live global weather from NOAA GFS and NASA satellite imagery, fetched straight from the public sources by the browser. No backend, no build step, no dependencies beyond the vendored scripts in `src/vendor/`. The project has a zero-dollar budget: don't add paid services or APIs.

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
- `scripts/fetch-ncei.js` — run with `node scripts/fetch-ncei.js` (about a minute, nothing to install) to regenerate `src/data/events.js` from NOAA NCEI's Hazard Service API: significant earthquakes, volcanic eruptions, and tsunamis (probable/definite only). Re-run it to pick up new events. Don't hand-edit `events.js`.
- `src/data/events.js` — GENERATED. `const EVENTS=[…]` in the project's shared event format: `id` (`eq…`/`vo…`/`ts…` + NCEI id), `t` (type), `y`/`m`/`d` (BCE years negative), `lat`, `lon`, `place`, `country`, `name`, `sig` (0..1 significance for size/ranking), plus type fields (`mag`, `depth`, `vei`, `wh`, `cause`, impact numbers `deaths`/`injuries`/`dmg` ($M)/`houses`, or NCEI's 1–4 scale `dOrd`/`gOrd` when exact numbers aren't known) and links between events (`eq`, `vo`, `tsu`). Future datasets (e.g. Wikidata) should produce the same format. Earthquakes/eruptions use NCEI "total" impact figures (including the tsunamis they caused); tsunamis use their own figures, because their totals also count the source earthquake's deaths.
- In `app.js`, the "REAL EVENTS" section loads `events.js` after the globe is up, draws events as GPU points shown within ±(dial span / 30) years of the selected date, and provides `eventAtScreen()` (click/hover picking), `showEvent()`, `showEventById()`, and **`searchEvents()`, the query layer**. The chat's `parseQuestion()` turns a question into a `searchEvents()` call with simple rules (no AI model yet). A real LLM should replace only `parseQuestion()`/`getAIResponse()` and call `searchEvents()` as a tool, so answers stay grounded in the data.
- `weather.html` + `src/css/weather.css` — the weather page.
- `src/js/globe-core.js` — reusable three.js globe (renderer, orthographic camera, drag/zoom/click, `pick`/`project`, GeoJSON lines). The weather page uses it; `app.js` still has its own older copy of the same logic, and moving it onto this module is a pending cleanup.
- `src/js/weather/` — the weather page's code:
  - `grib2.js` — small GRIB2 decoder (grid 3.0; packing 5.0 / 5.2 / 5.3; bitmaps). Throws on anything else rather than drawing junk.
  - `gfs.js` — finds the newest published GFS run and range-requests single fields from NOAA's AWS Open Data bucket (`noaa-gfs-bdp-pds`) using the run's `.idx` byte offsets. The bucket allows cross-origin reads, so this needs no server.
  - `layers.js` — the layer list: GRIB variable/level names (exactly as in the `.idx` files), unit conversion, colour scale, plus the NASA GIBS image layers.
  - `particles.js` — wind particles simulated in lat/lon on the CPU and drawn as one GPU line batch.
  - `main.js` — page wiring: overlay shader, legend, forecast-time bar, click/hover readouts.

Weather data sources (all free and need no keys): NOAA GFS on AWS (public domain; 0.5° every 3 h to 384 h, 0.25° hourly to 120 h), and NASA GIBS WMS images (MODIS true colour, IMERG precipitation). NOAA retired the NOMADS OpenDAP service (Service Change Notice 25-81), so don't build on it. To add a GFS layer, find the exact `VAR:level` text in a run's `.idx` file and add an entry to `layers.js`.
- `src/vendor/` — third-party libraries, unmodified: D3, TopoJSON client, and `three/` (three.js 0.187.0 `three.module.js` + `three.core.js`, plus the `addons/lines/` fat-line classes, MIT).
- `src/data/` — TopoJSON geography datasets (`topo110m.js`, `topo50m.js` loaded eagerly; `topo10m.js` loaded lazily on deep zoom).

## The log protocol

Keep `log.md` updated on your own after any real change, build step, or decision — not only when the user asks you to. Follow the same format already used in `log.md`: a numbered entry with a date and who asked, then:

- **What I asked for** — the actual request, briefly.
- **What changed** — files touched and what changed in them, plus anything surprising you found along the way.
- **What I checked** — what you actually verified (ran, curled, tested) versus what you didn't get to check.
- **Decisions** — anything you chose between options on, and why, especially if it's not locked in or needs sign-off.

State facts as facts and open/undecided things as open — don't invent team agreement or test results that didn't happen.
