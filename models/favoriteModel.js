/**
 * Favorites persistence — `favorites` table (database/schema.sql)
 */
const { pool } = require("../config/db");

/**
 * Eligible listing for saving: exists, approved, not soft-deleted.
 * @returns {Promise<boolean>}
 */
async function isPropertyApprovedForFavorite(propertyId) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM \`properties\`
     WHERE \`id\` = ? AND \`status\` = 'approved' AND \`is_deleted\` = 0
     LIMIT 1`,
    [propertyId],
  );
  return rows.length > 0;
}

/**
 * @returns {Promise<number>} insertId
 */
async function insertFavorite({ userId, propertyId }) {
  const [result] = await pool.execute(
    `INSERT INTO \`favorites\` (\`user_id\`, \`property_id\`) VALUES (?, ?)`,
    [userId, propertyId],
  );
  return result.insertId;
}

/**
 * @returns {Promise<number>} affectedRows
 */
async function deleteFavoriteByUserAndProperty(userId, propertyId) {
  const [result] = await pool.execute(
    `DELETE FROM \`favorites\` WHERE \`user_id\` = ? AND \`property_id\` = ?`,
    [userId, propertyId],
  );
  return result.affectedRows;
}

const FAVORITES_LIST_WHERE = `
  f.\`user_id\` = ?
  AND p.\`is_deleted\` = 0
  AND p.\`status\` = 'approved'
`;

/**
 * Saved listings for the user: approved, non-deleted properties only; paginated.
 * Omits property owner id (`user_id`) from the SELECT list.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findFavoritesForUser(userId, page, limit) {
  const offset = (page - 1) * limit;

  const [countResult] = await pool.execute(
    `SELECT COUNT(*) AS \`total\`
     FROM \`favorites\` f
     INNER JOIN \`properties\` p ON p.\`id\` = f.\`property_id\`
     WHERE ${FAVORITES_LIST_WHERE}`,
    [userId],
  );
  const total = Number(countResult[0]?.total ?? 0);

  const [rows] = await pool.execute(
    `SELECT
       p.\`id\`,
       p.\`title\`,
       p.\`description\`,
       p.\`price\`,
       p.\`city\`,
       p.\`locality\`,
       p.\`type\`,
       p.\`bhk\`,
       p.\`area\`,
       p.\`area_unit\`,
       p.\`listing_type\`,
       p.\`slug\`,
       p.\`created_at\`,
       pi.\`image_url\` AS \`cover_image\`
     FROM \`favorites\` f
     INNER JOIN \`properties\` p ON p.\`id\` = f.\`property_id\`
     LEFT JOIN \`property_images\` pi
       ON pi.\`id\` = (
         SELECT \`id\` FROM \`property_images\`
         WHERE \`property_id\` = p.\`id\` AND \`moderation_status\` = 'approved'
         ORDER BY \`is_cover\` DESC, \`sort_order\` ASC, \`id\` ASC
         LIMIT 1
       )
     WHERE ${FAVORITES_LIST_WHERE}
     ORDER BY f.\`created_at\` DESC, f.\`id\` DESC
     LIMIT ? OFFSET ?`,
    [userId, limit, offset],
  );

  return { rows, total };
}

module.exports = {
  isPropertyApprovedForFavorite,
  insertFavorite,
  deleteFavoriteByUserAndProperty,
  findFavoritesForUser,
};
