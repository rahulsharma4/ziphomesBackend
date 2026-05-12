const { pool } = require("../config/db");
const { sendError, sendSuccess } = require("../utils/apiResponse");

function normalizeStatus(v) {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return "pending";
  if (s === "pending" || s === "approved" || s === "rejected") return s;
  return null;
}

/**
 * GET /api/admin/property-images?status=pending
 */
async function list(req, res) {
  const status = normalizeStatus(req.query?.status);
  if (!status) {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be one of: pending, approved, rejected");
  }

  const limitRaw = req.query?.limit;
  const limit = Math.max(1, Math.min(200, parseInt(String(limitRaw ?? "50"), 10) || 50));

  try {
    const [rows] = await pool.execute(
      `SELECT
         pi.\`id\`, pi.\`property_id\`, pi.\`image_url\`, pi.\`sort_order\`, pi.\`is_cover\`,
         pi.\`moderation_status\`, pi.\`moderation_reason\`, pi.\`moderated_by\`, pi.\`moderated_at\`,
         pi.\`created_at\`,
         p.\`title\` AS \`property_title\`,
         p.\`slug\` AS \`property_slug\`,
         p.\`user_id\` AS \`owner_user_id\`
       FROM \`property_images\` pi
       INNER JOIN \`properties\` p ON p.\`id\` = pi.\`property_id\`
       WHERE pi.\`moderation_status\` = ?
       ORDER BY pi.\`created_at\` ASC, pi.\`id\` ASC
       LIMIT ?`,
      [status, limit],
    );

    return sendSuccess(res, 200, { images: rows, status, limit });
  } catch (err) {
    console.error("admin list property images error", err);
    return sendError(res, 500, "SERVER_ERROR", "failed to list images");
  }
}

/**
 * PUT /api/admin/property-images/:id/moderate
 * body: { status: "approved"|"rejected", reason?: string }
 */
async function moderate(req, res) {
  const imageId = parseInt(String(req.params?.id ?? ""), 10);
  if (!Number.isFinite(imageId) || imageId <= 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "invalid image id");
  }

  const status = normalizeStatus(req.body?.status);
  if (!status || status === "pending") {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be approved or rejected");
  }

  const reason =
    req.body?.reason !== undefined && req.body?.reason !== null && String(req.body.reason).trim() !== ""
      ? String(req.body.reason).trim().slice(0, 280)
      : null;

  try {
    const [result] = await pool.execute(
      `UPDATE \`property_images\`
       SET \`moderation_status\` = ?,
           \`moderation_reason\` = ?,
           \`moderated_by\` = ?,
           \`moderated_at\` = CURRENT_TIMESTAMP(6)
       WHERE \`id\` = ? AND \`moderation_status\` = 'pending'`,
      [status, reason, req.user.id, imageId],
    );

    if (result.affectedRows === 0) {
      return sendError(res, 409, "NOT_MODERATABLE", "image is not in pending state");
    }

    return sendSuccess(res, 200, { id: imageId, status });
  } catch (err) {
    console.error("admin moderate property image error", err);
    return sendError(res, 500, "SERVER_ERROR", "failed to moderate image");
  }
}

module.exports = { list, moderate };

