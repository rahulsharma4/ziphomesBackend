const newsModel = require("../models/newsModel");
const { sendSuccess, sendError } = require("../utils/apiResponse");

function mapDbError(err) {
  const code = err && err.code;
  if (code === "ER_DUP_ENTRY") {
    return { status: 409, code: "DUPLICATE", message: "an article with this slug already exists" };
  }
  if (code === "ER_ACCESS_DENIED_ERROR" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  if (code === "ER_NO_SUCH_TABLE") {
    return { status: 503, code: "DATABASE_UNAVAILABLE", message: "service temporarily unavailable" };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "request could not be completed" };
}

/**
 * GET /api/admin/news?status=&limit=&offset=
 */
async function list(req, res) {
  const { status, limit, offset } = req.query ?? {};
  try {
    const result = await newsModel.listForAdmin({ status, limit, offset });
    return sendSuccess(res, 200, { ...result });
  } catch (err) {
    console.error("admin news list error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * GET /api/admin/news/:id
 */
async function getById(req, res) {
  const id = req.params && req.params.id;
  try {
    const row = await newsModel.getForAdminById(id);
    if (!row) return sendError(res, 404, "NOT_FOUND", "article not found");
    return sendSuccess(res, 200, { article: row });
  } catch (err) {
    console.error("admin news detail error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * POST /api/admin/news
 * body: { title, slug?, excerpt?, category?, tags_csv?, cover_image_url?, content_html }
 */
async function create(req, res) {
  const body = req.body ?? {};
  const title = String(body.title ?? "").trim();
  const contentHtml = String(body.content_html ?? "").trim();
  if (!title) return sendError(res, 400, "VALIDATION_ERROR", "title is required");
  if (!contentHtml) return sendError(res, 400, "VALIDATION_ERROR", "content_html is required");

  try {
    const r = await newsModel.insertArticle({
      title,
      slug: body.slug,
      excerpt: body.excerpt ?? null,
      category: body.category ?? null,
      tags_csv: body.tags_csv ?? null,
      cover_image_url: body.cover_image_url ?? null,
      content_html: contentHtml,
      author_user_id: req.user ? req.user.id : null,
    });
    return sendSuccess(res, 201, { id: r.id, slug: r.slug });
  } catch (err) {
    console.error("admin news create error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/news/:id
 * body: patch fields
 */
async function update(req, res) {
  const id = req.params && req.params.id;
  const patch = req.body ?? {};
  try {
    const r = await newsModel.updateArticle(id, patch);
    if (!r.affectedRows) return sendError(res, 404, "NOT_FOUND", "article not found");
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin news update error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

/**
 * PUT /api/admin/news/:id/status
 * body: { status: 'draft' | 'published' }
 */
async function updateStatus(req, res) {
  const id = req.params && req.params.id;
  const status = req.body ? req.body.status : "";
  try {
    const r = await newsModel.setStatusByAdmin(id, status);
    if (!r.affectedRows) return sendError(res, 400, "VALIDATION_ERROR", "invalid id or status");
    return sendSuccess(res, 200, { updated: true });
  } catch (err) {
    console.error("admin news status error", err);
    const mapped = mapDbError(err);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
}

module.exports = { list, getById, create, update, updateStatus };

