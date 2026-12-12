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

/* ---------- globe (central Europe: busy airspace, a good first view) ---------- */
const G = createGlobe($("globe"), {lon: 8, lat: 48, zmax: 20});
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
  try {
    const pts = tilePoints(G.view.lat, G.view.lon);
    const {t, list} = await fetchFlightsTiles(pts, RADIUS_NM);
    aircraft = list; fetchedAt = t; tilesUsed = pts.length;
    if (selected) { selected = aircraft.find(a => a.hex === selected.hex) || null; renderCard(); }
    updateStats();
  } catch (e) {
    console.warn("flights:", e);
    $("stAge").textContent = "—"; $("stAge").title = e.message || "";
  } finally {
    loading = false;
  }
}
let refreshTimer = null;
const scheduleRefresh = delay => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, delay); };

// refetch when the view has moved since the last query -- checked only right as a drag/zoom/fly
// *ends* (the falling edge of interacting()), not continuously, so the auto-spin above never triggers
// a refetch on its own: only an actual user-driven move does, keeping the data-efficiency guarantee.
let lastQueried = {lat: G.view.lat, lon: G.view.lon}, wasInteracting = false;
G.onFrame(() => {
  const now = G.interacting();
  if (wasInteracting && !now) {
    const d = Math.hypot(G.view.lat - lastQueried.lat, ((G.view.lon - lastQueried.lon + 540) % 360) - 180);
    if (d > MOVE_DEG) { lastQueried = {lat: G.view.lat, lon: G.view.lon}; scheduleRefresh(700); }
  }
  wasInteracting = now;
});
setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

function updateStats() {
  $("stCount").textContent = fmt(aircraft.length);
  $("stCountSub").textContent = tilesUsed > 1 ? `within ${tilesUsed} tiled areas` : `within ${RADIUS_NM} nmi`;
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

refresh();
