const { pool } = require("../config/db");

function buildSearchWhere(query) {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return { whereSql: "", params: [] };
  const like = `%${q}%`;
  return {
    whereSql: `AND (
      LOWER(a.\`name\`) LIKE ?
      OR LOWER(a.\`agency\`) LIKE ?
      OR LOWER(COALESCE(a.\`areas\`, '')) LIKE ?
      OR LOWER(COALESCE(a.\`rera_id\`, '')) LIKE ?
      OR LOWER(COALESCE(a.\`city\`, '')) LIKE ?
    )`,
    params: [like, like, like, like, like],
  };
}

async function listApprovedAgents({ query, page, limit }) {
  const offset = (page - 1) * limit;
  const { whereSql, params } = buildSearchWhere(query);

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS \`total\`
     FROM \`agents\` a
     WHERE a.\`status\` = 'approved' ${whereSql}`,
    params,
  );
  const total = Number(countRows[0]?.total ?? 0);

  const [rows] = await pool.execute(
    `SELECT
       a.\`id\`,
       a.\`name\`,
       a.\`title\`,
       a.\`agency\`,
       a.\`areas\`,
       a.\`rera_id\`,
       a.\`phone\`,
       a.\`whatsapp\`,
       a.\`city\`,
       a.\`image_url\`
     FROM \`agents\` a
     WHERE a.\`status\` = 'approved' ${whereSql}
     ORDER BY a.\`created_at\` DESC, a.\`id\` DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { rows, total };
}

async function createAgentApplication({ createdByUserId, name, title, agency, areas, rera_id, phone, whatsapp, city, image_url }) {
  const [result] = await pool.execute(
    `INSERT INTO \`agents\`
      (\`created_by_user_id\`, \`name\`, \`title\`, \`agency\`, \`areas\`, \`rera_id\`, \`phone\`, \`whatsapp\`, \`city\`, \`image_url\`)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      createdByUserId ?? null,
      name,
      title ?? null,
      agency,
      areas ?? null,
      rera_id ?? null,
      phone ?? null,
      whatsapp ?? null,
      city ?? null,
      image_url ?? null,
    ],
  );
  return result.insertId;
}

async function listAgentsForAdmin({ status }) {
  const parts = [];
  const params = [];
  if (status) {
    parts.push("a.`status` = ?");
    params.push(status);
  }
  const whereSql = parts.length ? `WHERE ${parts.join(" AND ")}` : "";
  const [rows] = await pool.execute(
    `SELECT
       a.\`id\`, a.\`status\`, a.\`created_at\`,
       a.\`name\`, a.\`title\`, a.\`agency\`, a.\`areas\`, a.\`rera_id\`,
       a.\`phone\`, a.\`whatsapp\`, a.\`city\`, a.\`image_url\`,
       a.\`rejection_reason\`, a.\`approved_by\`, a.\`approved_at\`,
       a.\`created_by_user_id\`
     FROM \`agents\` a
     ${whereSql}
     ORDER BY a.\`created_at\` DESC, a.\`id\` DESC`,
    params,
  );
  return rows;
}

async function setAgentStatusByAdmin({ agentId, status, adminUserId, rejectionReason }) {
  const [result] = await pool.execute(
    `UPDATE \`agents\`
     SET \`status\` = ?,
         \`rejection_reason\` = ?,
         \`approved_by\` = ?,
         \`approved_at\` = CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP(6) ELSE NULL END
     WHERE \`id\` = ?`,
    [
      status,
      status === "rejected" ? (rejectionReason ?? "Rejected by admin") : null,
      status === "approved" ? adminUserId : null,
      status,
      agentId,
    ],
  );
  return result.affectedRows;
}

async function seedAgentsIfEmpty(seedRows) {
  const [countRows] = await pool.execute("SELECT COUNT(*) AS `n` FROM `agents`");
  const n = Number(countRows[0]?.n ?? 0);
  if (n > 0) return { seeded: 0, skipped: true };

  let seeded = 0;
  for (const a of seedRows) {
    // Seed as approved so directory works immediately.
    const [result] = await pool.execute(
      `INSERT INTO \`agents\`
        (\`created_by_user_id\`, \`name\`, \`title\`, \`agency\`, \`areas\`, \`rera_id\`, \`phone\`, \`whatsapp\`, \`city\`, \`image_url\`, \`status\`, \`approved_by\`, \`approved_at\`)
       VALUES (NULL, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'approved', NULL, CURRENT_TIMESTAMP(6))`,
      [a.name, a.title ?? null, a.agency, a.areas ?? null, a.rera_id ?? null, a.image_url ?? null],
    );
    if (result.insertId) seeded += 1;
  }

  return { seeded, skipped: false };
}

module.exports = {
  listApprovedAgents,
  createAgentApplication,
  listAgentsForAdmin,
  setAgentStatusByAdmin,
  seedAgentsIfEmpty,
};

