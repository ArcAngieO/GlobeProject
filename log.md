# Build log: GlobeProject

**AI:** Claude Code | **Editor:** not chosen yet | **Host:** not chosen yet (repo on branch `Angie`, originally committed to `main`)
**Stack:** static HTML/CSS/JS — a three.js (WebGL) Earth view (was a 2D canvas until entry 8) with D3 + TopoJSON for geography, plus an AI chat panel (Groq LLM, `api/chat.js`) answering from its own knowledge about the clicked location/date, no retrieval step (was Wikipedia-grounded, first via a local in-browser model then via Groq itself, through entries 13-15 — see entry 16 for why that was removed). See below for how the files are organized.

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

## 11. Merged `Trenten`'s three.js/weather work into `Angie`, then made the mock AI chat real — grounded on the clicked location, backed by free Wikipedia lookups (2026-11-29) — Angie

**What I asked for**
- Wanted a real AI chatbot wired into the existing "AI CHATBOT" button/panel, using the place clicked on the globe (and the set date) as context, greeting with "Welcome to (city, country)" / "on (date)".
- Separately: hadn't pulled in a while — asked to pull and merge `origin/main` into `Angie` first.

**What changed**
- **Merge:** `origin/main` had moved far ahead of `Angie` (fast-forwarded, no conflicts): entries 8–10 above — the three.js renderer port, `npm start`/`serve.js`, and the weather page. I'd already built a first pass of the chatbot against the old pre-merge `app.js` (a Claude-API-backed version, see below); reverted that work before merging rather than fighting a merge conflict, then redid it against the merged, three.js-based `app.js`.
- **Budget conflict found along the way:** the merged `CLAUDE.md` (from `Trenten`'s work) added "zero-dollar budget: don't add paid services or APIs," which rules out calling the Claude API (or any paid LLM) from this chat — confirmed with you there's no real free tier for the Claude API itself (only a one-time trial credit on new accounts, then pay-as-you-go), and you chose to stay fully free rather than add a capped paid key.
- `src/js/app.js` — replaced the old mock chat (`introduceEvent`/`eventFor`-based canned "notable event" + chips) with a grounded, free chat:
  - `setChatLocation()` is called from `selectCity()` and `setProbe()` (the existing click handlers) and records `{name, country, lat, lon}` using the already-existing `nearestCity()`/`countryInfoAt()` lookups.
  - `greet()` posts "Welcome to `<city>`, `<country>`, on `<date>`" the first time the panel opens for a given location, and "The date changed — now on `<date>`..." if the date changes while the panel's open, matching what you asked for.
  - `getAIResponse()` has two deterministic intents (`where/location` → the clicked coordinates; `weather/climate/...` → points at the existing `weather.html` page, which is a real live data source already in this app) and otherwise does simple keyword-based topic extraction (checks the 18-city `CITIES` list, else strips leading question phrases like "tell me about") and queries `en.wikipedia.org`'s public `action=query` search endpoint, then the REST `page/summary` endpoint, for a real, live, free answer plus a source link. No API key, no server, no cost — same "no backend" shape as the weather page's NOAA/NASA calls.
  - Removed the now-dead mock-event machinery (`introduceEvent`, `more`, `showIt`, `other`, `compare`, `chips()`, `currentEvent`, `eventCity`, `highlight()`) and the two places that referenced it (the auto-spin condition, the city-tag label in the regions list) — `eventFor`/`lightIndex` stay, since `lightIndex` still drives the "Top Regions" leaderboard.
- `CLAUDE.md` — updated the project description and the `app.js` layout note to say the chat is real (Wikipedia-backed, not an LLM) rather than "mock," and spelled out that the zero-dollar rule explicitly covers LLM APIs.
- An earlier pass (now reverted, not in the repo) built `api/chat.js`, a Vercel serverless function proxying to the real Claude API (Haiku), plus a `.gitignore`. Mentioning it here only because it's what "redone against the merged app.js" refers to above — nothing from that pass is present now.

**What I checked**
- `git diff --stat Angie origin/main` before merging, to see the size/shape of the divergence (21 files, three.js vendored, `app.js` 378 lines changed) and confirm the chat DOM (`#openChat`/`#chat`/`#msgs`/`#ctx`) was untouched on `main` before committing to the rewrite.
- `git status` before and after reverting the first pass, and after the fast-forward merge, to confirm nothing local was lost and the merge was a clean fast-forward.
- `node --check` on a temp `.mjs` copy of `app.js` (it's an ES module so plain `node --check` on the `.js` rejects the `import` syntax) — no syntax errors.
- Pulled `topicFor()`/`stripQuestionWords()` out into a standalone Node snippet and ran a table of sample questions through them. Found and fixed two real bugs this way: "who was X"/"what was X" weren't being stripped (only "who's/is/are" and "what's/is/are" were handled, not "was"/"were"), and a bare attribute word like "history" or "population" wasn't being combined with the clicked location (so "what's the history" would've searched Wikipedia for the plain "History" article instead of, say, "Paris, France history").
- Started `npm start`, confirmed the server answers on `http://localhost:5173` and is serving the new code (curled `src/js/app.js`, grepped for the new function names), then hit the real `en.wikipedia.org` search + `page/summary` endpoints directly from Node with sample queries ("Tokyo", "Paris, France history", a nonsense query) — got correct titles/extracts/source URLs for real queries and a clean `null` (triggering the "couldn't find anything" fallback) for the nonsense one. Stopped the server afterward.
- **Not checked:** never actually drove it through a browser — no click on the globe, no opening the chat panel via the button, no visual confirmation of the greeting text or a reply rendering in the chat UI. No Playwright/browser-automation tool was available in this environment to do that (and installing one would violate the project's "no dependencies" rule), so the DOM-wiring side (`setChatLocation` being called from the real click handlers, `greet()`/`getAIResponse()` actually populating `#msgs`) is verified by code reading, not by observing it run. Worth you clicking through it yourself once.

**Decisions**
- **No LLM at all, not even a capped one:** given the explicit zero-dollar rule and your own call when asked, went with rule-based intent matching + live Wikipedia instead of any paid API — genuinely $0, no billing risk, no key to manage or leak.
- **Wikipedia search API before the summary API:** `page/summary` needs an exact title, so a two-step search-then-summarize is more forgiving of loose phrasing ("tell me about paris" working) than hitting `page/summary` directly on the raw query.
- **Weather questions redirect to `weather.html` instead of guessing:** the app already has a real, live weather feature; answering "what's the weather" from a Wikipedia article would be both wrong and redundant.
- **Reset chat on location/date change is implicit, not a hard wipe:** the transcript isn't cleared when you click a new spot — only the greeting changes and `chatLoc`/`lastChatDate` update — so you can still scroll back through earlier answers in the same session.

---

## 12. Fixed the chatbot returning unrelated answers (2026-11-29) — Angie

**What I asked for**
- After clicking Visalia, United States of America (June 14, 2010) and asking "Who was the governer" (typo for governor), the bot replied with a plot summary of *Lord of the Flies* — totally unrelated to the place, date, or question.

**What changed**
- `src/js/app.js` — `topicFor()`'s previous logic (entry 11) only combined the clicked location with the search term for a small hardcoded whitelist of "attribute words" (history/population/culture/etc.). Any question outside that list — which is most real phrasing — dropped the location entirely and searched Wikipedia for the leftover fragment alone (here, just "governer"), which is why the result could land anywhere.
- Replaced the whitelist with a general rule: `topicFor()` now grounds the search on the clicked place (`${placeLabel()} ${bare}`) by default, and only searches the bare fragment alone when the question itself names a proper-noun subject (new `hasNamedEntity()` — a capitalized word after the first, excluding the leading question word) or already mentions one of the 18 demo `CITIES` by name. So "who was the governer" now searches "Visalia, United States of America governer" (on-topic, even with the typo), while "who was Napoleon?" still searches "Napoleon" alone rather than "Visalia ... Napoleon".

**What I checked**
- Re-ran the same standalone Node snippet from entry 11 (not committed, just a scratch check) against the fixed logic, including the exact failing query — now returns `"Visalia, United States of America governer"` instead of dropping the location.
- Hit the real Wikipedia search endpoint with that exact grounded query: top results are `2022 United States elections`, `College of the Sequoias`, `Tulare County, California` — topically in the right neighborhood (Visalia/Tulare County), a large improvement over the previous unrelated result, though not a perfect answer.
- Confirmed the already-running dev server picks up the change with no restart (`serve.js` reads from disk per request) by curling `src/js/app.js` for the new `hasNamedEntity` function name.
- **Not checked:** haven't re-tested this exact question in the actual browser chat panel — only confirmed the logic and the live Wikipedia response independently. Worth retrying in the UI.

**Decisions**
- **Flagged, not hidden, a real limitation:** a city doesn't have a "governor" (that's a state-level office), so even grounded, this specific question won't resolve to a clean single answer — that's an inherent ceiling of plain keyword search over Wikipedia, not a bug to chase further. Told you this directly rather than implying the fix makes every question accurate.

---

## 13. Added a real, in-browser AI model (extractive QA) on top of the Wikipedia lookups, after proving a generative one makes answers *less* accurate (2026-11-29/30) — Angie

**What I asked for**
- Wanted "a little built-in AI chatbot instead of Wikipedia, for more accurate results" — specifically one downloaded client-side at runtime so it stays free, since paid APIs are off the table (entry 11's zero-dollar rule).

**What changed — the parts that got reverted/replaced along the way**
- First pass: vendored `@huggingface/transformers` (browser bundle, 4.3.2) into `src/vendor/transformers/`, wrote `src/js/ai/localModel.js` around a **generative** chat model (`onnx-community/SmolLM2-360M-Instruct-ONNX`, q4f16, ~270MB), wired a progress bar into `index.html`/`app.js`, and had `getAIResponse()` feed it the Wikipedia extract plus a "use ONLY this text" system prompt.
- Tested it for real (actual download, actual inference, not a thought experiment) against the exact Visalia/"who was the governer" case from entry 12. It invented a fake name: *"Governor John Bidgeton."* Tried a second model (`onnx-community/Qwen2.5-0.5B-Instruct`) on the same prompt — worse: it stated Visalia was in Texas with ~750,000 people, directly contradicting the California/141,384 the excerpt actually said. Reported both, with the raw output, before going further — the premise ("local model = more accurate") was wrong as built, and better to show that than quietly ship it.
- You then suggested using the model to go "to and from Wikipedia" rather than compose prose, and to look beyond Wikipedia for leadership questions. Switched the model to an **extractive** question-answering one (`Xenova/distilbert-base-cased-distilled-squad`, ~66MB, smaller than either generative option) — it can only answer with a verbatim substring of the text it's given, so it has no mechanism to invent an unsourced fact. `localModel.js` was rewritten around this (`extractAnswer()` replacing `generateAnswer()`).
- For "look beyond Wikipedia": there's no good free/keyless API for historical point-in-time office-holders, so instead of a new external source, made Wikipedia *retrieval* smarter — added `ROLE_SCOPE`/`roleTopicFor()` in `app.js`, which scopes office questions to the right level of government using geo data the app already computes (`stateInfoAt`/`countryInfoAt`, same calls the probe card uses): governor → state, president/PM → country, mayor → city. "Who is the governor" near Visalia now resolves to the "Governor of California" article instead of Visalia's own page (which has no governor info at all).
- Switched the Wikipedia fetch itself from the trimmed one-paragraph `page/summary` REST endpoint to the classic `action=query&prop=extracts&exintro=1&explaintext=1` endpoint (`wikiExtract()`, replacing `wikiSummary()`) — the full intro section, often several paragraphs, which is what actually contains facts like a sitting governor's name; the trimmed summary frequently doesn't.
- Found and fixed a regression I introduced earlier in the same session: `topicFor()` (entry 12) appended the question's own words to the search query (e.g. `"Visalia, United States of America population"`) to bias Wikipedia's search — tested live, and for the population case this pulled up **"List of United States urban areas" instead of Visalia itself**, and the QA model then confidently extracted an unrelated "50,000" from the wrong page. Simplified `topicFor()` to resolve *only* the entity (place, or role-of-region, or an explicitly named subject) and nothing else — picking which fact to answer is the QA model's job now, not the search query's.
- `getAIResponse()`: runs `extractAnswer()` against the full extract; if the returned confidence score is at or above `QA_SCORE_THRESHOLD` (0.45, tuned against real scores below), shows the extracted phrase with a source link; otherwise (or before the model's loaded) falls back to the first two sentences of the extract, not the whole article.
- `index.html`/CSS: added the `#modelLoad` thin top progress bar (fills as the ~66MB downloads, hides itself once done or on failure) and the `@huggingface/transformers` import-map entry.
- `CLAUDE.md`: rewrote the chat description (no longer "rule-based only"), documented `localModel.js`, `ROLE_SCOPE`, and the vendored `transformers/` library (weights are NOT vendored — fetched live from Hugging Face's CDN at runtime, same free/keyless pattern as the weather page and Wikipedia itself).

**What I checked**
- All of this against the *real* public endpoints and the *real* downloaded model (not mocked) via scratch Node scripts (installed `@huggingface/transformers` in a temp dir outside the repo, deleted after) — transformers.js auto-selects a Node backend there, same API surface as the browser path, so this is a faithful test of the actual logic, just not the actual DOM wiring:
  - The two generative-model failures above (exact text captured, not paraphrased).
  - The extractive QA model against the same Visalia excerpt: `"what is the population"` → `"141, 384"` (score 0.91), `"what county is it in"` → `"Tulare County"` (0.42), `"Who was the governer"` → `"Illinois"` (0.40, a real word, not a fabrication) — confirmed the architecture genuinely can't state an unsourced fact.
  - End-to-end after all fixes above, with real live Wikipedia calls: population → Visalia's own page → `"141, 384"` at 0.942; the original failing governor question → correctly falls below the 0.45 threshold (score 0.041) and falls back to a plain excerpt instead of answering wrong; `"Governor of California"` → `"Gavin Newsom"` at 0.481 (passes); `"who was Napoleon"` (a named entity unrelated to the clicked place) → `"Napoleone di Buonaparte"` at 0.904.
  - `node --check` (via temp `.mjs` copies, since both files are ES modules) on `app.js` and `localModel.js` after every edit.
  - Confirmed the running dev server (`npm start`) serves the new files correctly: curled `src/js/ai/localModel.js` and `src/vendor/transformers/transformers.min.js` for 200, and grepped the served `app.js` for the new function names.
- **Not checked:** still haven't driven this through an actual browser click-through (no Playwright/browser-automation tool available in this environment, and installing one would add a dependency the project explicitly avoids) — the progress bar rendering, the DOM wiring (`setChatLocation` firing from real clicks), and in-browser WASM/model-loading behavior (vs. the Node backend used for testing) are unverified. The Node tests prove the retrieval/QA/threshold *logic* is sound; they don't prove the browser experience is bug-free. Worth clicking through it yourself, especially a first-load test to see the progress bar and confirm the model actually finishes downloading before you rely on it.

**Decisions**
- **Extractive QA, not generative, is the architecture — not a prompt-tuning problem.** Tried fixing the generative model's hallucination with stricter prompting first (implicitly, via the "use ONLY this text" instruction) and it didn't hold at this model size; didn't spend further time prompt-tuning a fundamentally unreliable approach when a correctly-scoped model type solves it structurally instead.
- **Confidence threshold (0.45) is an empirical compromise, not a guarantee.** The scores aren't well-calibrated probabilities — a correct answer can score ~0.4-0.5, same range as a wrong one — so this will occasionally suppress a right answer (shows an excerpt instead) or let a wrong one through. Picked the threshold from the handful of real cases tested above, not a rigorous evaluation; it's a reasonable starting point, not a tuned constant.
- **No non-Wikipedia source added.** Considered it for office-holder questions specifically, but there's no free/keyless API for historical point-in-time leadership data, and Wikipedia's own "Governor of X"/"President of X" articles already cover the *current* office-holder reasonably well once retrieval is scoped there correctly — simpler and still within the zero-dollar/no-new-dependency rule.
- **Still no historical accuracy for date-specific office-holder questions.** Wikipedia's lead section describes the *current* office-holder (e.g. Gavin Newsom), not whoever held the office on the date set on the timeline (e.g. June 14, 2010, which was Arnold Schwarzenegger). Nothing in this change fixes that — flagging it now rather than letting the "Governor of California → Gavin Newsom" success case imply otherwise.

---

## 14. Added the real Claude API as the first-choice answer source, on top of (not instead of) entry 13's free stack (2026-11-30) — Angie

**What I asked for**
- Said entry 13's free extractive-model approach still wasn't accurate enough and asked directly whether connecting an API key was the best way to improve it. Confirmed wanting the real Claude API despite the zero-dollar rule, specifically asking if cost could be capped around $0.50.

**What changed**
- `api/chat.js` (new) — a Vercel serverless function, the only server-side code in the project. Proxies to the real Anthropic Messages API (`claude-haiku-5-5`, the cheapest current model) using raw `fetch`, not the `@anthropic-ai/sdk` — deliberately, so this function needs no `npm install`/dependency, consistent with the rest of the project. Reads `ANTHROPIC_API_KEY` from a Vercel environment variable (never sent to the browser). Given the same Wikipedia excerpt `app.js` already retrieves (entry 13's `wikiExtract()`), as its *only* allowed factual source, with an explicit instruction not to state anything beyond it. `max_tokens` capped at 250 and `output_config.effort:"low"` to keep real per-message cost low on top of Haiku's already-low price. Has its own best-effort in-memory per-IP rate limit (resets on cold start — not a real ceiling on its own).
- `src/js/app.js` — `getAIResponse()` now tries `/api/chat` first (sending the question, clicked place/date, the Wikipedia excerpt, and a short rolling `chatHistory`); only falls through to entry 13's local extractive model, then a plain excerpt, if that call fails, isn't configured, or is rate-limited. Added `chatHistory` (reset on `greet()`, capped at 20 entries) for multi-turn context across a session. The Wikipedia retrieval step itself (`topicFor`/`roleTopicFor`/`wikiSearchTitle`/`wikiExtract`) is unchanged — this entry only changes what turns the retrieved excerpt into a reply.
- `.gitignore` (new) — `.vercel`, `.env`, `.env.local`, so a local API key/Vercel config never gets committed.
- `CLAUDE.md` — rewrote the top section as a layered list (Claude API -> local extractive model -> plain excerpt), and changed the zero-dollar rule to an explicit, narrow exception for just the chat's Claude API calls, pointing at the Anthropic Console's spend-limit setting as the actual cost ceiling.

**What I checked**
- `node --check` on `api/chat.js` and the updated `app.js` (temp `.mjs` copy for the latter, since it's an ES module) — no syntax errors.
- **Not checked — and this matters:** I have no Anthropic API key for this project, so I have not made a single real call through `api/chat.js`. Nothing about the actual request/response shape against the live Haiku API, the system-prompt wording's real effect on groundedness, or error handling for a bad/missing key has been verified against the real API — only written carefully based on documented request shapes used elsewhere. **Also:** the local dev server (`serve.js`) only serves static files — it has no concept of a Vercel serverless function, so `/api/chat` will 404 on `localhost:5173` regardless of whether a key is set locally. The Claude path can only actually run once this is deployed on Vercel with `ANTHROPIC_API_KEY` set there; testing locally will always exercise the entry-13 free fallback instead, which is expected, not a bug.
- On the $0.50 cap question: told you honestly I'm not certain of the Console's minimum spend-limit increment (it may not go as low as $0.50 — possibly $1 is the floor), and that a limit is a ceiling the account can't exceed, not a guarantee that usage will reach it. Did not verify this in the Console myself (no account access).

**Decisions**
- **Kept the entry-13 free stack as a fallback rather than replacing it.** The Claude API being unset, down, or rate-limited would otherwise take the whole chat down with it; this way it degrades to "still accurate, just more literal" instead of breaking.
- **Raw `fetch` over the Anthropic SDK in `api/chat.js`**, even though the SDK is the usual default for Claude API code — this project's own `CLAUDE.md` explicitly avoids npm dependencies everywhere else, and a Vercel function needing `npm install` at deploy time would be the first exception to that. Raw HTTP avoids it entirely.
- **Reusing entry 13's retrieval step rather than letting Claude search Wikipedia itself** (e.g. via a tool-use loop) — simpler, and keeps the one paid call a single request/response instead of a multi-turn agentic loop that would cost more per question.

---

## 15. Switched `api/chat.js` from Anthropic to Groq (2026-11-30) — Angie

**What I asked for**
- Asked whether Groq was reliable as an API provider (I fetched Groq's pricing/rate-limits pages live rather than answer from memory — the pages didn't settle whether the free tier needs a card, so I said that honestly and pointed at the account console as the source of truth). Then said you'd gotten a Groq key specifically and wanted it wired in.

**What changed**
- `api/chat.js` — rewritten for Groq's OpenAI-compatible chat completions API instead of Anthropic's Messages API: endpoint `https://api.groq.com/openai/v1/chat/completions`, `Authorization: Bearer <key>` instead of `x-api-key`, the system prompt is now `messages[0]` with `role:"system"` instead of a separate top-level `system` field, response is read from `choices[0].message.content` instead of a `content` block array, env var is `GROQ_API_KEY` instead of `ANTHROPIC_API_KEY`. Model: `llama-3.3-70b-versatile` (confirmed live against Groq's current docs — I fetched `console.groq.com/docs/models` and `/docs/quickstart` rather than rely on training data, since provider model catalogs and pricing change often; `openai/gpt-oss-120b` is their other current flagship if this one ever gets deprecated).
- The rest of the stack is untouched: `src/js/app.js`'s `getAIResponse()` still calls `/api/chat` with the same `{message, place, date, excerpt, excerptTitle, history}` body and expects the same `{reply}`/`{error}` shape back, so none of entry 13/14's retrieval, local-model, or plain-excerpt fallback logic needed to change — that boundary was deliberately kept provider-agnostic in entry 14.
- `CLAUDE.md` — swapped every Anthropic-specific reference (model name, env var, "Claude API", the Console-spend-limit framing) for the Groq equivalents; noted the provider swap itself as a precedent (same OpenAI-compatible shape most hosted-inference providers use, so a future swap only touches this one file).

**What I checked**
- Live-fetched Groq's own docs pages for the model list and request shape rather than trust memory (provider catalogs/pricing are exactly the kind of thing that goes stale) — confirmed endpoint, auth header, and model IDs before writing any code.
- `node --check` on the rewritten `api/chat.js`.
- Sent a real request to the live Groq endpoint with a deliberately invalid key (no real key was ever typed into this chat or logged — I didn't ask you for it) and got back `401`, not a `404`/connection error, confirming the URL path and header shape are correct against the real service, independent of your actual key working.
- **Not checked:** have not made a single authenticated call — I have no access to your real Groq key, so the system prompt's actual effect on `llama-3.3-70b-versatile`'s groundedness (does it actually stick to the Wikipedia excerpt, the way this was validated for the local extractive model in entry 13, or does it drift the way the small generative models did?) is unverified. Llama-3.3-70B is a much larger, more capable model than the ~0.5B ones that fabricated facts in entry 13, so I'd expect it to follow the "use only this excerpt" instruction far more reliably, but that's an expectation, not a measured result — worth you testing a few real questions once deployed, the same way entry 13 was tested for real before being trusted.
- Still true from entry 14: `serve.js` only serves static files, so `/api/chat` 404s on `localhost:5173` regardless of provider — this can only be tested for real once deployed on Vercel with `GROQ_API_KEY` set there.

**Decisions**
- **`llama-3.3-70b-versatile` over `openai/gpt-oss-120b`** — both are current/production on Groq; picked the one Groq's own quickstart defaults to, as the safer "this is the well-trodden path" choice, not because of any benchmarked quality difference I verified myself.
- **Didn't re-verify Groq's free-tier terms (card required or not) beyond what the docs pages showed** — the user already knows they have a working key, so the open question (does the free tier need a card) is moot for this task; flagged it as unresolved in the earlier turn rather than guessing, and didn't chase it further once it stopped being decision-relevant.

---

## 16. Removed Wikipedia/the local model entirely — the chat now answers straight from Groq's LLM (2026-11-30) — Angie

**What I asked for**
- Asked for the chat to stop involving Wikipedia and instead use an LLM via the Groq key already added to Vercel, feeding it "the necessary information as it is already doing" (i.e. the clicked place/date context, which was already being sent alongside the Wikipedia excerpt).

**What changed**
- `src/js/app.js` — deleted the entire retrieval layer built across entries 11-13: `stripQuestionWords()`, `hasNamedEntity()`, `ROLE_SCOPE`/`roleTopicFor()`, `topicFor()`, `wikiSearchTitle()`, `wikiExtract()`, `firstSentences()`, and the `extractAnswer()`/`isModelReady()` local-model branch in `getAIResponse()`. `getAIResponse()` now keeps only the two free deterministic intents (where/location, weather-redirect-to-the-real-weather-page) and otherwise sends the question plus clicked place/date/history straight to `/api/chat` — no excerpt, no page lookup. Removed the now-unused `loadModel`/`extractAnswer`/`isModelReady` import and the model-download-progress IIFE at the bottom of the file. The `greet()` message no longer says answers are "pulled from Wikipedia."
- Deleted `src/js/ai/localModel.js` and `src/vendor/transformers/` (the vendored transformers.js bundle + its license) entirely — with no excerpt left to extract an answer from, the local QA model had nothing to do.
- `index.html` — removed the `#modelLoad` progress-bar markup and the `@huggingface/transformers` import-map entry.
- `src/css/style.css` — removed the now-unused `.modelLoad` rules.
- `api/chat.js` — dropped the `excerpt`/`excerptTitle` request fields and the two-branch (grounded vs. "no excerpt found, say so") system prompt. Replaced with a single prompt that gives the model the clicked place/date as context and tells it to answer from its own knowledge, with one safety instruction: say so if unsure about a specific detail, rather than inventing one. No other part of `api/chat.js` (model, endpoint, rate limit) changed.
- `CLAUDE.md` — rewrote the project description to reflect "LLM answers directly, no retrieval step," and said plainly that this reintroduces the hallucination risk the last three entries worked to remove — not hidden in a "decisions" footnote this time, stated up front since it's the main thing someone picking this repo back up needs to know before trusting an answer.

**What checked**
- `node --check` on the updated `app.js` (temp `.mjs` copy) and `api/chat.js` — no syntax errors.
- Grepped the whole `src/`, `index.html`, and `api/` for every removed identifier (`wikiExtract`, `wikiSearchTitle`, `extractAnswer`, `isModelReady`, `loadModel`, `localModel`, `transformers`, `ROLE_SCOPE`, `modelLoad`) — zero matches left, so nothing references the deleted code.
- Re-sent the same invalid-key request to the live Groq endpoint with the updated message shape (system + user, no excerpt fields) — still `401` (bad key, not a shape error), confirming the request format Groq accepts didn't change.
- **Not checked:** same gap as entry 15 — no real authenticated call has been made (no access to the user's key), so the model's actual behavior against the new, simpler prompt (does it answer naturally, does it flag uncertainty when asked) is unverified until deployed. Also haven't re-tested the full click-to-chat flow in a browser since this edit.

**Decisions**
- **Told the accuracy tradeoff plainly rather than softening it.** This is a direct reversal of the point of entries 13-15 (don't let the chat state facts it can't back up) — said so clearly in both this entry and `CLAUDE.md`'s opening description, since whoever reads this repo next (including future-me) needs to know the chat can confidently state something wrong now, not discover it.
- **No fallback message softening either.** If `GROQ_API_KEY` is missing/misconfigured, `getAIResponse()` says so directly (including the env var name) rather than silently degrading to something else, since there's no "something else" left to degrade to.
- **Deleted the dead code rather than leaving it dormant.** The local model, its vendored library, and the Wikipedia functions were all working correctly as of entry 15 — removed anyway, since unused code with nothing calling it is just confusion for later, not a safety net (it wasn't wired to anything that would still invoke it).

---

## 17. Real events from NOAA NCEI (earthquakes, eruptions, tsunamis) on the Explore globe, plus a searchable chat (2026-11-30) — Trenten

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

## 18. Merged `Trenten`'s NOAA NCEI event-search chat into `Angie`'s Groq-LLM chat — two answer sources, one dispatcher (2026-11-30) — Angie

**What I asked for**
- Asked to push entry 16's work onto `Angie` (done, plain push, no conflict at the time). Separately, pulled `main` again and hit a merge conflict in `app.js`'s chat section while trying to resolve it in the IDE's 3-way merge tool — flagged it instead of resolving blindly, since `main` had grown (entry 17, by Trenten, on a `ncei-events` branch merged via PR #5) a *second, independent* chat rewrite: a rule-based search engine over real NOAA NCEI earthquake/eruption/tsunami records, built in parallel with entries 13-16's Wikipedia-then-Groq work on `Angie`, sharing the same function names (`getAIResponse`, `openChat`, `ask`, `chatOpen`, etc.). Asked you which to keep; you said combine both.

**What changed**
- Did the merge via `git merge origin/main` on the command line rather than finishing it in the IDE, specifically so I could read the *entire* diff first (`git diff 66e60e0 origin/main -- src/js/app.js`, 405 lines) before resolving anything — entry 17's changes touch far more than the chat (new GPU-rendered event markers on the globe, click/hover picking, a `searchEvents()` query layer, a `src/data/events.js` dataset), and hunk-by-hunk IDE resolution risked leaving some of that in a broken, half-applied state.
- **Everything non-chat from entry 17 (markers, `searchEvents()`, `showEvent()`/`showEventById()`, `eventAtScreen()`, the `events`/`src/data/events.js` dataset, the EVENTS layer toggle, bug fixes like `dim()`'s leap-year handling) merged with no conflict and needed no changes** — it doesn't overlap with anything from entries 11-16.
- **The chat itself (`src/js/app.js`) was the real conflict**, resolved by hand into a single dispatcher in `getAIResponse()`:
  1. NOAA-event intents (where/why about the event in view) — kept from entry 17, unchanged.
  2. Clicked-place intents (where, weather-redirect) — kept from entries 11-16, unchanged.
  3. NOAA event search (`parseQuestion()`/`searchEvents()`) — kept from entry 17, but gated more strictly: entry 17's own `f.understood` flag goes true on a bare year/country/sort word alone with no disaster-type word, which would have silently misrouted something like "who was governor in 2010" into the NOAA search instead of the LLM (confirmed this exact false positive with a standalone test before deciding to tighten it). Changed the gate to require `f.types||f.text` (an explicit quake/eruption/tsunami word, or a matched volcano name) — every one of entry 17's own tested example questions ("deadliest earthquakes in Japan", "eruptions in the 1800s", "Vesuvius", etc.) still has one of those, so nothing that worked before stopped working; re-verified this with the same kind of standalone test used in earlier entries.
  4. Everything else — falls through to `/api/chat` (entry 15/16's Groq path), unchanged.
  - Renamed entry 17's `introduceEvent()` to `surfaceNearestEvent()` and folded it into entry 16's `greet()`: the place+date welcome (kept, since you asked for it explicitly back in entry 11) now also surfaces the nearest significant NOAA event as a bridge into the event-search feature, instead of the two features presenting two separate, competing "here's what happens when you open chat" behaviors.
  - Restored `currentEvent` (removed in entry 16), `chips()` (removed in entry 16), and `ask()`'s optional `fn` parameter (changed in entry 16) — entry 17's `more()`/`showIt()`/`other()` depend on all three.
  - `log.md`: renumbered entry 17's PR as entry 17 here (it was also numbered "11" on `main`, since branches numbered independently) — content unchanged, see below for the merge commit itself.
  - `CLAUDE.md`: git auto-merged this file with no conflict, but the result was wrong — it described entries 11-16's chat and entry 17's chat as if each was still the *only* one, since they were written against different realities. Rewrote the top section and the `app.js` bullet to describe the actual combined dispatcher.

**What checked**
- Read the full `app.js` diff from `main` (405 lines) before resolving anything, to scope what was actually in conflict vs. what would auto-merge clean.
- `node --check` on the merged `app.js` (temp `.mjs` copy) — no syntax errors.
- Grepped for duplicate function/const declarations, and for every identifier that should have been fully removed or renamed (`introduceEvent`, `freeform`, `highlight`, `eventCity`) — none left.
- Confirmed `src/data/events.js` (2.1 MB) and `scripts/fetch-ncei.js` both parse (`node --check`) and that the already-running local dev server serves the merged `app.js` and `events.js` correctly (curled both, grepped the served `app.js` for the new function names).
- Wrote a standalone Node script reproducing `parseQuestion()`'s exact regex logic and ran it against the false-positive case plus every one of entry 17's own tested example questions — confirmed "who was the governor in 2010" now routes to Groq (previously would have gone to NOAA search) and all of entry 17's examples ("deadliest earthquakes in Japan", "eruptions in the 1800s", "tsunamis between 1900 and 1950", "biggest earthquakes ever", "Vesuvius") still route to NOAA search.
- **Not checked:** no browser click-through of the merged chat (same limitation as every chat entry since 13 — no browser-automation tool available in this environment). The non-chat event-marker rendering (GPU points, click/hover picking) that merged cleanly from entry 17 is entirely unverified by me in this entry — entry 17's own browser testing is the only verification it has had.

**Decisions**
- **Resolved via `git merge` on the command line, not the IDE's hunk-by-hunk tool**, specifically because the conflict touched shared global state (`currentEvent`, `getAIResponse`, `ask`) across a 400+ line diff — a full read of both sides first was necessary to design one coherent dispatcher, not optional.
- **Tightened the NOAA-routing gate rather than leaving `f.understood`** — a deliberate change to entry 17's logic, not just a passive merge of two sides; explained why in both this entry and `CLAUDE.md` so it isn't mistaken for an oversight later.
- **NOAA event-search outranks the Groq LLM when both could plausibly answer** (e.g., a clear earthquake/volcano/tsunami question): the NOAA path is free and can't be wrong about whether a record exists, so it should win whenever its narrower domain clearly applies.

---

## 19. Fixed a live Groq model-access error on the deployed chat (2026-11-30) — Angie

**What I asked for**
- After entry 18 went live on `main`, the deployed chat returned: *"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it."* — the key itself was confirmed working (Groq's dashboard showed it used that day), and a redeploy had already happened.

**What changed**
- `api/chat.js` — switched `MODEL` from `llama-3.3-70b-versatile` to `llama-3.1-8b-instant`.
- Checked Groq's live docs first (fetched `console.groq.com/docs/models` again, same day it was checked for entry 15): `llama-3.3-70b-versatile` is still listed under **Production Models**, not Preview or Deprecated — so this isn't the model having been removed/renamed since entry 15. The error message's own wording ("does not exist **or you do not have access to it**") plus the model still existing per the docs points at per-account/per-key model access restrictions on Groq's side (some accounts, especially newer or free-tier ones, don't get every production model unlocked by default) rather than a code bug.

**What checked**
- `node --check` on the updated `api/chat.js`.
- Re-confirmed the request shape against the live Groq endpoint (invalid-key test, `401` not a shape/routing error) — unchanged from entry 15/16, so this wasn't a request-format regression.
- **Not checked, and can't check myself:** whether `llama-3.1-8b-instant` actually works with this specific key — I have no access to it. This is a best-guess fix (smaller, more commonly unrestricted model) based on the error's own wording, not a confirmed diagnosis. Asked the user to verify after redeploying, and pointed them at `console.groq.com`'s Playground model dropdown and `GET /openai/v1/models` as ways to see exactly which models their key can actually use, in case this guess is also wrong.

**Decisions**
- **Picked a smaller model as the fix rather than debugging Groq-side account permissions**, since I have no access to the user's Groq account/console to diagnose the restriction directly — fastest path back to a working deploy, at the cost of lower answer quality than the 70B model this session originally chose and tested against.

---

## 20. Found the actual root cause of entry 19's bug and fixed it for real (2026-11-30) — Angie

**What I asked for**
- The entry-19 fix (`llama-3.1-8b-instant`) didn't work either — same "does not exist or you do not have access to it" error, now naming the new model. Asked me to stop pushing guesses and help diagnose properly; walked through isolating it (Groq Playground worked fine with the account's own models, ruling out the account being fully blocked) and then found Groq's own **Limits -> Current Limits -> Chat Completions** page, which lists exactly which models this account/org actually has: `allam-2-7b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`. No Llama-3.x model is on that list at all.

**What changed**
- `api/chat.js` — `MODEL` changed from `llama-3.1-8b-instant` to `openai/gpt-oss-120b`.

**What checked**
- The actual root cause this time came from the user reading their own Groq dashboard's Limits page directly, not from me fetching Groq's general public docs (which only describe what models exist in general, not what a given account/org has been granted) — that's exactly why entries 15/16/19's live-doc-fetch approach kept missing this: the public docs pages don't show per-account model grants, only the full catalog.
- `node --check` on the updated `api/chat.js`.
- **Not checked, same limitation as entries 15/16/19:** no access to the user's Groq key myself, so still haven't made one authenticated call against the live API. This time the model name itself is confirmed correct for this account (it's literally on the account's own Limits page), which the previous two guesses were not — but the request/response handling in `api/chat.js` beyond the model name is still unverified against a real response.

**Decisions**
- **Stopped guessing model names from public documentation and asked the user to check their account's actual Limits/model-access page instead** — the right fix after two wrong guesses (entries 16, 19) was to find account-specific ground truth, not try a third plausible-sounding model name.

---

## 21. Gave the Groq model a `search_events` tool over the NOAA records, so its disaster answers come from the data (2026-12-06) — Trenten

**What I asked for**
- After entries 17–20, the chat had two separate answer paths: an instant NOAA records search for list-style disaster questions, and the Groq model for everything else, answering only from its own training. Asked for the model to use `searchEvents()` as a tool (the plan since entry 17), so questions like "how did Krakatau affect the climate?" get figures from the actual records.

**What changed**
- New branch `ai-event-tools` from `main` (at e8b7136).
- Checked Groq's docs first (tool-use, reasoning and gpt-oss-120b pages):
  - gpt-oss-120b supports OpenAI-style `tools`, but no parallel tool calls on Groq.
  - The assistant message with `tool_calls` must be sent back before the `role: "tool"` result.
  - gpt-oss takes `reasoning_effort` low/medium/high, and `include_reasoning: false` drops the reasoning text.
  - Groq's 1024 default for max tokens "may be too low" for reasoning models.
- `api/chat.js`:
  - Offers one tool, `search_events` (types, from/to year with BCE negative, country, text, near lat/lon/km, sort, limit).
  - **The tool runs in the browser, not the function,** because the records (`src/data/events.js`) only exist there. When the model calls it, the function returns `{toolCalls}` instead of `{reply}`. The browser runs the search and POSTs again with `steps: [{tool_calls, results}]`.
  - Up to 3 rounds per question. On the last allowed request the tool is no longer offered, so the model has to answer.
  - The function rebuilds the steps itself, never trusting the browser's shape:
    - only `search_events` calls are kept;
    - tool results are capped at 8,000 characters;
    - history is limited to user/assistant text, newest-first under a 6,000-character budget, so a browser can't inject a system message.
  - The rate limit now counts questions, not tool round trips.
  - The system prompt now includes the clicked place's coordinates and tells the model to call the tool for any specific disaster, take every date, magnitude, death and damage figure from the results, say when NOAA has no record, and keep its own background knowledge separate from the record figures.
  - `max_tokens` 250 → `max_completion_tokens` 1024 (the reply length is still set by the prompt's "1–3 short sentences"), with `reasoning_effort: "low"` and `include_reasoning: false`.
- `src/js/app.js`:
  - `askModel()` runs the round-trip loop. `runEventTool()` maps the tool's arguments onto `searchEvents()` and returns compact records with `total_matches`. `toolRecord()` includes date, place, magnitude/VEI/wave height, deaths, damage and linked events.
  - The reply is followed by a clickable "FROM NOAA NCEI RECORDS" list of the events the model actually looked up, and `currentEvent` is set to the first one.
  - **The model's reply is now HTML-escaped** (`renderReply()`, which only allows `**bold**` and line breaks). Before this it went into `innerHTML` raw, so any HTML the model produced would have been rendered.
  - **Routing change:** a disaster question goes straight to the instant NOAA list only if it reads like a list/lookup (`isListQuestion()`: list/show/which/deadliest/biggest/…, or 4 words or fewer). Open-ended disaster questions ("how", "tell me about…") go to the model, which can search the records itself. Disaster questions also skip the clicked-place "where" answer and the weather-page redirect, which caught "climate" in "how did Krakatau affect the climate?".
  - **Fallback:** if the AI service fails (no key, rate limit, network), a disaster question is answered from the records instead of showing an error.
- `CLAUDE.md` — updated the chat's two answer sources, the `api/chat.js` and `app.js` bullets (tool loop, escaping rule, routing), the model name (still said `llama-3.3-70b-versatile`), and how to test the function, since `npm start` can't run it.

**What I checked**
- **Server, offline:** a Node script loads `api/chat.js` with `fetch` stubbed to return canned Groq responses (no key or network). 17/17 checks pass:
  - a tool call is handed back to the browser;
  - model, reasoning parameters, tool definition and coordinates are sent;
  - the tool round trip echoes the assistant `tool_calls` before the `tool` message;
  - no tool is offered after 3 rounds, and 4 rounds, missing ids or a missing message get a 400 without calling Groq;
  - client-sent system messages are dropped and tool results capped at 8,000;
  - the 21st question in 10 minutes gets a 429, while tool round trips don't count;
  - Groq error messages pass through.
- **Browser, with `/api/chat` simulated** (stubbed `fetch` in the page, on `npm start`, at 1440×900):
  - "deadliest earthquakes in Japan" still uses the instant list, with no model call.
  - "How did Krakatau affect the climate?" made 2 requests; the browser ran `search_events({text:"Krakatau"})` → 13 matches, the 1883 VEI 6 eruption first with 36,417 deaths, and sent them back. The reply rendered with the clickable records list.
  - An `<img onerror>` planted in the simulated reply showed as text and didn't run.
  - A plain question ("capital of France") made one request with no tool.
  - With the service "down": the disaster question fell back to the records, and a non-disaster question showed the error.
- **Not checked:** a single real call to Groq. There's no `GROQ_API_KEY` on this machine and `serve.js` doesn't run `/api/chat`, so whether gpt-oss-120b on this account actually calls the tool sensibly, and how good its answers are, is untested until it runs on a Vercel preview or production. The fallback for "tell me about the 1906 San Francisco earthquake" listed 1906's biggest quakes (Chile first), because `parseQuestion()` only recognises volcano names, not cities. The model path handles that via the tool's `text` argument, but the fallback doesn't.

**Decisions**
- **The browser runs the tool; the function doesn't hold the data.** Loading the 2 MB `events.js` into the serverless function would also work, but it would duplicate the data in two places and slow cold starts. The extra round trip is small, and the function still controls what gets sent to Groq.
- **List questions stay on the instant path.** They're free, immediate and can't be wrong about what's in the records. The model handles only questions that need explanation, which also saves Groq's free-tier quota.
- **Up to 3 tool rounds** is enough for refine-and-retry (e.g. country, then a narrower text search) while bounding the cost of one question.

---

## 22. Checked the weather data's accuracy, then replaced the Explore page's made-up wind with real NOAA GFS wind (2026-12-06) — Trenten

**What I asked for**
- Double-check that the data is accurately represented on the globe, especially the wind. Then, after the check found the Explore page's wind particles were still the original synthetic placeholder, replace them with real wind.

**What I checked first (no code changes)**
- **Weather page values vs reality.** I ran the site's own `gfs.js` + `grib2.js` against 47 low-elevation airports on every continent, compared with their METAR reports from aviationweather.gov for the same hour (GFS run 6 Dec 18Z +6 h vs observations around 7 Dec 01Z).
  - RMS differences: sea-level pressure 0.9 hPa, 2 m temperature 2.2 °C, 10 m wind speed 1.8 m/s.
  - Wind direction: median 17° off, with 19 of 24 airports with ≥ 8 kt winds within 45°.
  - These are normal model-vs-single-station gaps.
  - **Controls:** the same comparison with latitude flipped, longitude +180° or u/v swapped was 3–27× worse (pressure RMS ~20–25 hPa, direction errors ~80–95°), so the test would catch an orientation, wrap or sign bug.
- **Shader placement.** With the snow-depth layer, NOAA's own land/sea boundary (missing values over sea) lines up with the Natural Earth coastlines around Newfoundland, with no visible half-cell shift.
- **Particle physics.** I loaded the real `particles.js` with a fake globe and uniform test winds. u > 0 moves east, v > 0 moves north, negative values move west and south, and longitude steps scale by 1/cos(lat) (1.66× at 60°N vs 34°S), so ground speed is consistent. Particle on-screen speed is a visual scale; the readouts show real km/h.
- **Event markers.** 12 well-known events (Krakatau, Vesuvius 79 CE, Tambora, St. Helens, Pinatubo, Tōhoku 2011, Chile 1960, Sumatra 2004, Haiti 2010, Turkey 2023, SF 1906, Nepal 2015) are within 0–1 km of published coordinates. Turkey (7 km) and SF 1906 (11 km) differ only because catalogues place the epicentre differently.
- **Found:** the Explore page's wind (`buildWind()`) was still the synthetic placeholder from the original zip, generated from a hash of the date and not real weather. The light index, "Top regions" and the left-panel stats are placeholders too.

**What changed**
- Branch `real-wind-explore` from `main` (after PR #7 merged).
- Probed NOAA's AWS bucket: the archive starts with the **2021-01-01** runs. Runs before **2021-03-22 12Z** are stored without the `atmos/` folder.
- `src/js/weather/gfs.js`:
  - `fileUrl()` picks the right folder for pre-2021-03-22 12Z runs.
  - Exports `ARCHIVE_START`.
- `src/js/app.js`:
  - Removed `buildWind()` and the synthetic `WU`/`WV` grid.
  - New `windSourceFor()` / `loadWind()` / `setWind()` / `windAt()` load real 10 m u/v from GFS 0.5° through the same `gfs.js` as the Weather page:
    - past days → the 12:00 UTC analysis;
    - today → the current hour;
    - future days → the newest run's forecast (up to 16 days).
  - Before 2021 or beyond the forecast, the particles stop and the WIND button gets struck through (`.nodata`), with the reason in its tooltip. It never falls back to made-up wind.
  - Downloads are debounced (`scheduleWind()`, 250 ms, or 800 ms while playing) and cached per field, so playback doesn't fetch every day.
  - The probe card shows real km/h and direction, or "—" plus the reason. Its footer now says what the wind source is and that the light index is still sample data.
  - **The page now opens on today's UTC date** (was 14 Jun 2018, before the archive, so it would have opened with no wind). The Modern era and the dial's default end at the current year (were fixed at 2026).
- `src/css/style.css` — `.lb.nodata`.
- `index.html` — the era note now lists the wind source and says lights/stats are still sample data.
- `CLAUDE.md` — the wind source and its rules.

**What I checked**
- In Claude's built-in browser at 1440×900, on a local server that was already running on 5173 (reused):
  - Today → "NOAA GFS forecast for 7 Dec 2026 03:00 UTC".
  - 8 Sep 2023 and 15 Feb 2021 (the old folder layout) → analyses load.
  - 14 Jun 2018 and 1 Jan 1990 → wind hidden, with "NOAA's public wind archive starts in 2021".
  - 5 days ahead → forecast.
  - No console errors. Particles visibly flow on screen.
- **The Explore page probe matches NOAA:** a click at 20.83°N 31.39°E showed 17 km/h from 11°, and recomputing from the same GFS field gave 16.9 km/h from 10.8°.
- **Playback:** a 30-day jump back plus 3 s of daily playback made 6 GFS requests (2 loads), not one per day.
- **Not checked:** mobile widths, other browsers, the Vercel deploy. Very long playback runs (e.g. 1 YEAR/TICK across 2021–2026) will show each settled date's wind only after a short pause, by design.

**Decisions**
- **Hide wind outside 2021 → +16 days rather than show anything made up.** Real historical wind before 2021 (e.g. ERA5 reanalysis, 1940 onward) would need data prepared ahead of time, which is left for later.
- **Noon UTC for past days:** the Explore timeline has day precision, so one fixed analysis time per day keeps the wind stable as you scrub. Today uses the current hour, so it matches the Weather page's "now".
- Kept the Explore page's 2D screen-space particle renderer (just fed real data). Moving it to the Weather page's GPU particles is a separate cleanup.

## 23. Phones, tablets and landscape: both pages usable on narrow and short screens, plus pinch-to-zoom (2026-12-06) — Trenten

**What I asked for**
- Start working on phone and narrow-screen support.

**What changed**
- Branch `mobile-layout` from `main` (after PR #8 merged).
- **Audit first** (Claude's built-in browser at 375×812 phone, 768×1024 tablet and 812×375 landscape phone).
  - **Explore page, below 900px:**
    - The old CSS hid the whole left panel, which held the only **AI CHATBOT** button, so the chat couldn't be opened.
    - It also hid the nav links (no way to reach the Weather page) and the era strip.
    - On a phone the layer bar was 503px wide on a 375px screen (WIND/LIGHTS/GRID off-screen).
    - The globe was sized from the screen height, so it overflowed a portrait phone left and right.
    - The timeline covered the bottom ~40% of the screen.
  - **Weather page on a phone:** the layer list covered half the screen and the legend overlapped the time bar.
  - **Landscape phone:** the Explore timeline covered almost the whole screen.
  - **No touch zoom anywhere:** only the mouse wheel, double-click and +/− buttons.
- `src/css/style.css` (Explore):
  - **Below 900px:**
    - The real nav links are back (placeholder links without an `href` stay hidden).
    - The chat button is a floating pill under the layer bar. The rest of the left panel stays hidden, with `!important` because `showLocationInfo()` sets inline `display` on those elements.
    - The era strip sits above the timeline, using `--timeH`.
    - The chat opens full height.
  - **Below 700px:**
    - Shorter nav, with the non-functional LAUNCH button hidden.
    - The layer bar scrolls sideways.
    - Slimmer timeline: no year histogram or month/day tick rows, smaller date.
  - **Height below 520px (landscape phones):** a compact timeline on the right, the era tab beside it, the chat pill bottom-left, and the chat as a side panel.
  - Probe cards flip left/up near the right/bottom edge (`.probe.flipx` / `.flipy`).
- `src/css/weather.css` + `weather.html` (Weather):
  - **Below 700px:**
    - The layer panel's header is now a button showing the current layer. The list is a collapsible menu that closes when you pick a layer.
    - Compact legend top-right, slimmer time bar, wider probe card.
  - **Height below 520px:** a side-by-side layout with the time bar on the right.
  - Probe cards flip the same way as on Explore.
- `src/js/app.js`:
  - **Globe size:** the radius is capped at 46% of the screen width (portrait phones). Land-dot size scales with the globe radius so dots don't merge into a bright fill on small screens.
  - **Pinch-to-zoom:** two fingers zoom toward their midpoint. If one finger lifts, dragging continues without a jump, and a pinch is never treated as a tap. Touch taps allow 10px of movement (mouse: 4px).
  - **Safer input:** `setPointerCapture` is wrapped in `try`. It throws for a pointer the browser has already released, which aborted the handler.
  - The timeline's height is exposed to CSS as `--timeH` (ResizeObserver), and probe cards flip near the edges.
- `src/js/globe-core.js` (Weather) — the same width cap, pinch-zoom, tap tolerance and safe pointer capture.
- `src/js/weather/main.js` — the collapsible-panel behaviour, the current-layer label, probe flip.

**What I checked**
- Claude's built-in browser with viewport emulation, on a local server that was already running on 5173 (reused).
- **Phone 375×812, Explore:**
  - No horizontal overflow; the layer bar scrolls; the Explore/Weather links show.
  - The chat pill opens the chat full-screen with the input reachable.
  - The era strip opens above the timeline, and the globe fits clear of the timeline.
  - **Simulated two-finger touch pinch: 1.0× → 3.7×.** A one-finger touch drag rotated the globe (lon 30.97 → 44.42).
  - A tap near the right edge opened the probe card flipped to x 118–318 (inside 375).
  - Tapping no longer brings the left panel's location boxes over the globe (found and fixed during testing).
- **Phone 375×812, Weather:** the collapsed menu and legend fit side by side; opening, then picking a layer, closes the menu and updates the label and legend. Pinch-zoomed, and the probe card flipped and stayed on screen.
- **Tablet 768×1024** (both pages), **landscape 812×375** (both pages, after adding the short-screen rules), and **desktop 1440×900** (both pages, visually unchanged).
- **Not checked:**
  - **A real phone.** Emulation can't reproduce real touch behaviour, Safari's address bar resizing the viewport, notches, or iOS quirks.
  - Pinch was tested with synthetic pointer events only.
  - Very small phones (320px wide).
  - The Vercel preview.

**Decisions**
- **CSS-first, no separate mobile page:** the same pages adapt at 900px (tablet), 700px (phone) and 520px tall (landscape), so features stay in one place.
- **Kept the chat button and hid the hero/stats on narrow screens:** those boxes are mostly sample data and the probe card shows the real location info; the chat was the important missing piece.
- **Hid the year histogram and month/day tick labels on phones:** they're decoration; the sliders and labels still work, and the space goes to the globe.

## 24. Calmer Explore page: removed the LAUNCH button and globe effects that don't show real information (2026-12-06) — Trenten

**What I asked for**
- Ease up the UI. Cut the LAUNCH button in the top right, and remove effects over the globe that don't represent concrete information, such as the extra panning circle in the background and the pulsing glow over the globe.

**What changed**
- Branch `calmer-ui` from `main` (after PR #9 merged).
- `index.html` — removed the **LAUNCH** button (it did nothing) and the `<svg id="rings">` element.
- `src/js/app.js`:
  - **Rings:** removed `buildRings()` and its per-frame zoom/opacity code. That was the decorative SVG around the globe: a glowing circle, a spinning ring of 120 tick marks, a counter-rotating dashed circle and a dotted outer circle.
  - **Scan band:** removed the horizontal glow that swept up and down over the globe (atmosphere shader), and the matching brightening of land dots inside it.
  - **Twinkle:** city lights no longer flicker. They show at a steady brightness.
  - **Pin pulse:** the 18 demo city pins no longer have the expanding "pulse" ring.
  - **Atmosphere halo:** kept, but it now fades out at its edge. It used to stop in a bright hard ring at 1.18× the globe radius, which read as one more circle.
- **Found and fixed:** in PR #9 (entry 23) I added a trailing `//` comment to the dot-size line, and it swallowed two statements on the same line. The scan band's uniforms stopped updating, which left a static bright stripe across the land dots on the live site since PR #9. Those uniforms are now removed entirely.
- `src/css/style.css` — removed the `#rings` styles and spin animation, and the `.ping .pulse` element and its animation.

**What I checked**
- `node --check` on `app.js`.
- In Claude's built-in browser on the already-running local server:
  - At 1440×900, no LAUNCH button, no rings SVG and no pulse elements (18 pins still there).
  - The halo fades smoothly, and real wind and all 9,124 events still load.
  - With wind off, two frames 3 s apart differ only by the slow auto-rotation.
  - The 375×812 phone layout is unchanged.
- **Not checked:** other browsers, the deployed site.

**Decisions**
- **Kept** things that carry data or help you read the globe: the wind particles, event markers, coastlines/borders/grid, the halftone land fill, and the atmosphere halo, now static, as a cue for the globe's edge.
- **Not touched, since they weren't mentioned and aren't on the globe itself:**
  - the slow auto-rotation at overview zoom;
  - the background grid and stars;
  - the blinking LIVE FEED dot;
  - the AI CHATBOT button's sheen and breathing avatar;
  - the demo city pins (sample data for the light index).
  Any of these can go the same way if wanted.

## 25. Removed LIVE FEED, moved the layer buttons into the top banner, smaller timeline (2026-12-06) — Trenten

**What I asked for**
- Erase the blinking "LIVE FEED" bit. Shrink the timeline a bit so it takes up less of the screen. Combine the WIND, LIGHTS, GRID buttons into the top banner with the TERRA logo and the Explore/Weather links.

**What changed**
- Branch `nav-layers` from `main` (after PR #10 merged).
- `index.html`:
  - Removed the LIVE FEED label and its blinking dot.
  - Moved the whole layer/zoom bar (WIND, LIGHTS, GRID, BORDERS, EVENTS, zoom −/+, reset) from a floating pill under the banner into the `<nav>` banner, on the right. The buttons, ids and click handlers are unchanged.
- `src/css/style.css`:
  - Removed the `.navr`/`.live` styles and the blink animation.
  - `.layers` is now a group inside the banner, with no fixed position.
  - **Responsive behaviour:**
    - Below 1180px the placeholder nav links (Timeline/Datasets/About, which don't go anywhere yet) drop out to make room.
    - Below 860px the banner wraps the layer bar onto a second row that scrolls sideways.
    - In landscape (height ≤ 520px) it stays on one row and scrolls in the space left.
  - Things placed under the banner on narrow screens (the chat pill and the opened chat) now use `--navH` instead of fixed pixel tops.
  - **Timeline:**
    - Desktop panel 440px → 360px wide, with smaller padding, date 30px → 22px, histogram 26px → 16px and tighter slider spacing. It went from 440×318 to 360×236 (about 40% less area).
    - Phone date 21px → 18px.
    - Landscape panel 340px → 310px.
    - The era strip's right edge follows the narrower panel.
- `src/js/app.js` — sets `--navH` from the banner's live height (ResizeObserver), next to the existing `--timeH`.
- `CLAUDE.md` — notes that the layer bar lives in the banner and that positions under it must use `--navH`.

**What I checked**
- Claude's built-in browser on the already-running local server.
- **Desktop 1440×900:**
  - No LIVE FEED, and the layer bar sits inside the 68px banner on the right.
  - Clicking WIND in the banner toggles the wind off and back on.
  - The timeline measures 360×236.
- **Tablet 768×1024:** the banner wraps the buttons onto its second row, and the chat pill sits below the banner.
- **Phone 375×812:**
  - Two-row banner (89px tall), with the buttons scrolling sideways.
  - The chat pill sits below the banner, and the opened chat starts below the banner (top 97px).
  - The timeline is 187px tall (was 193px).
- **Landscape 812×375:** one 48px row, with the buttons scrolling (560px of buttons in 483px).
- No horizontal page overflow at any size, and no new console errors. The 404 is the browser asking for a `favicon.ico` the site has never had.
- **Not checked:** other browsers, the deployed site.

**Decisions**
- Moved the zoom controls along with the layer toggles: they were one bar, and splitting them would leave a lone floating zoom widget.
- The placeholder nav links (Timeline/Datasets/About) still show on wide screens as before, and hide first when space runs out. They're candidates for removal until those pages exist.

## 26. No underline on the selected tab; AI CHATBOT button moved into the top banner (2026-12-06) — Trenten

**What I asked for**
- Get rid of the line under the Explore tab when it's selected. Move the AI CHATBOT button into the top banner as well.

**What changed**
- Same branch as entry 25 (`nav-layers`, not yet committed), since it's the same banner work.
- `src/css/style.css`:
  - Removed `.links .on:after`, the glowing line under the selected nav tab. The selected tab is still shown by its brighter text colour.
  - Removed the narrow-screen rules that turned the left panel into a floating chat pill; below 900px the left panel is simply hidden again.
- **New `nav .aibtn` styles for the button in the banner:**
  - compact (smaller avatar and label, pill shape);
  - highlighted while the chat is open;
  - on the first banner row when the banner wraps (≤860px);
  - below 420px the avatar hides and the label shrinks so it fits next to the logo and the Explore/Weather links.
- `index.html` — moved the AI CHATBOT button (`#openChat`) out of the left panel into the `<nav>` banner, after the layer/zoom group (right end). Dropped its subtitle and arrow, and kept the subtitle as a tooltip ("Ask about any date on the timeline").
- `src/js/app.js` — the banner button now **toggles** the chat: a second click closes it, and it's highlighted (`.on`) while open. The chat's own × also clears the highlight.
- `CLAUDE.md` — updated the narrow-screen note (no more chat pill; the button is in the banner at every size).

**What I checked**
- Claude's built-in browser on the already-running local server.
- **Desktop 1440×900:**
  - No underline under Explore (computed `::after` content is `none`).
  - The button sits at the right end of the 68px banner.
  - Click opens the chat (button highlighted, left panel hides), a second click closes it, and the chat's × closes it and clears the highlight.
- **Tablet 768×1024:** the button is on the first banner row at the right, with the layer buttons on the second row.
- **Phone 375×812:**
  - Logo, Explore/Weather and the compact "AI CHATBOT" pill fit on row one (pill at x 272–363).
  - Layer buttons on row two; banner 89px.
  - The left panel stays hidden, and the chat opens below the banner.
- **Landscape 812×375:** one 48px row with the button at the right end, and the layer group scrolling in the space between.
- No horizontal overflow at any size, and no new console errors (the 404 is the missing `favicon.ico`).
- **Not checked:** other browsers, the deployed site, 320px-wide phones.

**Decisions**
- Put the chat button at the far right of the banner, the usual place for a primary action. Made it a toggle, since in the banner it stays visible while the chat is open.

## 27. Removed all remaining sample data from the Explore page (2026-12-06) — Trenten

**What I asked for**
- Clear out the remaining sample data.

**What changed**
- Branch `real-data-only` from `main` (after PR #11 merged).
- **What was still sample data, and what replaced it:**

| Was (sample) | Now |
|---|---|
| 18 demo city pins with a made-up "light index" | Removed. Clicking any place still gives the probe card with the nearest real city (Natural Earth places). |
| Left-panel stats: "Active regions" (+%), "Data points", "Cities tracked" | **Events near date** (NOAA events within the current window, with ± years), **Events this era**, **Strongest wind** (the fastest 10 m wind in the loaded NOAA field, with where it is; "—" + "no data" when there's no wind for the date). "Years" (the dial range) was already real and stays. |
| "Top regions ▾ Light index" side panel | **"Near this date ▾ NOAA events"**: the five most significant NOAA events in the window (type colour, year, place, deaths), each clickable. |
| LIGHTS layer, whose growth over the years came from a made-up formula, plus the "LIGHT IDX" row in the probe card | Removed. The night-light map in `data.js` has no documented source; only its land mask is still used. |
| Year histogram heights from a fake formula | **Real NOAA event counts per bar**, square-root scaled, with a tooltip per bar (e.g. "1895–1899: 128 NOAA events"). It's rebuilt once events load. |
| Location "Population" back-projected at a made-up 1.1%/yr to the selected year | **Natural Earth's ~2019 estimate, labelled "Population (2019 est.)"**, whatever the date. There's no real historical population data yet. |
| Timezone shown as fact | Labelled "Timezone (approx.)" with "≈", since it's computed from longitude, not real time-zone borders. |
| Placeholder nav links Timeline / Datasets / About | Removed until those pages exist. |

- **`src/js/app.js`:**
  - Removed `CITIES`, `hash()`, `yearT()`, `lightIndex()`, `stats()`, `clampYear()`, `G.growth`, the city-pin code (`selectCity()`, the pin loop) and the lights-only dot pass.
  - The dot shader's lights branch is left switched off (`uLights` 0).
  - New `updateRealStats()` fills the stats and side panel. It runs on date changes, when the events load and when the wind loads.
- **`index.html`:** new stat labels/ids, the side-panel header, the trimmed nav, hero text describing what's actually shown, LIGHTS button removed, the era note no longer says "still sample data".
- **`src/css/style.css`:** styles for the new stat subtitles and the list's detail lines (named `rsub`, because `.sub` is the timeline's slider grid).
- **`CLAUDE.md`:** a "no sample data" rule. Don't add made-up values; show "—" with the reason when data is missing, and label estimates.

**What I checked**
- Claude's built-in browser on the already-running local server.
- **Desktop 1440×900, today:**
  - 250 events within ±4 years, 5,721 in the Modern era.
  - Strongest wind 185 km/h at 5°S 84°E (Indian Ocean).
  - The side panel lists 2023 Turkey (56,697 deaths), 2026 Venezuela, 2025 Myanmar, 2023 Morocco and 2025 Afghanistan. Clicking the first opened its event card.
  - No pins, no LIGHTS button, nav shows only Explore/Weather.
  - The location panel shows "Population (2019 est.) 83,429,615 Turkey" and "≈ UTC+2".
- **Industrial era (Feb 1769):** 91 events within ±7 years, 2,027 in the era, wind "— no data", and the side panel lists 1765–1771 events.
- **Histogram bug, found and fixed:** the last bar of an era ("1900–1900") also counted 1901–1904. Bars now stop at the dial's end year (28 events for 1900 alone).
- **Phone 375×812:** layout unchanged (left and side panels hidden there as before), no overflow.
- No new console errors (the 404 is the missing `favicon.ico`).
- **Not checked:** other browsers, the deployed site.

**Follow-up test round (same day), and two fixes it found**
- **Re-tested the whole Explore page.**
  - Every element id `app.js` uses still exists in `index.html` (56/56).
  - Layer toggles, zoom in/out/reset, the "Near this date" click (opens the event, jumps the timeline), year slider (2022: wind analysis and new counts), Ancient era (2420 BCE Vesuvius, wind "no data"), play, globe click (probe and location panel) and the chat (greeting, list question) all worked.
  - Phone pinch, tablet and the Weather page are fine. No script errors.
- **Fixed, live since PR #7: blank error reasons in the chat.** A shell-quoting slip turned the "strip a trailing full stop" pattern into `/.+$/`, which erased the whole message. Whenever the AI service failed, users saw "isn't available right now ()" and "didn't answer: ." with no reason. It now shows the reason (e.g. "HTTP 404"), or "no response" if there isn't one.
- **Fixed: stuck hover tooltip after touch.** On phones, a finger drag or pinch triggered the desktop hover tooltip, and the country label stayed on screen afterwards. Touch pointers now skip the hover tooltip. Checked with simulated touch (no tooltip) and mouse moves (tooltips still appear: Maharashtra, Odisha, Myanmar).

**Decisions**
- **Removed the LIGHTS layer instead of keeping it as "maybe real".** Its time evolution was certainly invented, and the base map's source is unknown. A documented night-lights dataset (e.g. NASA Black Marble) could bring it back properly later.
- **Population shows the 2019 figure at every date, clearly labelled, rather than nothing,** because it's still useful context. Real historical population (e.g. HYDE / Our World in Data) is a separate dataset to add later.
- **"Strongest wind" is global, not per-view.** It's simple and always real, and it points at whichever storm is strongest right now.

## 28. The Titanic's voyage on the globe, every position sourced (2026-12-06) — Trenten

**What I asked for**
Add the Titanic's voyage to the map: the route, where it hit the iceberg, and where the wreck lies now. Find good sources first, and make one more effort to find location data before building.

**What changed**
- **New `src/data/voyages.js`:** the voyage as data, in a format other voyages can reuse.
  - **Route:** Southampton → Cherbourg → Queenstown (Cobh) → the Atlantic, with the noon positions for 12 and 14 April, "the corner" and the 5:50 pm turn, the 7:30 pm star fix, the collision, where she stopped, and the drift to where she sank.
  - **Unfinished route:** a dashed line from the collision past the Nantucket lightship to Ambrose and Pier 59, New York.
  - **Ice:** the ice warnings from Baltic, Californian and Amerika.
  - **CQD:** the distress position Boxhall worked out, 13 nmi from where the wreck was actually found.
  - **Wreck:** the boiler field (where she sank), the stern section, the probable bow position, and the 1 km protection zone from the UK–US wreck agreement (UK SI 2003/2496).
  - **Certainty:** every point is labelled recorded, reconstructed or approximate, with links to its sources.
  - **Sources:**
    - the British and US inquiry reports and testimony (titanicinquiry.org);
    - Sam Halpern's reconstructions of the track and collision point (titanicology.com, glts.org);
    - Ballard's survey and the legislation.gov.uk order for the wreck;
    - NOAA, Wikipedia and Wikidata for cross-checks.
- **`src/js/app.js`, new VOYAGES section:**
  - draws the sailed line (solid), the drift and the planned route (dashed), the protection-zone ring, diamond markers and a ship marker;
  - the ship marker shows where she was on each date from 10 to 15 April;
  - clicking or hovering a marker opens a card with the time, position, certainty badge, notes and source links;
  - the "Near this date" list shows the voyage first in years around 1912, and clicking it jumps to 14 April 1912 at the collision.
- **`index.html`:** a ◇ VOYAGES layer button, the script tag, and the voyage source in the era note.
- **`src/css/style.css`:** styles for the voyage card (note, source links, certainty colours) and scrolling for tall cards.
- **`CLAUDE.md`:** the voyages.js format, the rule that every position needs a source and an honest certainty, and the voyage code.

**What I checked**
- **Distances worked out from the coordinates match the records:**
  - noon 12 April → noon 14 April = 1,065 nmi, which matches the 519 + 546 nmi day's runs;
  - noon 14 April → collision = 258 nmi, which works out to about 21.9 knots after the turn;
  - Queenstown → noon 12 April = 488 nmi (Halpern 484, Senate report 464);
  - CQD → wreck = 13.1 nmi;
  - bow → stern = 658 m.
  These are consistent with the published figures (wreck about 13 nmi from the CQD, sections about 600 m apart).
- **Claude's built-in browser on the local server, desktop 1440×900:**
  - In 1912 the route draws and the planned leg is dashed; the voyage row tops "Near this date", and clicking it opens the collision card with its source links.
  - At 40× zoom the CQD, ice and wreck markers all show, and the wreck markers open their cards.
  - **Ship marker:** off Cherbourg on 10 April, off Queenstown on 11 April, the reconstructed noon positions on 12 and 14 April, and an estimate on 13 April labelled as one; "sank at 2:20 a.m." on 15 April; no ship on 9 or 16 April.
  - VOYAGES off hides the lines, the card and the list row; turning it back on brings them back.
  - The voyage isn't listed in 2026.
- **Phone 375×812:** no sideways overflow, and the card fits between the banner and the timeline.
- No console errors on a fresh load.
- **Not checked:** other browsers, the deployed site.
- **Fixed during testing:**
  - The voyage card was replaced by a plain location card a moment after opening, because the wind finished loading and redrew the probe. The wind redraw now leaves voyage cards alone.
  - On phones the card hung off the left and top edges of the screen; the card is now nudged back on screen (this also helps event cards near the edges).
  - Turning VOYAGES off didn't remove the list row or close an open voyage card; it does now.

**Decisions**
- **Show the disagreements instead of hiding them.** The CQD position, the inquiries' collision position and the wreck don't agree. Each is shown, labelled and sourced, and the notes say which is which.
- **The certainty labels are part of the "no sample data" rule.** A reconstructed or approximate point is labelled on its card, never shown as if it were recorded.
- **Encyclopedia Titanica wasn't used:** the site refused automated access. Every source used is linked from the cards.

## 29. "Take me to ..." in the chat: jumps the globe and timeline to the time/place asked about (2026-12-06) — Angie

**What I asked for**
When the chat message contains "take me to" (e.g. "Can you take me to the time when Shakespeare was alive"), fly the globe to the place and set the date to match, with the historical-era display updating too if the era changes. Try NOAA's own records first when the question is about a disaster; only ask Groq when it isn't.

**What changed**
- **`src/js/app.js`:**
  - `getAIResponse()` now checks for `/\btake me (?:back )?to\b/i` before any other intent and routes to a new `timeTravel(q)`.
  - `timeTravel()` strips the trigger phrase, then runs the existing `parseQuestion()` against what's left. If it names a disaster type or a known volcano (the same gate `getAIResponse()` already uses for the NOAA search path), it looks up the best-matching real NOAA record with `searchEvents()` and jumps there — free, instant, can't hallucinate.
  - If it isn't a NOAA-tracked disaster (or nothing matched), it falls back to Groq via a new `resolveTimeTravel()`, which POSTs `{mode:"locate", message}` to `/api/chat` and expects back strict JSON (`lat`, `lon`, `year`, optional `month`/`day`, `label`). Like any question outside NOAA's records, this has no retrieval step and can be confidently wrong about the place or year.
  - New `jumpToTime(lat,lon,y,m,d)` is the same era-aware jump `showEventById()` already did (switch `yearMin`/`yearMax` to the matching `ERAS` entry and rebuild the histogram/ticks if the target year is outside the current dial range, then set `S.y/S.m/S.d`, `update()`, `flyTo()`) factored out so both can use it. `update()` already calls `markEra()`, so the historical-era strip updates on its own — no separate code needed for that part.
- **`api/chat.js`:** a new `mode:"locate"` branch in the handler, checked before the existing tool-step validation (which only applies to the normal chat path). It calls Groq once, no tools, no history, `temperature:0`, a 150-token cap, with a system prompt asking for the JSON shape above (or `{"error":"unknown"}` if it can't place both). Reuses the same per-IP rate limiter and missing-key handling as the normal path.

**What I checked**
- `node --check` on both edited files.
- Local server starts and serves the page (`npm start`); couldn't exercise the chat UI itself in a browser this session — no browser tool was available, so **not checked in the browser** (the Weather-page/UI testing CLAUDE.md asks for didn't happen here; this still needs a real run-through, including the historical-era display actually switching on screen).
- Stubbed `fetch` in Node (the same offline method log.md entry 21 used) and called the `api/chat.js` handler directly:
  - `mode:"locate"` with a stubbed Groq response returns the JSON reply unchanged, and still returns a clean `500` when `GROQ_API_KEY` is unset.
  - The existing non-locate chat path still returns a normal `{reply}` after the refactor (no regression from adding the new branch).
- Loaded the real `src/data/events.js` in Node and confirmed the 1906 San Francisco earthquake record exists (`lat 37.67, lon -122.48, y 1906, m 4, d 18`) and that `parseQuestion()`'s disaster gate (`f.types`) would fire for an "earthquake" question.

**Decisions**
- **NOAA-first, Groq-fallback, per the request.** Reused the exact disaster-detection gate (`f.types||f.text` from `parseQuestion()`) `getAIResponse()` already uses, so "take me to" treats disasters the same way the rest of the chat does.
- **Known limitation, not introduced by this change:** `parseQuestion()` only extracts place text for NOAA's own country names or known volcano names, not arbitrary city names. So "take me to the 1906 San Francisco earthquake" correctly detects it's an earthquake question but, among several 1906 quakes tied at the top significance score, may not land on the San Francisco one specifically. This is shared with the existing `searchEventsReply()` list-question path and wasn't fixed here — would need teaching `parseQuestion()` to recognize place names beyond countries/volcanoes.
- **The Groq fallback is a single-shot JSON call, no tool use.** `search_events` wouldn't help it place something like "when Shakespeare was alive," so the new `locate` mode skips tools and history entirely to keep it fast and cheap.

**Follow-up (same day): the probe bubble, and a context summary after the jump**
- **What was asked for:** confirmed working in the browser (NOAA-event jumps). Then asked for it to also show the same location "bubble" a click would, and give a brief history summary of the new place/date afterward (example given: "take me to World War II").
- **`src/js/app.js`:**
  - Factored `setProbe()`'s card-building (the click-anywhere probe: coordinates, nearest city, wind, surface) out into `renderProbeAt(lat,lon)`, which doesn't touch `chatLoc`; `setProbe()` now just calls it and then does what it always did (`setChatLocation`).
  - NOAA branch of `timeTravel()` now also calls `showEvent(e)` after the jump, so it shows the same event card/bubble a click on that marker would — this already doubles as the "brief summary" (name, date, place, magnitude/VEI/wave height, deaths, damage), so no extra model call was added there.
  - Groq-fallback branch now calls `renderProbeAt()` at the resolved coordinates (the bubble), sets `chatLoc` directly to the resolved place (skipping `setChatLocation`'s own `maybeGreet()`, which would otherwise fire a second, overlapping welcome message), then makes a **second** Groq call — `askModel(rest)`, the same function normal chat questions use — so the reply is the model's usual answer, now grounded on the new place/date via the updated `chatLoc`/`ds()`. Falls back to just the "taking you to..." line if that second call fails, since the jump itself already succeeded.

**What I checked**
- `node --check` on `app.js` after the edit.
- Re-ran the earlier offline `api/chat.js` stubs (`locate` mode, missing-key, and the existing non-locate path) — all still pass; this part of the change didn't touch `api/chat.js`.
- **Not checked in a browser this session** (still no browser tool available): the bubble rendering and the two-call Groq flow for a non-NOAA "take me to" need an actual run-through, ideally on the deployed site since `/api/chat` doesn't run under `npm start`.

**Decisions**
- **Two Groq calls per non-NOAA "take me to"** (one `locate` call for coordinates/year, one normal chat call for the summary) rather than merging them into one. Keeps each call's job simple (strict JSON vs. a normal prose answer using the existing system prompt and tool), at the cost of double the Groq usage for this one request type — still well inside the free-tier budget this project runs on (CLAUDE.md's zero-dollar-except-Groq rule).
- **NOAA-event jumps don't get a second model call.** The event card already is a real-data summary (deaths, damage, magnitude/VEI), so adding a Groq call there would just be slower and add a hallucination risk for no benefit.

## 30. New Flights tab: live aircraft on the globe, from a free public ADS-B feed (2026-12-06) — Angie

**What I asked for**
Find a public, free database of current live aircraft positions. Then, once I confirmed one, add it as a new tab to the right of Weather, styled like the Explore tab, without using much data or being slow.

**What changed**
- **Researched the options first** (web search plus direct `curl` checks of actual endpoints and CORS headers, not just reading docs): OpenSky Network, ADS-B Exchange and airplanes.live are the well-known names, but a live test found airplanes.live now returns `403 {"error":"Please visit https://airplanes.live/api-plans"}` (no longer open), ADS-B Exchange's community tier is a paid RapidAPI plan, and OpenSky's anonymous tier sends `Access-Control-Allow-Origin: https://opensky-network.org` — i.e. it explicitly blocks a browser on any other site, plus only ~100 free global queries/day. **adsb.fi** (github.com/adsbfi/opendata) was the one that's actually free, keyless, and gave real live data when queried directly — confirmed with a real aircraft (an Alaska Airlines 737 MAX near Seattle). It has no CORS headers either (confirmed directly, with and without an `Origin` header), and no bounding-box/global endpoint for public use — only a single point + radius, capped at 250 nmi, rate-limited to 1 request/second, personal/non-commercial use only, with a "must cite adsb.fi and link to our home page" term.
- **New `api/flights.js`** — a second Vercel serverless function (the project's first was `api/chat.js`), proxying adsb.fi's `/v3/lat/.../lon/.../dist/...` endpoint since it sends no CORS headers for the browser to call directly. No key. Trims each aircraft to `hex`/`call`/`reg`/`type`/`desc`/`lat`/`lon`/`alt`/`spd`/`hdg` (dropping NOAA-events-style over-fetching), rounds the query point to a 1° grid, and caches each grid cell's response in memory for 15s, so repeated polling (or several people using the page) shares one upstream fetch — this is both the data-efficiency and the "don't exceed adsb.fi's 1 req/s" mechanism in one place.
- **New `flights.html` + `src/css/flights.css`** — reuses `style.css` wholesale for the nav/`.left`/`.stats`/`.probe`/`.pcard`/`.coords` look (same classes `app.js` already uses for event cards), so it matches Explore's appearance without duplicating CSS; `flights.css` only adds the plane-marker canvas and a credit line (not in `style.css`, borrowed from `weather.css`'s own `.credit`). No `d3.min.js` — checked that `topojson-client.min.js` doesn't actually need the `d3` global at runtime (weather.html loads it but never calls `d3.*`), so the Flights page skips that request entirely.
- **New `src/js/flights/api.js`** (fetch wrapper around `/api/flights`) **and `src/js/flights/main.js`** (page wiring): builds a `globe-core.js` globe (same reusable module the Weather page uses) centered on Western Europe by default (confirmed busy: 339 aircraft within 200 nmi when I queried it), draws land outlines, and renders aircraft as small canvas triangles rotated to heading. Refetches only when the view has drifted more than 5° since the last query, or every 20 seconds regardless, and skips fetching entirely while the browser tab isn't visible (`document.hidden`). Clicking a plane does pixel-distance hit-testing against each marker's last-projected screen position (adsb.fi has no bounding-box query, so there's no server-side "what's near this click" to ask) and shows a `.pcard` with callsign, aircraft type/registration, altitude, speed, heading, and a link to adsb.fi's own public globe for that aircraft (satisfies the attribution term, and is a real link, not a fabricated one). The left panel shows real computed stats only (aircraft count, fastest, highest, last-update age) — no placeholder numbers, consistent with the "no sample data" rule entry 27 set for the Explore page.
- `index.html` and `weather.html` nav: added a `Flights` link (`flights.html` marked `.on` on its own page).
- `CLAUDE.md`: documented the new page/function, corrected the "only server-side code" line (now two functions), and noted the Flights tab in the top summary and the budget note (adsb.fi is free like the NOAA/NASA sources, not a paid-API exception the way Groq is).

**What I checked**
- `node --check` on all four new/edited JS files.
- Stubbed `fetch` in Node (same method as `api/chat.js`'s own offline tests) and called `api/flights.js` directly: a normal response correctly drops an aircraft with no `lat`/`lon` and trims the rest to the documented fields; two queries whose points round to the same 1° grid cell share one upstream call (cache hit, verified by counting `fetch` calls); a request missing `lat`/`lon` returns a clean `400`; an upstream `429` passes through as `429` rather than crashing.
- `npm start` serves `flights.html`, `src/css/flights.css`, `src/js/flights/main.js` and `src/js/flights/api.js` all at `200`.
- Confirmed locally that `/api/flights` 404s under `npm start` (expected — `serve.js` doesn't run `/api/*`, same as `/api/chat`) and that the client's `fetchFlights()` turns that into a caught error (`HTTP 404`) rather than an uncaught exception, so the page still loads and just shows "—" stats with nothing on the globe, the same graceful-degradation shape as the chat when `GROQ_API_KEY` is missing.
- **Not checked in a browser this session** (still no browser tool available): the actual rendered page, live plane markers, click-to-select, and real data flowing end to end all need a real run-through — only possible on a Vercel deploy, since `serve.js` can't run `/api/flights` locally. Also not checked: phone/tablet layout for this specific page (it reuses `style.css`'s existing breakpoints, which are already verified elsewhere, but the plane-canvas/credit-line addition in `flights.css` hasn't been eyeballed on a small screen).

**Decisions**
- **adsb.fi over OpenSky**, even though OpenSky is the better-known/documented name, because OpenSky's anonymous CORS header locks out any origin but its own (so a proxy would be mandatory either way) and its free daily credit budget is tighter (~100 global queries/day vs. adsb.fi's 1/second, no daily cap stated) for no offsetting benefit here.
- **Point+radius around the current view center, not a fixed set of hubs or a full-globe attempt.** adsb.fi has no public bounding-box/global endpoint, so "see planes anywhere on the globe" isn't available without feeder status; centering the single query on wherever the user is actually looking is the closest fit to "live traffic on the globe" the API allows, and it's the same interaction shape (drag to look somewhere, see what's there) the rest of the site already uses.
- **A proxy, not a direct browser fetch**, because adsb.fi sends no CORS headers at all (confirmed by testing, not assumed) — unlike the Weather page's NOAA/NASA sources, which do allow direct cross-origin reads.
- **No per-type aircraft icon set.** Drew plain triangles rotated to heading rather than building or sourcing per-category icons (airliner/private/military/etc.) — keeps the page simple and fast; `category`/`desc` are already in the data if that's wanted later.

**Follow-up (same day): the globe had no solid body**
- You opened `flights.html` locally and asked whether the globe looking unloaded was normal — it wasn't: `src/js/flights/main.js` only ever added the coastline *lines* (`G.addLines(...)`) to `globe-core.js`'s globe, never a solid sphere behind them, unlike both the Explore globe (`app.js`'s `body`/`bodyMat`) and the Weather globe (`weather/main.js`'s `sphere`/`overlayMat`, which always draws at least a dark base colour even with no data layer loaded). Without one, it was coastline wireframe floating over the starfield with nothing behind it — the far side's lines showed straight through — which reads as broken, not as a planet.
- **Fix:** added a solid body sphere with the same dark-navy-plus-soft-rim shader Weather's base colour uses (`vec3(.025,.06,.1)` plus a `pow(1-nz,3)` rim glow), added to `G.globe` before the coastlines so it renders behind them.
- **Checked:** `node --check` on the edited file; confirmed `npm start` still serves it. **Not checked in a browser this session** (no browser tool available) — still needs an actual look to confirm the sphere now renders solid and occludes the far side correctly.

**Second follow-up (same day): that plain dark sphere still didn't look right — ported Explore's actual globe rendering instead**
- You sent a screenshot of the plain-sphere fix: a flat dark globe with thin white coastline outlines and no filled continents, borders, or graticule — nothing like Explore's dotted "hologram" look — and asked for flights.html to use "the same exact layout as the Explore tab," minus the wind/earthquake/voyage data layers, with aircraft drawn as little planes.
- **Root cause:** the previous fix only added a *plain lit sphere* as a quick patch for "no body at all." It was never meant to, and didn't, reproduce Explore's actual globe material, which is a much more specific pipeline in `app.js`: a fibonacci-sphere cloud of ~230,000 points sampled from the land mask in `src/js/data.js` (`EARTH.land`/`EARTH.light`, decoded and rasterised), rendered as additive GPU points that fade out with zoom; a body sphere shader with a fresnel rim and a halftone land fill that fades *in* as the dots fade out; a screen-aligned atmosphere halo; and zoom-dependent graticule/coastline/border `LineSegments2` lines. None of that was ported the first time.
- **New `src/js/earth-body.js`** — factored that whole look out of `app.js` into one function, `createEarthBody(G)`, built on `globe-core.js`'s `createGlobe()` return value (reusing its `addLines`/`lineMaterial`/`onFrame`/`scene`/`globe`/`view`/`PR`/`Rcss` rather than duplicating the interaction/rotation code too). Left out: state/province borders, hover-highlight-on-mouseover, the lazy 10m hi-res tier, and the "city lights" terms in the original dot shader (the LIGHTS layer itself was removed from the project in log.md entry 27, so that part of `app.js`'s shader is already dead code, not something this intentionally dropped). `app.js`'s own copy is untouched — this is additive only, so Explore itself carries zero risk from this change.
- **`src/js/flights/main.js`** — replaced the plain-sphere patch with one line, `createEarthBody(G)`.
- **`flights.html`** — added the script tags the real pipeline needs as classic-script globals: `src/js/data.js` (`EARTH`), `src/vendor/d3.min.js` (`d3.geoGraticule`/`geoPath`/`geoEquirectangular`/`geoArea`, used by the land-texture rasteriser, the graticule and `loadGeo`'s winding-order fix), and `src/data/topo50m.js` (the high-zoom coastline/border resolution). This walks back the earlier choice to skip `d3.min.js` for a smaller download (log.md, same day, entry 30) — that optimization doesn't hold once the real globe material needs it; visual correctness mattered more here.
- **What's unchanged:** the live-aircraft logic (`api.js`, the fetch/poll/cache scheme, the plane-marker canvas, the `.pcard` click behaviour) — this was purely about the globe's own look.

**What I checked**
- `node --check` on `earth-body.js` and the edited `main.js`.
- Confirmed via `grep`/`head` that `EARTH` (`window.EARTH=`), `d3`, and `topojson` all attach themselves as real globals the way `app.js` already relies on, so the module-scope references in `earth-body.js` (`EARTH.land`, `d3.geoGraticule()`, `topojson.feature()`) resolve the same way they do in `app.js`.
- `npm start` serves `flights.html`, `src/js/earth-body.js`, `src/js/flights/main.js`, `src/vendor/d3.min.js`, `src/data/topo50m.js` and `src/js/data.js` all at `200`.
- **Not checked in a browser this session** (still no browser tool available): the actual rendered result — the dot cloud, the body shader's halftone fill at high zoom, the atmosphere halo, and whether it genuinely now matches Explore's look — needs a real look before calling this settled. The shader/uniform code was read against `app.js`'s original line-by-line rather than guessed, but that's not the same as seeing it render.

**Decisions**
- **A shared module (`earth-body.js`), not copy-pasting the same code into `flights/main.js` a second time**, specifically because the user asked for "the same exact layout" — a faithful port needs to track `app.js`'s actual rendering, and a second from-scratch rewrite would drift from it the same way the first (plain-sphere) attempt did. `app.js` keeps its own inline copy rather than importing this module, to avoid touching stable Explore code for this ask.

**Third follow-up (same day): nav bar mismatch on Weather, a purple logo on Flights, and a spin request**
- **What I asked for:** three small things from screenshots — the `TERRA` nav bar is a different height/position on `weather.html` than on Explore/Flights; the logo mark turns purple on `flights.html`; and the Flights globe should slowly auto-rotate like Explore's does.
- **Nav height:** `src/css/weather.css` is a standalone stylesheet (doesn't load `style.css`), with its own copy of `nav{height:...}` that had drifted to `60px`/`padding:0 28px` against `style.css`'s `68px`/`0 40px` — and, at the ≤700px breakpoint, `54px` against `56px`. Changed both to match exactly, and shifted the dependent `.panel`/`.legend{top:...}` offsets (`76px`→`84px` desktop, `62px`→`64px` at ≤700px) by the same delta so the panels stay the same distance below the now-taller bar instead of creeping up under it. The ≤520px landscape breakpoint already matched (`48px`); only added the missing `padding:0 12px` there for full parity.
- **Purple logo:** `style.css`'s `.logo` rule was written for Explore's `<div class="logo">`, which has no link to reset. `flights.html` (like `weather.html`) uses `<a class="logo" href="index.html">` instead, so the browser's default link colour (and visited-link colour, likely what actually read as purple, plus an underline) showed through on the text — `weather.css` already has its own `.logo{color:inherit;text-decoration:none}` reset for this exact reason, but `flights.css` didn't. Added the same reset to `flights.css`.
- **Auto-spin:** `app.js`'s Explore globe gently rotates (`+=dt*2.2`/sec) only when idle, at overview zoom (`z<1.3`), and not while a card is open. Added the same to `src/js/flights/main.js` via `G.onFrame`, at a slightly calmer `1.2`/sec ("spin slowly"), paused while dragging/zooming/flying or while a plane's `.pcard` is open. **Had to be careful here:** the existing refetch-on-view-drift logic (added for data efficiency, log.md's first Flights entry today) checked the distance from the last query *every frame* once idle — if left as-is, the auto-spin itself would silently retrigger a refetch every few seconds forever, undermining the whole point of that efficiency design. Changed it to check only on the falling edge of `G.interacting()` (the moment a drag/zoom/fly actually *ends*), so passive auto-spin alone can never trigger a refetch — only a genuine user-driven move does, same as before.

**What I checked**
- `node --check` on the edited `src/js/flights/main.js`.
- `npm start` still serves `flights.html`, `weather.html`, `src/css/flights.css` and `src/css/weather.css` at `200` after the edits.
- Worked out the nav-height deltas by hand against `style.css`'s actual breakpoint values (read directly, not assumed) rather than guessing round numbers.
- **Not checked in a browser this session** (still no browser tool available): whether the Weather nav now visually lines up with Explore/Flights, whether the logo is actually cyan now, and whether the auto-spin feels right at `1.2`°/s all still need an actual look.

**Fourth follow-up (same day): the nav-height fix only matched the bar, not the logo/links inside it**
- You pointed out the logo and nav text were still a different size on Weather after the nav-height fix. Right — that fix only matched the outer `nav{height/padding}`; `weather.css` has its own separate copy of `.logo`/`.links` that had *also* drifted from `style.css`'s: logo font `18px`→should be `19px`, the logo's circle icon `24px`→`26px` (and its inner ring inset `4px 8px`→`4px 9px`), and the nav links' `gap`/`margin-left` `28px`/`56px`→`34px`/`70px` (plus the same mismatch at the ≤700px breakpoint, `16px`/`16px`→`14px`/`14px`). All matched to `style.css` now.
- Didn't touch the ≤900px-and-narrower `.links` breakpoints beyond that one: `weather.css` and `style.css` structure those differently (`style.css` has an extra ≤1180px step `weather.css` doesn't), and matching every narrow-screen step exactly would mean restructuring breakpoints rather than fixing values, which is more than this ask called for.
- **Checked:** confirmed `npm start` still serves `weather.css` at `200`. **Not checked in a browser this session** (no browser tool available) — still needs an actual look to confirm the logo/nav text are now visually identical across tabs.

## 31. Flights: bigger FlightRadar24-style plane icons, and switched the data source to show traffic worldwide instead of one area (2026-12-07) — Angie

**What I asked for**
Three things, discussed together: (1) bigger plane icons that actually look like airplanes, styled like flightradar24.com's own markers; (2) whether flightradar24.com's data, or some "2D-to-3D" trick, could be used to make the globe look like that site; (3) whether planes could show up everywhere instead of in one cluster at a time, or if that's hard.

**What changed**
- **Icons (`src/js/flights/main.js`):** replaced the plain 3-point triangle with a real airplane silhouette (`planeGlyph()`, a 17-point path: tapered nose, swept wings, swept tail fins), bigger (12px base, 15px selected, up from a 5px-ish triangle), filled FlightRadar24 yellow (`#ffcc2b`) with a thin dark outline for contrast, still rotated to heading. Bumped the click hit-test radius from 16px to 20px to match.
- **On (2) — explained rather than built:** flightradar24.com itself is a flat 2D map, not a 3D globe, and its live-traffic feed is an internal endpoint for its own site, not a published public API — scraping it would go against their terms and they actively guard against that kind of access, so this wasn't built. Also clarified that the earlier "2D vs 3D" framing was really about *how flightradar24.com's own page* renders things, not a technical limitation on the *data* itself — any source giving latitude/longitude already plots correctly in genuine 3D on this globe (true orthographic-sphere math, not a flat-map trick), same as the NOAA events and the Titanic voyage already do.
- **On (3) — this is the real change.** Confirmed by testing directly: adsb.fi's free public API (used since entry 30) only offers a point+radius query, so "everywhere" would have meant tiling many requests against its 1 request/second limit. **OpenSky Network's `/api/states/all` has no location parameter at all — one request returns every aircraft OpenSky is tracking worldwide** (confirmed directly: ~5,800 aircraft in a single call). Switched the whole Flights page to it:
  - **`api/flights.js`** — rewritten to proxy `https://opensky-network.org/api/states/all` (no query params needed/accepted now). OpenSky's response is array-of-arrays (`[icao24, callsign, origin_country, ..., lon, lat, baro_altitude, on_ground, velocity, true_track, ..., geo_altitude, ...]`, each field by fixed position, not a named object — different shape from adsb.fi's), so the mapping was rewritten: altitude metres→feet, velocity m/s→knots (kept in knots specifically so the client's existing `×1.852` km/h conversion didn't need to change), `on_ground`→the same `"ground"` sentinel string used before, plus a new `country` field OpenSky provides that adsb.fi didn't. Entries missing lat/lon are dropped; the list is capped at 4,000. **The cache is no longer per-location** (there's nothing left to key it by) — one shared entry for the whole site, 20-minute lifetime, because the anonymous tier's daily request budget (confirmed via the `X-Rate-Limit-Remaining` response header: a world query costs ~5 of ~400 daily credits) only covers roughly one such call every 15–20 minutes, regardless of how many people are using the page at once.
  - **`src/js/flights/api.js`** — `fetchFlights()` no longer takes `lat`/`lon`/`dist`; it's just `GET /api/flights`.
  - **`src/js/flights/main.js`** — removed the old "refetch when the view has drifted" logic entirely (meaningless now — the data isn't scoped to where you're looking anymore). Polls every 18 minutes (inside the requested 15–20 min range, and under the per-call cache's 20-minute lifetime so most polls land on a cache hit rather than a fresh OpenSky call) and skips while the tab is hidden. **Added a level-of-detail split for drawing:** a worldwide snapshot can put thousands of aircraft on screen on any given frame, so at overview zoom (`G.view.z <= 2`, the same threshold `earth-body.js` already uses for its own dot-cloud → halftone-fill transition) each plane draws as a cheap small dot instead of the full 17-point glyph; zooming in past that (or selecting a plane) switches it to the full airplane icon, so there's no sudden jump in render cost when thousands are visible at once.
  - **`flights.html`** — rewrote the left-panel intro text and the "AIRCRAFT NEARBY" stat label (now "AIRCRAFT WORLDWIDE", with "within 200 nmi" replaced by "live snapshot"), since the page is no longer area-scoped. Replaced the adsb.fi credit line with OpenSky's required attribution: "Source: The OpenSky Network, https://opensky-network.org".
  - The aircraft info card (`renderCard()`) dropped the registration/aircraft-type fields and the adsb.fi deep link (OpenSky's `/states/all` doesn't include those, and I didn't have a confirmed, real per-aircraft OpenSky URL to link to, so I didn't invent one) and gained the real `country` field in their place, plus a link to OpenSky's own homepage for attribution.
  - `CLAUDE.md` updated throughout for the new source, cache shape, and polling cadence.

**What I checked**
- **OpenSky terms, checked before relying on them** (not assumed from memory): web search plus reading their API docs' citation guidance — personal/research/educational use is fine without permission; commercial use needs a license from OpenSky; the required credit line is "Source: The OpenSky Network, https://opensky-network.org", shown wherever the data appears.
- **Confirmed `/api/states/all`'s real response shape and cost directly**, not assumed: curled it live and got 5,814 real aircraft in one call (sample record matched the documented array-of-arrays field order), with `X-Rate-Limit-Remaining` dropping from 400 to 395 for that one request — the basis for the ~5-credits-per-call, ~80-calls/day anonymous budget this design works within.
- Stubbed `fetch` in Node (same method as the other serverless-function tests) with a realistic 3-row `states` array (one normal airborne aircraft, one with null lat/lon, one on the ground with no altitude): confirmed the null-position row is dropped, altitude/speed convert correctly (11879.58 m → 38975 ft; 238.3 m/s → 463.2 kt), the on-ground row correctly becomes `alt:"ground"`, and a second call within the cache window doesn't refetch (`fetch` call count stayed at 1). Also confirmed the upstream-429 and method-not-allowed error paths still return clean responses.
- `node --check` on all four edited/rewritten files; `npm start` still serves `flights.html`, `src/js/flights/main.js` and `src/js/flights/api.js` at `200`.
- **Not checked in a browser this session** (still no browser tool available): the actual rendered icons, the overview-zoom dot/detail switch, and whether a real worldwide snapshot (thousands of markers) renders smoothly all still need an actual look — the LOD split was designed from reasoning about likely canvas cost, not measured against a real frame-rate.

**Decisions**
- **OpenSky over adsb.fi for this page, even though adsb.fi stays simpler for a single area.** The explicit ask was "everywhere, not one cluster," and OpenSky is the only one of the free options that actually answers that with a single, cheap request rather than needing to tile many rate-limited ones.
- **Declined to scrape flightradar24.com's internal feed.** It isn't a published public API, doing so would go against their terms, and they actively detect/block that kind of access — this falls outside what I'll build regardless of how it's framed ("just grab the location data").
- **4,000-aircraft cap and a dot-vs-glyph LOD split, not an unbounded render of everything.** A full snapshot can run 5,000-9,000+ aircraft; drawing all of them as full detailed paths every frame, always, risked being the one part of this change that actually hurt "efficient," so detail now scales with zoom instead.

## 32. Reverted entry 31's OpenSky switch: it doesn't work from Vercel (2026-12-07) — Angie

**What I asked for**
Reported that flights had stopped showing up on the deployed site at all, after entry 31's switch to OpenSky Network. Asked me to find out why and fix it; once I found the cause, asked me to revert to adsb.fi.

**What changed**
- **Root cause, confirmed directly rather than guessed:** curled the deployed site's `/api/flights` and got `502 {"error":"Could not reach OpenSky."}`; curled OpenSky's own `/api/states/all` from here at the same moment and got a normal `200` with live data. The difference is where the request comes from: OpenSky's documentation (read during entry 31's own research, but not weighted heavily enough at the time) says they may block AWS and other "hyperscaler" IP ranges as an anti-abuse measure — and Vercel's serverless functions run on AWS. So every real request from the deployed `api/flights.js` was failing, while it worked perfectly in every offline test (which stubs `fetch()` entirely and so could never have caught an IP-level block) and when called directly from outside Vercel.
- **Reverted `api/flights.js`, `src/js/flights/api.js` and `flights.html` to their pre-entry-31 content** (pulled directly from git history at commit `38f515c`, not retyped from memory, so the restored proxy/query-param/credit-line/stat-label text is byte-identical to the version already proven working in production): back to adsb.fi's point+radius query, per-location cache, "AIRCRAFT NEARBY"/"within 200 nmi" labels, and the adsb.fi credit line and per-aircraft deep link.
- **`src/js/flights/main.js` was reconstructed, not just reverted** — restored entry 30's data-fetching/polling/refetch-on-drift logic (`RADIUS_NM`, `MOVE_DEG`, `POLL_MS=20000`) from history, but kept entry 31's plane-icon work on top of it (the bigger FlightRadar24-style airplane silhouette, the 20px click-pick radius) since that part was never the problem — only the *data source* was.
- `CLAUDE.md` updated back to describe adsb.fi as current, with an explicit "don't switch this to OpenSky" note carrying the reason forward, so this isn't retried blind later.

**What I checked**
- Confirmed via direct `curl`, at the same moment: the deployed `/api/flights` fails (`502`, "Could not reach OpenSky"), while OpenSky's own endpoint called from here succeeds (`200`, live data) — the basis for the AWS-block diagnosis, not an assumption.
- Found (via `git log`/`git show`) that the OpenSky switch had already been committed and pushed straight to `main` outside this session (two commits, `ebabf1b` and a merge `e61a082`, both titled "Flights 1.2 fix") — confirmed `origin/main` really was running the broken version before concluding anything.
- Re-ran the same offline `fetch`-stub test entry 30 used against the restored `api/flights.js` (a realistic adsb.fi-shaped response) — same correct output as before the switch (trimmed fields, same unit handling).
- `node --check` on all three restored/reconstructed files. **Not checked in a browser this session, and not yet re-deployed** (still no browser tool available) — once this is pushed, it's worth confirming the deployed `/api/flights` actually returns `200` again, not just trusting that reverting to known-good content is sufficient.

**Decisions**
- **Restored from git history rather than hand-reverting from memory.** The old `api/flights.js`/`api.js`/`flights.html` content came straight from the `38f515c` commit, so the restored version is exactly what already worked in production — not a close reconstruction that could reintroduce a subtle difference.
- **Kept the plane-icon improvements, didn't revert everything.** The bigger airplane-silhouette icon was never connected to the outage (it's purely how `main.js` draws whatever `aircraft` array it has), so there was no reason to lose that work along with the broken data source.
- **Didn't try to make OpenSky work around the block** (e.g., a different outbound route) in the same pass — that would be new infrastructure, not a fix, and the priority here was getting flights working again quickly. Worldwide coverage is still an open want; it would need a different data source or hosting approach, not a tweak to this one.

## 33. Flights: tile adsb.fi queries for wider coverage, instead of one point+radius (2026-12-12) — Angie

**What I asked for**
Said the Flights tab only ever shows a small area and asked for a free way to show flights on the whole globe. Before building anything, asked me to look into whether OpenSky (entry 32's reverted attempt) or any other free source could cover the whole globe, and to explain the tradeoffs.

**What I checked before building anything**
- Re-confirmed entry 32's finding stands: `curl`'d OpenSky's `/api/states/all` directly and got a normal `200` with real data (so the endpoint itself still works) — but then checked whether calling it straight from the *browser* (skipping Vercel entirely) would dodge the AWS IP block, since that's a different path than entry 32 tried. It doesn't: the response headers show `Access-Control-Allow-Origin: https://opensky-network.org`, i.e. CORS only permits OpenSky's own site, so a browser on this project's domain is blocked regardless of which network it's on. Anonymous OpenSky access is also capped at 400 "credits"/day — not enough for a live page anyway.
- Confirmed adsb.fi (and its siblings adsb.lol/airplanes.live) have no bounding-box or global endpoint at all — point+radius, capped at 250 nmi, is the only option, so "the whole globe" for free means *tiling* multiple such queries, not finding a single call that returns everything.

**What changed**
- **`src/js/flights/api.js`** — added `fetchFlightsTiles(points, dist)`: fires `fetchFlights()` for each point *sequentially*, not `Promise.all`, with a 150 ms gap between calls, then merges results by `hex` (tiles overlap on purpose, see below). Sequential-with-a-gap, not parallel, because `api/flights.js`'s upstream cache is per-Vercel-instance, not shared across concurrent invocations — simultaneous tiles could each miss the cache and each fire their own adsb.fi request at once, breaching its 1 request/second courtesy limit.
- **`src/js/flights/main.js`** — added `tilePoints(lat,lon)`: computes the globe's actually-visible angular radius from the real orthographic-projection math already in `globe-core.js` (`G.Rcss`/`G.width`/`G.height`, the same relationship `G.pick()` uses — not a guessed threshold), and only adds a ring of up to `MAX_TILES=9` overlapping point+radius circles around the view center when that visible area is wider than one 200 nmi circle. `refresh()` now calls `fetchFlightsTiles()` with these points instead of a single `fetchFlights()`. Stats line now reads "within N tiled areas" when tiling kicked in.
- `CLAUDE.md`'s Flights section wasn't touched this entry (left for the next pass, since more flights changes followed immediately — see entry 34).

**What I checked**
- `node --check` on both edited files.
- `npm start` serves the updated `flights.html`/`main.js`/`api.js` at `200`.
- **Not checked against real data this session** — `serve.js` doesn't run `/api/flights`, and there's no way to see real tiled aircraft locally; this needs a Vercel preview/production deploy to actually verify tiles don't have gaps or overlap-duplicate markers in practice.

**Decisions**
- **9-tile cap, not "however many it takes to cover the whole visible hemisphere."** A full hemisphere at 200 nmi/tile would need upward of 100 tiles — openly told the user this isn't "every plane on Earth at once," just meaningfully wider coverage of whatever's on screen, bounded so the shared adsb.fi proxy doesn't get hammered.
- **Sequential tile fetching over parallel**, trading refresh speed for staying under adsb.fi's rate limit even when the server-side cache doesn't help (cold instances, concurrent invocations).

## 34. Flights page: deeper zoom, default orientation, Beta label, coverage note, draw-a-box tool (2026-12-12) — Angie

**What I asked for**
Four things: let the globe zoom in further; the first view showed the globe's "top" (high latitude) compared to Explore's more equatorial default — wanted the middle instead; add "Beta" somewhere in the page's description; explain in the description why coverage skips places like Russia and China; and add a way to draw a box/area and see aircraft only in that area.

**What changed**
- **`src/js/flights/main.js`** — `createGlobe()`'s options: `zmax` raised 20 → 55 (deeper zoom); initial `lat` lowered 48 → 15 (keeping `lon:18`, close to Explore's own default `lat:12,lon:18`) so the opening view is the globe's equatorial middle, not a high-latitude top-down look.
- **`flights.html`** — eyebrow line now reads "// LIVE AIR TRAFFIC · BETA". Added a second description paragraph explaining the coverage gaps (Russia, China, open ocean) come from sparse volunteer ground-receiver coverage and those governments restricting outward sharing of civil aircraft data — true of any free ADS-B source, not specific to adsb.fi.
- **Draw-a-box tool, new:** a `▭ DRAW AREA` pill button in the nav layer bar arms a full-screen `#boxOverlay` (pointer-events only active while armed, so it doesn't block the globe's normal drag-to-rotate otherwise); dragging on it shows a live `#boxRect` CSS rectangle, and on release the four screen corners are converted to lat/lon via `G.pick()` (corners that land off the sphere are dropped) to get a bounding box. `main.js` added `boxTilePoints()` (same overlap-tiling idea as entry 33, but gridded to cover a rectangle instead of a ring around a center, capped at `MAX_BOX_TILES=16` since this only fires once per draw rather than on every view-drift) and clips the merged results back down to the box's straight edges (the tiles themselves are circles, so they poke out past it). The committed box is drawn as a line anchored to the sphere itself (`G.addLines`, reusing the same technique `earth-body.js` uses for coastlines) so it stays over the right patch of Earth as the globe rotates, not a screen-space overlay that would drift out of place. Clicking the button again while a box is active clears it and returns to the normal view-center query; Escape cancels an in-progress drag.
- **`src/css/flights.css`** — styles for `#boxOverlay`/`#boxRect`.

**What I checked**
- `node --check` on `main.js`; `npm start` served the updated `flights.html` with the new markup (`grep`'d the response for `drawArea`/`boxOverlay`/`boxRect`/`BETA`, all present).
- **Not checked in a browser this session** — no browser tool available. The box-draw interaction (corner picking, tile clipping, the geo-anchored outline) and the deeper zoom/new default orientation all still need an actual look to confirm they behave as intended; flagged this to the user directly rather than assuming it works.

**Decisions**
- **`zmax:55`** was a judgment call ("let me zoom in more," no specific number given) — picked high enough to clearly satisfy the ask without a specific target to hit.
- **Box tool reuses entry 33's tiling machinery** (`fetchFlightsTiles`) rather than a separate code path, so there's one way adsb.fi gets queried in tiles, not two slightly different ones to maintain.

## 35. "Near this date" panel collapse arrow; hand-curated trade routes in the AI chat (2026-12-12) — Angie

**What I asked for**
Two things: add a small arrow to the "Near this date / NOAA events" side panel so it can be collapsed out of the way, same idea as the Historical Eras tab at the bottom. And — after I was asked to answer the question first, which I did (see the conversation; summary: technically easy to draw a line on the globe, but only honest if the coordinates come from a real, sourced dataset like `voyages.js`, not from letting the Groq model invent waypoints for an arbitrary trade route on the fly) — build the sourced-dataset version: a small set of well-known historical trade routes that only appear on the globe when the AI chat is asked about one by name.

**What changed**
- **`index.html`/`src/css/style.css`/`src/js/app.js`** — the right-hand panel got a small round `▾`/`▸` tab (`#panelTab`) at its top-left edge, overlapping the border like `.zb`'s circular buttons. Clicking it collapses `#panelBody` (the list; the header stays visible so there's always something to click to reopen), mirroring `erasTab`/`erasWrap`'s open/close pattern but for a side panel instead of a bottom one.
- **`src/data/traderoutes.js`, new file** — `const TRADE_ROUTES=[...]`, three routes: the Silk Road, the (Indian Ocean) Spice Trade, and the Trans-Saharan Trade Route. Modeled on `voyages.js`'s sourced/cited convention, but deliberately simpler: these are schematic lines through a handful of real, well-known hub cities (Chang'an, Samarkand, Baghdad… / the Banda Islands, Calicut, Venice… / Timbuktu, Gao, Fez…), not a forensic day-by-day track like the Titanic's — every route's `note` field says plainly that it's a schematic simplification, not a precise historical path, and every route cites real sources (Wikipedia articles for all three, plus a Met Museum essay for the trans-Saharan trade) that I confirmed actually exist by searching for them before writing them in, rather than assuming the URLs were right.
- **`src/js/app.js`** — new "TRADE ROUTES" section (after the VOYAGES section, reusing its `lineMat`/`makeLine`/`segs`/`vec`/`voyPointsShader` helpers rather than duplicating them): draws each route as a solid line plus diamond-style point markers, all hidden until asked for. `matchTradeRoute(text)` checks a question's text against each route's keyword list; `getAIResponse()` now checks this *before* anything else (before even the NOAA-event intents), and if it matches, returns a reply built entirely from the curated data (name, period, summary, the caveat note, the list of stops, and the source links) — **never sent to the Groq model**, so it can't come back with invented waypoints. `showTradeRoute()` flies the camera to the route's bounding midpoint and reveals its line/markers; asking an unrelated question afterwards calls `clearTradeRoute()` so the line doesn't linger forever.
- Used a solid line (not dashed) for the route, unlike `voyages.js`'s drift/planned legs — a dashed `LineMaterial` needs its dash/gap size rescaled every frame as the camera zooms (see `updateVoyages()`), which this simpler, occasional-use line doesn't have wired up, and skipping that would have made the dashes render at the wrong scale.

**What I checked**
- Searched for each cited Wikipedia/Met Museum URL before adding it as a source, rather than typing a guessed URL — all three resolved to the expected articles.
- `node --check` on `app.js` and `traderoutes.js`; `npm start` served `index.html` with the new `panelTab`/`panelBody` markup and the new `traderoutes.js` script tag, both at `200`.
- **Not checked in a browser this session** — no browser tool available. In particular, asking the chat something like "tell me about the spice trade" and confirming the line/markers actually appear, the camera flies to the right place, and the collapse arrow's `.panelBody` transition looks right, all still need an actual look.

**Decisions**
- **Only 3 routes, not an open-ended list.** Scoped to well-documented, uncontroversial ones (no routes needing more editorial judgment about disputed paths or dates) so each could be sourced honestly in one pass; more could be added the same way later.
- **Per-point `certainty` labels (recorded/reconstructed/approximate) from `voyages.js` were deliberately dropped** in favor of one route-level caveat note. Every point here is really the same kind of fact (a real city's location standing in for a historical network that had no single path), so tagging each individually the way `voyages.js` does for genuinely different evidence qualities would have implied a false precision.
- **Intercepts before the disaster-NOAA dispatch and the Groq model, not after.** A named trade-route question should win outright rather than risk falling through to the model (which has no retrieval step of its own for this) or into the disaster-keyword path by coincidence.

## 36. Fixed the panel tab to actually hide off-screen (not just collapse); added one to the timeline (2026-12-12) — Angie

**What I asked for**
Said entry 35's "Near this date" collapse arrow wasn't what was wanted — it should hide the panel off to the right side of the screen, not just collapse its list in place. Also asked for the same kind of arrow on the timeline panel, also hiding to the right.

**What changed**
- **`index.html`** — `#panelTab` moved out of `<aside class="panel">` to be a sibling button right before it (so it's not carried off-screen along with the panel it controls); dropped the now-unneeded `#panelBody` wrapper from entry 35. Added `#timeTab`, a sibling of `<section class="time" id="timePanel">` (gave the section an id so JS can target it directly).
- **`src/css/style.css`** — replaced entry 35's `.panelTab`/`.panelBody` (height-collapse) rules with a shared `.sideTab` class: both tabs are `position:fixed` at a constant spot on the screen's right edge (`#panelTab{top:126px}`, `#timeTab{bottom:150px}`), independent of the panel they control, so they stay put and clickable even while that panel is off-screen. `.panel.closed`/`.time.closed` now use `transform:translateX(calc(100% + 60px))` (the panel's own full border-box width, plus a buffer to clear the `right` gap it was offset by) plus `opacity:0;pointer-events:none` — the whole panel genuinely leaves the screen, not just its content collapsing in place.
- **`src/js/app.js`** — replaced the old one-off `panelTab.onclick` handler with a small `sideTab(tabId, panelId)` helper (toggles `.closed` on the target panel, flips the tab's arrow between `▸`/`◂`), called once each for `panel` and `timePanel` — one implementation for both instead of two near-duplicates.
- `CLAUDE.md` corrected to describe the actual (slide off-screen) behavior instead of entry 35's collapse description.

**What I checked**
- `node --check` on `app.js`; `npm start` served the updated `index.html` with `sideTab`/`panelTab`/`timeTab`/`timePanel` all present, at `200`.
- **Not checked in a browser this session** — no browser tool available. In particular, whether the timeline really disappears fully past the viewport edge at `bottom:150px` positioning (not pixel-verified against the timeline's actual rendered height) and whether the tab's fixed vertical position still lines up sensibly against the panel/timeline at the narrower responsive breakpoints (≤900px, ≤700px, landscape phone) still need an actual look — I didn't add per-breakpoint tab repositioning, reasoning that a constant screen-edge position is simpler and close enough, but didn't verify that holds at every breakpoint.

**Decisions**
- **One shared `.sideTab`/`sideTab()` for both tabs, not two separate implementations.** They're functionally identical (fixed position, slide the target off past the right edge, flip an arrow) — the only difference is which element they control and where they sit.
- **Didn't special-case the tab's position per responsive breakpoint.** `.panel` itself is already hidden below 1250px width regardless, and `.time` only moves to `left:12px;right:12px`-style layouts (no longer right-anchored) below 900px — a constant `right:8px` tab stays reasonable in both cases, but this is a judgment call made without the browser check above to confirm it actually looks right at those sizes.

## 37. Pull tabs: moved to the top-left corner, restyled as labeled pills (2026-12-12) — Angie

**What I asked for**
Showed a screenshot marking the top-left corner of each box (red brackets) as where the arrows should actually sit, instead of entry 36's pinned circular buttons at the right edge. Suggested styling them as labeled tabs like the Historical Eras one at the bottom — moving "NOAA EVENTS" onto the panel's tab, and asked what I thought about the timeline's tab also just saying "TIMELINE".

**What changed**
- **`index.html`** — the panel's `<h3>` dropped its "NOAA EVENTS" span (now lives on the tab instead); both tab buttons now start empty and get their arrow+label text from JS, instead of a static glyph in the markup.
- **`src/css/style.css`** — rewrote `.sideTab` from a circular icon button into a labeled pill matching `.erasTab`'s own look (same font/padding/border/`border-radius:8px 8px 0 0`/blur), repositioned to each panel's top-left corner: `#panelTab{right:328px;top:88px}` (computed from `.panel`'s own `right:48px;top:110px;width:300px`, so it sits just left of and slightly overlapping the panel's top edge) and `#timeTab{right:380px;bottom:calc(28px + var(--timeH,230px) - 20px)}` (`.time` is bottom-anchored with a height that varies with content, so this uses the `--timeH` custom property `app.js` already tracks via `ResizeObserver`, rather than a guessed fixed height).
- **`src/js/app.js`** — `sideTab()` now takes a `label` argument and sets the tab's text to `"▸ " + label` / `"◂ " + label` itself (`sideTab("panelTab","panel","NOAA EVENTS")`, `sideTab("timeTab","timePanel","TIMELINE")`), rather than the caller/markup hardcoding a bare arrow.
- Kept "TIMELINE" in both places (the tab and the box's own existing `◷ TIMELINE` header) per the user's own suggestion, rather than removing the one inside the box — the duplication was proposed as acceptable, not something to engineer around.
- `CLAUDE.md` updated to describe the current tab styling/positioning.

**What I checked**
- `node --check` on `app.js`; `npm start` served the updated `index.html` (`panelTab`/`timeTab` now render empty in the raw HTML, populated by JS; "NOAA EVENTS" no longer appears in the panel's own markup) at `200`.
- **Not checked in a browser this session** — no browser tool available. The exact top-left overlap/positioning (`right:328px;top:88px` etc.) was computed from the panels' own known fixed CSS values, not measured against an actual render, so whether it visually lines up the way the screenshot's red brackets intended still needs a real look.

**Decisions**
- **Computed the tabs' fixed-pixel positions from each panel's own known CSS values, rather than eyeballing a placement** — precise but still unverified without a real render, same caveat as entry 36.
- **Left the timeline's internal "TIMELINE" label alone** rather than restructuring its header row to remove the duplicate, since the user's own phrasing treated the repetition as fine, and removing it would have meant adjusting the `.hd` flex row for a benefit nobody asked for.

## 38. Pull tabs rebuilt as genuinely-attached vertical tabs, not separately-positioned ones (2026-12-12) — Angie

**What I asked for**
Showed screenshots of the Historical Eras tab (attached flush to its box, moving/sizing with it) as the reference, and said the panel/timeline tabs should look like that instead — sideways (rotated) text, and physically part of the box, not computed to merely line up with it.

**What changed**
- **Root structural fix:** entries 36–37's tabs were separately `position:fixed` elements with hand-computed coordinates meant to visually line up with their panel — correct in principle but fragile, and not what "attached" really means. Rebuilt so each tab and its panel share one fixed-position wrapper (new `#panelDock`/`#timeDock` in `index.html`, `.panelDock`/`.timeDock` in `style.css`): a plain flex row (`align-items:stretch`) with the tab first and the panel/timeline second, flush borders on the touching sides (`border-right:0` on the tab, `border-left:0` on the panel, matching radii only on the outer corners) so they render as one continuous shape, the same way `.erasTab` is flush with `.erasWrap` — just rotated 90°, since these panels are anchored to the screen's right edge instead of centered along the bottom.
- **Collapse mechanism changed from a `transform:translateX` slide to a `width` transition** on `.panel`/`.time` themselves (`.closed{width:0;flex-basis:0;padding:0;opacity:0}`). Because the tab now lives in the same unmoving dock rather than being independently positioned, it was no longer possible (or necessary) to also keep it out of a sliding transform — collapsing the panel's width achieves the same "it's gone" effect while the tab, right next to it in the same flex row, never moves at all.
- **Tab text is now actually sideways**, via CSS `writing-mode:vertical-rl` (not a `rotate()` transform, which would also rotate the tab's own box/border oddly) — reads top-to-bottom, matching the request.
- `#timeTab` is now hidden below 900px width (`src/css/style.css`'s existing 900px breakpoint), where `.time` switches from a fixed-width right-anchored box to one stretched between `left`/`right` — rather than work out animating a width transition against a moving `auto` target, the toggle is just unavailable there, consistent with `.panelDock` already being hidden entirely below 1250px.
- Found and removed a leftover duplicate `@media (max-width:1250px){.panel{display:none}}` rule from before this dock restructuring (superseded by the new `.panelDock{display:none}` version) while in the area.
- `src/js/app.js`'s `sideTab()` helper itself didn't need to change — it already only toggles `.closed` on the panel and updates the tab's text, both of which still work identically against the new markup.
- `CLAUDE.md` updated to describe the dock/flex structure instead of the old independently-positioned tabs.

**What I checked**
- `node --check` on `app.js` (unchanged, confirmed still valid); `npm start` served the updated `index.html` (`panelDock`/`timeDock`/`timePanel` all present) and `style.css` (`panelDock`/`timeDock`/`sideTab` all present), both at `200`.
- Caught one mistake before it shipped: initially added `white-space:nowrap` to `.panel` itself (meant for the tab), which — since `white-space` inherits — would have forced every event row's text inside `#nearList` onto a single unwrapped line. Removed it from `.panel`, kept it only on `.sideTab` where it belongs.
- **Not checked in a browser this session** — no browser tool available, again. The flush-seam look (whether the border/background really reads as one continuous shape, not two adjacent boxes), the vertical text's legibility, and the width-collapse animation's smoothness all still need an actual look, same unresolved caveat as every UI change this session.

**Decisions**
- **`writing-mode` over a CSS `rotate()` transform** for the vertical text — rotating the whole tab element would also rotate its rectangular border/padding, breaking the flush-seam alignment with the panel; `writing-mode` only affects text flow, leaving the box itself normal.
- **Hid the timeline's tab below 900px instead of making the width-collapse animation work against a stretched (`left`+`right`-anchored) layout.** Doable, but would have meant switching between a fixed-width and a flex-grow-filled state depending on breakpoint, which is a lot of added complexity for a toggle that's arguably less necessary on a screen already too narrow for the side panel.

## 39. Documentation: how the Flights tab actually gets its data (2026-12-12) — Angie

**What I asked for**
Asked me to add a clear description of how the Flights tab gets its data to `log.md`, for the record — not a code change.

**The data flow, end to end**
1. **Source: adsb.fi**, a free, keyless public ADS-B API (github.com/adsbfi/opendata) built from volunteers' own ADS-B ground receivers reporting aircraft they can see overhead — not a government radar feed, and not global: coverage exists only where someone's physically running a receiver, which is why it's thin-to-nonexistent over Russia, China and most open ocean (entry "flights zoom/orientation" session, same day). Its only public endpoint is **point + radius**: given a lat/lon and a distance, it returns every aircraft adsb.fi's feeders currently see within that radius, capped at 250 nmi. There's no bounding-box or whole-world endpoint.
2. **`api/flights.js`, a Vercel serverless function, proxies that endpoint** — needed because adsb.fi sends no CORS headers (confirmed directly), so a browser can't call it on its own. It forwards the lat/lon/radius it's given to `https://opendata.adsb.fi/api/v3/lat/.../lon/.../dist/...`, trims each returned aircraft down to the handful of fields the globe actually draws (position, heading, speed, altitude, callsign/registration/type), caps the radius at adsb.fi's own 250 nmi ceiling, and caches identical nearby queries in memory for 15 seconds so repeated polling (or several people looking at roughly the same area) shares one upstream fetch rather than each making their own — keeping the whole site well under adsb.fi's 1 request/second courtesy limit. (OpenSky Network was tried as a whole-world alternative and reverted twice — see entries on 2026-12-07 and 2026-12-12 — because it blocks requests from Vercel's AWS IP ranges, and separately its CORS header only allows its own site, so even calling it straight from the browser doesn't work either.)
3. **The browser never sees just one query.** Since adsb.fi can't do a bounding box, wider coverage is approximated client-side by asking for *several* overlapping point+radius circles and merging the results (`fetchFlightsTiles()` in `src/js/flights/api.js`, entry 33): for the normal view, `tilePoints()` in `src/js/flights/main.js` works out how much of the globe is actually visible on screen (from the real camera projection math, not a guess) and, if that's wider than one 200 nmi circle, adds a ring of up to 9 overlapping tiles around the view center. For the `▭ DRAW AREA` tool (entry 34), `boxTilePoints()` instead grids up to 16 tiles to cover whatever rectangle was drawn, then clips the results back to that rectangle's straight edges (the tiles themselves are circles, so they poke out past it). Either way, the tiles are queried **one at a time with a short gap between them**, not all at once — the server-side cache in step 2 isn't shared across concurrent Vercel invocations, so firing them simultaneously could let several slip past the cache and each hit adsb.fi's rate limit on their own.
4. **Results merge and draw.** Each tile's aircraft list comes back from `api/flights.js` as plain JSON; `fetchFlightsTiles()` merges all of them by `hex` (an aircraft's unique ICAO24 address) so one plane seen by two overlapping tiles only shows once, and `main.js` draws the merged list as airplane-icon markers on the globe, refreshing on a timer and whenever the view moves enough to need new tiles.
5. **Nothing here is simulated or filled in** — every marker on screen is a real aircraft adsb.fi's feeders reported moments earlier; gaps on the map are real coverage gaps, not something the app is hiding or approximating with fake data.

**What I checked**
This entry is documentation of the existing, already-shipped pipeline (entries 30/33/34), not a new change — nothing new to verify beyond what those entries already recorded.

## 40. "Take me to [a trade route]" now works; README polish (2026-12-12) — Angie

**What I asked for**
Said "take me to the spice trade" (and any other stored trade route) should trigger the trade-route display, same as just asking about it in chat. Also asked to polish the README, add Flights as a page bullet, and asked outright whether the npm setup steps are meant for the project's own developers or for visitors to the live site.

**What changed**
- **`src/js/app.js`'s `timeTravel()`** — `getAIResponse()`'s `/\btake me (?:back )?to\b/i` check routes straight to `timeTravel(q)` before ever reaching the trade-route check further down, so "take me to the spice trade" was falling through to the Groq model/place-lookup path instead. Added the same `matchTradeRoute()` check at the top of `timeTravel()` itself (mirroring `getAIResponse()`'s own), so a named route now short-circuits to `tradeRouteReply()` regardless of which of the two phrasings triggered it. Also added the matching `clearTradeRoute()` call for when `timeTravel()` *doesn't* match a route, so a previously-shown route doesn't linger if you then "take me to" somewhere unrelated — `getAIResponse()`'s main dispatch path already did this; `timeTravel()`'s didn't.
- **`README.md`** — added **Flights** as a third page bullet (Beta, adsb.fi/volunteer-receiver sourcing, coverage caveat, DRAW AREA), mentioned voyages/trade routes under the Explore bullet since they're part of what's there to click/ask about now, and added an upfront line answering the "is the npm stuff for us or the website's visitors" question directly: visitors to the live Vercel link get a normal website, nothing to install; the setup section is only for working on the code locally. (The README already said this once at the very end, in the context of the local server specifically — left that line as-is and added the direct answer near the top instead, rather than removing either.)

**What I checked**
- `node --check` on `app.js`.
- **Not checked in a browser this session** — no browser tool available. Whether "take me to the spice trade" actually reaches the new check and renders correctly (flies to the route, draws the line, shows the reply) is inferred from reading the code path, not from running it.

**Decisions**
- **Mirrored `getAIResponse()`'s trade-route handling exactly in `timeTravel()`, rather than restructuring `getAIResponse()` so `timeTravel()` falls through into it.** The two entry points (`getAIResponse()`'s main dispatch vs. its early `/take me to/` redirect) already duplicate some logic by design (both end up calling into the same underlying data), so adding one more matching check was simpler and lower-risk than changing the control flow between them.

## 41. RANDOM DATE button: animated jump to a random date + place, opens the chat there (2026-12-12) — Angie

**What I asked for**
A button above the timeline that, when clicked, animates through random dates and a random city/country before landing on one, then opens the AI chat and takes you there.

**What changed**
- **`index.html`** — a new `.randomDate`-wrapped `#randomDateBtn` (a 🎲-labeled pill, same `.lb` look as the layer-bar buttons) plus an empty `#randomPreview` text span, placed right above `#timeDock`.
- **`src/css/style.css`** — `.randomDate` is `position:fixed`, anchored off the same `right:40px` as `.timeDock` and positioned just above it using `calc(28px + var(--timeH,230px) + 14px)` — the same `--timeH` custom property `app.js` already tracks (the timeline's height isn't fixed, so a constant offset wouldn't stay flush against it). A `.spin` class spins the dice glyph (CSS `@keyframes`) while the button is mid-animation; hidden below 900px width, same reasoning as `#timeTab` (`.timeDock` stops being right-anchored there too).
- **`src/js/app.js`** — `randomBtn.onclick` runs 16 ticks (~70ms apart) picking a random year (uniformly across `ERAS[0].ymin`..`ERAS[last].ymax`, i.e. the same 3000 BCE–today span the Historical Eras strip covers), month, day, and a random entry from the ~7,300-place `PLACES` dataset (the same one `nearestCity()` searches) each tick, updating just the big date readout (`#dateTxt`/`#dow`) and the preview text live — cosmetic only, not real camera/probe updates, since those would be instantly overwritten 15 more times. The *last* tick's values are the real ones: `jumpToTime()` (switches era and flies the camera, same function "take me to" and era clicks already use), `setProbe()` (the same probe card + chat-location set a real globe click makes), then `openChat()` (which itself decides whether to greet, based on whether the place/date actually changed) plus setting the nav button's `.on` class to match, since `openChat()` itself doesn't touch that.
- `CLAUDE.md` wasn't touched this entry — can fold it in along with other app.js updates if useful later, but this is a fairly self-contained addition.

**What I checked**
- `node --check` on `app.js`; `npm start` served the updated `index.html` (`randomDate`/`randomDateBtn`/`randomPreview` all present) and `style.css` (`randomDate` rules present), both at `200`. Confirmed `src/data/places.js` (the dataset the button draws from) is already loaded in `index.html` and responds at `200`.
- **Not checked in a browser this session** — no browser tool available. The animation's timing/feel, whether the dice glyph actually renders/spins as expected, and whether `jumpToTime()`+`setProbe()`+`openChat()` really do compose cleanly into "lands somewhere, chat opens, greets you there" all still need an actual click to confirm.

**Decisions**
- **Cosmetic-only ticks, real state only on the last one.** Running `jumpToTime`/`setProbe`/full location lookups on every one of 16 rapid ticks would fly the camera and hit `countryInfoAt()`/`stateInfoAt()`/wind lookups 16 times in about a second for a result that's discarded 15 times over — correct in principle but wasteful, so only the big date text and a plain label animate; the real jump happens once, at the end.
- **Reused `ERAS`' own bounds and the existing `PLACES`/`jumpToTime`/`setProbe`/`openChat` functions rather than inventing a parallel "random place" dataset or jump path.** Keeps this feature's output consistent with every other way of landing somewhere in the app (era clicks, "take me to", a direct globe click) instead of a special case with its own rules.
- **Hid the button below 900px**, matching the reasoning already applied to `#timeTab`/`.panelDock` at their own breakpoints — its position is computed off `.timeDock`'s desktop layout (`right:40px`), which no longer holds once `.timeDock` switches to a stretched `left`+`right` layout on narrow screens.

## 42. Fixed RANDOM DATE's card "popping up then disappearing" (2026-12-12) — Angie

**What I asked for**
Reported that clicking RANDOM DATE sometimes shows the place card, then it disappears, and guessed it was related to earthquakes showing up.

**Root cause, found by reading the actual code path rather than guessing**
`setProbe()` (called with the random place) triggers `greet()` whenever the chat's open, and `greet()` always ends by calling `surfaceNearestEvent()` — a deliberate, pre-existing feature (CLAUDE.md: a "bridge into the event-search feature") that finds the most significant NOAA disaster within some window of the *currently selected date*, with no location filter at all, and calls `showEvent()` on it. `showEvent()` repoints the single shared `probe` marker/card at that disaster's coordinates — which can be anywhere on Earth, unrelated to where the camera actually flew. The per-frame render loop fades the probe to `opacity:0` whenever its position doesn't face the camera (`src/js/app.js:932`), so if that disaster's marker lands on the far side of the globe from wherever RANDOM DATE just flew to, the card renders invisible. The user's own guess was right: a nearby-in-*time* earthquake/eruption/tsunami record was silently stealing and re-hiding the probe, not an actual bug in the random jump itself. This already happens on any ordinary city click while the chat is open, in principle — RANDOM DATE just made it obvious, because the "reveal" and the "disappear" were so close together.

**What changed**
- **`src/js/app.js`'s `openChat()`** now `return`s `greet()`'s promise (previously fired-and-forgotten), so a caller that needs to know when `greet()` — and the `surfaceNearestEvent()` probe-hijack inside it — has actually finished can just await it, instead of guessing a delay.
- **The RANDOM DATE click handler** now does `Promise.resolve(openChat()).then(()=>setProbe(place[2],place[1]))`: once `greet()` (and whatever it awaited) has fully settled, it calls `setProbe()` again for the same random place. Since `chatLoc` never changed in between (only the shared `probe`/card did), this doesn't trigger a second greeting — it just redraws the probe marker and card back onto the random place, so that's what's actually left on screen instead of an invisible, unrelated disaster marker.

**What I checked**
- `node --check` on `app.js`; `npm start` still serves `index.html` at `200`.
- **Not checked in a browser this session** — no browser tool available. In particular, whether the restored card actually stays put (and doesn't itself get re-hijacked by some other async path I didn't trace) needs an actual click to confirm, especially when a random date+place really does land near a significant NOAA event in time.

**Decisions**
- **Fixed this locally in the RANDOM DATE handler, rather than changing `surfaceNearestEvent()`/`showEvent()`'s shared behavior.** The probe-hijack is a deliberate existing feature used by every other place/date change in the app (clicking a city, changing the date slider), not a bug in general — changing it there risked breaking that bridge-to-events feature everywhere else. Scoping the fix to "restore what RANDOM DATE specifically just showed you" fixes the reported symptom without touching code other flows depend on.
- **Made `openChat()` return `greet()`'s promise instead of adding a fixed delay before re-asserting the probe.** A hardcoded timeout would have to guess at `typing(500)`-style delays inside `greet()`/`surfaceNearestEvent()`, and would break again if those delays ever change; awaiting the real promise can't drift out of sync with them.

## 43. Entry 42's fix wasn't enough — the greet it needed to await could fire from a different call (2026-12-12) — Angie

**What I asked for**
Reported the card still popped up and disappeared after entry 42's fix.

**What was actually wrong with entry 42's fix**
It only awaited `openChat()`'s own `greet()` call. But `setProbe()` (called first, for the random place) already triggers a greet of its own, via `setChatLocation()` → `maybeGreet()`, **whenever the chat is already open from a previous spin** — and that call was never awaited or even captured, firing and forgetting its own `surfaceNearestEvent()` probe-hijack in the background. By the time `openChat()` ran right after, `lastChatLocKey`/`lastChatDate` had already been updated synchronously (a `greet()` call updates them before its first `await`, even though the function itself is still running), so `openChat()`'s own greet-check came back false — nothing left for entry 42's `Promise.resolve(openChat())` to actually wait on. So the fix worked on the very first spin of a page load (chat starts closed, so `openChat()` is genuinely the one that greets) but not on any later spin (chat's already open, so `setProbe()` is the one that greets, silently, out of reach of the code waiting on `openChat()`).

**What changed**
- **`src/js/app.js`**: `setProbe()`, `setChatLocation()`, and `maybeGreet()` now all `return` whatever they call next (previously fired it and dropped the result), so the actual `greet()` promise is reachable from the outside no matter which of the two paths (`setProbe()` because the chat was already open, or `openChat()` because it wasn't) ends up triggering it.
- **The RANDOM DATE handler** now captures both — `const g1=setProbe(...)`, `const g2=openChat()` — and waits on `Promise.resolve(g1||g2)` (exactly one of the two is ever a real promise; the other is `undefined` because its own greet-check was false) before re-asserting the random place's probe/card.
- Checked every other caller of these three functions (`src/js/app.js` lines 341, 808, and the nav toggle) still just calls them as plain statements and ignores the return value, so none of them are affected by the functions now returning something.

**What I checked**
- `node --check` on `app.js`; `npm start` still serves `index.html` at `200`.
- **Not checked in a browser this session** — no browser tool available, same unresolved gap as entry 42. Given entry 42's fix looked right on paper and still didn't hold up once actually clicked, this one especially needs a real multi-spin test (not just the first click after a page load) before trusting it.

**Decisions**
- **Still scoped the fix to these three functions' return values, not a rewrite of the greet/probe system.** The actual defect was narrow (a dropped promise, not a design flaw) once traced through properly; widening the change would have meant touching more shared code for no added benefit.

## 44. Flights: no more refused requests, planes appear while loading, opens over Europe; `npm start` runs the API functions (2026-12-13) — Trenten

**What I asked for**
Fix the two Flights problems found on the live site: the page opened on an empty sky, and some requests failed.

**What I found (live site, before the fix)**
- **Empty first view:** the page opened centred on Chad (lat 15, lon 18) and showed "0 aircraft within 9 tiled areas." The tiles are queried around the view centre, so the busy European sky at the edge of the view was never asked for.
- **Refused requests:** 2 of the 9 tile requests came back **HTTP 429 (Too Many Requests)**. The tiles already went one at a time, but only 150 ms apart, which is about 6 requests per second. adsb.fi's public API allows 1 per second.

**What changed**
- **`src/js/flights/api.js`:** `fetchFlightsTiles()`
  - now waits 1.1 s between tiles (`TILE_GAP_MS`);
  - retries a tile refused with 429 once, after 2 s, and skips it if it's refused again (the other tiles still draw);
  - calls a new optional `onProgress` callback after every tile.
- **`src/js/flights/main.js`:**
  - **Opens over central Europe** (lat 46, lon 8), near the existing reset view (48, 8).
  - **Planes appear tile by tile** while a refresh runs (`showPartial()`), and the count shows "loading 3/9" until it's done. A full 9-tile refresh now takes about 10 s, so without this the globe would sit empty that long.
  - **During a refresh, planes from the previous one stay on screen** until their area is re-fetched, so a refresh never blanks most of the globe. The finished refresh replaces them completely.
  - In draw-a-box mode, only planes inside the box are carried over.
- **`serve.js`:** `/api/<name>` now runs the matching `api/<name>.js` through a small shim for `req.query`, `req.body` and `res.status().json()`.
  - Flights now works with `npm start` (adsb.fi needs no key).
  - `/api/chat` runs too, but returns the missing-key error unless `GROQ_API_KEY` is set in that shell.
  - Still Node built-ins only, with nothing to install.
- **`CLAUDE.md`:** updated the `serve.js`, `api/chat.js`, `api/flights.js` and `fetchFlightsTiles()` notes to match.

**What I checked**
- **Claude's built-in browser on `npm start`, Flights page:**
  - After about 3 s it showed "84 within 9 tiled areas · loading 2/9."
  - It finished at 193 aircraft, with all 9 tile requests returning 200 about 1.3 s apart (0.4 s to 11.4 s after load).
  - No console errors.
  - The planes were drawn over the Alps. The API's data agrees: every plane in the first tile was at 43–49°N, 4–11°E.
- **Retry logic, tested in Node with a stubbed `fetch`:** in a 4-tile run with three 429 responses, a tile refused once was fetched again 2 s later, a tile refused twice was skipped and counted as failed, `onProgress` fired after every tile, and the results merged by `hex`.
- **Not checked:** the draw-a-box tool after this change (it uses the same code path), phone layout (no layout changes), the deployed site.

**Decisions**
- **Slower and complete instead of fast and partly refused.** A refresh takes ~10 s instead of ~2 s, but planes start appearing after about a second, and adsb.fi's own limit is respected.
- **Kept the 9-tile cap and the 20 s poll** as they were. The auto-spin still never triggers a refetch on its own.
## 45. Trade routes on the timeline: shown with the VOYAGES layer in their own years (2026-12-13) — Trenten

**What I asked for**
Carry on with the next step of the plan: join Angie's trade routes (entry 35) with the voyages layer, so a route appears by itself when you scrub to its era instead of only when you ask the AI about it.

**What changed**
- **`src/data/traderoutes.js`:** each route gains `years:{from,to,why}`, the span its line is shown on the timeline, taken from the route's own `period` and points:
  - **Silk Road:** 120 BCE – 1453, its stated period, ending with the fall of Constantinople, the line's western end.
  - **Spice Trade:** 1400 – 1511. The trade itself is far older, but the line as drawn (Malacca → Calicut → Aden → Alexandria → Venice) is the Venetian-era route: from Malacca's founding (c. 1400) to Portugal's capture of Malacca (1511). Added a Wikipedia "Malacca Sultanate" source for those two dates.
  - **Trans-Saharan:** 700 – 1600, the stated peak of camel caravan trade.
- **`src/js/app.js`, TRADE ROUTES section:**
  - **New `updateTradeRoutes()`, run every frame next to `updateVoyages()`,** shows a route if the chat asked for it (unchanged) **or** if VOYAGES is on and the date is inside its `years`.
  - **"Near this date"** lists the active routes after the Titanic row, each with its years. Clicking one opens the chat with the same curated reply as asking about it, then closes the nearest-earthquake card the chat's greeting opens, so it doesn't sit on top of the route.
  - The list still shows at least 2 NOAA events, even when 3 routes are active.
- **`CLAUDE.md`:** the trade-routes note describes both ways a route appears, and the `years` field.

**What I checked**
- **Claude's built-in browser on `npm start`, desktop 1440×900. "Near this date" by year:**

  | Year | Routes listed | NOAA events |
  |---|---|---|
  | 1450 | Silk Road, Spice Trade, Trans-Saharan | 2 |
  | 1200 | Silk Road, Trans-Saharan | 3 |
  | 600 | Silk Road | 4 |
  | 100 BCE | Silk Road | 2 (all there are nearby) |
  | 1650, Ancient era, 1969 | none | — |

- **Lines:** in 1450 the Silk Road and Spice Trade lines are drawn across Asia and the Indian Ocean.
- **Row click:** clicking the Spice Trade row opened the chat with the full reply, stops and both sources, and left no event card open.
- **VOYAGES toggle:** turning it off removed all route rows and their lines; turning it back on brought back 3 rows.
- **Chat path unchanged:** with VOYAGES off in 1969, "tell me about the silk road" drew the Silk Road and replaced the Spice Trade line drawn earlier through the chat.
- No new console errors. The only 404 is the wind loader checking for a NOAA forecast run that isn't published yet, as on every load.
- **Not checked:** phones (the "Near this date" panel is hidden at 900 px and below, and the lines are the same as before), the deployed site.

**Decisions**
- **Additive, so Angie's chat feature works exactly as before.** A route opened through the chat (or a list click, which gives the same reply) stays until the next unrelated question, even in other years. A route shown because of the timeline follows the date and the VOYAGES toggle.
- **The spice dates describe the line, not the whole trade.** Showing a Malacca–Venice line in 300 CE would be wrong, because Malacca didn't exist yet. The `why` field says this.
- **No separate TRADE ROUTES button.** VOYAGES now means "historical routes", which keeps the banner from growing.

## 46. Small-screen check of the newest features: Flights land fill, data credit, RANDOM DATE on phones (2026-12-13) — Trenten

**What I asked for**
Carry on with the next step of the plan: check the features added since the last phone pass (entries 30–43) on phone, tablet and landscape sizes, and fix what's broken.

**What I checked (Claude's built-in browser, `npm start`, latest `main`)**
- **Sizes:** phone 375×812, tablet 768×1024, landscape phone 812×375. Before and after the fixes, there was no sideways or vertical overflow on either page at any of them.
- **Explore:**
  - Nav (Explore/Weather/Flights), the layer bar, the eras tab and the timeline all fit.
  - The chat opens full-screen on the phone.
  - "Take me to the Krakatau eruption" jumped to 27 Aug 1883 and showed the record.
  - "Take me to Tokyo" needs the AI service, which this branch's `npm start` doesn't run (that change is in the Flights PR), so it showed "HTTP 404" as designed.
- **Found three problems:**
  1. **Flights: land drawn as a flat bright cyan fill** on the phone and landscape phone (the tablet was fine). `earth-body.js`, split out of `app.js` for Flights, kept a fixed 2.5 px land-dot size. Explore shrinks its dots on small globes since entry 23, so on a ~170 px globe Explore was fine, but Flights' 230,000 dots merged into a solid fill.
  2. **Flights: the adsb.fi credit was hidden at 900 px and narrower,** along with the side panel. adsb.fi's terms ask every use to cite them with a link.
  3. **RANDOM DATE was hidden at 900 px and narrower,** so phone and tablet users couldn't use it.

**What changed**
- **`src/js/earth-body.js`:** the land-dot size now follows the same rule as `app.js` (`2.5 × √zoom × clamp(globe radius / 320, 0.5, 1)`). Large globes are unchanged.
- **`src/css/flights.css`:** on narrow screens the credit is one small centred line at the bottom instead of being hidden.
- **`src/css/style.css`:** on narrow screens RANDOM DATE sits at the right, just above the HISTORICAL ERAS tab's row, with no overlap at any of the three sizes (phone: button 542–571 px, tab 584–614 px). The preview text is capped at 52vw.

**After the fixes**
- **Flights:** the land shows the dotted look on phone and landscape, and the credit line is visible on both.
- **RANDOM DATE on the phone:** it worked end to end (jumped to 10 July 624 BCE in Yinchuan, opened the chat with the nearest NOAA record).
- **Desktop 1440×900 unchanged:** Flights looks the same, and RANDOM DATE is in the same spot above the timeline.
- No script errors.
- **Not checked:** a real phone (still emulated sizes only), Safari and Firefox.

**Noted, not changed**
- **On phones the full-screen chat covers the globe,** so you don't see a "take me to" or RANDOM DATE jump until you close it. A "show on globe" button in the reply could help; that's a design choice for later.
- **Flights' aircraft count and stats are still hidden on narrow screens** (the whole side panel is). Plane cards still open on tap.
- **The "Near this date" panel is hidden below 1250 px wide,** so it's missing on 1024–1250 px laptops and tablets in landscape, along with the Titanic and trade-route rows.

## 47. Refreshed the NOAA event data; merge check of PRs #22–#24; app.js refactor deferred (2026-12-13) — Trenten

**What I asked for**
All changes are merged in, carry on.

**Merge check**
- **PRs #23 and #24 are merged, and their code is on `main` and live.** On the live site in 1450 the three trade routes are listed and RANDOM DATE is present, with no script errors.
- **PR #22 (Flights) was still open.** `main` had been merged into its branch to resolve the conflict, but the pull request itself wasn't merged.
- **Entry 46 had been dropped from `log.md`.** Resolving the `log.md` conflict while merging PR #23 kept only entry 45. I restored entry 46 on the Flights branch (commit "Restore log.md entry 46…"), so merging PR #22 brings in entries 44 and 46 in order.
- **Tested `main` + PR #22 together locally:**
  - Flights reached 241 aircraft after 7 of 9 tiles, with every tile request returning 200.
  - Explore lists the 3 trade routes in 1450, the Titanic card opens, and RANDOM DATE is present.
  - No script errors.

**What changed**
- **`src/data/events.js`,** regenerated with `node scripts/fetch-ncei.js` (65 s). Still 9,124 events: 6,635 earthquakes, 903 eruptions, 1,586 tsunamis. NOAA has published nothing newer than the 18 Nov 2026 tsunami off New Zealand's North Island. NOAA did correct 6 existing records:
  - **1899 Cape Yakataga, Alaska earthquake:** M7.8 → M7.4, moved from 60, -140 to 58.62, -139.07 (the separate M8.2 record for the same sequence is unchanged);
  - **1950 Colombia earthquake:** place name "Anboledas" → "Arboledas";
  - **1662 Hiuganada, Japan earthquake:** an MMI 9 intensity value added;
  - **tsunami run-up counts:** 1662 Hiuganada 6 → 7, 1755 Lisbon 128 → 141, 2017 Santa Marta 7 → 8.

**What I checked**
- The page loads all 9,124 events.
- `searchEvents()` finds the corrected Yakataga (M7.4 at 58.62, -139.07) and Arboledas records.
- The stats show 249 events within ±4 years and 5,721 in the Modern era.
- No script errors.

**Decisions**
- **Deferred moving `app.js` onto `globe-core.js` / `earth-body.js`** (the cleanup step of the plan).
  - Explore's globe code is about 450 lines interleaved with the wind overlay, state-border hover, 10m deep-zoom loading, the probe and the render loop. `globe-core.js` covers only part of that.
  - The site would look the same afterwards.
  - Angie is actively editing `app.js`, so a rewrite of its core would likely conflict with her work.
  - It's worth doing in a quiet week, agreed with her first.
- **This branch is built on the Flights branch** so that `log.md` continues 44 → 47 without another conflict. Once PR #22 is merged, this PR shows only its own change.

## 48. Shackleton's Endurance voyage (1914–16)

**What I asked for**
- Build the Endurance expedition on the globe from the researched sources, to the Titanic's standard: every position has a source and an honest certainty, and disagreements are shown, not hidden.

**What changed**
- **`src/data/voyages.js`:** a second voyage, `endurance-1914`, with 63 points and 59 track entries from Plymouth (8 Aug 1914) to Stromness (20 May 1916).
  - Sources: Shackleton's *South* (Gutenberg #5199) for about 30 noon positions; Worsley's log as transcribed by Bergman & Stuart (Canterbury Museum, 2018–19) for the Scilly position, the sinking, the boats and every *James Caird* noon position; the Antarctic Treaty paper ATCM44 WP047 for the wreck.
  - Certainty: noon positions and log entries are `recorded`; ports, Cape Valentine, Point Wild, King Haakon Bay and Stromness are gazetteer positions, marked `approximate`.
  - **Gaps are honest:** there are no free sources for positions from Scilly to Buenos Aires to South Georgia, or for Ocean Camp and Patience Camp (Nov 1915 – Apr 1916). Those stretches are `gap` legs, faint and dashed; the Scilly → Buenos Aires gap isn't drawn at all, because a straight line would cross Brazil.
  - **Disagreements shown:** the beset position (main text 31°30′W vs "about 37°30′W" in the appendix); longitudes Jan–Jun 1915 possibly about 1° out (no chronometer check); Worsley's dead-reckoning sinking position vs the wreck, 5.4 nmi apart, each with its own marker. The 10–11 Apr 1916 boat positions, later shown wrong by sights, are off-track markers with that note. The 8 May 1916 reckoning falls on land and isn't plotted.
- **`src/js/app.js`, voyage code:**
  - New leg kinds `boat`, `foot` and `gap`, each with its own line style, plus `line:false`.
  - New marker kinds: beset, abandon, lost, camp, boats, landing.
  - **Ship marker from dated points** (`voyShipOnTrack`): when a voyage has no `days` list, the marker sits exactly on a point on its `date` (or through its `until`). Between dated points it's placed in proportion to time along the track and labelled "estimated", with certainty "approximate". It's hidden across a gap. The card names who the marker follows (`who`: the ship, the party on the ice, the three boats, the *James Caird*, the crossing party).
  - `showVoyageById` uses each voyage's `focus` instead of the hard-coded 14 April 1912; the ship card's sources come from the data instead of the Titanic's.
- **`index.html`:** the VOYAGES tooltip and credits mention the Endurance.

**What I checked**
- **Leg-by-leg distances and speeds** (node script): sailing 12–109 nmi/day, drift 0–9 nmi/day, the *James Caird* 12–122 nmi/day. All plausible, and dates ascend along the track.
- **The wreck** is 5.43 nmi from Worsley's logged sinking position (the figure the wreck card quotes).
- **Ship marker on 17 dates:**
  - Hidden before 8 Aug 1914, mid-Atlantic (Sept 1914), on Patience Camp's unlogged stretch (Jan 1916) and after 20 May 1916.
  - Exact on recorded dates (beset, abandoned, 1 May 1916); held at Grytviken and Point Wild through their stays; estimated between others.
- **Clicks and layouts:** clicking the beset, wreck, boats-launched, Point Wild, *James Caird* and Stromness markers opens the right card with the right certainty, at 1440×900 and on a 375×812 phone (card on screen, no sideways scroll).
- **Titanic regression:** "Near this date" still jumps to 14 April 1912, and the ship marker is unchanged on 12, 13 and 15 April.
- No script errors.

**Decisions**
- **No ship marker on gap stretches:** a dot moving along a straight line across an unsourced gap would look like a track.
- **The ship is placed by date between logged positions** rather than with a hand-written `days` list: 650 days by hand would be invented precision. The label says "estimated" whenever it isn't on a logged position.
- **Gazetteer positions are marked approximate**, even where the place is certain, because the sources give no coordinates for them.

## 49. Chat answers voyage questions from the sourced data

**What I asked for**
- Ground the chat in the voyages, so a question about the Titanic or the Endurance can't come back with positions the AI model made up. After this we move on from voyage data.

**What changed**
- **`src/data/voyages.js`:** each voyage has `keywords` (e.g. "titanic"; "shackleton", "the endurance", "james caird", "elephant island") and an `ask` list mapping question words to a point and a timeline date (e.g. "iceberg" → the collision on 14 April 1912; "trapped"/"ice" → beset on 19 January 1915; "wreck"/"found" → the wreck).
- **`src/js/app.js`:**
  - `matchVoyage()` and `voyageReply()`. `getAIResponse()` and "take me to …" check voyages straight after trade routes, so a match is answered from the data and never reaches Groq.
  - The reply gives the voyage's dates and summary, then the chosen point: name, time, position, certainty badge, note (including any disagreement) and its sources, plus a line saying it comes from the app's sourced data and which other topics to ask about.
  - The globe jumps to the point and date as the "Near this date" row does. The voyage card is closed, because the chat reply already carries everything on it.
  - `showVoyageById(id, point, date)` takes an optional date; by default it uses the point's own date, then the voyage's `focus`.

**What I checked**
- In the chat at 1440×900, each question gave the right point and date:

  | Question | Point | Date |
  |---|---|---|
  | "Where did the Titanic hit the iceberg?" | collision | 14 Apr 1912 |
  | "Where is the Titanic wreck?" | stern wreck | 15 Apr 1912 |
  | "Where did Shackleton's ship sink?" | Worsley's sinking position | 21 Nov 1915 |
  | "How was the Endurance found?" | wreck | 21 Nov 1915 |
  | "Tell me about the James Caird" | King Haakon Bay | 10 May 1916 |
  | "Where did the Endurance get trapped in the ice?" | beset | 19 Jan 1915 |
  | "Take me to Elephant Island" | Point Wild | 17 Apr 1916 |

- **Fixed a duplicate greeting:** at first each answer was followed by the chat's "date changed" greeting and a NOAA earthquake card, because the jump moved the timeline. `voyageReply()` now sets `lastChatDate`, as event jumps already do.
- "What was the Silk Road" still gives the trade-route answer.
- On a 375×812 phone the reply fits with no sideways scroll.
- No script errors.

**Decisions**
- **Every voyage question is answered from the data, even ones the data can't fully answer** (e.g. "how many died on the Titanic?" gets the summary, which does say about 1,500). This is the same trade-off as trade routes: an incomplete but sourced answer beats a model reply that might state positions confidently and wrongly.
- **"Endurance" alone isn't a keyword**, because it's a common word; "the endurance", "shackleton", "james caird" and so on are. A sentence like "the endurance of the empire" would still match. That's rare enough to accept for now.

## 50. Demo video script in demo/ (2026-12-16) — Angie

**What I asked for**
A demo video for the Artifact 5 assignment (60-120 seconds, captions, made by a script committed in `demo/`).

**What changed**
- New `demo/record.js`, `demo/package.json`, `demo/README.md`, `demo/.gitignore`. The script opens the live site, records Explore, Weather and Flights (beta) with captions, and writes `demo/terra-demo.mp4`. Its dependencies (Playwright, ffmpeg-static) stay inside `demo/`; the site still has none.
- Written by Claude in a claude.ai chat, after a Claude Code attempt that Angie asked to have replaced. `demo/raw/` holds recordings left from that attempt and is ignored by git.

**What I checked**
- A full run against a local copy of the site with stand-in weather and flight data wrote a 116-second video. The machine had no GPU, so some clicks overran their time slots; the timeline, events, chat and random steps were rechecked without recording and worked.
- **Not checked:** a run on Angie's computer or against the live site, and the final video.

**Decisions**
- Records with CDP screencast frames rather than Playwright's built-in video, for sharper 1080p.
- No sound.
