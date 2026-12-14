// Thin client for our own /api/flights proxy (see api/flights.js), which fronts adsb.fi's free,
// keyless public ADS-B API. adsb.fi itself sends no CORS headers (checked directly), so the browser
// can't call it on its own -- hence the proxy.
export async function fetchFlights(lat, lon, dist) {
  const res = await fetch(`/api/flights?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&dist=${dist}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { t: data.t || Date.now(), list: Array.isArray(data.aircraft) ? data.aircraft : [] };
}

// adsb.fi has no global/bounding-box endpoint (see api/flights.js's own header comment), so wider
// coverage means several point+radius tiles instead of one. Fired sequentially with a short gap
// between each -- not Promise.all -- because api/flights.js's upstream cache is per-instance, not
// shared across concurrent Vercel invocations, so simultaneous tiles could each miss the cache and
// fire their own adsb.fi request at once, breaching its 1 request/second courtesy limit. Dedupes by
// hex since neighbouring tiles overlap on purpose (see tilePoints() in main.js).
// The gap is TILE_GAP_MS (just over adsb.fi's 1 request/second), not the 150 ms it used to be: at
// 150 ms a 9-tile refresh hit adsb.fi ~6 times a second and some tiles came back HTTP 429 (seen on
// the live site, log.md entry 44). A tile refused with 429 is retried once after RETRY_MS. Because
// a full refresh now takes ~10 s, onProgress(partial) is called after every tile so the page can draw
// planes as they arrive instead of waiting for the last tile.
const TILE_GAP_MS = 1100, RETRY_MS = 2000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function fetchFlightsTiles(points, dist, onProgress) {
  const byHex = new Map();
  let t = 0, failed = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) await sleep(TILE_GAP_MS);
    let tile = null;
    for (let attempt = 0; attempt < 2 && !tile; attempt++) {
      try {
        tile = await fetchFlights(points[i].lat, points[i].lon, dist);
      } catch (e) {
        if (attempt === 0 && /429/.test(e.message)) { await sleep(RETRY_MS); continue; }
        console.warn("flights tile:", e); // one bad tile shouldn't blank the rest of the globe
        break;
      }
    }
    if (tile) {
      t = Math.max(t, tile.t);
      for (const a of tile.list) byHex.set(a.hex, a);
    } else failed++;
    if (onProgress) onProgress({ t: t || Date.now(), list: [...byHex.values()], done: i + 1, total: points.length, failed });
  }
  return { t: t || Date.now(), list: [...byHex.values()], failed };
}
