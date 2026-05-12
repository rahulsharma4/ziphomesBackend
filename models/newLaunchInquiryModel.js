const { pool } = require("../config/db");

async function getApprovedProjectIdBySlug(slug) {
  const s = String(slug ?? "").trim();
  if (!s) return null;
  const [rows] = await pool.execute(
    "SELECT `id` FROM `new_launch_projects` WHERE `slug` = ? AND `status` = 'approved' LIMIT 1",
    [s],
  );
  const id = Number(rows?.[0]?.id ?? 0);
  return id > 0 ? id : null;
}

async function insertInquiry({
  projectId,
  userId,
  buyerName,
  buyerEmail,
  buyerPhone,
  message,
  channel,
}) {
  const ch = channel === "whatsapp" || channel === "call" ? channel : "web";
  const [r] = await pool.execute(
    `INSERT INTO \`new_launch_inquiries\`
      (\`project_id\`, \`user_id\`, \`buyer_name\`, \`buyer_email\`, \`buyer_phone\`, \`message\`, \`channel\`)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [projectId, userId ?? null, buyerName ?? null, buyerEmail ?? null, buyerPhone ?? null, message ?? null, ch],
  );
  return Number(r.insertId || 0);
}

async function listForAdmin({ status }) {
  const where = [];
  const params = [];
  const s = String(status ?? "").trim().toLowerCase();
  if (s) {
    where.push("i.`status` = ?");
    params.push(s);
  }

  const sql = `
    SELECT
      i.\`id\`,
      i.\`project_id\`,
      i.\`user_id\`,
      i.\`buyer_name\`,
      i.\`buyer_email\`,
      i.\`buyer_phone\`,
      i.\`message\`,
      i.\`channel\`,
      i.\`status\`,
      i.\`contacted_at\`,
      i.\`closed_at\`,
      i.\`status_updated_by\`,
      i.\`status_updated_at\`,
      i.\`created_at\`,
      p.\`name\` AS project_name,
      p.\`city\` AS project_city,
      p.\`slug\` AS project_slug
    FROM \`new_launch_inquiries\` i
    INNER JOIN \`new_launch_projects\` p ON p.\`id\` = i.\`project_id\`
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY i.\`created_at\` DESC
    LIMIT 200
  `;
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function updateStatusByAdmin(inquiryId, status, adminUserId) {
  const id = Number(inquiryId);
  if (!Number.isFinite(id) || id < 1) return { affectedRows: 0 };

  const s = String(status ?? "").trim().toLowerCase();
  if (s === "contacted") {
    const [r] = await pool.execute(
      `UPDATE \`new_launch_inquiries\`
       SET \`status\` = 'contacted',
           \`contacted_at\` = COALESCE(\`contacted_at\`, NOW(6)),
           \`status_updated_by\` = ?,
           \`status_updated_at\` = NOW(6)
       WHERE \`id\` = ?`,
      [adminUserId ?? null, id],
    );
    return { affectedRows: r.affectedRows };
  }

  if (s === "closed") {
    const [r] = await pool.execute(
      `UPDATE \`new_launch_inquiries\`
       SET \`status\` = 'closed',
           \`closed_at\` = COALESCE(\`closed_at\`, NOW(6)),
           \`status_updated_by\` = ?,
           \`status_updated_at\` = NOW(6)
       WHERE \`id\` = ?`,
      [adminUserId ?? null, id],
    );
    return { affectedRows: r.affectedRows };
  }

  if (s === "open") {
    const [r] = await pool.execute(
      `UPDATE \`new_launch_inquiries\`
       SET \`status\` = 'open',
           \`status_updated_by\` = ?,
           \`status_updated_at\` = NOW(6)
       WHERE \`id\` = ?`,
      [adminUserId ?? null, id],
    );
    return { affectedRows: r.affectedRows };
  }

  return { affectedRows: 0 };
}

module.exports = {
  getApprovedProjectIdBySlug,
  insertInquiry,
  listForAdmin,
  updateStatusByAdmin,
};

