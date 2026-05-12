/**
 * Proxy geocode search (OpenStreetMap Nominatim) with a proper User-Agent.
 * Keeps keys off the client and respects Nominatim usage expectations better than browser calls.
 */
const { sendSuccess } = require("../utils/apiResponse");

async function search(req, res) {
  try {
    const q = String(req.query.q ?? "").trim();
    if (!q || q.length > 240) {
      return sendSuccess(res, 200, { places: [] });
    }

    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "json");
    url.searchParams.set("q", q);
    url.searchParams.set("limit", "8");
    url.searchParams.set("countrycodes", "in");
    url.searchParams.set("addressdetails", "0");

    const r = await fetch(url.toString(), {
      headers: {
        "User-Agent": "ZiphomzListings/1.0 (property listing geocode)",
        "Accept-Language": "en",
        Accept: "application/json",
      },
    });

    if (!r.ok) {
      return sendSuccess(res, 200, { places: [] });
    }

    const rows = await r.json();
    const places = Array.isArray(rows)
      ? rows
          .map((x) => ({
            lat: Number(x.lat),
            lon: Number(x.lon),
            label: String(x.display_name || "").slice(0, 220),
          }))
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
          .filter((p) => !(p.lat === 0 && p.lon === 0))
      : [];

    return sendSuccess(res, 200, { places });
  } catch (err) {
    console.error("geocode search error", err);
    return sendSuccess(res, 200, { places: [] });
  }
}

module.exports = { search };
