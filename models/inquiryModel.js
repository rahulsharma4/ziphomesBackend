/**
 * Inquiry persistence — `inquiries` table (database/schema.sql)
 */
const { pool } = require("../config/db");

/**
 * Owner id for an approved, non-deleted listing (for inquiry eligibility + self-inquiry rule).
 * @returns {Promise<number | null>} listing owner's user id, or null if not eligible
 */
async function getApprovedPropertyOwnerIdForInquiry(propertyId) {
  const [rows] = await pool.execute(
    `SELECT \`user_id\` FROM \`properties\`
     WHERE \`id\` = ? AND \`status\` = 'approved' AND \`is_deleted\` = 0
     LIMIT 1`,
    [propertyId],
  );
  const row = rows[0];
  return row != null ? Number(row.user_id) : null;
}

/**
 * @returns {Promise<boolean>}
 */
async function userHasInquiryForProperty(userId, propertyId) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM \`inquiries\` WHERE \`user_id\` = ? AND \`property_id\` = ? LIMIT 1`,
    [userId, propertyId],
  );
  return rows.length > 0;
}

/**
 * @returns {Promise<number>} insertId
 */
async function insertInquiry({ userId, propertyId, message }) {
  const [result] = await pool.execute(
    `INSERT INTO \`inquiries\` (\`property_id\`, \`user_id\`, \`message\`) VALUES (?, ?, ?)`,
    [propertyId, userId, message],
  );
  return result.insertId;
}

/**
 * One inquiry thread per (user_id, property_id). If already exists, update message + updated_at.
 * @returns {Promise<{ id: number, created: boolean }>}
 */
async function upsertInquiry({ userId, propertyId, message }) {
  const [result] = await pool.execute(
    `INSERT INTO \`inquiries\` (\`property_id\`, \`user_id\`, \`message\`)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       \`message\` = VALUES(\`message\`),
       \`updated_at\` = CURRENT_TIMESTAMP(6)`,
    [propertyId, userId, message],
  );

  // mysql2: insertId is 0 on update; fetch id in that case.
  const insertId = Number(result.insertId || 0);
  if (insertId > 0) return { id: insertId, created: true };

  const [rows] = await pool.execute(
    "SELECT `id` FROM `inquiries` WHERE `user_id` = ? AND `property_id` = ? LIMIT 1",
    [userId, propertyId],
  );
  const id = Number(rows[0]?.id || 0);
  return { id, created: false };
}

/**
 * Upsert + keep buyer snapshot (best-effort).
 * @returns {Promise<{ id: number, created: boolean }>}
 */
async function upsertInquiryWithSnapshot({ userId, propertyId, message, buyerName, buyerEmail, buyerPhone, channel }) {
  const ch = channel === "whatsapp" || channel === "call" ? channel : "web";
  const [result] = await pool.execute(
    `INSERT INTO \`inquiries\`
      (\`property_id\`, \`user_id\`, \`buyer_name\`, \`buyer_email\`, \`buyer_phone\`, \`message\`, \`channel\`)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       \`message\` = VALUES(\`message\`),
       \`channel\` = VALUES(\`channel\`),
       \`buyer_name\` = COALESCE(NULLIF(\`buyer_name\`, ''), VALUES(\`buyer_name\`)),
       \`buyer_email\` = COALESCE(NULLIF(\`buyer_email\`, ''), VALUES(\`buyer_email\`)),
       \`buyer_phone\` = COALESCE(NULLIF(\`buyer_phone\`, ''), VALUES(\`buyer_phone\`)),
       \`updated_at\` = CURRENT_TIMESTAMP(6)`,
    [propertyId, userId, buyerName ?? null, buyerEmail ?? null, buyerPhone ?? null, message, ch],
  );

  const insertId = Number(result.insertId || 0);
  if (insertId > 0) return { id: insertId, created: true };

  const [rows] = await pool.execute(
    "SELECT `id` FROM `inquiries` WHERE `user_id` = ? AND `property_id` = ? LIMIT 1",
    [userId, propertyId],
  );
  const id = Number(rows[0]?.id || 0);
  return { id, created: false };
}

/**
 * For notifications: fetch listing owner + title.
 */
async function getListingOwnerAndTitle(propertyId) {
  const [rows] = await pool.execute(
    "SELECT `user_id`, `title`, `slug` FROM `properties` WHERE `id` = ? AND `is_deleted` = 0 LIMIT 1",
    [propertyId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    ownerUserId: Number(row.user_id),
    title: String(row.title ?? "").trim(),
    slug: row.slug != null ? String(row.slug).trim() : "",
  };
}

const SELLER_INQUIRIES_WHERE = `
  p.\`user_id\` = ?
  AND p.\`is_deleted\` = 0
  AND p.\`status\` = 'approved'
`;

/**
 * Leads for listings owned by the seller (JOIN inquiries + properties).
 * Only rows where the property is approved and not soft-deleted.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findInquiriesForSeller(sellerUserId, page, limit) {
  const offset = (page - 1) * limit;

  const [countResult] = await pool.execute(
    `SELECT COUNT(*) AS \`total\`
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     WHERE ${SELLER_INQUIRIES_WHERE}`,
    [sellerUserId],
  );
  const totalRaw = countResult[0] && countResult[0].total;
  const total = Number(totalRaw);

  const [rows] = await pool.execute(
    `SELECT
       i.\`id\`,
       i.\`property_id\`,
       p.\`title\` AS \`title\`,
       i.\`user_id\`,
       COALESCE(NULLIF(i.\`buyer_name\`, ''), u.\`name\`) AS \`buyer_name\`,
       COALESCE(NULLIF(i.\`buyer_phone\`, ''), u.\`phone\`) AS \`buyer_phone\`,
       COALESCE(NULLIF(i.\`buyer_email\`, ''), u.\`email\`) AS \`buyer_email\`,
       i.\`message\`,
       i.\`created_at\`,
       i.\`status\`,
       i.\`contacted_at\`,
       i.\`closed_at\`,
       p.\`slug\` AS \`slug\`,
       (
         SELECT COUNT(*)
         FROM \`inquiry_messages\` m
         WHERE m.\`inquiry_id\` = i.\`id\`
           AND m.\`sender_role\` = 'buyer'
           AND m.\`seller_read_at\` IS NULL
       ) AS \`unread_count\`
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     INNER JOIN \`users\` u ON u.\`id\` = i.\`user_id\`
     WHERE ${SELLER_INQUIRIES_WHERE}
     ORDER BY i.\`created_at\` DESC, i.\`id\` DESC
     LIMIT ? OFFSET ?`,
    [sellerUserId, limit, offset],
  );

  return { rows, total };
}

/**
 * Inquiries sent by a buyer (JOIN inquiries + properties).
 * Includes only properties that still exist (not deleted).
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findInquiriesSentByUser(buyerUserId, page, limit) {
  const offset = (page - 1) * limit;

  const [countResult] = await pool.execute(
    `SELECT COUNT(*) AS \`total\`
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     WHERE i.\`user_id\` = ? AND p.\`is_deleted\` = 0`,
    [buyerUserId],
  );
  const total = Number(countResult[0]?.total ?? 0);

  const [rows] = await pool.execute(
    `SELECT
       i.\`id\`,
       i.\`property_id\`,
       p.\`title\` AS \`title\`,
       p.\`slug\` AS \`slug\`,
       p.\`city\` AS \`city\`,
       p.\`locality\` AS \`locality\`,
       p.\`listing_type\` AS \`listing_type\`,
       p.\`status\` AS \`property_status\`,
       i.\`message\`,
       i.\`created_at\`,
      i.\`status\`,
      (
        SELECT COUNT(*)
        FROM \`inquiry_messages\` m
        WHERE m.\`inquiry_id\` = i.\`id\`
          AND m.\`sender_role\` IN ('seller','admin')
          AND m.\`buyer_read_at\` IS NULL
      ) AS \`unread_count\`
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     WHERE i.\`user_id\` = ? AND p.\`is_deleted\` = 0
     ORDER BY i.\`created_at\` DESC, i.\`id\` DESC
     LIMIT ? OFFSET ?`,
    [buyerUserId, limit, offset],
  );

  return { rows, total };
}

/**
 * All inquiries for admin (JOIN properties), optional filters, paginated.
 * @param {{ status: string | null, propertyId: number | null }} filters
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findInquiriesForAdmin(filters, page, limit) {
  const offset = (page - 1) * limit;
  const parts = [];
  const filterParams = [];

  if (filters.status != null) {
    parts.push("i.`status` = ?");
    filterParams.push(filters.status);
  }
  if (filters.propertyId != null) {
    parts.push("i.`property_id` = ?");
    filterParams.push(filters.propertyId);
  }

  const whereSql = parts.length > 0 ? `WHERE ${parts.join(" AND ")}` : "";

  const fromJoin = `
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     INNER JOIN \`users\` u ON u.\`id\` = i.\`user_id\`
     ${whereSql}`;

  const [countResult] = await pool.execute(
    `SELECT COUNT(*) AS \`total\`${fromJoin}`,
    filterParams,
  );
  const totalRaw = countResult[0] && countResult[0].total;
  const total = Number(totalRaw);

  const [rows] = await pool.execute(
    `SELECT
       i.\`id\`,
       i.\`property_id\`,
       p.\`title\` AS \`title\`,
       i.\`user_id\`,
       COALESCE(NULLIF(i.\`buyer_name\`, ''), u.\`name\`) AS \`buyer_name\`,
       COALESCE(NULLIF(i.\`buyer_phone\`, ''), u.\`phone\`) AS \`buyer_phone\`,
       COALESCE(NULLIF(i.\`buyer_email\`, ''), u.\`email\`) AS \`buyer_email\`,
       i.\`message\`,
       i.\`created_at\`,
       i.\`status\`,
       i.\`assigned_admin_user_id\`,
       i.\`assigned_at\`,
       i.\`contacted_at\`,
       i.\`closed_at\`
     ${fromJoin}
     ORDER BY i.\`created_at\` DESC, i.\`id\` DESC
     LIMIT ? OFFSET ?`,
    [...filterParams, limit, offset],
  );

  return { rows, total };
}

async function setInquiryAssignmentByAdmin(inquiryId, assignedAdminUserId) {
  const iid = Number(inquiryId);
  if (!Number.isFinite(iid) || iid < 1) return { affectedRows: 0 };

  const aid = assignedAdminUserId != null ? Number(assignedAdminUserId) : null;

  if (aid == null) {
    const [r] = await pool.execute(
      "UPDATE `inquiries` SET `assigned_admin_user_id` = NULL, `assigned_at` = NULL WHERE `id` = ?",
      [iid],
    );
    return { affectedRows: r.affectedRows };
  }

  if (!Number.isFinite(aid) || aid < 1) return { affectedRows: 0 };

  const [r] = await pool.execute(
    "UPDATE `inquiries` SET `assigned_admin_user_id` = ?, `assigned_at` = NOW(6) WHERE `id` = ?",
    [aid, iid],
  );
  return { affectedRows: r.affectedRows };
}

/**
 * @returns {Promise<string | null>} status or null if not found
 */
async function getInquiryStatusById(inquiryId) {
  const [rows] = await pool.execute(
    "SELECT `status` FROM `inquiries` WHERE `id` = ? LIMIT 1",
    [inquiryId],
  );
  const row = rows[0];
  return row != null ? String(row.status) : null;
}

/**
 * Admin update inquiry status.
 * @returns {Promise<number>} affectedRows
 */
async function updateInquiryStatusById(inquiryId, status, updatedByUserId) {
  const uid = updatedByUserId != null ? Number(updatedByUserId) : null;
  const [result] = await pool.execute(
    `UPDATE \`inquiries\`
     SET \`status\` = ?,
         \`status_updated_by\` = ?,
         \`status_updated_at\` = CURRENT_TIMESTAMP(6),
         \`contacted_at\` = CASE WHEN ? = 'contacted' AND \`contacted_at\` IS NULL THEN CURRENT_TIMESTAMP(6) ELSE \`contacted_at\` END,
         \`closed_at\` = CASE WHEN ? = 'closed' THEN CURRENT_TIMESTAMP(6) ELSE \`closed_at\` END
     WHERE \`id\` = ?`,
    [status, Number.isFinite(uid) && uid > 0 ? uid : null, status, status, inquiryId],
  );
  return result.affectedRows;
}

/**
 * Seller update inquiry status (only for inquiries on seller's approved listings).
 * @returns {Promise<number>} affectedRows
 */
async function updateInquiryStatusForSeller(inquiryId, sellerUserId, status) {
  const [result] = await pool.execute(
    `UPDATE \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     SET i.\`status\` = ?,
         i.\`status_updated_by\` = ?,
         i.\`status_updated_at\` = CURRENT_TIMESTAMP(6),
         i.\`contacted_at\` = CASE WHEN ? = 'contacted' AND i.\`contacted_at\` IS NULL THEN CURRENT_TIMESTAMP(6) ELSE i.\`contacted_at\` END,
         i.\`closed_at\` = CASE WHEN ? = 'closed' THEN CURRENT_TIMESTAMP(6) ELSE i.\`closed_at\` END
     WHERE i.\`id\` = ?
       AND p.\`user_id\` = ?
       AND p.\`is_deleted\` = 0
       AND p.\`status\` = 'approved'`,
    [status, sellerUserId, status, status, inquiryId, sellerUserId],
  );
  return result.affectedRows;
}

/**
 * For notifications: fetch buyer + property metadata for an inquiry.
 */
async function getInquiryParticipantsForNotifications(inquiryId) {
  const iid = Number(inquiryId);
  if (!Number.isFinite(iid) || iid < 1) return null;
  const [rows] = await pool.execute(
    `SELECT
       i.\`id\` AS inquiry_id,
       i.\`user_id\` AS buyer_user_id,
       i.\`property_id\` AS property_id,
       p.\`user_id\` AS seller_user_id,
       p.\`title\` AS title,
       p.\`slug\` AS slug
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     WHERE i.\`id\` = ?
     LIMIT 1`,
    [iid],
  );
  const r = rows?.[0];
  if (!r) return null;
  return {
    buyerUserId: Number(r.buyer_user_id) || null,
    sellerUserId: Number(r.seller_user_id) || null,
    propertyId: Number(r.property_id) || null,
    title: String(r.title ?? "").trim(),
    slug: r.slug != null ? String(r.slug).trim() : "",
  };
}

module.exports = {
  getApprovedPropertyOwnerIdForInquiry,
  userHasInquiryForProperty,
  insertInquiry,
  upsertInquiry,
  upsertInquiryWithSnapshot,
  findInquiriesForSeller,
  findInquiriesSentByUser,
  findInquiriesForAdmin,
  getListingOwnerAndTitle,
  getInquiryStatusById,
  getInquiryParticipantsForNotifications,
  updateInquiryStatusById,
  updateInquiryStatusForSeller,
  setInquiryAssignmentByAdmin,
};
