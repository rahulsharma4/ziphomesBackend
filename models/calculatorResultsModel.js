const { pool } = require("../config/db");

function clampLimit(raw, def = 20, max = 100) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return def;
  return Math.min(n, max);
}

function clampOffset(raw, def = 0) {
  const n = parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) return def;
  return n;
}

async function listForUser(userId, { tool_slug, limit, offset }) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return { rows: [], total: 0, limit: 0, offset: 0 };

  const where = ["r.`user_id` = ?"];
  const params = [uid];

  const ts = String(tool_slug ?? "").trim();
  if (ts) {
    where.push("r.`tool_slug` = ?");
    params.push(ts);
  }

  const lim = clampLimit(limit);
  const off = clampOffset(offset);

  const sql = `
    SELECT
      r.\`id\`,
      r.\`tool_slug\`,
      r.\`title\`,
      r.\`inputs_json\`,
      r.\`result_json\`,
      r.\`created_at\`
    FROM \`user_saved_calculator_results\` r
    WHERE ${where.join(" AND ")}
    ORDER BY r.\`created_at\` DESC
    LIMIT ? OFFSET ?
  `;
  const [rows] = await pool.execute(sql, [...params, lim, off]);

  const countSql = `
    SELECT COUNT(*) AS total
    FROM \`user_saved_calculator_results\` r
    WHERE ${where.join(" AND ")}
  `;
  const [countRows] = await pool.execute(countSql, params);

  return { rows, total: Number(countRows?.[0]?.total ?? 0), limit: lim, offset: off };
}

async function insertForUser(userId, payload) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return { id: null };

  const toolSlug = String(payload?.tool_slug ?? "").trim();
  const title = String(payload?.title ?? "").trim();
  if (!toolSlug || !title) return { id: null };

  const sql = `
    INSERT INTO \`user_saved_calculator_results\`
      (\`user_id\`, \`tool_slug\`, \`title\`, \`inputs_json\`, \`result_json\`)
    VALUES
      (?, ?, ?, ?, ?)
  `;
  const [r] = await pool.execute(sql, [
    uid,
    toolSlug,
    title,
    JSON.stringify(payload?.inputs_json ?? {}),
    JSON.stringify(payload?.result_json ?? {}),
  ]);
  return { id: Number(r.insertId) };
}

async function deleteForUser(userId, id) {
  const uid = Number(userId);
  const rid = Number(id);
  if (!Number.isFinite(uid) || uid < 1) return { affectedRows: 0 };
  if (!Number.isFinite(rid) || rid < 1) return { affectedRows: 0 };

  const sql = `DELETE FROM \`user_saved_calculator_results\` WHERE \`id\` = ? AND \`user_id\` = ?`;
  const [r] = await pool.execute(sql, [rid, uid]);
  return { affectedRows: r.affectedRows };
}

module.exports = { listForUser, insertForUser, deleteForUser };

