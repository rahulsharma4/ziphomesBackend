const agentModel = require("../models/agentModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const ALLOWED_STATUS = new Set(["pending", "approved", "rejected"]);

function parseId(raw) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return null;
  return n;
}

/**
 * GET /api/admin/agents?status=pending|approved|rejected
 */
async function list(req, res) {
  const q = req.query ?? {};
  const statusRaw = q.status != null ? String(q.status).trim().toLowerCase() : "";
  const status = statusRaw && ALLOWED_STATUS.has(statusRaw) ? statusRaw : "";
  try {
    const rows = await agentModel.listAgentsForAdmin({ status: status || null });
    return sendSuccess(res, 200, { agents: rows });
  } catch (err) {
    console.error("admin agents list error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not load agents");
  }
}

/**
 * PUT /api/admin/agents/:id/status
 * Body: { status: approved|rejected, rejection_reason? }
 */
async function updateStatus(req, res) {
  const adminId = req.user && req.user.id;
  const id = parseId(req.params.id);
  if (id == null) return sendError(res, 400, "VALIDATION_ERROR", "invalid id");

  const statusRaw = req.body && req.body.status;
  const status = statusRaw != null ? String(statusRaw).trim().toLowerCase() : "";
  if (status !== "approved" && status !== "rejected") {
    return sendError(res, 400, "VALIDATION_ERROR", "status must be approved or rejected");
  }
  const rejectionReason =
    req.body && req.body.rejection_reason != null ? String(req.body.rejection_reason).trim() : "";

  try {
    const affected = await agentModel.setAgentStatusByAdmin({
      agentId: id,
      status,
      adminUserId: adminId,
      rejectionReason,
    });
    if (!affected) return sendError(res, 404, "NOT_FOUND", "agent not found");
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin agents status error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not update agent");
  }
}

module.exports = { list, updateStatus };

