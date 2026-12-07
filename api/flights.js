// Vercel serverless function -- proxies live aircraft positions from OpenSky Network's free, keyless
// public REST API (https://opensky-network.org). Needed because OpenSky sends
// `Access-Control-Allow-Origin: https://opensky-network.org` (checked directly: it's locked to their
// own site), so the browser can't call it on its own. Raw fetch, no SDK, no npm dependency -- same
// shape as api/chat.js.
//
// Switched here from adsb.fi (log.md, 2026-12-06/07): adsb.fi only offers a point+radius query, so
// "planes everywhere on the globe" meant either a small area at a time or tiling many requests against
// its 1 req/s limit. OpenSky's /states/all has no location parameter at all -- one request returns
// EVERY aircraft it's currently tracking worldwide (confirmed directly: ~5,800 aircraft in one call).
//
// OpenSky's terms (openskynetwork.github.io/opensky-api, opensky-network.org/about/terms-of-use):
// personal/research/educational use is fine without permission; commercial use needs a licence from
// OpenSky. Attribution is required wherever the data is shown: "Source: The OpenSky Network,
// https://opensky-network.org" (done in flights.html's credit line).
//
// Budget: the anonymous tier gets ~400 request credits/day, and a whole-world /states/all query costs
// ~5 of them (confirmed directly via the X-Rate-Limit-Remaining response header) -- about 80 calls/day.
// This function shares ONE cached response across every visitor (not keyed per location, unlike the
// old adsb.fi version, since this is now a single global dataset everyone sees the same copy of), with
// a cache lifetime long enough that even with many visitors polling, real calls to OpenSky stay far
// under that daily budget.

const CACHE_TTL_MS = 20 * 60 * 1000; // 20 min -- matches the client's own "every 15-20 min" poll
const MAX_AIRCRAFT = 4000;           // payload/render cap; a full world snapshot can run ~5,000-9,000

let cache = null; // {time, body} -- one shared entry, not per-location (there's no location parameter)

const M_TO_FT = 1 / 0.3048, MS_TO_KT = 1 / 0.514444;

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (cache && Date.now() - cache.time < CACHE_TTL_MS) {
    res.status(200).json(cache.body);
    return;
  }

  try {
    const r = await fetch("https://opensky-network.org/api/states/all", { headers: { accept: "application/json" } });
    if (!r.ok) {
      res.status(r.status === 429 ? 429 : 502).json({ error: `OpenSky returned HTTP ${r.status}` });
      return;
    }
    const data = await r.json();
    // each state is a fixed-position array, not an object -- see the field list in OpenSky's REST docs
    const aircraft = (Array.isArray(data.states) ? data.states : [])
      .filter(s => Number.isFinite(s[5]) && Number.isFinite(s[6])) // 5=lon, 6=lat
      .slice(0, MAX_AIRCRAFT)
      .map(s => {
        const [hex, callsign, country, , , lon, lat, baroAlt, onGround, velocity, track, , , geoAlt] = s;
        const altM = baroAlt ?? geoAlt;
        return {
          hex,
          call: (callsign || "").trim() || null,
          country: country || null,
          lat, lon,
          alt: onGround ? "ground" : (Number.isFinite(altM) ? Math.round(altM * M_TO_FT) : null),
          spd: Number.isFinite(velocity) ? velocity * MS_TO_KT : null, // knots, same unit the client already converts from
          hdg: Number.isFinite(track) ? track : null,
        };
      });
    const body = { t: Date.now(), aircraft };
    cache = { time: Date.now(), body };
    res.status(200).json(body);
  } catch (err) {
    res.status(502).json({ error: "Could not reach OpenSky." });
  }
};
