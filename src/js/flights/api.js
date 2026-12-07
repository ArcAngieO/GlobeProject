// Thin client for our own /api/flights proxy (see api/flights.js), which fronts adsb.fi's free,
// keyless public ADS-B API. adsb.fi itself sends no CORS headers (checked directly), so the browser
// can't call it on its own -- hence the proxy.
export async function fetchFlights(lat, lon, dist) {
  const res = await fetch(`/api/flights?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&dist=${dist}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { t: data.t || Date.now(), list: Array.isArray(data.aircraft) ? data.aircraft : [] };
}
