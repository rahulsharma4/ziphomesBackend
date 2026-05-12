/**
 * Admin leads — GET /api/admin/inquiries
 */
const inquiryModel = require("../models/inquiryModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const ALLOWED_INQUIRY_STATUS = new Set(["pending", "contacted", "closed"]);
const ALLOWED_UPDATE_STATUS = new Set(["contacted", "closed"]);

function mapAdminInquiryDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "could not load inquiries",
  };
}

function parseOptionalPropertyId(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return null;
  }
  const id = parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(id) || id < 1) {
    return NaN;
  }
  return id;
}

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/**
 * GET /api/admin/inquiries?status=&property_id=&page=&limit=
 */
async function list(req, res) {
  const q = req.query ?? {};

  let statusFilter = null;
  const rawStatus = q.status;
  if (rawStatus !== undefined && rawStatus !== null && String(rawStatus).trim() !== "") {
    const s = String(rawStatus).trim().toLowerCase();
    if (!ALLOWED_INQUIRY_STATUS.has(s)) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "status must be one of: pending, contacted, closed",
      );
    }
    statusFilter = s;
  }

  const propertyIdParsed = parseOptionalPropertyId(q.property_id);
  if (Number.isNaN(propertyIdParsed)) {
    return sendError(res, 400, "VALIDATION_ERROR", "property_id must be a positive integer");
  }

  let page = parseInt(q.page, 10);
  let limit = parseInt(q.limit, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  page = Math.floor(page);
  if (!Number.isFinite(limit) || limit < 1) limit = 10;
  if (limit > 50) limit = 50;

  try {
    const { rows, total } = await inquiryModel.findInquiriesForAdmin(
      { status: statusFilter, propertyId: propertyIdParsed },
      page,
      limit,
    );
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, {
      inquiries: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("admin list inquiries error", err);
    const mapped = mapAdminInquiryDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/inquiries/:id
 * Body: { status: "contacted" | "closed" }
 */
async function updateStatus(req, res) {
  const inquiryId = parseIdParam(req.params.id);
  if (inquiryId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid inquiry id");
  }

  const rawStatus = req.body && req.body.status;
  const status =
    rawStatus != null && String(rawStatus).trim() !== "" ? String(rawStatus).trim().toLowerCase() : "";
  if (!ALLOWED_UPDATE_STATUS.has(status)) {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be contacted or closed");
  }

  try {
    const currentStatusRaw = await inquiryModel.getInquiryStatusById(inquiryId);
    if (currentStatusRaw == null) {
      return sendError(res, 404, "NOT_FOUND", "inquiry not found");
    }

    const currentStatus = String(currentStatusRaw).trim().toLowerCase();
    if (currentStatus === "closed") {
      return sendError(res, 400, "INVALID_STATE", "cannot change status when inquiry is closed");
    }

    if (currentStatus !== status) {
      await inquiryModel.updateInquiryStatusById(inquiryId, status, req.user && req.user.id);
    }

    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin update inquiry status error", err);
    const mapped = mapAdminInquiryDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/inquiries/:id/assign
 * Body: { assigned_admin_user_id: number | null }
 */
async function assign(req, res) {
  const inquiryId = parseIdParam(req.params.id);
  if (inquiryId == null) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid inquiry id");
  }

  const raw = req.body ? req.body.assigned_admin_user_id : undefined;
  const aid =
    raw === null || raw === "" || raw === undefined ? null : parseInt(String(raw).trim(), 10);
  if (aid !== null && (!Number.isFinite(aid) || aid < 1)) {
    return sendError(res, 400, "VALIDATION_ERROR", "assigned_admin_user_id must be a positive integer or null");
  }

  try {
    const r = await inquiryModel.setInquiryAssignmentByAdmin(inquiryId, aid);
    if (!r.affectedRows) return sendError(res, 404, "NOT_FOUND", "inquiry not found");
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin assign inquiry error", err);
    const mapped = mapAdminInquiryDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, updateStatus, assign };
