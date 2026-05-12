const { pool } = require("../config/db");

/**
 * Admin audit logs — minimal, append-only.
 */
async function insertAdminAuditLog({ adminId, action, targetUserId, meta }) {
  const a = String(action ?? "").trim().slice(0, 80);
  const admin_id = Number(adminId);
  const target_user_id = targetUserId == null ? null : Number(targetUserId);
  const metaJson = meta == null ? null : JSON.stringify(meta).slice(0, 8000);

  await pool.execute(
    "INSERT INTO `admin_audit_logs` (`admin_id`, `action`, `target_user_id`, `meta`) VALUES (?, ?, ?, ?)",
    [admin_id, a, Number.isFinite(target_user_id) ? target_user_id : null, metaJson],
  );
}

async function listAdminAuditLogs(limit) {
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 200 ? Math.floor(n) : 50;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`admin_id\`, \`action\`, \`target_user_id\`, \`meta\`, \`created_at\`
     FROM \`admin_audit_logs\`
     ORDER BY \`id\` DESC
     LIMIT ?`,
    [safe],
  );
  return rows;
}

/**
 * Newest first, with admin + target user labels for UI.
 * @returns {Promise<object[]>}
 */
async function listAdminAuditLogsEnriched(limit) {
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 200 ? Math.floor(n) : 50;
  const [rows] = await pool.execute(
    `SELECT
       l.\`id\`, l.\`admin_id\`, l.\`action\`, l.\`target_user_id\`, l.\`meta\`, l.\`created_at\`,
       au.\`name\` AS \`admin_name\`, au.\`email\` AS \`admin_email\`,
       tu.\`name\` AS \`target_user_name\`, tu.\`email\` AS \`target_user_email\`
     FROM \`admin_audit_logs\` l
     LEFT JOIN \`users\` au ON au.\`id\` = l.\`admin_id\`
     LEFT JOIN \`users\` tu ON tu.\`id\` = l.\`target_user_id\`
     ORDER BY l.\`id\` DESC
     LIMIT ?`,
    [safe],
  );
  return rows;
}

module.exports = { insertAdminAuditLog, listAdminAuditLogs, listAdminAuditLogsEnriched };

