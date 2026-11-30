# Build log: GlobeProject

**AI:** Claude Code | **Editor:** not chosen yet | **Host:** not chosen yet (repo on branch `Angie`, originally committed to `main`)
**Stack:** static HTML/CSS/JS — a three.js (WebGL) Earth view (was a 2D canvas until entry 8) with D3 + TopoJSON for geography, plus a mock AI chat panel. See below for how the files are organized.

---

## What we set out to build

GlobeProject is a website with an interactive globe that lets you view major events based on the year — drag to rotate, scrub a timeline from 1990 to 2026, and ask a mock "TERRA AI" chatbot about a given date. When this log starts, the repo already had a first working version (one `index.html` with everything inline, plus a `data.js` of encoded land/light data) committed as the initial commit on `main`.

---

## 1. Split the single-file page into a `src/` structure (2026-11-15) — Angie

**What I asked for**
- Asked Claude to make a `src` folder and sort the project.

**What changed**
- The original `index.html` had all CSS in one inline `<style>` block and all JS in one inline `<script>` block, plus a root-level `data.js`.
- Pulled the CSS out to `src/css/style.css` and the JS out to `src/js/app.js`, moved `data.js` to `src/js/data.js` (via `git mv` to keep its history), and left `index.html` at the repo root as a thin shell that links/loads those three files in order.

**What I checked**
- Served the folder locally (Node's `serve`, since no Python was available) and curled every new path (`index.html`, `src/css/style.css`, `src/js/app.js`, `src/js/data.js`) to confirm each returned 200 rather than a 404 from a bad path.

**Decisions**
- Kept it to a plain `src/css` + `src/js` split, no build step or bundler, since the project has no dependencies to manage yet.

---

## 2. Replaced the whole site with a newer version from an uploaded zip, reorganized the same way (2026-11-15) — Angie

**What I asked for**
- Uploaded `terra_globe_site_v3.zip` and asked Claude to get rid of all the code in the repo and replace it with what was in the zip, but keep it organized properly.

**What changed**
- The zip actually contained 7 files, not just the `index.html` Claude's auto-extract preview first showed: `index.html`, `data.js` (byte-identical to the one already in `src/js/data.js`), `d3.min.js`, `topojson-client.min.js`, and three TopoJSON datasets (`topo110m.js`, `topo50m.js`, `topo10m.js`, the last one only loaded lazily on deep zoom).
- Extracted the zip into a scratch folder first, confirmed `data.js` was unchanged, then split the new `index.html` the same way as entry 1 (`src/css/style.css`, `src/js/app.js`) and sorted the new vendor/data files into `src/vendor/` (D3, TopoJSON client) and `src/data/` (the three TopoJSON files), rather than dropping everything into `src/js`.
- Fixed one path in `app.js`: the lazy-loader for `topo10m.js` pointed at a bare `"topo10m.js"`, which needed to become `"src/data/topo10m.js"` after the move.
- Found and cleaned up a stray duplicate set of the vendor/data files that had ended up directly in `src/js/` partway through (from an earlier interrupted step), so `src/js` now holds only `app.js` and `data.js`.

**What I checked**
- Served the project locally and curled every script/stylesheet path referenced from `index.html`, including the lazy-loaded `src/data/topo10m.js`, to confirm all 200. Grepped `app.js` and `index.html` afterward for any leftover bare filename (`"topo10m.js"`, `"d3.min.js"`, etc.) to make sure nothing still pointed at the old flat layout.
- Didn't open the page in an actual browser to check the globe renders and the chat panel works — only that the files are reachable at the right URLs.

**Decisions**
- Left the lazy lazy-load pattern for `topo10m.js` as-is (same mechanism, just a fixed path), rather than eagerly loading the largest dataset (3.6 MB) up front.

---

## 3. Moved the uncommitted reorg work onto a new `Angie` branch (2026-11-15) — Angie

**What I asked for**
- Said the above work had been done on `main` and asked Claude to move it to a new branch called `Angie`.

**What changed**
- Checked first: `main` only had the repo's original initial commit — everything from entries 1 and 2 was still staged/unstaged/untracked, nothing new had actually been committed to `main`. So `git checkout -b Angie` was enough; it carried all the pending changes onto the new branch automatically and left `main` exactly at the initial commit.

**What I checked**
- `git status` on `main` before switching (to confirm nothing beyond the initial commit existed there) and `git status` on `Angie` after switching (to confirm the same staged/unstaged/untracked files were still present).

**Decisions**
- Didn't commit anything as part of this move — just the branch switch. Work from entries 1 and 2 is still sitting uncommitted on `Angie`.

---

## 4. Set up `log.md` and the log protocol (2026-11-15) — Angie

**What I asked for**
- Uploaded a `log.md` from another project as a format example and asked Claude to make sure every change from here on gets logged the same way.

**What changed**
- This file, backfilled with entries 1-3 for everything already done in this repo, structured like the uploaded example: a numbered entry per change, with "What I asked for," "What changed," "What I checked," and "Decisions."
- Added a `CLAUDE.md` with a "Log protocol" section telling any agent working in this repo to add an entry here after a real change, build step, or decision, not only when asked.

**What I checked**
- Nothing to check — this entry only adds documentation.

**Decisions**
- One global log for now rather than splitting it by area, since this project doesn't have separate team members/branches the way the example repo did.

---

## 5. Country/state borders with hover highlight, a historical-era timeline strip, and click-to-see population/timezone (2026-11-22) — Angie

**What I asked for**
- Outlines on all countries and states, subtle at rest and highlighted on hover.
- Move the wind/layer toggle bar to the top of the screen; add a collapsible historical-era timeline at the bottom (Ancient through Modern, with icons) that sets the existing year dial when an era is clicked.
- On the left side, show the population, timezone, and other relevant info for wherever the user clicked, for the selected date — and whether that needs a database like Supabase, or whether it can just be looked up automatically.

**What changed**
- Asked three clarifying questions before starting (border scope, data source for population/timezone, and era-strip fidelity); you chose: country **and** state borders, a **bundled static dataset** (no live DB, no AI-per-click), and eras matching the reference image closely.
- Pulled two new datasets from Natural Earth (`nvkelso/natural-earth-vector`, public domain) and converted them with `mapshaper` to match this project's existing TopoJSON style:
  - `src/data/topoStates110m.js` / `topoStates50m.js` — admin-1 state/province boundaries (own self-contained topology, ~11KB/85KB), loaded alongside the existing country/land files.
  - `src/data/countryInfo.js` — population estimate + continent per country, keyed by the same ISO numeric id the existing country topology already uses (confirmed this via a throwaway `check.js` cross-reference, since Natural Earth has known `-99` id bugs for France/Norway that needed manual patching, and 3 disputed territories — N. Cyprus, Somaliland, Kosovo — that have no numeric id at all in this project's topology and had to be keyed by name instead).
  - `index.html` — added script tags for the three new data files; split the left `.stats` grid into two swappable panels (`#statsGlobal`, the original 4 boxes, and `#statsLocation`, population/timezone/surface/continent); added the `#eras` section (tab + collapsible strip).
  - `src/js/app.js` — country borders are now subtly visible at all zoom levels instead of only appearing past 1.4× zoom; added per-feature country/state lookup (`topojson.feature`, not just the existing shared-edge `mesh`) so individual borders can be hit-tested and highlighted; added a throttled pointermove hover check (`d3.geoContains`, country always, state only past 2× zoom) that brightens just the hovered boundary; added `showLocationInfo()`/`hideLocationInfo()` wired into both the existing click-to-probe flow and city selection, computing population by compounding the dataset's ~2019 estimate at a flat ~1.1%/yr to the selected year, and timezone as a simple `round(longitude/15)` UTC offset (there's no real timezone-boundary data bundled, so this is an approximation, same spirit as the rest of the app's placeholder data); added the `ERAS` array (6 eras, inline SVG icons, no image assets) and the open/close tab.
  - Moved `.layers` (the wind/lights/grid/borders bar) from bottom-center to top-center in `style.css`; added `.eras`/`.era*` styles, sized to sit in the gap between the left hero panel and the bottom-right timeline panel so it doesn't overlap either at desktop widths.

**What I checked**
- Installed Playwright locally and drove the page in headless Chromium (own scratch script, deleted afterward, not committed): confirmed no console/page errors, confirmed clicking the globe populates population/timezone/surface/continent correctly (tested a Land point in Sudan, a Land point in Iraq at 4× zoom, and open Ocean — each showed sensible values, including the "no country" fallback), confirmed country hover-highlight renders at both 1× and 4× zoom, confirmed the era strip opens/closes and clicking an era moves the year dial and date display.
- Caught and fixed one real bug this way: `buildMap()` referenced `res` (the current geography resolution) without having it passed in, which threw on every frame once state-border code could run — passing `res` through as a parameter fixed it.
- Didn't get to test on narrow/mobile widths, or verify the population-by-year growth-rate approximation against real historical figures for any specific country.

**Decisions**
- **Eras vs. the dial's real range**: the globe's data only covers 1990–2026, but the requested eras go back to 3000 BCE. Rather than block on this, spread the 6 eras across the existing 1990–2026 range (Ancient→1990, …, Modern→2026) so every era is clickable and moves the dial somewhere, while the card itself still shows the real historical date range and key event text. This is a judgment call, not historically meaningful — flagging it in case you'd rather eras before 1990 just snap to 1990 with no spread, or want the note under the strip worded differently.
- **No live database and no per-click AI lookup** for population/timezone, per your answer to the clarifying question — a bundled static dataset fits this project's existing "no backend" pattern (see `CLAUDE.md`) and the existing `CITIES`/`EVENT_TYPES` placeholder-data style already in `app.js`.
- Timezone is computed from longitude only (not a real timezone-polygon dataset) to keep this a static, dependency-free lookup — it'll be off near some timezone boundaries and for places with non-hour offsets or unusual political borders.

---

## 6. Follow-up round: real era year ranges, click-to-ID hero text, a mouse-following geo tooltip, nearest city on the probe card (2026-11-22) — Angie

**What I asked for** (after trying entry 5 locally)
- Clicking a state/country should also replace the "See the world…" hero headline with the place name and a short blurb, not just the 4 stat boxes.
- The year dial wasn't actually reflecting the clicked era's real years — e.g. clicking Industrial still showed 2018-era years instead of 1700–1900. Make the whole bar (min/max, tick labels, histogram) re-scope to the era's real range.
- Hovering a country/state should show a small tooltip box next to the mouse cursor, like the existing city-hover tags.
- Add the nearest city to the top of the click-probe popup (the one that currently only shows wind/surface/light index).

**What changed**
- `src/js/app.js`:
  - The year dial's min/max are no longer hardcoded to 1990–2026. Each `ERAS` entry now carries a real `ymin`/`ymax`/`anchor` (e.g. Industrial = 1700/1900/1769). Clicking an era sets `yearEl.min/max` to that range and rebuilds both the histogram (`rebuildHist`, capped at 40 bars so a 2500-year span like Ancient doesn't render thousands of DOM elements) and the tick labels (`rebuildTicks`, using a "nice round number" step — 10/20/50/100 etc. — so labels land on clean values instead of awkward quarters).
  - Added BCE-aware date formatting (`yearStr`) and fixed a real latent bug while doing this: `new Date(y, m, d)` (and `Date.UTC`) silently add 1900 to any two-digit year, which would have broken any click landing between 1 CE and 99 CE. Replaced the three places doing this (`dow` lookup, day-of-month lookup, the day-stepper) with a `setFullYear`-based constructor that doesn't have that bug.
  - The sample-data generators (`stats`, `lightIndex`, the growth factor) all run through one `yearT()` conversion — clamped it there, in one place, so scrubbing to a historical/BCE year can't produce `Math.pow(negative, 0.8)` → `NaN` and break the globe's visuals; `eventFor`/`buildWind` didn't need this, they're hash-based and don't choke on arbitrary year numbers.
  - `showLocationInfo()` now also looks up the state/province at the clicked point (new `stateInfoAt()`) and country (existing `countryInfoAt()`), and writes a hero title + one-line description into new `#heroLocation` / `#locHeroTitle` / `#locHeroDesc` elements, swapped in/out against the original `#heroDefault` block exactly like the stat-box swap already did.
  - Found a second real issue testing this: the population model (compound ~1.1%/yr back from a ~2019 baseline) decays to an absurd "0" once you're far enough back (confirmed in-browser: Chad showed "Population 0" at 2500 BCE). Added a floor — below 1,000 people the estimate is treated as "not modeled" and the UI says so, rather than showing a fake zero.
  - Added a `#geoTip` element that follows the cursor (updated on every `pointermove`, independent of the throttled hover lookup) showing the hovered state (with its country via the dataset's `admin` field) or country name — the same "little box near the mouse" pattern as the existing city tags, but for borders instead of pins. Also dropped the old `zoom > 2` gate on *detecting* state hover (kept it only for the drawn outline) so the tooltip can name a state at any zoom level, since the underlying lon/lat point is exact regardless of zoom.
  - Added `nearestCity()` (reuses the existing `vec()` dot-product machinery already in the file) and a "NEAREST CITY" row at the top of the click-probe card, above wind.
- `index.html` — wrapped the hero copy in `#heroDefault`/`#heroLocation` siblings; gave the big timeline tick row an id (`#yearTicks`) so it can be rebuilt; added the `#geoTip` div.
- `src/css/style.css` — styled `.geoTip` (small dark bordered box, fades in, follows the cursor via `transform`, `pointer-events:none` so it never blocks clicks).

**What checked**
- Re-ran the same local Playwright/headless-Chromium smoke test as entry 5 (installed fresh each time since it isn't committed to the repo): clicked a land point, hovered a different country, opened the era strip and clicked Industrial then Ancient, each time screenshotting and checking `page.on('pageerror')`/`console --errors`. Confirmed: hero + stat boxes update together, the dial genuinely shows "1700 / 1750 / 1800 / 1850 / 1900" for Industrial and "3000 BCE / 2000 BCE / 1000 BCE / 500 BCE" for Ancient (not the old fixed labels), the date text reads e.g. "June 14, 2500 BCE", the Industrial/Ancient cards get the "now" highlight, the hover tooltip shows the country name and follows the cursor, and the nearest-city row renders above wind in the probe card.
- Deleted the scratch test script and its `node_modules` afterward, same as last time — not committed.
- Didn't get to check the Classical/Medieval/Renaissance eras individually (only Industrial and Ancient, as the two extremes), or re-check narrow/mobile widths after these changes.

**Decisions**
- Picked 1,000 people as the "stop pretending this number means anything" floor for population, rather than a fixed year cutoff — it naturally adapts per country (a small country's estimate goes unreliable earlier than a huge one's would, under the same growth-rate math) instead of hard-coding one global historical boundary.
- Left the Renaissance era's anchor at 1600 rather than the card's own headline event (1450, printing press) — 1450 actually falls before the Renaissance's own declared 1500–1700 range (same odd ordering as your reference image, where the key event also predates the era label), and landing the dial there would have made the "now" highlight light up the *Medieval* card instead of the one you clicked. The displayed event text is unchanged; only the jump-to year was adjusted.

---

## 7. Default dial = Modern era; real nearest-city lookup (2026-11-22) — Angie

**What I asked for**
- The default timeline on page load didn't match the "Modern" era card — fix it to default to the modern timeline.
- The nearest-city readout on the click-probe card was only ever picking from the 18 cities in the demo `CITIES` list (the ones used for the light-index simulation and the clickable pins), so a click in Washington State was never going to find Tacoma — it'd return whichever of those 18 happened to be closest, however far that was. Wanted the actual nearest real city.

**What changed**
- `src/js/app.js` — `yearMin`/`yearMax` now default to 1900–2026 (matching the Modern era card's own stated range) instead of 1990–2026, so the dial, its tick labels, and the era strip agree from first load without needing to click anything.
- `src/data/places.js` (new) — pulled Natural Earth's `ne_10m_populated_places` dataset (same public-domain source as the country/state borders from entry 5), trimmed to just name/lat/lon, ~7,300 places worldwide, ~203KB. `nearestCity()` now searches this instead of the 18-city demo list — confirmed Tacoma, New York, and Bristol (UK) all resolve correctly to themselves from their own coordinates.
- `index.html` — added the `places.js` script tag; updated the year slider's static HTML defaults (`min`, tick labels, the `YEARS` stat placeholder) to 1900–2026 so they match before JS first runs.
- The 18-city `CITIES` list is untouched and still drives the light-index simulation, the clickable globe pins, and the "Top Regions" panel — this was purely about what the probe card's "nearest city" row searches.

**What checked**
- `node --check` on `app.js`.
- In headless Chromium: confirmed the Modern card has the "now" highlight and the tick row reads "1900 / 1950 / 2000 / 2026" on a fresh page load with no clicks. Called `nearestCity()` directly for Tacoma's, New York's, and Bristol's own coordinates and got each back with a few km of slack (floating-point/rounding, not a bug).
- Didn't re-verify the full click-on-globe path end-to-end in the browser this round (a scripted camera fly-to in the test gave an unrelated point due to the test's own math, not the app's — direct function calls confirmed the lookup itself is correct) — worth you clicking around Washington state yourself to confirm the on-screen experience matches.

**Decisions**
- Kept the new `places.js` as a flat array of `[name, lat, lon]` tuples rather than adding population/country fields — it's only used for "what's the closest named place," so extra fields would just be unused weight.

---

## 8. Ported the globe renderer from d3 + 2D canvas to three.js (WebGL) (2026-11-29) — Trenten

**What I asked for**
- After a planning discussion (see Decisions), port the globe to three.js so it can handle the heavier data layers planned later (real wind fields, flights, ships, events), with a hard zero-dollar budget.

**What changed**
- Worked on a new branch, `three-port`, cut from `main` (which already had entries 5–7 merged in as PR #2).
- `src/vendor/three/` (new) — three.js **0.187.0** (MIT), copied unmodified from the npm package: `three.module.js` + `three.core.js` (r0.187 splits the build into these two files and ships no minified build), the three fat-line addons (`addons/lines/LineSegments2.js`, `LineSegmentsGeometry.js`, `LineMaterial.js`), and three.js's `LICENSE`. About 2.2 MB in total, unminified.
- `index.html` — `app.js` now loads as `<script type="module">`, with an import map pointing the bare `"three"` / `"three/addons/"` imports at the vendored copy. All the other scripts (d3, topojson, the data files) are still classic scripts and stay plain globals that the module reads.
- `src/js/app.js` — only the rendering was rewritten; the timeline, era strip, location panel, probe card, chat, hit-testing and placeholder data are unchanged:
  - Replaced the 2D globe canvas with a `THREE.WebGLRenderer` on the same `#globe` element and an `OrthographicCamera` whose frustum is sized so one scene unit = the globe radius in CSS px. Zooming just resizes the frustum. Every globe layer sits in one `Group` whose matrix is the existing `setRot()` view rotation, so `rot()`/`invert()`/`projectLL()` (used by clicks, hover, pings and wind) still line up exactly with what's drawn.
  - Globe body and fresnel rim → one sphere with a small shader. The high-zoom halftone land fill now comes from 50m land rasterised once into a 4096×2048 equirectangular mask texture, with the dot pattern drawn in screen space in the shader (same 6px staggered grid, colours and edge fade as before).
  - Atmosphere halo and moving scan band → one screen-aligned quad with additive blending.
  - The ~67k fibonacci land dots (low-zoom "hologram" look, city lights, twinkle, scan-band brightening, faint far-side dots) → GPU `Points` with the same per-dot maths moved into a vertex shader, plus a second lights-only pass over the vector map at high zoom.
  - Graticule, coastlines (glow + line), dashed country and state borders, and the white hover outlines → three.js fat lines (`LineSegments2`), so widths stay in screen pixels like the canvas strokes did. Long edges are subdivided along the great circle so they follow the sphere, and the far side is hidden by the depth buffer instead of d3's clip angle. Dash lengths are rescaled every frame so they stay 4px/3px on screen at any zoom.
  - Dropped the "use 110m coastlines while dragging" downgrade, which only existed to keep the CPU fast. Resolution is now chosen by zoom alone (110m below 2.2×, 50m above, 10m past 7× once loaded).
  - Colours are passed through exactly as the canvas used them (three.js colour management turned off), so the look stays the same.
- **Not ported yet:** wind particles are still the old 2D canvas overlay (`#wind`), unchanged. They already work against the new view, since they use the same `invert()`/`projectLL()`. Moving them to the GPU makes most sense once real GFS wind data replaces the placeholder field.
- `CLAUDE.md` — updated the stack description and layout to match, noted that the site must now be served over HTTP, and added the zero-dollar budget rule.

**What I checked**
- `node --check` on `app.js`, run as a module.
- Served the folder with a throwaway local Node static server (not committed) and drove it in Claude's built-in browser: the page loads with no console errors, and the 1× view looks like the live Vercel site side by side (dots, rim, atmosphere, rings, pings). Zooming to ~2.8× crossfades to the halftone land, with the ocean staying dark. Clicking Niger fills the probe card (nearest city Madaoua, wind, surface) and the left panel (population, UTC+0, Africa). At 9.4× the Nigeria hover outline and tooltip appear and 10m coastlines load (Lagos coast). 40× renders with no errors.
- Frame rate read about 28 fps with wind on. That's the existing ~30 fps cap `frame()` applies while wind animates, not a slowdown. GPU frame time wasn't measured.
- **Not checked:** the BORDERS / GRID / LIGHTS / WIND toggle buttons one by one, state borders in a country that has them in the 50m data (e.g. the US), the era strip after the port, narrow/mobile widths, other browsers, or a real GPU vs. this test browser. Not deployed to Vercel — `main` and the live site are unchanged.

**Decisions**
- **three.js over keeping d3 + canvas** (Trenten and Angie agreed): the CPU projection redraws everything per frame in JavaScript, which won't scale to a full-screen real weather layer plus tens of thousands of flights/ships/pins. On the GPU those cost about 1 ms.
- **Vendored files + import map, no bundler**, to keep the project's "no build step, no dependencies to install" setup. The catch is that `file://` no longer works and the site has to be served over HTTP (Vercel already does that).
- **All the libraries are free, open-source and MIT-licensed** — confirmed against the zero-dollar budget before starting. The one future paid item flagged is a real AI chatbox (LLM APIs charge per request); nothing in this change touches that.
- Kept d3/topojson for data loading, `geoContains` hit-testing and the land-mask rasterising. Only the drawing moved to three.js.
- Used raw three.js, not globe.gl, so the existing look (custom dot shader, halftone, scan band) could be carried over exactly. globe.gl's ready-made layers can still be added later if they save time.

---

## 9. One-command local server (`npm start`) and run steps for humans and AI (2026-11-29) — Trenten

**What I asked for**
- After the three.js port (entry 8), the site no longer works when you open `index.html` straight from disk. We both work on personal laptops. Out of the options (editor built-in server, a one-command server, a bundle so `file://` works again, Vercel previews), we picked the one-command server. The steps had to be written down clearly for both human and AI developers.

**What changed**
- `serve.js` (new, repo root) — a small static file server using only Node's built-ins, so there's no `npm install` and nothing downloaded. It serves the repo folder at `http://localhost:5173` (override with the `PORT` env var), listens only on `127.0.0.1` so it isn't reachable from the rest of the Wi-Fi, sends correct MIME types (the browser requires `text/javascript` for modules), sends `Cache-Control: no-store` so a normal refresh always shows your latest edits, refuses paths that try to escape the repo folder, and prints a clear "port already in use" message with the fix.
- `package.json` (new) — just `"start": "node serve.js"`, `private: true`, and Node >= 18. No dependencies and deliberately no `build` script (see Decisions).
- `README.md` — new "Running it on your laptop" section for people: one-time Node.js install, the steps for each session (open a terminal in the folder → `npm start` → open the URL → refresh after edits → Ctrl+C to stop), and fixes for the common problems (port in use, `npm` not found, nothing working because the URL is `file://`, stale page).
- `CLAUDE.md` — new "Running and testing locally" section for AI agents: use `npm start` in the background, wait for the ready line, reuse a server that's already running before starting another, stop your own server afterwards, don't swap in a third-party server package without asking, and don't add a `build` script. Also added `serve.js`/`package.json` to the Layout list.

**What I checked**
- With another server already on 5173, `npm start` printed the "port already in use" message and exited instead of crashing with a stack trace.
- Ran `npm start` for real and requested every kind of file over HTTP: `/` and `index.html` (200, `text/html`), `app.js`, the vendored three.js files, a lines addon and the lazily loaded `topo10m.js` (all 200, `text/javascript`), a missing file (404), and `/..%2f..%2fWindows/win.ini` (403). `/%2e%2e/%2e%2e/package.json` returned the repo's own `package.json`, because the URL parser normalises the dots before the path is resolved, so it stays inside the repo, which is the intended behaviour.
- Loaded `http://localhost:5173` in Claude's built-in browser: the globe renders, with no console errors.
- Stopped the server afterwards.
- **Not checked:** running it on Angie's laptop or on macOS, the PowerShell `$env:PORT` form (only Git Bash was used here), or what Vercel does now that the repo has a `package.json` (see Decisions). It needs a check on the next preview deploy.

**Decisions**
- **Own ~50-line server instead of `npx serve` / `http-server` / Vite**: nothing to install or download, the same behaviour on both laptops, and it keeps the project's "no dependencies" rule. The trade-off is no auto-reload; you refresh manually.
- **Vercel and `package.json`:** with no `build` script, Vercel should keep serving the folder as a static site the way it does now, but this hasn't been confirmed yet. Check that the first preview deploy of this branch still loads the globe. `serve.js` and `package.json` will also be publicly downloadable from the live site, which is harmless (no secrets in either).
- Port 5173 was picked because it's a common dev-server default that rarely clashes with anything else.

---

## 10. Live global weather page (`weather.html`) from NOAA GFS and NASA imagery (2026-11-30) — Trenten

**What I asked for**
- Look at weather data first (before the NCEI earthquake/volcano data), then show as much global weather as is feasible right now. It can live on its own page if that's easier.

**What changed**
- Checked the free sources before building:
  - **NOAA GFS on AWS Open Data** (`noaa-gfs-bdp-pds`) works and allows cross-origin reads (`Access-Control-Allow-Origin: *`), so the browser can download single fields itself with HTTP Range requests, using each run's `.idx` file for the byte offsets. The fields use GRIB2 complex packing with spatial differencing (template 5.3), which is decodable in plain JS.
  - **NASA GIBS** WMS images allow cross-origin reads too.
  - NOAA NOMADS's GRIB filter works but doesn't allow cross-origin reads, so it would need a server. Not used.
  - NOAA's **OpenDAP** service has been **retired** (NOMADS shows "OpenDAP format has been retired", Service Change Notice 25-81).
  - **Open-Meteo** couldn't be reached from this network or from the test browser, so it's unverified. Not needed.
- `weather.html` + `src/css/weather.css` (new) — a separate page in the same visual style: layer panel, legend with colour scale and notes, forecast-time bar (slider, step, play, NOW), hover readout, click-to-pin probe card, data credits.
- `src/js/globe-core.js` (new) — the three.js globe pulled out into a reusable module: renderer, orthographic camera, drag/zoom/inertia/click, `pick()`/`project()`, GeoJSON line helpers. Same maths as `app.js`. **`app.js` was not changed to use it yet**, so for now there are two copies of the globe logic, and moving `app.js` over is a follow-up.
- `src/js/weather/grib2.js` (new) — a ~130-line GRIB2 decoder: regular lat/lon grids (3.0), simple / complex / complex + spatial-differencing packing (5.0/5.2/5.3), and bitmaps (section 6). Unsupported variants throw instead of drawing garbage.
- `src/js/weather/gfs.js` (new) — finds the newest run that has already published the hour covering "now" (skipping runs under ~3.5 h old, which can't exist yet), lists forecast hours (0.5°: every 3 h to 384 h; 0.25°: hourly to 120 h, then 3-hourly), fetches and caches fields, and does bilinear sampling with the 360° wrap.
- `src/js/weather/layers.js` (new) — 16 layers:
  - Wind: surface, 850 / 500 hPa, 250 hPa jet stream, gusts.
  - Temperature: air at 2 m, surface (≈ sea-surface temperature over oceans).
  - Moisture: relative humidity, precipitation rate, precipitable water, cloud cover, snow depth.
  - Pressure & storms: sea-level pressure, CAPE.
  - NASA satellite: MODIS Terra true colour (daily), IMERG observed precipitation (latest).
- `src/js/weather/particles.js` (new) — 4,000 wind particles with fading 14-point trails, simulated in lat/lon (so trails don't smear when you rotate) and drawn as one GPU line batch. They follow the selected wind level, or surface wind for non-wind layers. Toggle: "Animate wind".
- `src/js/weather/main.js` (new) — wiring: a sphere shader that colours the decoded field through the layer's colour scale (missing data, like snow depth over the sea, shows as plain dark), or drapes the NASA image; 110m/50m coastlines and borders; layer switching; the 0.5° / 0.25° "High res" toggle; time controls; readouts.
- `index.html` — added a "Weather" link to the nav.
- `CLAUDE.md` — new files in Layout, the data sources, the OpenDAP retirement, and how to add a GFS layer. `README.md` — a short "Pages" section.

**What I checked**
- Decoder on real data (Node, before any UI): 8 fields from the 29 Nov 18Z run at 0.25° and 0.5° gave sensible values: 2 m temperature about 26.7 °C at 0°N 0°E and about 7.3 °C in Seattle, a 941 hPa storm low, cloud cover 0–100 %, snow depth missing over the sea via the bitmap. Each decoded in under 30 ms.
- In Claude's built-in browser at `http://localhost:5173/weather.html` (served by a server that was already running on 5173, reused as `CLAUDE.md` says):
  - It found run 29 Nov 18Z and defaulted to the hour covering "now".
  - All 16 layers loaded with no errors.
  - Screenshots checked for surface wind (North Atlantic storm), air temperature, true colour, IMERG and GFS precipitation.
  - Stepping, slider, NOW, and the far end of the forecast (+384 h) all worked. High res switched to the 0.25° grid with 209 hourly/3-hourly steps.
  - The click probe showed real values (51 km/h from the SW at 42.7°N 20.2°W).
  - About 60 fps with particles on.
  - The Weather link on the main page works.
- **Not checked:** play button through many steps, mobile/narrow layouts beyond the ~800px test pane, other browsers, behaviour when a run is only partly published (the error message path), the deployed Vercel copy. True colour shows black stripes between satellite passes and over the polar night; that's how NASA's daily mosaic looks, not a bug.

**Decisions**
- **No server or scheduled job:** the browser downloads from NOAA/NASA directly. That keeps it $0 and always current, but each visitor downloads about 0.2–0.9 MB per field (most layers need 1 field + 2 for wind particles) and up to ~2 MB for a NASA image.
- **0.5° by default, 0.25° opt-in:** 0.5° is a quarter of the download and looks fine at globe scale.
- **Separate page** rather than a layer on the Explore globe, as suggested; the shared `globe-core.js` makes merging them later straightforward.
- **Wind particles on the CPU, drawing on the GPU:** a full GPU particle simulation (ping-pong render targets) is more complex and wasn't needed at 4,000 particles and 60 fps.
- **Only recent weather:** GFS covers roughly the last few years on AWS plus 16 days ahead. Historical weather (e.g. ERA5 back to 1940) would need data prepared ahead of time; left for later.

---

## 11. Real events from NOAA NCEI (earthquakes, eruptions, tsunamis) on the Explore globe, plus a searchable chat (2026-11-30) — Trenten

**What I asked for**
- Start on the NCEI data (planned in the discussion before entry 10: NOAA's significant earthquake and volcano databases as the first real event data, then a query layer the AI chat can use).

**What changed**
- Worked on a new branch, `ncei-events`, from `main` (after PR #4 merged).
- Checked the source first. NCEI's Hazard Service API (`https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/`) is free, needs no key, allows cross-origin reads, and pages 200 records at a time. It has 6,698 earthquakes (from 2150 BCE), 903 volcanic eruptions (from 4360 BCE) and 3,141 tsunami events. Tsunamis are in the same database, so I included them. Confirmed NCEI's own detail-page URL pattern (`/hazel/view/hazards/{earthquake|volcano|tsunami}/event-more-info/{id}`) from their site's code, so every event links to its official record.
- `scripts/fetch-ncei.js` (new) — one-off download script (Node built-ins only). It fetches all pages with retries, normalises everything into the project's **shared event format** (see `CLAUDE.md`), and writes `src/data/events.js`:
  - 9,124 events: 6,635 earthquakes, 903 eruptions, 1,586 tsunamis, from 4360 BCE to Nov 2026, about 2.1 MB.
  - Skipped 529 records with no location, and 1,089 tsunamis that NCEI itself rates as questionable, very doubtful or erroneous.
  - Builds readable names ("M7.5 earthquake · Indonesia: Sulawesi"), a 0–1 significance score (physical size plus human impact), and links between related events (an earthquake and the tsunami it caused).
  - Fixed two data issues found while testing: acronyms getting title-cased ("Usa", "Uk"), and tsunamis double-counting deaths. NCEI's "total" figures for a tsunami include its source earthquake, so the 2010 Haiti tsunami showed 316,000 deaths instead of about 7. Tsunamis now use their own figures; earthquakes and eruptions keep totals, which cover the secondary effects they caused.
- `src/js/app.js`:
  - **Events layer:** `events.js` is loaded in the background once the globe is up, and every event is one GPU point (amber = earthquake, red = eruption, blue = tsunami). Size comes from significance. Events show within ± (dial span ÷ 30) years of the selected date (about ±4 years in Modern, about ±80 years in Ancient) and get brighter the closer they are to the date. There's a new **◆ EVENTS** toggle in the layer bar.
  - **Click/hover:** hovering a marker shows its name and date in the existing tooltip. Clicking opens an event card with magnitude, VEI, wave height, cause, deaths, injuries, damage, homes lost, linked events (clickable) and a "NOAA NCEI RECORD ↗" link. It also fills the left panel with the event.
  - **`showEventById()`** jumps the timeline (switching era if needed) and the globe to an event.
  - **`searchEvents()`** is the query layer: filter by time range, type, country, text or distance from a point, and sort by significance, deaths, size or date.
  - **Chat:** replaced the placeholder "sample data" events.
    - Opening it shows the most significant real event near the selected date, with "Tell me more", "Show it up close" and "What else happened around then?".
    - Typed questions go through `parseQuestion()`, simple rules (types, "deadliest", "biggest", "earliest", "most recent", years, decades, centuries, BCE, "between X and Y", countries plus aliases like "America", volcano names, "around then") that turn into a `searchEvents()` call, answered with a clickable list.
    - Still no AI model ($0, instant). A model would later replace just the parsing step and call `searchEvents()` as a tool.
  - Removed the now-unused placeholder event generator (`EVENT_TYPES`, `eventFor()`).
  - **Fixed an older bug in `dim()` (days in a month):** it built the date in 1900, which isn't a leap year, so every February had 28 days and 29 Feb 1960 showed as the 28th.
- `index.html` — EVENTS layer button; the era-strip note now gives the real event count instead of "archive data covers 1990–2026".
- `src/css/style.css` — event card title, link and chat list styles.
- `CLAUDE.md`, `README.md` — the script, the data format, the query layer and how to refresh the data.

**What I checked**
- In Claude's built-in browser at 1440×900, on the already-running local server:
  - Events load (count shows 9,124) with no script errors.
  - Markers draw and filter by date, and showing an event jumps the date (Sulawesi 2018 card: M7.5, MMI 9, 4,340 deaths, linked tsunami).
  - A real pointer click on the Krakatau marker opened its card, and hovering showed the tooltip.
- **Chat questions tested:**
  - "deadliest earthquakes in Japan" → 1923 Kantō first.
  - "eruptions in the 1800s" / "19th century" → Tambora, Krakatau.
  - "tsunamis between 1900 and 1950" works.
  - "biggest earthquakes ever" → Chile 1960 M9.5, Alaska 1964, Sumatra 2004.
  - "Vesuvius" → its eruptions, including 79 CE. Initially it wrongly searched the USA, because the alias "us" matched inside "vesuvius"; fixed with whole-word matching.
  - "what happened around then" → events within ±4 years of the date.
  - "500 BCE" → widened the search, then honestly said nothing was recorded.
  - "deadliest tsunamis in the USA" works.
- Also caught and fixed: the opening event was outside the date window (it picked Feb 2023 for June 2018), and an answer described the date after jumping instead of before.
- **Not checked:** narrow/mobile widths (the card can sit under the timeline panel on narrow screens), other browsers, the deployed Vercel copy, and how 9,000 markers look on very old or slow GPUs. Each NCEI detail link was built from the URL pattern; I didn't open every one.

**Decisions**
- **Download ahead of time, commit the data** (not live API calls from each visitor's browser): NCEI history rarely changes, so a static file is faster, works offline and doesn't depend on NCEI being up. The trade-off is that someone has to re-run the script to pick up new events.
- **Tsunamis: probable/definite only.** NCEI marks over a third of its tsunami records as questionable or worse; including them would put doubtful ancient events on the globe as if they were fact.
- **Date window = dial span ÷ 30:** shows a readable number of markers in every era, instead of a fixed ±N years that would be empty in Ancient times and crowded in Modern ones.
- **Rule-based chat first:** it costs nothing and runs instantly, and it shapes `searchEvents()` into the tool an AI model will call later. Which model (in-browser, or a free tier behind a Vercel function) is still open.
- Left the placeholder parts that aren't events (light index, "Top regions", the left-panel global stats) alone. They're still sample data, and the era note says so.

---
