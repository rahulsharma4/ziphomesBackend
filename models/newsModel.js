const { pool } = require("../config/db");

function clampLimit(raw, def = 18, max = 60) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return def;
  return Math.min(n, max);
}

function clampOffset(raw, def = 0) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) return def;
  return n;
}

function normalizeSlug(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return "";
  // Keep URL-safe slug characters.
  return s
    .replace(/[^a-z0-9\- ]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/\-+/g, "-")
    .replace(/^\-+|\-+$/g, "")
    .slice(0, 200);
}

async function listPublished({ q, category, tag, limit, offset }) {
  const where = ["a.`status` = 'published'"];
  const params = [];

  const qv = String(q ?? "").trim();
  if (qv) {
    where.push("(a.`title` LIKE ? OR a.`excerpt` LIKE ? OR a.`content_html` LIKE ?)");
    const like = `%${qv}%`;
    params.push(like, like, like);
  }

  const cv = String(category ?? "").trim();
  if (cv) {
    where.push("a.`category` = ?");
    params.push(cv);
  }

  const tv = String(tag ?? "").trim();
  if (tv) {
    // quick-and-dirty tag match (csv) - good enough for MVP
    where.push("(a.`tags_csv` LIKE ?)");
    params.push(`%${tv}%`);
  }

  const lim = clampLimit(limit);
  const off = clampOffset(offset);

  const sql = `
    SELECT
      a.\`id\`,
      a.\`slug\`,
      a.\`title\`,
      a.\`excerpt\`,
      a.\`category\`,
      a.\`tags_csv\`,
      a.\`cover_image_url\`,
      a.\`published_at\`,
      a.\`created_at\`,
      a.\`updated_at\`
    FROM \`news_articles\` a
    WHERE ${where.join(" AND ")}
    ORDER BY COALESCE(a.\`published_at\`, a.\`created_at\`) DESC
    LIMIT ? OFFSET ?
  `;
  const [rows] = await pool.execute(sql, [...params, lim, off]);

  const countSql = `
    SELECT COUNT(*) AS total
    FROM \`news_articles\` a
    WHERE ${where.join(" AND ")}
  `;
  const [countRows] = await pool.execute(countSql, params);

  return { rows, total: Number(countRows?.[0]?.total ?? 0), limit: lim, offset: off };
}

async function getPublishedBySlug(slug) {
  const s = String(slug ?? "").trim();
  if (!s) return null;
  const sql = `
    SELECT
      a.\`id\`,
      a.\`slug\`,
      a.\`title\`,
      a.\`excerpt\`,
      a.\`category\`,
      a.\`tags_csv\`,
      a.\`cover_image_url\`,
      a.\`content_html\`,
      a.\`published_at\`,
      a.\`created_at\`,
      a.\`updated_at\`
    FROM \`news_articles\` a
    WHERE a.\`slug\` = ? AND a.\`status\` = 'published'
    LIMIT 1
  `;
  const [rows] = await pool.execute(sql, [s]);
  return rows?.[0] ?? null;
}

async function listForAdmin({ status, limit = 200, offset = 0 }) {
  const where = [];
  const params = [];

  const sv = String(status ?? "").trim().toLowerCase();
  if (sv) {
    where.push("a.`status` = ?");
    params.push(sv);
  }

  const lim = clampLimit(limit, 200, 400);
  const off = clampOffset(offset, 0);

  const sql = `
    SELECT
      a.\`id\`,
      a.\`slug\`,
      a.\`title\`,
      a.\`excerpt\`,
      a.\`category\`,
      a.\`tags_csv\`,
      a.\`cover_image_url\`,
      a.\`status\`,
      a.\`published_at\`,
      a.\`author_user_id\`,
      a.\`created_at\`,
      a.\`updated_at\`
    FROM \`news_articles\` a
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY a.\`updated_at\` DESC
    LIMIT ? OFFSET ?
  `;
  const [rows] = await pool.execute(sql, [...params, lim, off]);
  return { rows, limit: lim, offset: off };
}

async function getForAdminById(id) {
  const nid = Number(id);
  if (!Number.isFinite(nid) || nid < 1) return null;
  const sql = `
    SELECT
      a.\`id\`,
      a.\`slug\`,
      a.\`title\`,
      a.\`excerpt\`,
      a.\`category\`,
      a.\`tags_csv\`,
      a.\`cover_image_url\`,
      a.\`content_html\`,
      a.\`status\`,
      a.\`published_at\`,
      a.\`author_user_id\`,
      a.\`created_at\`,
      a.\`updated_at\`
    FROM \`news_articles\` a
    WHERE a.\`id\` = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(sql, [nid]);
  return rows?.[0] ?? null;
}

async function insertArticle(payload) {
  const slug = normalizeSlug(payload.slug || payload.title);
  const sql = `
    INSERT INTO \`news_articles\`
      (\`slug\`, \`title\`, \`excerpt\`, \`category\`, \`tags_csv\`, \`cover_image_url\`, \`content_html\`, \`status\`, \`author_user_id\`)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, 'draft', ?)
  `;
  const params = [
    slug,
    String(payload.title ?? "").trim(),
    payload.excerpt ?? null,
    payload.category ?? null,
    payload.tags_csv ?? null,
    payload.cover_image_url ?? null,
    String(payload.content_html ?? "").trim(),
    payload.author_user_id ?? null,
  ];
  const [r] = await pool.execute(sql, params);
  return { id: Number(r.insertId), slug };
}

async function updateArticle(id, patch) {
  const nid = Number(id);
  if (!Number.isFinite(nid) || nid < 1) return { affectedRows: 0 };

  const allowed = {
    slug: true,
    title: true,
    excerpt: true,
    category: true,
    tags_csv: true,
    cover_image_url: true,
    content_html: true,
  };

  const sets = [];
  const params = [];

  for (const [k, v] of Object.entries(patch ?? {})) {
    if (!allowed[k]) continue;
    if (k === "slug") {
      const s = normalizeSlug(v);
      if (!s) continue;
      sets.push("`slug` = ?");
      params.push(s);
      continue;
    }
    sets.push(`\`${k}\` = ?`);
    params.push(v == null || String(v).trim() === "" ? null : v);
  }

  if (!sets.length) return { affectedRows: 0 };

  const sql = `
    UPDATE \`news_articles\`
    SET ${sets.join(", ")}
    WHERE \`id\` = ?
  `;
  const [r] = await pool.execute(sql, [...params, nid]);
  return { affectedRows: r.affectedRows };
}

async function setStatusByAdmin(id, status) {
  const nid = Number(id);
  const s = String(status ?? "").trim().toLowerCase();
  if (!Number.isFinite(nid) || nid < 1) return { affectedRows: 0 };

  if (s === "published") {
    const sql = `
      UPDATE \`news_articles\`
      SET \`status\` = 'published',
          \`published_at\` = COALESCE(\`published_at\`, NOW(6))
      WHERE \`id\` = ?
    `;
    const [r] = await pool.execute(sql, [nid]);
    return { affectedRows: r.affectedRows };
  }

  if (s === "draft") {
    const sql = `
      UPDATE \`news_articles\`
      SET \`status\` = 'draft',
          \`published_at\` = NULL
      WHERE \`id\` = ?
    `;
    const [r] = await pool.execute(sql, [nid]);
    return { affectedRows: r.affectedRows };
  }

  return { affectedRows: 0 };
}

module.exports = {
  listPublished,
  getPublishedBySlug,
  listForAdmin,
  getForAdminById,
  insertArticle,
  updateArticle,
  setStatusByAdmin,
  normalizeSlug,
};

