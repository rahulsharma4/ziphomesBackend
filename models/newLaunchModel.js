const { pool } = require("../config/db");

function clampLimit(raw, def = 24, max = 60) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return def;
  return Math.min(n, max);
}

function clampOffset(raw, def = 0) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) return def;
  return n;
}

async function listApprovedProjects({ q, city, limit, offset }) {
  const where = ["p.`status` = 'approved'"];
  const params = [];

  const qv = String(q ?? "").trim();
  if (qv) {
    where.push(
      "(p.`name` LIKE ? OR p.`developer` LIKE ? OR p.`locality` LIKE ? OR p.`district` LIKE ?)",
    );
    const like = `%${qv}%`;
    params.push(like, like, like, like);
  }

  const cv = String(city ?? "").trim();
  if (cv) {
    where.push("p.`city` = ?");
    params.push(cv);
  }

  const lim = clampLimit(limit);
  const off = clampOffset(offset);

  const sql = `
    SELECT
      p.\`id\`,
      p.\`slug\`,
      p.\`name\`,
      p.\`developer\`,
      p.\`city\`,
      p.\`locality\`,
      p.\`district\`,
      p.\`price_min\`,
      p.\`price_max\`,
      p.\`price_label\`,
      p.\`tag\`,
      p.\`tenure\`,
      p.\`possession_year\`,
      p.\`latitude\`,
      p.\`longitude\`,
      p.\`cover_image_url\`,
      p.\`created_at\`
    FROM \`new_launch_projects\` p
    WHERE ${where.join(" AND ")}
    ORDER BY p.\`created_at\` DESC
    LIMIT ? OFFSET ?
  `;
  const [rows] = await pool.execute(sql, [...params, lim, off]);

  const countSql = `
    SELECT COUNT(*) AS total
    FROM \`new_launch_projects\` p
    WHERE ${where.join(" AND ")}
  `;
  const [countRows] = await pool.execute(countSql, params);

  return { rows, total: Number(countRows?.[0]?.total ?? 0), limit: lim, offset: off };
}

async function getApprovedProjectBySlug(slug) {
  const s = String(slug ?? "").trim();
  if (!s) return null;

  const sql = `
    SELECT
      p.\`id\`,
      p.\`slug\`,
      p.\`name\`,
      p.\`developer\`,
      p.\`city\`,
      p.\`locality\`,
      p.\`district\`,
      p.\`price_min\`,
      p.\`price_max\`,
      p.\`price_label\`,
      p.\`tenure\`,
      p.\`tag\`,
      p.\`possession_year\`,
      p.\`latitude\`,
      p.\`longitude\`,
      p.\`cover_image_url\`,
      p.\`brochure_url\`,
      p.\`created_at\`
    FROM \`new_launch_projects\` p
    WHERE p.\`slug\` = ? AND p.\`status\` = 'approved'
    LIMIT 1
  `;
  const [rows] = await pool.execute(sql, [s]);
  return rows?.[0] ?? null;
}

async function listProjectsForAdmin(status) {
  const where = [];
  const params = [];
  const s = String(status ?? "").trim().toLowerCase();
  if (s) {
    where.push("p.`status` = ?");
    params.push(s);
  }

  const sql = `
    SELECT
      p.\`id\`,
      p.\`slug\`,
      p.\`name\`,
      p.\`developer\`,
      p.\`city\`,
      p.\`locality\`,
      p.\`district\`,
      p.\`price_min\`,
      p.\`price_max\`,
      p.\`price_label\`,
      p.\`tag\`,
      p.\`tenure\`,
      p.\`possession_year\`,
      p.\`latitude\`,
      p.\`longitude\`,
      p.\`cover_image_url\`,
      p.\`brochure_url\`,
      p.\`status\`,
      p.\`rejection_reason\`,
      p.\`approved_by\`,
      p.\`approved_at\`,
      p.\`created_at\`,
      p.\`updated_at\`
    FROM \`new_launch_projects\` p
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY p.\`created_at\` DESC
    LIMIT 200
  `;
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function insertProject(payload) {
  const sql = `
    INSERT INTO \`new_launch_projects\`
      (\`name\`, \`developer\`, \`city\`, \`locality\`, \`district\`,
       \`price_min\`, \`price_max\`, \`price_label\`, \`tenure\`, \`tag\`,
       \`possession_year\`, \`latitude\`, \`longitude\`,
       \`cover_image_url\`, \`brochure_url\`, \`slug\`, \`status\`)
    VALUES
      (?, ?, ?, ?, ?,
       ?, ?, ?, ?, ?,
       ?, ?, ?,
       ?, ?, ?, 'pending')
  `;
  const params = [
    payload.name,
    payload.developer,
    payload.city,
    payload.locality,
    payload.district,
    payload.price_min,
    payload.price_max,
    payload.price_label,
    payload.tenure,
    payload.tag,
    payload.possession_year,
    payload.latitude,
    payload.longitude,
    payload.cover_image_url,
    payload.brochure_url,
    payload.slug,
  ];
  const [r] = await pool.execute(sql, params);
  return Number(r.insertId);
}

async function setProjectStatusByAdmin(projectId, status, { approvedBy, rejectionReason }) {
  const id = Number(projectId);
  const s = String(status ?? "").trim().toLowerCase();
  if (!Number.isFinite(id) || id < 1) return { affectedRows: 0 };

  if (s === "approved") {
    const sql = `
      UPDATE \`new_launch_projects\`
      SET \`status\` = 'approved',
          \`rejection_reason\` = NULL,
          \`approved_by\` = ?,
          \`approved_at\` = NOW(6)
      WHERE \`id\` = ?
    `;
    const [r] = await pool.execute(sql, [approvedBy ?? null, id]);
    return { affectedRows: r.affectedRows };
  }

  if (s === "rejected") {
    const sql = `
      UPDATE \`new_launch_projects\`
      SET \`status\` = 'rejected',
          \`rejection_reason\` = ?,
          \`approved_by\` = ?,
          \`approved_at\` = NOW(6)
      WHERE \`id\` = ?
    `;
    const [r] = await pool.execute(sql, [rejectionReason ?? null, approvedBy ?? null, id]);
    return { affectedRows: r.affectedRows };
  }

  if (s === "pending") {
    const sql = `
      UPDATE \`new_launch_projects\`
      SET \`status\` = 'pending',
          \`rejection_reason\` = NULL,
          \`approved_by\` = NULL,
          \`approved_at\` = NULL
      WHERE \`id\` = ?
    `;
    const [r] = await pool.execute(sql, [id]);
    return { affectedRows: r.affectedRows };
  }

  return { affectedRows: 0 };
}

module.exports = {
  listApprovedProjects,
  getApprovedProjectBySlug,
  listProjectsForAdmin,
  insertProject,
  setProjectStatusByAdmin,
};

