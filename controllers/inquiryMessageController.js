const inquiryMessageModel = require("../models/inquiryMessageModel");
const inquiryModel = require("../models/inquiryModel");
const activityModel = require("../models/activityModel");
const inquiryAttachmentModel = require("../models/inquiryAttachmentModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "request could not be completed" };
}

function parseIdParam(raw) {
  const id = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(id) || id < 1) return null;
  return id;
}

/**
 * GET /api/my-inquiries/:id/messages (seller)
 */
async function listForSeller(req, res) {
  const sellerId = req.user && req.user.id;
  if (sellerId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const inquiryId = parseIdParam(req.params && req.params.id);
  if (!inquiryId) return sendError(res, 400, "VALIDATION_ERROR", "invalid inquiry id");

  try {
    // Mark buyer messages read when seller opens thread.
    try {
      await inquiryMessageModel.markBuyerMessagesReadBySeller(inquiryId, sellerId);
    } catch {}
    const messages = await inquiryMessageModel.listMessagesForInquiry(inquiryId, { sellerUserId: sellerId });
    return sendSuccess(res, 200, { messages });
  } catch (err) {
    console.error("seller list inquiry messages error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/my-inquiries/:id/messages (seller) { message }
 */
async function replyAsSeller(req, res) {
  const sellerId = req.user && req.user.id;
  if (sellerId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const inquiryId = parseIdParam(req.params && req.params.id);
  if (!inquiryId) return sendError(res, 400, "VALIDATION_ERROR", "invalid inquiry id");

  const msg = String(req.body?.message ?? "").trim();
  const files = Array.isArray(req.files) ? req.files : [];
  if (!msg && files.length === 0) return sendError(res, 400, "VALIDATION_ERROR", "message or attachment is required");
  if (msg.length > 2000) return sendError(res, 400, "VALIDATION_ERROR", "message too long");

  try {
    const r = await inquiryMessageModel.insertMessageForSellerReply(inquiryId, sellerId, msg || "[Attachment]");
    if (r.forbidden) return sendError(res, 403, "FORBIDDEN", "not allowed");
    if (!r.insertId) return sendError(res, 500, "INTERNAL_ERROR", "could not send message");

    // Notify buyer (best-effort).
    try {
      const info = await inquiryModel.getInquiryParticipantsForNotifications(inquiryId);
      if (info && info.buyerUserId) {
        const safeSlug = info.slug ? encodeURIComponent(info.slug) : "";
        const url = safeSlug ? `/india/listing/${safeSlug}` : "/dashboard/my-inquiries";
        await activityModel.insertInAppNotification(info.buyerUserId, {
          kind: "inquiry.reply",
          title: `Seller replied: ${info.title || "Listing"}`,
          body: "You received a reply on your inquiry. Open My Inquiries to view the conversation.",
          meta: { inquiry_id: inquiryId, property_id: info.propertyId, url },
        });
      }
    } catch {}

    // Attachments (optional, best-effort)
    try {
      const host = `${req.protocol}://${req.get("host")}`;
      if (files.length) {
        await inquiryAttachmentModel.insertMany({
          inquiryId,
          messageId: r.insertId,
          uploaderUserId: sellerId,
          files,
          baseUrl: host,
        });
      }
    } catch {}

    return sendSuccess(res, 201, { id: r.insertId });
  } catch (err) {
    console.error("seller reply inquiry message error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { listForSeller, replyAsSeller };

