/**
 * User activity: recently viewed + saved searches + auto recent searches
 */
const activityModel = require("../models/activityModel");
const propertyModel = require("../models/propertyModel");
const userModel = require("../models/userModel");
const {
  normalizeRecentSearchUrl,
  hashRecentSearchUrl,
  isAllowedRecentSearchPath,
} = require("../utils/searchUrlNormalize");
const { sendEmailStub } = require("../utils/emailStub");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "the request could not be completed" };
}

function parseId(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

async function addRecentlyViewed(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const pid = parseId(req.body && req.body.property_id);
  if (pid == null) return sendError(res, 400, "VALIDATION_ERROR", "property_id is required");

  try {
    await activityModel.upsertRecentlyViewed(userId, pid);
    return sendSuccess(res, 200, { tracked: true });
  } catch (err) {
    console.error("recently viewed upsert error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function listRecentlyViewed(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const limit = req.query && req.query.limit;

  try {
    const rows = await activityModel.listRecentlyViewed(userId, limit);
    return sendSuccess(res, 200, { items: rows });
  } catch (err) {
    console.error("recently viewed list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function createSavedSearch(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const label = req.body && req.body.label;
  const url = req.body && req.body.url;
  if (label == null || String(label).trim() === "") {
    return sendError(res, 400, "VALIDATION_ERROR", "label is required");
  }
  if (url == null || String(url).trim() === "") {
    return sendError(res, 400, "VALIDATION_ERROR", "url is required");
  }

  try {
    const id = await activityModel.createSavedSearch(userId, {
      label,
      url,
      meta: req.body && req.body.meta ? req.body.meta : null,
    });
    if (!id) return sendError(res, 400, "VALIDATION_ERROR", "could not save search");
    return sendSuccess(res, 201, { id });
  } catch (err) {
    console.error("saved search create error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function listSavedSearches(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const limit = req.query && req.query.limit;

  try {
    const rows = await activityModel.listSavedSearches(userId, limit);
    return sendSuccess(res, 200, { items: rows });
  } catch (err) {
    console.error("saved search list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function deleteSavedSearch(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const id = parseId(req.params.id);
  if (id == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  try {
    const affected = await activityModel.deleteSavedSearch(userId, id);
    if (affected === 0) return sendError(res, 404, "NOT_FOUND", "saved search not found");
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("saved search delete error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

function parseBoolLoose(raw, defaultVal) {
  if (raw === undefined) return defaultVal;
  if (raw === true || raw === 1 || raw === "1" || raw === "true") return true;
  if (raw === false || raw === 0 || raw === "0" || raw === "false") return false;
  return defaultVal;
}

/**
 * PUT /api/activity/saved-searches/:id/alerts
 * Body: { alert_enabled: boolean, alert_email?: boolean, alert_in_app?: boolean }
 */
async function updateSavedSearchAlerts(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const id = parseId(req.params.id);
  if (id == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  const body = req.body ?? {};
  if (!Object.prototype.hasOwnProperty.call(body, "alert_enabled")) {
    return sendError(res, 400, "VALIDATION_ERROR", "alert_enabled is required");
  }

  const alert_enabled = parseBoolLoose(body.alert_enabled, false) ? 1 : 0;
  const alert_email = parseBoolLoose(body.alert_email, false) ? 1 : 0;
  const alert_in_app = parseBoolLoose(body.alert_in_app, true) ? 1 : 0;

  try {
    const prev = await activityModel.findSavedSearchByIdForUser(userId, id);
    if (!prev) return sendError(res, 404, "NOT_FOUND", "saved search not found");

    const wasEnabled = Number(prev.alert_enabled) === 1;
    const affected = await activityModel.updateSavedSearchAlerts(userId, id, {
      alert_enabled,
      alert_email,
      alert_in_app,
    });
    if (affected === 0) return sendError(res, 404, "NOT_FOUND", "saved search not found");

    const nowEnabled = alert_enabled === 1;
    if (nowEnabled && !wasEnabled) {
      const label = String(prev.label ?? "").trim() || "Saved search";

      if (alert_in_app === 1) {
        try {
          await activityModel.insertInAppNotification(userId, {
            kind: "saved_search.alerts_on",
            title: `Alerts enabled: ${label}`,
            body:
              "You will see new matches here once the notification job is wired. For now this is a demo inbox entry.",
            meta: { saved_search_id: id },
          });
        } catch (e) {
          console.error("in-app notification stub failed", e);
        }
      }

      if (alert_email === 1) {
        try {
          const profile = await userModel.findUserProfileById(userId);
          const email = profile && profile.email ? String(profile.email).trim() : "";
          if (email) {
            await sendEmailStub({
              to: email,
              subject: `[Ziphomz] Alerts enabled — ${label}`,
              text:
                `Saved search alerts are ON for: ${label}\n\n` +
                `No digest is sent yet (email integration stub). Listing matcher/cron comes next.`,
            });
          }
        } catch (e) {
          console.error("email stub failed", e);
        }
      }
    }

    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("saved search alerts update error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function listNotifications(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const limit = req.query && req.query.limit;

  try {
    const items = await activityModel.listInAppNotifications(userId, limit);
    return sendSuccess(res, 200, { items });
  } catch (err) {
    console.error("notifications list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function unreadNotificationsCount(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  try {
    const count = await activityModel.countUnreadInAppNotifications(userId);
    return sendSuccess(res, 200, { count });
  } catch (err) {
    console.error("notifications count error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function markNotificationRead(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const nid = parseId(req.params.id);
  if (nid == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  try {
    const affected = await activityModel.markInAppNotificationRead(userId, nid);
    if (affected === 0) return sendError(res, 404, "NOT_FOUND", "notification not found");
    return sendSuccess(res, 200, { read: true });
  } catch (err) {
    console.error("notification mark read error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/activity/recent-searches
 * Body: { url: string (relative), meta?: object }
 */
async function recordRecentSearch(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const rawUrl = req.body && req.body.url;
  if (rawUrl == null || String(rawUrl).trim() === "") {
    return sendError(res, 400, "VALIDATION_ERROR", "url is required");
  }

  const normalized = normalizeRecentSearchUrl(String(rawUrl).trim());
  if (!normalized || !isAllowedRecentSearchPath(normalized)) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid search url");
  }

  const meta =
    req.body &&
    req.body.meta != null &&
    typeof req.body.meta === "object" &&
    !Array.isArray(req.body.meta)
      ? req.body.meta
      : null;

  try {
    const hash = hashRecentSearchUrl(normalized);
    await activityModel.upsertRecentSearch(userId, normalized, hash, meta);
    return sendSuccess(res, 200, { tracked: true });
  } catch (err) {
    console.error("recent search record error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function listRecentSearches(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const limit = req.query && req.query.limit;

  try {
    const rows = await activityModel.listRecentSearches(userId, limit);
    return sendSuccess(res, 200, { items: rows });
  } catch (err) {
    console.error("recent searches list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function deleteRecentSearch(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const id = parseId(req.params.id);
  if (id == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  try {
    const affected = await activityModel.deleteRecentSearch(userId, id);
    if (affected === 0) return sendError(res, 404, "NOT_FOUND", "recent search not found");
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("recent search delete error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function listRecommendations(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  const limit = req.query && req.query.limit;

  try {
    const properties = await propertyModel.findRecommendedForUser(userId, limit);
    return sendSuccess(res, 200, { properties });
  } catch (err) {
    console.error("recommendations list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = {
  addRecentlyViewed,
  listRecentlyViewed,
  createSavedSearch,
  listSavedSearches,
  deleteSavedSearch,
  updateSavedSearchAlerts,
  listNotifications,
  unreadNotificationsCount,
  markNotificationRead,
  recordRecentSearch,
  listRecentSearches,
  deleteRecentSearch,
  listRecommendations,
};

