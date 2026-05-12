const propertyValueModel = require("../models/propertyValueModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const ALLOWED_TYPES = new Set(["flat", "house", "villa", "plot", "builder_floor", "pg"]);
const ALLOWED_UNITS = new Set(["sqft", "sqm", "sqyd"]);

function toNum(raw) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function toInt(raw) {
  const n = parseInt(String(raw ?? ""), 10);
  return Number.isFinite(n) ? n : null;
}

function normalizeQuery(body) {
  const b = body ?? {};
  const city = b.city != null && String(b.city).trim() ? String(b.city).trim() : "";
  const locality = b.locality != null && String(b.locality).trim() ? String(b.locality).trim() : "";

  const typeRaw = b.type != null ? String(b.type).trim().toLowerCase() : "";
  const type = typeRaw && ALLOWED_TYPES.has(typeRaw) ? typeRaw : "";

  const bhk = b.bhk != null && String(b.bhk).trim() !== "" ? toInt(b.bhk) : null;
  const area = toNum(b.area);
  const unitRaw = b.area_unit != null ? String(b.area_unit).trim().toLowerCase() : "sqft";
  const area_unit = ALLOWED_UNITS.has(unitRaw) ? unitRaw : "sqft";

  const address = b.address != null && String(b.address).trim() ? String(b.address).trim() : "";

  return { city, locality, type, bhk, area, area_unit, address };
}

function areaToSqft(area, unit) {
  if (area == null) return null;
  if (unit === "sqft") return area;
  if (unit === "sqm") return area * 10.7639;
  if (unit === "sqyd") return area * 9.0;
  return area;
}

function confidenceFromComps(comps) {
  if (comps >= 25) return 85;
  if (comps >= 12) return 75;
  if (comps >= 6) return 65;
  if (comps >= 3) return 55;
  if (comps >= 1) return 45;
  return 30;
}

function roundTo(n, step) {
  const s = step || 1;
  return Math.round(n / s) * s;
}

/**
 * POST /api/property-value/quote (public)
 * Body: { address?, city?, locality?, type?, bhk?, area, area_unit? }
 */
async function quote(req, res) {
  const q = normalizeQuery(req.body);
  if (!q.area || q.area <= 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "area is required");
  }

  const areaSqft = areaToSqft(q.area, q.area_unit);
  if (areaSqft == null || areaSqft <= 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid area");
  }

  // Try progressively broader comps.
  const attempts = [
    { city: q.city, locality: q.locality, type: q.type, bhk: q.bhk },
    { city: q.city, locality: "", type: q.type, bhk: q.bhk },
    { city: q.city, locality: "", type: q.type, bhk: null },
    { city: q.city, locality: "", type: "", bhk: null },
    { city: "", locality: "", type: q.type, bhk: null },
    { city: "", locality: "", type: "", bhk: null },
  ];

  let picked = null;
  for (const a of attempts) {
    const stats = await propertyValueModel.getComparableStats(a);
    if (stats.avgPpu != null && stats.avgPpu > 0 && stats.comps >= 3) {
      picked = { ...stats, basis: a };
      break;
    }
    if (!picked && stats.avgPpu != null && stats.avgPpu > 0 && stats.comps > 0) {
      // Keep best-effort fallback in case we never hit comps>=3.
      picked = { ...stats, basis: a };
    }
  }

  if (!picked || picked.avgPpu == null || picked.avgPpu <= 0) {
    return sendError(res, 404, "INSUFFICIENT_DATA", "not enough market data to estimate yet");
  }

  const base = picked.avgPpu * areaSqft;
  const comps = picked.comps;

  // Range width: wider when comps are low, narrower when comps are high.
  const widthPct = comps >= 25 ? 0.08 : comps >= 12 ? 0.1 : comps >= 6 ? 0.12 : comps >= 3 ? 0.15 : 0.2;
  const min = Math.max(0, base * (1 - widthPct));
  const max = Math.max(min, base * (1 + widthPct));

  const confidence = confidenceFromComps(comps);

  const payload = {
    query: q,
    estimated_min: roundTo(min, 10000),
    estimated_max: roundTo(max, 10000),
    confidence,
    comps_count: comps,
    notes:
      comps >= 3
        ? "Estimate based on comparable approved listings."
        : "Estimate based on limited comparable data (low confidence).",
    basis: picked.basis,
  };

  return sendSuccess(res, 200, payload);
}

/**
 * POST /api/property-value/quotes (auth)
 * Saves a quote to user history.
 */
async function saveQuote(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  try {
    // Reuse quote logic by calling model with normalized query.
    const q = normalizeQuery(req.body);
    if (!q.area || q.area <= 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "area is required");
    }
    const areaSqft = areaToSqft(q.area, q.area_unit);
    if (areaSqft == null || areaSqft <= 0) {
      return sendError(res, 400, "VALIDATION_ERROR", "invalid area");
    }

    const attempts = [
      { city: q.city, locality: q.locality, type: q.type, bhk: q.bhk },
      { city: q.city, locality: "", type: q.type, bhk: q.bhk },
      { city: q.city, locality: "", type: q.type, bhk: null },
      { city: q.city, locality: "", type: "", bhk: null },
      { city: "", locality: "", type: q.type, bhk: null },
      { city: "", locality: "", type: "", bhk: null },
    ];

    let picked = null;
    for (const a of attempts) {
      const stats = await propertyValueModel.getComparableStats(a);
      if (stats.avgPpu != null && stats.avgPpu > 0 && stats.comps >= 3) {
        picked = { ...stats, basis: a };
        break;
      }
      if (!picked && stats.avgPpu != null && stats.avgPpu > 0 && stats.comps > 0) {
        picked = { ...stats, basis: a };
      }
    }
    if (!picked || picked.avgPpu == null || picked.avgPpu <= 0) {
      return sendError(res, 404, "INSUFFICIENT_DATA", "not enough market data to estimate yet");
    }

    const base = picked.avgPpu * areaSqft;
    const comps = picked.comps;
    const widthPct = comps >= 25 ? 0.08 : comps >= 12 ? 0.1 : comps >= 6 ? 0.12 : comps >= 3 ? 0.15 : 0.2;
    const min = Math.max(0, base * (1 - widthPct));
    const max = Math.max(min, base * (1 + widthPct));

    const confidence = confidenceFromComps(comps);
    const payload = {
      query: q,
      estimated_min: roundTo(min, 10000),
      estimated_max: roundTo(max, 10000),
      confidence,
      comps_count: comps,
      notes:
        comps >= 3
          ? "Estimate based on comparable approved listings."
          : "Estimate based on limited comparable data (low confidence).",
    };

    const id = await propertyValueModel.insertQuoteForUser(userId, payload);
    return sendSuccess(res, 201, { id, ...payload });
  } catch (err) {
    const code = err && err.code;
    if (code === "ER_NO_SUCH_TABLE") {
      return sendError(res, 503, "DATABASE_MIGRATION_REQUIRED", "run database migrations for property value quotes");
    }
    console.error("save quote error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not save quote");
  }
}

/**
 * GET /api/property-value/quotes (auth)
 */
async function history(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  try {
    const items = await propertyValueModel.listQuotesForUser(userId, req.query && req.query.limit);
    return sendSuccess(res, 200, { items });
  } catch (err) {
    const code = err && err.code;
    if (code === "ER_NO_SUCH_TABLE") {
      return sendError(res, 503, "DATABASE_MIGRATION_REQUIRED", "run database migrations for property value quotes");
    }
    console.error("history quotes error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not load quote history");
  }
}

module.exports = { quote, saveQuote, history };

