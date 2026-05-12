/**
 * When a listing becomes approved, notify users whose saved-search alerts match (best-effort).
 */
const propertyModel = require("../models/propertyModel");
const activityModel = require("../models/activityModel");
const userModel = require("../models/userModel");
const { sendEmailStub } = require("../utils/emailStub");

function normalizeMeta(raw) {
  if (raw == null) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const o = JSON.parse(raw);
      return typeof o === "object" && o != null ? o : {};
    } catch {
      return {};
    }
  }
  return {};
}

function inferModeFromUrl(urlStr) {
  const s = String(urlStr || "");
  if (s.includes("/india/rent")) return "rent";
  if (s.includes("/india/sale")) return "sale";
  return "";
}

function parseUrlQueryFilters(urlStr) {
  const out = {};
  if (!urlStr || typeof urlStr !== "string") return out;
  const qIdx = urlStr.indexOf("?");
  if (qIdx < 0) return out;
  const qs = urlStr.slice(qIdx + 1).split("#")[0];
  const params = new URLSearchParams(qs);
  const keys = [
    "city",
    "locality",
    "type",
    "bhk",
    "min_price",
    "max_price",
    "listing_type",
    "min_bathrooms",
    "min_parking",
    "facing",
    "max_age_years",
    "min_area",
    "max_area",
  ];
  for (const k of keys) {
    const v = params.get(k);
    if (v != null && String(v).trim() !== "") out[k] = String(v).trim();
  }
  return out;
}

function buildMatcherContext(savedRow) {
  const metaObj = normalizeMeta(savedRow.meta);
  const fromUrl = parseUrlQueryFilters(savedRow.url);
  const fromMetaFilters =
    metaObj.filters != null && typeof metaObj.filters === "object" && !Array.isArray(metaObj.filters)
      ? metaObj.filters
      : {};
  const filters = { ...fromUrl, ...fromMetaFilters };
  const mode = String(metaObj.mode || inferModeFromUrl(savedRow.url) || "").toLowerCase();
  return { mode, filters };
}

function propertyMatches(property, ctx) {
  const lt = String(property.listing_type || "").toLowerCase();
  if (ctx.mode === "sale" && lt !== "sale") return false;
  if (ctx.mode === "rent" && lt !== "rent") return false;

  const f = ctx.filters || {};

  const cityF = String(f.city || "").trim().toLowerCase();
  if (cityF) {
    const pc = String(property.city || "").trim().toLowerCase();
    if (!pc.includes(cityF) && pc !== cityF) return false;
  }

  const locF = String(f.locality || "").trim().toLowerCase();
  if (locF) {
    const pl = String(property.locality || "").trim().toLowerCase();
    if (!pl.includes(locF) && pl !== locF) return false;
  }

  const typeF = String(f.type || "").trim().toLowerCase();
  if (typeF && String(property.type || "").trim().toLowerCase() !== typeF) return false;

  if (f.bhk != null && String(f.bhk).trim() !== "") {
    const want = Number(f.bhk);
    const got = Number(property.bhk);
    if (Number.isFinite(want) && Number.isFinite(got) && got !== want) return false;
  }

  const minP = f.min_price !== undefined && String(f.min_price).trim() !== "" ? Number(f.min_price) : null;
  const maxP = f.max_price !== undefined && String(f.max_price).trim() !== "" ? Number(f.max_price) : null;
  const price = Number(property.price);
  if (Number.isFinite(minP) && Number.isFinite(price) && price < minP) return false;
  if (Number.isFinite(maxP) && Number.isFinite(price) && price > maxP) return false;

  return true;
}

function formatPriceInr(p) {
  const n = Number(p);
  if (!Number.isFinite(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/**
 * @param {number} propertyId
 */
async function notifyUsersForNewApprovedListing(propertyId) {
  const property = await propertyModel.findPropertySnapshotForAlerts(propertyId);
  if (!property || !property.listing_type) return;

  const ownerId = Number(property.user_id);
  let rows = [];
  try {
    rows = await activityModel.listSavedSearchesWithAlertsEnabled();
  } catch (err) {
    console.error("saved search matcher: list alerts failed", err);
    return;
  }

  /** @type {Map<number, { labels: string[], anyEmail: boolean, anyInApp: boolean }>} */
  const byUser = new Map();

  for (const row of rows) {
    const uid = Number(row.user_id);
    if (!Number.isFinite(uid) || uid < 1) continue;
    if (Number.isFinite(ownerId) && uid === ownerId) continue;

    const ctx = buildMatcherContext(row);
    if (!propertyMatches(property, ctx)) continue;

    const label = String(row.label || "Saved search").trim().slice(0, 140);
    const prev = byUser.get(uid) || { labels: [], anyEmail: false, anyInApp: false };
    if (!prev.labels.includes(label)) prev.labels.push(label);
    if (Number(row.alert_email) === 1) prev.anyEmail = true;
    if (Number(row.alert_in_app) === 1) prev.anyInApp = true;
    byUser.set(uid, prev);
  }

  const titleShort = String(property.title || "New listing").trim().slice(0, 120);
  const cityLine = [String(property.city || "").trim(), String(property.locality || "").trim()]
    .filter(Boolean)
    .join(" · ");

  for (const [userId, agg] of byUser) {
    const summary = agg.labels.length <= 2 ? agg.labels.join(", ") : `${agg.labels.length} saved alerts`;
    if (agg.anyInApp) {
      try {
        await activityModel.insertInAppNotification(userId, {
          kind: "saved_search.match",
          title: `New listing matches your search: ${titleShort}`,
          body: `${cityLine || "India"} · ${formatPriceInr(property.price)}\nMatched: ${summary}`,
          meta: {
            property_id: property.id,
            slug: property.slug,
            matched_labels: agg.labels,
          },
        });
      } catch (e) {
        console.error("saved search matcher: in-app notify failed", e);
      }
    }

    if (agg.anyEmail) {
      try {
        const profile = await userModel.findUserProfileById(userId);
        const email = profile && profile.email ? String(profile.email).trim() : "";
        if (email) {
          await sendEmailStub({
            to: email,
            subject: `[Ziphomz] New listing — ${titleShort}`,
            text:
              `A new approved listing may match your saved search (${summary}).\n\n` +
              `${titleShort}\n${cityLine}\n${formatPriceInr(property.price)}\n\n` +
              `(Digest email stub — configure SMTP for real delivery.)`,
          });
        }
      } catch (e) {
        console.error("saved search matcher: email stub failed", e);
      }
    }
  }
}

module.exports = { notifyUsersForNewApprovedListing };
