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
export async function fetchFlightsTiles(points, dist) {
  const byHex = new Map();
  let t = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) await new Promise(r => setTimeout(r, 150));
    try {
      const tile = await fetchFlights(points[i].lat, points[i].lon, dist);
      t = Math.max(t, tile.t);
      for (const a of tile.list) byHex.set(a.hex, a);
    } catch (e) {
      console.warn("flights tile:", e); // one bad tile shouldn't blank the rest of the globe
    }
  }
  return { t: t || Date.now(), list: [...byHex.values()] };
}
