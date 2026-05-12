/**
 * Inquiry HTTP handlers — POST create (user/seller), GET seller leads
 */
const inquiryModel = require("../models/inquiryModel");
const inquiryMessageModel = require("../models/inquiryMessageModel");
const { validateCreateInquiry } = require("../utils/inquiryValidation");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const activityModel = require("../models/activityModel");
const userModel = require("../models/userModel");

function mapInquiryDbError(err) {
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
      code: "DUPLICATE_INQUIRY",
      message: "duplicate inquiry is not allowed for this property",
    };
  }
  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "could not create inquiry",
  };
}

function mapListInquiriesError(err) {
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

const ALLOWED_UPDATE_STATUS = new Set(["contacted", "closed"]);

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

async function listForSeller(req, res) {
  const sellerId = req.user && req.user.id;
  if (sellerId == null) {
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
    const { rows, total } = await inquiryModel.findInquiriesForSeller(sellerId, page, limit);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, {
      inquiries: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("list seller inquiries error", err);
    const mapped = mapListInquiriesError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * GET /api/my-sent-inquiries — inquiries created by the logged-in user (buyer history)
 */
async function listForBuyer(req, res) {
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
    const { rows, total } = await inquiryModel.findInquiriesSentByUser(userId, page, limit);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
    return sendSuccess(res, 200, {
      inquiries: rows,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    console.error("list buyer inquiries error", err);
    const mapped = mapListInquiriesError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/my-inquiries/:id
 * Body: { status: "contacted" | "closed" }
 */
async function updateStatusForSeller(req, res) {
  const sellerId = req.user && req.user.id;
  if (sellerId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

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
      const affected = await inquiryModel.updateInquiryStatusForSeller(inquiryId, sellerId, status);
      if (!affected) {
        return sendError(res, 404, "NOT_FOUND", "inquiry not found for this seller");
      }
    }

    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("seller update inquiry status error", err);
    const mapped = mapListInquiriesError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

async function create(req, res) {
  const v = validateCreateInquiry(req.body ?? {});
  if (!v.ok) {
    return sendError(res, v.status, v.code, v.message);
  }

  const userId = req.user && req.user.id;
  if (userId == null) {
    return sendError(res, 401, "UNAUTHORIZED", "authentication required");
  }

  const { property_id: propertyId, message } = v.normalized;

  try {
    const ownerId = await inquiryModel.getApprovedPropertyOwnerIdForInquiry(propertyId);
    if (ownerId == null) {
      return sendError(
        res,
        404,
        "NOT_FOUND",
        "property not found or not available for inquiries",
      );
    }

    if (ownerId === Number(userId)) {
      return sendError(
        res,
        403,
        "CANNOT_INQUIRE_OWN_PROPERTY",
        "cannot create an inquiry on your own property",
      );
    }

    let buyerProfile = null;
    try {
      buyerProfile = await userModel.findUserProfileById(userId);
    } catch {}

    const { id: inquiryId, created } = await inquiryModel.upsertInquiryWithSnapshot({
      userId,
      propertyId,
      message,
      buyerName: buyerProfile?.name ? String(buyerProfile.name).trim() : null,
      buyerEmail: buyerProfile?.email ? String(buyerProfile.email).trim() : null,
      buyerPhone: buyerProfile?.phone ? String(buyerProfile.phone).trim() : null,
      channel: "web",
    });

    // Seed first message into thread when inquiry is newly created.
    if (created && message) {
      try {
        await inquiryMessageModel.insertInitialBuyerMessage(inquiryId, userId, message);
      } catch {}
    }

    // Notify seller (in-app) like real portals.
    try {
      const info = await inquiryModel.getListingOwnerAndTitle(propertyId);
      if (info && Number.isFinite(info.ownerUserId) && info.ownerUserId > 0) {
        const safeSlug = info.slug ? encodeURIComponent(info.slug) : "";
        const url = safeSlug ? `/india/listing/${safeSlug}` : "/dashboard/inquiries";
        await activityModel.insertInAppNotification(info.ownerUserId, {
          kind: "inquiry.new",
          title: `New inquiry: ${info.title || "Listing"}`,
          body: `${buyerProfile?.name ? String(buyerProfile.name).trim() : "A user"} sent an inquiry. Open Leads to respond.`,
          meta: { inquiry_id: inquiryId, property_id: propertyId, url },
        });
      }
    } catch {}

    return sendSuccess(res, created ? 201 : 200, { id: inquiryId, created });
  } catch (err) {
    console.error("create inquiry error", err);
    const mapped = mapInquiryDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { create, listForSeller, listForBuyer, updateStatusForSeller };
