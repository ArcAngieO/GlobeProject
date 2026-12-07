// Thin client for our own /api/flights proxy (see api/flights.js), which fronts OpenSky Network's
// free, keyless public /states/all endpoint -- a single worldwide snapshot, no location parameter.
// OpenSky itself sends CORS headers locked to its own site (checked directly), so the browser can't
// call it on its own -- hence the proxy.
export async function fetchFlights() {
  const res = await fetch("/api/flights");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { t: data.t || Date.now(), list: Array.isArray(data.aircraft) ? data.aircraft : [] };
}
