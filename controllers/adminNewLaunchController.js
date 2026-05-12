const newLaunchModel = require("../models/newLaunchModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { slugFromTitle } = require("../utils/slugFromTitle");

const ALLOWED_STATUS_FILTERS = new Set(["pending", "approved", "rejected"]);
const ALLOWED_UPDATE_STATUS = new Set(["pending", "approved", "rejected"]);

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_DUP_ENTRY") {
    return { status: 409, code: "DUPLICATE", message: "already exists, please try again" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "request could not be completed" };
}

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

function toNumOrNull(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toIntOrNull(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * GET /api/admin/new-launches?status=pending|approved|rejected
 */
async function list(req, res) {
  const raw = req.query && req.query.status;
  let status = "";
  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    const s = String(raw).trim().toLowerCase();
    if (!ALLOWED_STATUS_FILTERS.has(s)) {
      return sendError(res, 400, "VALIDATION_ERROR", "status must be one of: pending, approved, rejected");
    }
    status = s;
  }

  try {
    const projects = await newLaunchModel.listProjectsForAdmin(status);
    return sendSuccess(res, 200, { projects });
  } catch (err) {
    console.error("admin new launches list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/admin/new-launches
 */
async function create(req, res) {
  const body = req.body ?? {};
  const name = String(body.name ?? "").trim();
  const city = String(body.city ?? "").trim();
  if (!name) return sendError(res, 400, "VALIDATION_ERROR", "name is required");
  if (!city) return sendError(res, 400, "VALIDATION_ERROR", "city is required");

  const payload = {
    name,
    developer: String(body.developer ?? "").trim() || null,
    city,
    locality: String(body.locality ?? "").trim() || null,
    district: String(body.district ?? "").trim() || null,
    price_min: toNumOrNull(body.price_min),
    price_max: toNumOrNull(body.price_max),
    price_label: String(body.price_label ?? "").trim() || null,
    tenure: String(body.tenure ?? "").trim() || null,
    tag: String(body.tag ?? "").trim() || null,
    possession_year: toIntOrNull(body.possession_year),
    latitude: toNumOrNull(body.latitude),
    longitude: toNumOrNull(body.longitude),
    cover_image_url: String(body.cover_image_url ?? "").trim() || null,
    brochure_url: String(body.brochure_url ?? "").trim() || null,
    slug: String(body.slug ?? "").trim() || slugFromTitle(name),
  };

  try {
    const id = await newLaunchModel.insertProject(payload);
    return sendSuccess(res, 201, { id });
  } catch (err) {
    console.error("admin new launches create error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/new-launches/:id/status { status: pending|approved|rejected, rejection_reason? }
 */
async function updateStatus(req, res) {
  const id = parseIdParam(req.params && req.params.id);
  if (!id) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  const status = String(req.body?.status ?? "").trim().toLowerCase();
  if (!ALLOWED_UPDATE_STATUS.has(status)) {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be one of: pending, approved, rejected");
  }

  const rejectionReason = String(req.body?.rejection_reason ?? "").trim() || null;
  const adminUserId = req.user && req.user.id;

  try {
    const r = await newLaunchModel.setProjectStatusByAdmin(id, status, {
      approvedBy: adminUserId ?? null,
      rejectionReason,
    });
    if (!r.affectedRows) return sendError(res, 404, "NOT_FOUND", "project not found");
    return sendSuccess(res, 200, { ok: true });
  } catch (err) {
    console.error("admin new launches update status error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, create, updateStatus };

