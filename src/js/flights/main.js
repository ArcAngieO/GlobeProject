// flights.html: live aircraft positions from adsb.fi's free public ADS-B feed (proxied through
// api/flights.js, since adsb.fi itself sends no CORS headers for a browser to call it directly).
//
// Reverted here from OpenSky Network (log.md, 2026-12-07): OpenSky's /states/all does return the
// whole world in one request, but it blocks requests from AWS and other cloud "hyperscaler" IP
// ranges as an anti-abuse measure -- and Vercel's serverless functions run on AWS, so every request
// failed in production (confirmed directly: the deployed function returned a clean error; the same
// endpoint worked fine called from elsewhere). adsb.fi has no such block and is what's proven to work
// from Vercel, so this is back to its point+radius query -- one area at a time, not everywhere.
//
// Efficiency, by design (log.md): adsb.fi has no global/bounding-box endpoint for public use, so
// wider coverage is a ring of overlapping point+radius tiles around the view center, capped at
// MAX_TILES and fired one at a time with a gap between them (see fetchFlightsTiles() in api.js) --
// refetched only when the view has settled after moving more than a few degrees or every POLL_MS
// regardless, paused while the tab isn't visible. The server side (api/flights.js) also caches
// identical nearby queries for a few seconds, so this stays well under adsb.fi's 1 request/second
// limit even with several people using the page at once.
import {createGlobe, D2R} from "../globe-core.js";
import {createEarthBody} from "../earth-body.js";
import {fetchFlightsTiles} from "./api.js";

const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en-US");
// aircraft fields come from broadcast ADS-B data via our proxy -- untrusted, same as any external
// text inserted as HTML elsewhere in the project (see app.js's renderReply()/esc())
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

/* ---------- stars (same look as the Explore page) ---------- */
function drawStars() {
  const c = $("stars"), x = c.getContext("2d");
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  for (let i = 0; i < 500; i++) {
    const r = Math.random();
    x.fillStyle = `rgba(${r < .3 ? "170,200,255" : "230,240,255"},${.15 + Math.pow(Math.random(), 3) * .7})`;
    x.beginPath(); x.arc(Math.random() * c.width, Math.random() * c.height, (Math.random() < .95 ? .6 : 1.3) * devicePixelRatio, 0, 7); x.fill();
  }
}
drawStars(); addEventListener("resize", drawStars);

/* ---------- globe ---------- */
// Opens over central Europe (lat 46, lon 8), some of the densest ADS-B coverage there is. The live
// aircraft tiles are queried around the view centre, so the old default (lat 15, lon 18, over Chad)
// showed "0 aircraft" on first load even with Europe on screen (log.md entry 44).
// zmax raised from 20 to 55 so you can zoom in close enough to pick out individual nearby aircraft.
const G = createGlobe($("globe"), {lon: 8, lat: 46, zmax: 55});
// same "hologram" look as the Explore page (dotted land, body shader, atmosphere, graticule,
// coastlines/borders) -- factored out of app.js into earth-body.js so this page gets the real
// look instead of a plain lit sphere, without pulling in Explore's events/voyages/wind/timeline.
createEarthBody(G);

$("zIn").onclick = () => G.zoomBy(1.4, innerWidth / 2, innerHeight / 2);
$("zOut").onclick = () => G.zoomBy(1 / 1.4, innerWidth / 2, innerHeight / 2);
$("zReset").onclick = () => { G.view.tz = 1; G.flyTo(48, 8); };
G.onFrame(() => { $("zLbl").textContent = G.view.z.toFixed(1) + "×"; });
G.onFrame(() => {
  const lon = ((G.view.lon + 180) % 360 + 360) % 360 - 180;
  $("coords").innerHTML = `CAM LAT ${G.view.lat.toFixed(0)}° LON ${lon.toFixed(0)}°<br>DRAG TO ROTATE · SCROLL TO ZOOM · CLICK A PLANE`;
});

// gentle auto-spin at overview zoom when idle, like Explore's own globe -- paused while dragging/
// zooming/flying (G.interacting()) or while a plane's card is open, so it doesn't drift away mid-read
const SPIN_DEG_S = 1.2;
G.onFrame(dt => { if (!G.interacting() && !selected && G.view.z < 1.3) G.view.lon += dt * SPIN_DEG_S; });

/* ---------- live aircraft: fetch + draw ---------- */
const RADIUS_NM = 200;
const POLL_MS = 20000;   // refetch at least this often while the tab is visible
const MOVE_DEG = 5;      // re-center the query once the view has drifted this far
const TILE_DEG = RADIUS_NM / 60;  // 1 nautical mile = 1 arcminute, exactly
const MAX_TILES = 9;              // courtesy cap: more tiles = more adsb.fi round trips per refresh

// adsb.fi's point+radius query only ever covers one RADIUS_NM circle. When the globe is zoomed out
// far enough that the visible cap is bigger than that single circle, add a ring of overlapping
// tiles around the view center so the extra screen area still shows real aircraft instead of empty
// ocean. Still not "every plane on Earth at once" -- a full hemisphere would need far more than
// MAX_TILES circles -- just wider coverage of whatever's actually on screen.
function visibleRadiusDeg() {
  const half = Math.min(G.width, G.height) / 2 / G.Rcss; // orthographic projection, same math as G.pick()
  return Math.asin(Math.min(1, half)) / D2R;
}
function destPoint(lat, lon, distNm, bearingDeg) {
  const R_NM = 3440.065, d = distNm / R_NM, brng = bearingDeg * D2R;
  const la1 = lat * D2R, lo1 = lon * D2R;
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(brng));
  const lo2 = lo1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return { lat: la2 / D2R, lon: ((lo2 / D2R + 540) % 360) - 180 };
}
function tilePoints(lat, lon) {
  if (visibleRadiusDeg() <= TILE_DEG * 1.1) return [{lat, lon}]; // one tile already covers the view
  const pts = [{lat, lon}], ringNm = RADIUS_NM * 1.7; // slight overlap so the ring has no gaps
  for (let i = 0; i < MAX_TILES - 1; i++) pts.push(destPoint(lat, lon, ringNm, i * (360 / (MAX_TILES - 1))));
  return pts;
}

/* ---------- DRAW AREA: query a user-picked region instead of the view center ----------
   adsb.fi still only answers point+radius, so a drawn box becomes a grid of overlapping tiles
   clipped to the box afterwards (tiles are circles, so they poke out past straight box edges).
   MAX_BOX_TILES is higher than the view-center ring's MAX_TILES because this only fires once per
   draw (and on the regular POLL_MS cadence after), not every time the view drifts. */
const MAX_BOX_TILES = 16;
let boxActive = null; // {minLat,maxLat,minLon,maxLon} or null
let boxLine = null, boxMat = null;

function boxTilePoints(b) {
  const latSpan = Math.max(b.maxLat - b.minLat, 0.01), lonSpan = Math.max(b.maxLon - b.minLon, 0.01);
  const cosLat = Math.max(0.2, Math.cos(((b.minLat + b.maxLat) / 2) * D2R)); // longitude degrees shrink away from the equator
  let latStep = Math.max(TILE_DEG * 1.4, latSpan / 3), lonStep = Math.max(TILE_DEG * 1.4 / cosLat, lonSpan / 3);
  let nLat = Math.max(1, Math.round(latSpan / latStep) + 1), nLon = Math.max(1, Math.round(lonSpan / lonStep) + 1);
  while (nLat * nLon > MAX_BOX_TILES) { // grid's too fine for the courtesy cap -- spread tiles further apart
    latStep *= 1.3; lonStep *= 1.3;
    nLat = Math.max(1, Math.round(latSpan / latStep) + 1); nLon = Math.max(1, Math.round(lonSpan / lonStep) + 1);
  }
  const pts = [];
  for (let i = 0; i < nLat; i++) {
    const lat = nLat === 1 ? (b.minLat + b.maxLat) / 2 : b.minLat + (latSpan * i) / (nLat - 1);
    for (let j = 0; j < nLon; j++) {
      const lon = nLon === 1 ? (b.minLon + b.maxLon) / 2 : b.minLon + (lonSpan * j) / (nLon - 1);
      pts.push({lat, lon});
    }
  }
  const distNm = Math.min(250, Math.max(25, Math.max(latStep, lonStep * cosLat) * 60 * 0.75));
  return {pts, distNm};
}

// draws the committed box as a line on the sphere itself (not a screen div), so it stays over the
// right patch of Earth as the globe rotates -- same technique earth-body.js uses for coastlines.
function setBoxOutline(b) {
  if (boxLine) { G.globe.remove(boxLine); boxLine = null; }
  if (!b) return;
  if (!boxMat) boxMat = G.lineMaterial(0x5fd8ff, 2, {depthTest: false});
  const ring = {type: "LineString", coordinates: [
    [b.minLon, b.minLat], [b.maxLon, b.minLat], [b.maxLon, b.maxLat], [b.minLon, b.maxLat], [b.minLon, b.minLat],
  ]};
  boxLine = G.addLines(ring, boxMat, {order: 6});
}

const canvas = $("planes"), ctx = canvas.getContext("2d");
function resizePlanes() {
  canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
resizePlanes(); addEventListener("resize", resizePlanes);

let aircraft = [], fetchedAt = 0, loading = false, selected = null, tilesUsed = 1;

async function refresh() {
  if (loading || document.hidden) return;
  loading = true;
  refreshPrev = aircraft;
  try {
    let list, t, pts;
    if (boxActive) {
      const tiled = boxTilePoints(boxActive);
      pts = tiled.pts;
      // tiles are circles poking out past the box's straight edges -- clip back down to the box itself
      const box = boxActive, inBox = l => l.filter(a => a.lat >= box.minLat && a.lat <= box.maxLat
        && a.lon >= box.minLon && a.lon <= box.maxLon);
      refreshPrev = inBox(refreshPrev); // planes outside a newly drawn box shouldn't linger while it loads
      const res = await fetchFlightsTiles(pts, tiled.distNm, p => showPartial(inBox(p.list), p, pts.length));
      t = res.t; list = inBox(res.list);
    } else {
      pts = tilePoints(G.view.lat, G.view.lon);
      const res = await fetchFlightsTiles(pts, RADIUS_NM, p => showPartial(p.list, p, pts.length));
      t = res.t; list = res.list;
    }
    aircraft = list; fetchedAt = t; tilesUsed = pts.length;
    $("stCountSub").dataset.loading = "";
    if (selected) { selected = aircraft.find(a => a.hex === selected.hex) || null; renderCard(); }
    updateStats();
  } catch (e) {
    console.warn("flights:", e);
    $("stAge").textContent = "—"; $("stAge").title = e.message || "";
  } finally {
    loading = false;
  }
}
// draw planes tile by tile while a refresh is still running (each tile is ~1.1 s apart, see api.js)
// keeps the previous refresh's planes (by hex) until their tile is re-fetched, so a poll doesn't blank
// most of the globe for the ~10 s a full refresh takes; the final result replaces them entirely
let refreshPrev = [];
function showPartial(list, p, n) {
  const seen = new Set(list.map(a => a.hex));
  aircraft = p.done < p.total ? list.concat(refreshPrev.filter(a => !seen.has(a.hex))) : list; fetchedAt = p.t; tilesUsed = n;
  if (selected) { selected = aircraft.find(a => a.hex === selected.hex) || selected; renderCard(); }
  $("stCountSub").dataset.loading = p.done < p.total ? `loading ${p.done}/${p.total}` : "";
  updateStats();
}
let refreshTimer = null;
const scheduleRefresh = delay => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, delay); };

// refetch when the view has moved since the last query -- checked only right as a drag/zoom/fly
// *ends* (the falling edge of interacting()), not continuously, so the auto-spin above never triggers
// a refetch on its own: only an actual user-driven move does, keeping the data-efficiency guarantee.
// Skipped while a box is active: that query is tied to the drawn region, not wherever the camera
// happens to be looking, so just rotating to look at the box shouldn't trigger a re-query.
let lastQueried = {lat: G.view.lat, lon: G.view.lon}, wasInteracting = false;
G.onFrame(() => {
  const now = G.interacting();
  if (wasInteracting && !now && !boxActive) {
    const d = Math.hypot(G.view.lat - lastQueried.lat, ((G.view.lon - lastQueried.lon + 540) % 360) - 180);
    if (d > MOVE_DEG) { lastQueried = {lat: G.view.lat, lon: G.view.lon}; scheduleRefresh(700); }
  }
  wasInteracting = now;
});
setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

function updateStats() {
  $("stCount").textContent = fmt(aircraft.length);
  $("stCountSub").textContent = boxActive ? "in drawn area"
    : tilesUsed > 1 ? `within ${tilesUsed} tiled areas` : `within ${RADIUS_NM} nmi`;
  if ($("stCountSub").dataset.loading) $("stCountSub").textContent += ` · ${$("stCountSub").dataset.loading}`;
  if (aircraft.length) {
    const fastest = aircraft.reduce((b, a) => (a.spd || 0) > (b.spd || 0) ? a : b);
    const altOf = a => a.alt === "ground" ? -1 : (a.alt ?? -1);
    const highest = aircraft.reduce((b, a) => altOf(a) > altOf(b) ? a : b);
    $("stFast").textContent = fastest.spd != null ? Math.round(fastest.spd * 1.852) : "—";
    $("stFastSub").textContent = "km/h" + (fastest.call ? ` · ${fastest.call.trim()}` : "");
    $("stHigh").textContent = altOf(highest) > 0 ? fmt(highest.alt) : "—";
    $("stHighSub").textContent = "ft" + (highest.call ? ` · ${highest.call.trim()}` : "");
  } else {
    $("stFast").textContent = "—"; $("stFastSub").textContent = "";
    $("stHigh").textContent = "—"; $("stHighSub").textContent = "";
  }
}
setInterval(() => {
  if (!fetchedAt) { $("stAge").textContent = "—"; return; }
  const s = Math.round((Date.now() - fetchedAt) / 1000);
  $("stAge").textContent = s < 2 ? "just now" : `${s}s ago`;
}, 1000);

/* ---------- draw markers: an airplane silhouette (fuselage/wings/tail), rotated to heading,
   coloured like FlightRadar24's own markers ---------- */
function planeGlyph(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * .16, -s * .55); ctx.lineTo(s * .16, s * .05);
  ctx.lineTo(s, s * .42); ctx.lineTo(s * .16, s * .28);
  ctx.lineTo(s * .16, s * .7); ctx.lineTo(s * .46, s * .92);
  ctx.lineTo(s * .09, s * .8); ctx.lineTo(s * .09, s);
  ctx.lineTo(-s * .09, s); ctx.lineTo(-s * .09, s * .8);
  ctx.lineTo(-s * .46, s * .92); ctx.lineTo(-s * .16, s * .7);
  ctx.lineTo(-s * .16, s * .28); ctx.lineTo(-s, s * .42);
  ctx.lineTo(-s * .16, s * .05); ctx.lineTo(-s * .16, -s * .55);
  ctx.closePath();
}
G.onFrame(() => {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const a of aircraft) {
    const p = G.project(a.lon, a.lat);
    a._sx = p.x; a._sy = p.y; a._vis = p.z > 0.05;
    if (!a._vis) continue;
    const sel = selected && selected.hex === a.hex;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (a.hdg != null) ctx.rotate(a.hdg * D2R);
    planeGlyph(ctx, sel ? 15 : 12);
    ctx.fillStyle = sel ? "#fff" : "#ffcc2b";
    ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(20,20,10,.55)"; ctx.stroke();
    ctx.restore();
    if (sel) {
      ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 18, 0, Math.PI * 2); ctx.stroke();
    }
  }
});

/* ---------- click a plane: probe card (same markup/classes as the Explore/Weather pages) ---------- */
function renderCard() {
  if (!selected) { $("probe").style.display = "none"; return; }
  const a = selected;
  const altTxt = a.alt === "ground" ? "On ground" : (a.alt != null ? `${fmt(a.alt)} ft` : "—");
  const spdTxt = a.spd != null ? `${Math.round(a.spd * 1.852)} km/h` : "—";
  const hdgTxt = a.hdg != null ? `${Math.round(a.hdg)}°` : "—";
  $("probeCard").innerHTML = `<div class="pc-h"><span>${esc((a.call || "").trim() || a.reg || a.hex.toUpperCase())}</span><button class="pc-x" id="pcX">×</button></div>
    <div class="pc-t">${esc(a.desc || a.type || "Aircraft")}${a.reg ? ` · ${esc(a.reg)}` : ""}</div>
    <div class="pc-r"><span class="mono">ALTITUDE</span><b>${altTxt}</b></div>
    <div class="pc-r"><span class="mono">SPEED</span><b>${spdTxt}</b></div>
    <div class="pc-r"><span class="mono">HEADING</span><b>${hdgTxt}</b></div>
    <div class="pc-f">ICAO24 ${esc(a.hex.toUpperCase())} · <a href="https://globe.adsb.fi/?icao=${encodeURIComponent(a.hex)}" target="_blank" rel="noopener">adsb.fi ↗</a></div>`;
  $("pcX").onclick = () => { selected = null; $("probe").style.display = "none"; };
  $("probe").style.display = "block";
}
G.onClick((ll, e) => {
  let best = null, bestD2 = 20 * 20; // pick radius, matched to the bigger icon size
  for (const a of aircraft) {
    if (!a._vis) continue;
    const dx = a._sx - e.clientX, dy = a._sy - e.clientY, d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = a; }
  }
  selected = best; renderCard();
});
G.onFrame(() => {
  if (!selected) return;
  const p = G.project(selected.lon, selected.lat), el = $("probe");
  el.style.transform = `translate(${p.x}px,${p.y}px)`;
  el.style.opacity = p.z > 0.05 ? 1 : 0;
});

/* ---------- DRAW AREA UI: arm the tool, drag a screen rectangle, convert it to a lat/lon box ---------- */
const drawBtn = $("drawArea"), boxOverlay = $("boxOverlay"), boxRectEl = $("boxRect");
let boxMode = false, boxStart = null;

function setDrawBtn(text, on) { drawBtn.textContent = text; drawBtn.classList.toggle("on", on); }
function armBox(on) {
  boxMode = on; boxOverlay.classList.toggle("on", on);
  setDrawBtn(on ? "▭ DRAG ON GLOBE…" : "▭ DRAW AREA", on);
}
function updateBoxRect(a, b) {
  boxRectEl.style.left = `${Math.min(a.x, b.x)}px`; boxRectEl.style.top = `${Math.min(a.y, b.y)}px`;
  boxRectEl.style.width = `${Math.abs(a.x - b.x)}px`; boxRectEl.style.height = `${Math.abs(a.y - b.y)}px`;
}
function clearBox() {
  boxActive = null; setBoxOutline(null);
  drawBtn.title = "Drag a box on the globe to see aircraft only in that area";
  scheduleRefresh(0);
}

drawBtn.onclick = () => {
  if (boxActive) { clearBox(); armBox(false); return; } // a box is showing -- clear it instead of drawing another
  armBox(!boxMode);
};
boxOverlay.addEventListener("pointerdown", e => {
  if (!boxMode) return;
  boxStart = {x: e.clientX, y: e.clientY};
  boxRectEl.style.display = "block"; updateBoxRect(boxStart, boxStart);
});
boxOverlay.addEventListener("pointermove", e => {
  if (!boxMode || !boxStart) return;
  updateBoxRect(boxStart, {x: e.clientX, y: e.clientY});
});
boxOverlay.addEventListener("pointerup", e => {
  if (!boxMode || !boxStart) return;
  const end = {x: e.clientX, y: e.clientY}, start = boxStart;
  boxStart = null; boxRectEl.style.display = "none"; armBox(false);
  if (Math.hypot(end.x - start.x, end.y - start.y) < 20) return; // too small to be a deliberate drag
  // sample all four screen corners -- G.pick() returns null for any corner that lands off the sphere
  const corners = [
    G.pick(start.x, start.y), G.pick(end.x, start.y), G.pick(end.x, end.y), G.pick(start.x, end.y),
  ].filter(Boolean);
  if (corners.length < 2) return; // box was drawn almost entirely off the globe
  const lats = corners.map(c => c[1]), lons = corners.map(c => c[0]);
  boxActive = {minLat: Math.min(...lats), maxLat: Math.max(...lats), minLon: Math.min(...lons), maxLon: Math.max(...lons)};
  setBoxOutline(boxActive);
  drawBtn.title = "Clear the drawn area and go back to the view-center query";
  scheduleRefresh(0);
});
addEventListener("keydown", e => { if (e.key === "Escape" && boxMode) { boxStart = null; boxRectEl.style.display = "none"; armBox(false); } });

refresh();
