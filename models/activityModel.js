const { pool } = require("../config/db");

async function upsertRecentlyViewed(userId, propertyId) {
  const uid = Number(userId);
  const pid = Number(propertyId);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!Number.isFinite(pid) || pid < 1) return 0;

  // Insert or update timestamp.
  const [result] = await pool.execute(
    `INSERT INTO \`user_recently_viewed\` (\`user_id\`, \`property_id\`, \`viewed_at\`)
     VALUES (?, ?, CURRENT_TIMESTAMP(6))
     ON DUPLICATE KEY UPDATE \`viewed_at\` = VALUES(\`viewed_at\`)`,
    [uid, pid],
  );
  return result.affectedRows;
}

async function listRecentlyViewed(userId, limit) {
  const uid = Number(userId);
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 50 ? Math.floor(n) : 20;

  const [rows] = await pool.execute(
    `SELECT
      rv.\`property_id\`, rv.\`viewed_at\`,
      p.\`id\`, p.\`title\`, p.\`price\`, p.\`city\`, p.\`locality\`, p.\`type\`,
      p.\`area\`, p.\`area_unit\`, p.\`listing_type\`, p.\`slug\`, p.\`created_at\`,
      pi.\`image_url\` AS \`cover_image\`
    FROM \`user_recently_viewed\` rv
    JOIN \`properties\` p ON p.\`id\` = rv.\`property_id\`
    LEFT JOIN \`property_images\` pi
      ON pi.\`id\` = (
        SELECT \`id\` FROM \`property_images\`
        WHERE \`property_id\` = p.\`id\` AND \`is_cover\` = 1 AND \`moderation_status\` = 'approved'
        LIMIT 1
      )
    WHERE rv.\`user_id\` = ? AND p.\`is_deleted\` = 0
    ORDER BY rv.\`viewed_at\` DESC
    LIMIT ?`,
    [uid, safe],
  );
  return rows;
}

async function createSavedSearch(userId, { label, url, meta }) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return null;
  const l = String(label ?? "").trim().slice(0, 140);
  const u = String(url ?? "").trim().slice(0, 2048);
  if (!l || !u) return null;
  const metaJson = meta == null ? null : JSON.stringify(meta).slice(0, 8000);

  const [result] = await pool.execute(
    "INSERT INTO `user_saved_searches` (`user_id`, `label`, `url`, `meta`) VALUES (?, ?, ?, ?)",
    [uid, l, u, metaJson],
  );
  return result.insertId;
}

/**
 * Saved searches with alerts turned on (for matcher job).
 * @returns {Promise<object[]>}
 */
async function listSavedSearchesWithAlertsEnabled() {
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`user_id\`, \`label\`, \`url\`, \`meta\`, \`alert_email\`, \`alert_in_app\`
     FROM \`user_saved_searches\`
     WHERE \`alert_enabled\` = 1`,
  );
  return rows;
}

async function listSavedSearches(userId, limit) {
  const uid = Number(userId);
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 100 ? Math.floor(n) : 30;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`label\`, \`url\`, \`meta\`, \`created_at\`,
            \`alert_enabled\`, \`alert_email\`, \`alert_in_app\`
     FROM \`user_saved_searches\`
     WHERE \`user_id\` = ? ORDER BY \`id\` DESC LIMIT ?`,
    [uid, safe],
  );
  return rows;
}

async function findSavedSearchByIdForUser(userId, id) {
  const uid = Number(userId);
  const sid = Number(id);
  if (!Number.isFinite(uid) || uid < 1) return null;
  if (!Number.isFinite(sid) || sid < 1) return null;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`label\`, \`url\`, \`alert_enabled\`, \`alert_email\`, \`alert_in_app\`
     FROM \`user_saved_searches\`
     WHERE \`id\` = ? AND \`user_id\` = ?
     LIMIT 1`,
    [sid, uid],
  );
  return rows[0] ?? null;
}

/**
 * @returns {Promise<number>} affected rows
 */
async function updateSavedSearchAlerts(userId, id, { alert_enabled, alert_email, alert_in_app }) {
  const uid = Number(userId);
  const sid = Number(id);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!Number.isFinite(sid) || sid < 1) return 0;

  const ae = alert_enabled === 1 || alert_enabled === true ? 1 : 0;
  const em = alert_email === 1 || alert_email === true ? 1 : 0;
  const ia = alert_in_app === 0 || alert_in_app === false ? 0 : 1;

  const [result] = await pool.execute(
    `UPDATE \`user_saved_searches\`
     SET \`alert_enabled\` = ?, \`alert_email\` = ?, \`alert_in_app\` = ?
     WHERE \`id\` = ? AND \`user_id\` = ?`,
    [ae, em, ia, sid, uid],
  );
  return result.affectedRows;
}

async function insertInAppNotification(userId, { kind, title, body, meta }) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return null;
  const k = String(kind ?? "").trim().slice(0, 40);
  const t = String(title ?? "").trim().slice(0, 200);
  const b = String(body ?? "").trim().slice(0, 8000);
  if (!k || !t || !b) return null;

  let metaJson = null;
  if (meta != null && typeof meta === "object") {
    try {
      metaJson = JSON.stringify(meta).slice(0, 8000);
    } catch {
      metaJson = null;
    }
  }

  const [result] = await pool.execute(
    `INSERT INTO \`user_in_app_notifications\` (\`user_id\`, \`kind\`, \`title\`, \`body\`, \`meta\`)
     VALUES (?, ?, ?, ?, ?)`,
    [uid, k, t, b, metaJson],
  );
  return result.insertId;
}

async function listInAppNotifications(userId, limit) {
  const uid = Number(userId);
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 100 ? Math.floor(n) : 30;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`kind\`, \`title\`, \`body\`, \`meta\`, \`read_at\`, \`created_at\`
     FROM \`user_in_app_notifications\`
     WHERE \`user_id\` = ?
     ORDER BY \`id\` DESC
     LIMIT ?`,
    [uid, safe],
  );
  return rows;
}

async function countUnreadInAppNotifications(userId) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS \`c\` FROM \`user_in_app_notifications\`
     WHERE \`user_id\` = ? AND \`read_at\` IS NULL`,
    [uid],
  );
  return Number(rows[0]?.c ?? 0);
}

async function markInAppNotificationRead(userId, notificationId) {
  const uid = Number(userId);
  const nid = Number(notificationId);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!Number.isFinite(nid) || nid < 1) return 0;
  const [result] = await pool.execute(
    `UPDATE \`user_in_app_notifications\`
     SET \`read_at\` = CURRENT_TIMESTAMP(6)
     WHERE \`id\` = ? AND \`user_id\` = ? AND \`read_at\` IS NULL`,
    [nid, uid],
  );
  return result.affectedRows;
}

async function deleteSavedSearch(userId, id) {
  const uid = Number(userId);
  const sid = Number(id);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!Number.isFinite(sid) || sid < 1) return 0;
  const [result] = await pool.execute(
    "DELETE FROM `user_saved_searches` WHERE `id` = ? AND `user_id` = ?",
    [sid, uid],
  );
  return result.affectedRows;
}

const RECENT_SEARCH_KEEP = 40;

async function pruneRecentSearches(userId, keep) {
  const uid = Number(userId);
  const k = Number(keep);
  const safeKeep =
    Number.isFinite(k) && k >= RECENT_SEARCH_KEEP && k <= 100 ? Math.floor(k) : RECENT_SEARCH_KEEP;

  const [keepRows] = await pool.execute(
    `SELECT \`id\` FROM \`user_recent_searches\` WHERE \`user_id\` = ? ORDER BY \`searched_at\` DESC LIMIT ?`,
    [uid, safeKeep],
  );
  const keepIds = keepRows.map((r) => r.id);
  if (keepIds.length === 0) return;

  const placeholders = keepIds.map(() => "?").join(",");
  await pool.execute(
    `DELETE FROM \`user_recent_searches\` WHERE \`user_id\` = ? AND \`id\` NOT IN (${placeholders})`,
    [uid, ...keepIds],
  );
}

/**
 * Upsert by (user_id, url_hash); keeps latest normalized URL + bumps searched_at.
 */
async function upsertRecentSearch(userId, normalizedUrl, urlHash, meta) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  const url = String(normalizedUrl ?? "").trim().slice(0, 2048);
  const hash = String(urlHash ?? "").trim().slice(0, 64);
  if (!url || hash.length !== 64) return 0;

  let metaJson = null;
  if (meta != null && typeof meta === "object") {
    try {
      metaJson = JSON.stringify(meta).slice(0, 8000);
    } catch {
      metaJson = null;
    }
  }

  await pool.execute(
    `INSERT INTO \`user_recent_searches\` (\`user_id\`, \`url\`, \`url_hash\`, \`meta\`)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       \`url\` = VALUES(\`url\`),
       \`searched_at\` = CURRENT_TIMESTAMP(6),
       \`meta\` = COALESCE(VALUES(\`meta\`), \`meta\`)`,
    [uid, url, hash, metaJson],
  );

  await pruneRecentSearches(uid, RECENT_SEARCH_KEEP);
  return 1;
}

async function listRecentSearches(userId, limit) {
  const uid = Number(userId);
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 100 ? Math.floor(n) : 30;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`url\`, \`meta\`, \`searched_at\`
     FROM \`user_recent_searches\`
     WHERE \`user_id\` = ?
     ORDER BY \`searched_at\` DESC
     LIMIT ?`,
    [uid, safe],
  );
  return rows;
}

async function deleteRecentSearch(userId, id) {
  const uid = Number(userId);
  const rid = Number(id);
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!Number.isFinite(rid) || rid < 1) return 0;
  const [result] = await pool.execute(
    "DELETE FROM `user_recent_searches` WHERE `id` = ? AND `user_id` = ?",
    [rid, uid],
  );
  return result.affectedRows;
}

module.exports = {
  upsertRecentlyViewed,
  listRecentlyViewed,
  createSavedSearch,
  listSavedSearchesWithAlertsEnabled,
  listSavedSearches,
  findSavedSearchByIdForUser,
  updateSavedSearchAlerts,
  deleteSavedSearch,
  upsertRecentSearch,
  listRecentSearches,
  deleteRecentSearch,
  insertInAppNotification,
  listInAppNotifications,
  countUnreadInAppNotifications,
  markInAppNotificationRead,
};

