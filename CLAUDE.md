# CLAUDE.md

Guidance for Claude Code when working in this repo.

## What this project is

GlobeProject: a static website with an interactive globe (three.js/WebGL with an orthographic camera, plus D3/TopoJSON for geography data and lookups) that lets you view "events" by date, plus an AI chat panel grounded on whatever city/country you've clicked and the date you've set. The chat is answered by a real LLM — **Groq API** (`api/chat.js`, a Vercel serverless function, model `llama-3.3-70b-versatile`) — from its own training knowledge, told the clicked place/date as context. **There is no retrieval/fact-checking step** (no Wikipedia lookup, no local model) — this was a deliberate simplification requested in log.md entry 16, after entries 13-15 built and then removed a Wikipedia-grounded pipeline (first with a local in-browser model, then with the same Groq key) specifically to avoid this exact tradeoff. Llama 3.3 70B is far more capable than the small local models that fabricated facts in entry 13, so it should hallucinate far less, but nothing here guarantees it won't state something wrong with full confidence — there is no source to check it against anymore. If `GROQ_API_KEY` isn't set in Vercel, `getAIResponse()` in `app.js` just shows an error telling the visitor so (no silent fallback). A second page, `weather.html`, shows live global weather from NOAA GFS and NASA satellite imagery, fetched straight from the public sources by the browser. No build step, no npm dependencies for serving the site itself. **Budget: zero-dollar except the chat's Groq API calls**, an explicit, narrow exception (see log.md entries 14-16) — Groq's free tier is rate-limited per Groq's own account-level limits (console.groq.com), not dollar-capped; nothing else in the project should add a paid service or API.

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
- `api/chat.js` — Vercel serverless function; the only server-side code in the project. Proxies to Groq's OpenAI-compatible chat completions API (raw `fetch`, no SDK — adding one would mean Vercel running `npm install` for this function, which the project otherwise avoids entirely) so `GROQ_API_KEY` never reaches the browser. Needs that env var set in Vercel's project settings; without it, `getAIResponse()` in `app.js` surfaces an error in the chat rather than silently degrading. Has its own small best-effort per-IP rate limit (resets on cold start) on top of whatever Groq enforces account-side.
- `src/js/app.js` — all app logic (globe rendering, timeline, AI chat). The globe is a three.js `Group` whose matrix is the view rotation; every layer (body, dots, lines) is drawn on the GPU. Wind particles are still a separate 2D canvas overlay. The chat section (`setChatLocation`/`greet`/`getAIResponse`) tracks the last clicked city/country/state (via `selectCity`/`setProbe`, using the existing `countryInfoAt`/`stateInfoAt` lookups) and the set date, and sends them straight to `/api/chat` along with the question and a short rolling `chatHistory` — no retrieval step in between (see the budget note above for why, and the tradeoff that comes with it).
- `src/js/data.js` — encoded land/light data consumed by `app.js`.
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
