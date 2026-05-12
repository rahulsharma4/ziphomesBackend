const agentModel = require("../models/agentModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function toInt(raw, fallback) {
  const n = parseInt(String(raw ?? ""), 10);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeApplyBody(body) {
  const b = body ?? {};
  const name = String(b.name ?? "").trim();
  const agency = String(b.agency ?? "").trim();
  const title = String(b.title ?? "").trim();
  const areas = String(b.areas ?? "").trim();
  const rera_id = String(b.rera_id ?? "").trim();
  const phone = String(b.phone ?? "").trim();
  const whatsapp = String(b.whatsapp ?? "").trim();
  const city = String(b.city ?? "").trim();
  const image_url = String(b.image_url ?? "").trim();
  return { name, agency, title, areas, rera_id, phone, whatsapp, city, image_url };
}

/**
 * GET /api/agents?q=&page=&limit=
 * Public agent directory (approved only).
 */
async function list(req, res) {
  const q = req.query ?? {};
  const query = String(q.q ?? "").trim();
  let page = toInt(q.page, 1);
  let limit = toInt(q.limit, 12);
  if (page < 1) page = 1;
  if (limit < 1) limit = 12;
  if (limit > 50) limit = 50;

  try {
    const { rows, total } = await agentModel.listApprovedAgents({ query, page, limit });
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
    return sendSuccess(res, 200, {
      items: rows,
      page,
      totalPages,
      total,
      limit,
    });
  } catch (err) {
    console.error("agents list error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not load agents");
  }
}

/**
 * POST /api/agents/apply (auth)
 * Creates a pending agent application.
 */
async function apply(req, res) {
  const userId = req.user && req.user.id;
  if (userId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const b = normalizeApplyBody(req.body);
  if (!b.name) return sendError(res, 400, "VALIDATION_ERROR", "name is required");
  if (!b.agency) return sendError(res, 400, "VALIDATION_ERROR", "agency is required");

  try {
    const id = await agentModel.createAgentApplication({
      createdByUserId: userId,
      name: b.name,
      title: b.title || null,
      agency: b.agency,
      areas: b.areas || null,
      rera_id: b.rera_id || null,
      phone: b.phone || null,
      whatsapp: b.whatsapp || null,
      city: b.city || null,
      image_url: b.image_url || null,
    });
    return sendSuccess(res, 201, { id, status: "pending" });
  } catch (err) {
    console.error("agents apply error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not submit agent application");
  }
}

module.exports = { list, apply };
