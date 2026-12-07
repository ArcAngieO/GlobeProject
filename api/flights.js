// Vercel serverless function — proxies live aircraft positions from adsb.fi's free, keyless public
// ADS-B API (https://github.com/adsbfi/opendata). Needed because adsb.fi sends no CORS headers (checked
// directly: a cross-origin fetch gets no Access-Control-Allow-Origin at all), so the browser can't call
// it on its own. Raw fetch, no SDK, no npm dependency -- same shape as api/chat.js.
//
// Reverted here from OpenSky Network (log.md, 2026-12-07): OpenSky's /states/all does return the whole
// world in one request, but it blocks requests from AWS and other cloud "hyperscaler" IP ranges as an
// anti-abuse measure, and Vercel's serverless functions run on AWS -- confirmed directly: the deployed
// function failed to reach OpenSky every time, while the same endpoint worked fine called from
// elsewhere. adsb.fi has no such block, so this is back to it.
//
// adsb.fi's own terms (github.com/adsbfi/opendata): personal/non-commercial use only, public endpoints
// rate-limited to 1 request/second, and "you must cite adsb.fi and include a link to our home page"
// (done in flights.html's credit line and in each aircraft's info card, which links to adsb.fi's own
// public globe for that aircraft).
//
// Efficiency (the point of this whole function): one query is a single point + radius (adsb.fi has no
// bounding-box/global endpoint for public use), the response is trimmed to the few fields the globe
// actually draws, and a short in-memory cache means several browsers (or the same browser polling)
// asking about roughly the same area within CACHE_TTL_MS share one upstream fetch instead of each
// making their own -- which also keeps us well under adsb.fi's 1 req/s cap.

const MAX_DIST = 250;        // nmi -- adsb.fi's own documented ceiling for /v3/lat/.../lon/.../dist/...
const CACHE_TTL_MS = 15000;  // matches the client's own minimum poll interval (src/js/flights/main.js)
const GRID = 1;              // degrees -- query points this close round to the same cache entry
const MAX_AIRCRAFT = 300;    // payload cap; a 250 nmi radius over a busy hub can return more than this

const cache = new Map(); // key "lat,lon,dist" -> {time, body}

function clampNum(x, lo, hi, dflt) {
  const n = Number(x);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const lat = clampNum(req.query.lat, -90, 90, null);
  const lon = clampNum(req.query.lon, -180, 180, null);
  const dist = Math.round(clampNum(req.query.dist, 10, MAX_DIST, 200));
  if (lat == null || lon == null) {
    res.status(400).json({ error: "Missing lat/lon." });
    return;
  }

  // round to a coarse grid so nearby browsers (or the same one, polling) share one cached fetch
  const gLat = (Math.round(lat / GRID) * GRID).toFixed(1);
  const gLon = (Math.round(lon / GRID) * GRID).toFixed(1);
  const key = `${gLat},${gLon},${dist}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < CACHE_TTL_MS) {
    res.status(200).json(hit.body);
    return;
  }

  try {
    const r = await fetch(`https://opendata.adsb.fi/api/v3/lat/${gLat}/lon/${gLon}/dist/${dist}`, {
      headers: { accept: "application/json" },
    });
    if (!r.ok) {
      res.status(r.status === 429 ? 429 : 502).json({ error: `adsb.fi returned HTTP ${r.status}` });
      return;
    }
    const data = await r.json();
    const aircraft = (Array.isArray(data.ac) ? data.ac : [])
      .filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lon))
      .slice(0, MAX_AIRCRAFT)
      .map(a => ({
        hex: a.hex,
        call: (a.flight || "").trim() || null,
        reg: a.r || null,
        type: a.t || null,
        desc: a.desc || null,
        lat: a.lat,
        lon: a.lon,
        alt: a.alt_baro === "ground" ? "ground" : (Number.isFinite(a.alt_baro) ? a.alt_baro : null),
        spd: Number.isFinite(a.gs) ? a.gs : null,       // knots
        hdg: Number.isFinite(a.track) ? a.track : (Number.isFinite(a.true_heading) ? a.true_heading : null),
      }));
    const body = { t: Date.now(), aircraft };
    cache.set(key, { time: Date.now(), body });
    if (cache.size > 500) { // this instance has cached a lot of distinct areas -- drop the stalest
      let oldestKey = null, oldestTime = Infinity;
      for (const [k, v] of cache) if (v.time < oldestTime) { oldestTime = v.time; oldestKey = k; }
      if (oldestKey) cache.delete(oldestKey);
    }
    res.status(200).json(body);
  } catch (err) {
    res.status(502).json({ error: "Could not reach adsb.fi." });
  }
};
