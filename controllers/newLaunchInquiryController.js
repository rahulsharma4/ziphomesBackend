const newLaunchInquiryModel = require("../models/newLaunchInquiryModel");
const userModel = require("../models/userModel");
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

function normalizePhone(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const digits = s.replace(/[^\d+]/g, "");
  return digits.length >= 8 ? digits.slice(0, 20) : null;
}

/**
 * POST /api/new-launches/:slug/enquire
 * Body: { name?, email?, phone?, message?, channel? }
 * Auth optional: if logged in, attach user_id and fill snapshot from profile when possible.
 */
async function enquire(req, res) {
  const slug = req.params && req.params.slug;
  const body = req.body ?? {};

  let projectId = null;
  try {
    projectId = await newLaunchInquiryModel.getApprovedProjectIdBySlug(slug);
  } catch (err) {
    console.error("new launch enquire project lookup error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
  if (!projectId) return sendError(res, 404, "NOT_FOUND", "project not found");

  const userId = req.user && req.user.id ? Number(req.user.id) : null;
  const channel = String(body.channel ?? "web").trim().toLowerCase();

  let buyerName = String(body.name ?? "").trim() || null;
  let buyerEmail = String(body.email ?? "").trim() || null;
  let buyerPhone = normalizePhone(body.phone);

  const message = String(body.message ?? "").trim() || null;

  // If user logged in, best-effort snapshot from profile.
  if (userId) {
    try {
      const profile = await userModel.findUserById(userId);
      if (profile) {
        if (!buyerName) buyerName = String(profile.name ?? "").trim() || null;
        if (!buyerEmail) buyerEmail = String(profile.email ?? "").trim() || null;
        if (!buyerPhone) buyerPhone = normalizePhone(profile.phone);
      }
    } catch {
      // ignore snapshot fetch errors
    }
  }

  if (!buyerName && !buyerEmail && !buyerPhone) {
    return sendError(res, 400, "VALIDATION_ERROR", "please provide name/email/phone");
  }

  try {
    const id = await newLaunchInquiryModel.insertInquiry({
      projectId,
      userId,
      buyerName,
      buyerEmail,
      buyerPhone,
      message,
      channel,
    });
    return sendSuccess(res, 201, { id });
  } catch (err) {
    console.error("new launch enquire error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { enquire };

