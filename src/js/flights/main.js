// flights.html: live aircraft positions from OpenSky Network's free public /states/all feed (proxied
// through api/flights.js, since OpenSky sends CORS headers locked to its own site). One request
// returns every aircraft it's tracking worldwide (confirmed directly: ~5,800 at once), so the globe
// shows traffic everywhere rather than one area at a time -- the trade-off (see log.md) is the
// anonymous tier's daily request budget, so this only needs to refresh every 15-20 minutes, not live
// to the second.
import {createGlobe, D2R} from "../globe-core.js";
import {createEarthBody} from "../earth-body.js";
import {fetchFlights} from "./api.js";

const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en-US");
// aircraft fields come from OpenSky via our proxy -- untrusted, same as any external text inserted as
// HTML elsewhere in the project (see app.js's renderReply()/esc())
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

/* ---------- live aircraft: fetch (worldwide, no location needed) + draw ---------- */
const POLL_MS = 18 * 60 * 1000; // 18 min: inside the "every 15-20 min" the free tier's daily budget needs
const canvas = $("planes"), ctx = canvas.getContext("2d");
function resizePlanes() {
  canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
resizePlanes(); addEventListener("resize", resizePlanes);

let aircraft = [], fetchedAt = 0, loading = false, selected = null;

async function refresh() {
  if (loading || document.hidden) return;
  loading = true;
  try {
    const {t, list} = await fetchFlights();
    aircraft = list; fetchedAt = t;
    if (selected) { selected = aircraft.find(a => a.hex === selected.hex) || null; renderCard(); }
    updateStats();
  } catch (e) {
    console.warn("flights:", e);
    $("stAge").textContent = "—"; $("stAge").title = e.message || "";
  } finally {
    loading = false;
  }
}
setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
// a fresh tab that's been hidden a while (e.g. a backgrounded browser tab) catches up once it's shown
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - fetchedAt > POLL_MS) refresh(); });

function updateStats() {
  $("stCount").textContent = fmt(aircraft.length);
  $("stCountSub").textContent = "live snapshot";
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
  const m = Math.floor((Date.now() - fetchedAt) / 60000), s = Math.round((Date.now() - fetchedAt) / 1000);
  $("stAge").textContent = s < 60 ? `${s}s ago` : `${m}m ago`;
}, 1000);

/* ---------- draw markers: an airplane silhouette (fuselage/wings/tail), rotated to heading,
   coloured like FlightRadar24's own markers. With potentially thousands on screen at once (a
   worldwide snapshot), overview zoom draws a cheap dot per plane instead of the full glyph -- same
   level-of-detail idea earth-body.js already uses for the land dots vs. the halftone fill. ---------- */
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
const DETAIL_ZOOM = 2; // matches earth-body.js's own dot-cloud -> halftone-fill transition
G.onFrame(() => {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const detailed = G.view.z > DETAIL_ZOOM;
  for (const a of aircraft) {
    const p = G.project(a.lon, a.lat);
    a._sx = p.x; a._sy = p.y; a._vis = p.z > 0.05;
    if (!a._vis) continue;
    const sel = selected && selected.hex === a.hex;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (detailed || sel) {
      if (a.hdg != null) ctx.rotate(a.hdg * D2R);
      planeGlyph(ctx, sel ? 15 : 12);
      ctx.fillStyle = sel ? "#fff" : "#ffcc2b";
      ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(20,20,10,.55)"; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fillStyle = "#ffcc2b"; ctx.fill();
    }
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
  $("probeCard").innerHTML = `<div class="pc-h"><span>${esc((a.call || "").trim() || a.hex.toUpperCase())}</span><button class="pc-x" id="pcX">×</button></div>
    <div class="pc-t">${a.country ? esc(a.country) : "Aircraft"}</div>
    <div class="pc-r"><span class="mono">ALTITUDE</span><b>${altTxt}</b></div>
    <div class="pc-r"><span class="mono">SPEED</span><b>${spdTxt}</b></div>
    <div class="pc-r"><span class="mono">HEADING</span><b>${hdgTxt}</b></div>
    <div class="pc-f">ICAO24 ${esc(a.hex.toUpperCase())} · <a href="https://opensky-network.org" target="_blank" rel="noopener">The OpenSky Network ↗</a></div>`;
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
