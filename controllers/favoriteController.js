/**
 * Favorites HTTP handlers — POST add, GET list, DELETE remove (authenticated users)
 */
const favoriteModel = require("../models/favoriteModel");
const { validateCreateFavorite } = require("../utils/favoriteValidation");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapFavoriteDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_DUP_ENTRY") {
    return {
      status: 409,
      code: "DUPLICATE_FAVORITE",
      message: "this property is already in your saved list",
    };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "the request could not be completed",
  };
}

function parsePropertyIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

async function create(req, res) {
  const v = validateCreateFavorite(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const propertyId = v.normalized.property_id;

  try {
    const ok = await favoriteModel.isPropertyApprovedForFavorite(propertyId);
    if (!ok) {
      return sendError(res, 404, "NOT_FOUND", "property not found or not available");
    }

    const favoriteId = await favoriteModel.insertFavorite({ userId, propertyId });
    return sendSuccess(res, 201, { id: favoriteId });
  } catch (err) {
    console.error("create favorite error", err);
    const mapped = mapFavoriteDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function list(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const q = req.query ?? {};
  let page = parseInt(q.page, 10);
  let limit = parseInt(q.limit, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  page = Math.floor(page);
  if (!Number.isFinite(limit) || limit < 1) limit = 10;
  if (limit > 50) limit = 50;

  try {
    const { rows, total } = await favoriteModel.findFavoritesForUser(userId, page, limit);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, {
      properties: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("list favorites error", err);
    const mapped = mapFavoriteDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function remove(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const propertyId = parsePropertyIdParam(req.params.property_id);
  if (propertyId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid property id");
  }

  try {
    const affected = await favoriteModel.deleteFavoriteByUserAndProperty(userId, propertyId);
    if (affected === 0) {
      return sendError(res, 404, "NOT_FOUND", "saved property not found");
    }
    return sendSuccess(res, 200, { deleted: true });
  } catch (err) {
    console.error("delete favorite error", err);
    const mapped = mapFavoriteDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { create, list, remove };
