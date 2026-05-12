/**
 * Property persistence — `properties` table (database/schema.sql)
 */
const { pool } = require("../config/db");

function normalizeComparableText(raw, maxLen) {
  const s = raw == null ? "" : String(raw);
  const trimmed = s.trim().toLowerCase();
  if (!trimmed) return "";
  const n = Number(maxLen);
  if (Number.isFinite(n) && n >= 1) return trimmed.slice(0, n);
  return trimmed;
}

/**
 * @returns {Promise<number>} insertId
 */
async function insertProperty({
  userId,
  title,
  description,
  price,
  city,
  locality,
  type,
  bhk,
  area,
  areaUnit,
  floorLabel,
  furnishing,
  amenities,
  bathrooms,
  balconies,
  parking,
  facing,
  propertyAgeYears,
  floorNumber,
  totalFloors,
  latitude,
  longitude,
  landmark,
  societyName,
  projectName,
  reraId,
  listingType,
  contactName,
  contactPhone,
  slug,
}) {
  const floorVal =
    floorLabel == null || String(floorLabel).trim() === "" ? null : String(floorLabel).trim().slice(0, 30);
  const furnishingVal =
    furnishing == null || String(furnishing).trim() === "" ? null : String(furnishing).trim().toLowerCase();
  const amenitiesVal = Array.isArray(amenities) ? JSON.stringify(amenities) : null;

  const [result] = await pool.execute(
    `INSERT INTO \`properties\` (
      \`user_id\`, \`title\`, \`description\`, \`price\`, \`city\`, \`locality\`,
      \`type\`, \`bhk\`, \`area\`, \`area_unit\`, \`floor_label\`, \`furnishing\`, \`amenities\`,
      \`bathrooms\`, \`balconies\`, \`parking\`, \`facing\`, \`property_age_years\`,
      \`floor_number\`, \`total_floors\`, \`latitude\`, \`longitude\`, \`landmark\`,
      \`society_name\`, \`project_name\`, \`rera_id\`,
      \`listing_type\`, \`status\`,
      \`contact_name\`, \`contact_phone\`, \`slug\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    [
      userId,
      title,
      description,
      price,
      city,
      locality,
      type,
      bhk,
      area,
      areaUnit || "sqft",
      floorVal,
      furnishingVal,
      amenitiesVal,
      bathrooms ?? null,
      balconies ?? null,
      parking ?? null,
      facing ?? null,
      propertyAgeYears ?? null,
      floorNumber ?? null,
      totalFloors ?? null,
      latitude ?? null,
      longitude ?? null,
      landmark == null || String(landmark).trim() === "" ? null : String(landmark).trim().slice(0, 180),
      societyName == null || String(societyName).trim() === "" ? null : String(societyName).trim().slice(0, 180),
      projectName == null || String(projectName).trim() === "" ? null : String(projectName).trim().slice(0, 180),
      reraId == null || String(reraId).trim() === "" ? null : String(reraId).trim().slice(0, 60),
      listingType,
      contactName,
      contactPhone,
      slug,
    ],
  );
  return result.insertId;
}

/**
 * Duplicate detection: same seller posts the same listing repeatedly.
 * Checks only active (not deleted) listings, within a recent time window.
 * @returns {Promise<{ id: number, slug: string } | null>}
 */
async function findRecentDuplicateByOwner({
  userId,
  title,
  city,
  locality,
  type,
  bhk,
  area,
  listingType,
  withinHours = 24,
}) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return null;

  const t = normalizeComparableText(title, 255);
  const c = normalizeComparableText(city, 100);
  const l = normalizeComparableText(locality, 150);
  const typ = normalizeComparableText(type, 40);
  const lt = normalizeComparableText(listingType, 10);
  const b = Number(bhk);
  const a = Number(area);

  // Guard: require core fingerprint fields.
  if (!t || !c || !l || !typ || !lt) return null;
  if (!Number.isFinite(b) || b < 1) return null;
  if (!Number.isFinite(a) || a <= 0) return null;

  const hours = Number(withinHours);
  const safeHours = Number.isFinite(hours) && hours >= 1 && hours <= 168 ? Math.floor(hours) : 24;

  const [rows] = await pool.execute(
    `SELECT \`id\`, \`slug\`
     FROM \`properties\`
     WHERE \`user_id\` = ?
       AND \`is_deleted\` = 0
       AND LOWER(TRIM(\`title\`)) = ?
       AND LOWER(TRIM(\`city\`)) = ?
       AND LOWER(TRIM(\`locality\`)) = ?
       AND LOWER(TRIM(\`type\`)) = ?
       AND \`bhk\` = ?
       AND \`area\` = ?
       AND LOWER(TRIM(\`listing_type\`)) = ?
       AND \`created_at\` >= (NOW(6) - INTERVAL ? HOUR)
     ORDER BY \`created_at\` DESC
     LIMIT 1`,
    [uid, t, c, l, typ, Math.floor(b), a, lt, safeHours],
  );
  return rows[0] ?? null;
}

/** Escape % and _ for LIKE; wrap as partial match pattern (case applied in SQL). */
function cityLikePattern(raw) {
  const inner = String(raw)
    .trim()
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
  return `%${inner}%`;
}

/**
 * Build WHERE for approved, non-deleted listings + optional filters (placeholders only).
 */
function buildApprovedFilterClause(filters) {
  const conditions = ["p.`status` = ?", "p.`is_deleted` = ?"];
  const params = ["approved", 0];

  if (filters.city != null && filters.city !== "") {
    conditions.push("LOWER(TRIM(p.`city`)) LIKE LOWER(?)");
    params.push(cityLikePattern(filters.city));
  }
  if (filters.locality != null && filters.locality !== "") {
    conditions.push("LOWER(TRIM(p.`locality`)) LIKE LOWER(?)");
    params.push(cityLikePattern(filters.locality));
  }
  if (filters.type != null) {
    conditions.push("LOWER(p.`type`) = LOWER(?)");
    params.push(filters.type);
  }
  if (filters.bhk != null) {
    conditions.push("p.`bhk` = ?");
    params.push(filters.bhk);
  }
  if (filters.listing_type != null) {
    conditions.push("LOWER(p.`listing_type`) = LOWER(?)");
    params.push(filters.listing_type);
  }
  if (filters.minPrice != null) {
    conditions.push("p.`price` >= ?");
    params.push(filters.minPrice);
  }
  if (filters.maxPrice != null) {
    conditions.push("p.`price` <= ?");
    params.push(filters.maxPrice);
  }

  if (filters.minBathrooms != null) {
    conditions.push("p.`bathrooms` >= ?");
    params.push(filters.minBathrooms);
  }
  if (filters.minParking != null) {
    conditions.push("p.`parking` >= ?");
    params.push(filters.minParking);
  }
  if (filters.facing != null) {
    conditions.push("p.`facing` = ?");
    params.push(filters.facing);
  }
  if (filters.maxAgeYears != null) {
    conditions.push("p.`property_age_years` <= ?");
    params.push(filters.maxAgeYears);
  }
  if (filters.minArea != null) {
    conditions.push("p.`area` >= ?");
    params.push(filters.minArea);
  }
  if (filters.maxArea != null) {
    conditions.push("p.`area` <= ?");
    params.push(filters.maxArea);
  }

  return { whereSql: conditions.join(" AND "), params };
}

const LIST_SELECT = `
  SELECT
    p.\`id\`, p.\`user_id\`, p.\`title\`, p.\`description\`, p.\`price\`,
    p.\`city\`, p.\`locality\`, p.\`type\`, p.\`bhk\`, p.\`area\`, p.\`area_unit\`,
    p.\`listing_type\`, p.\`slug\`, p.\`created_at\`,
    p.\`latitude\`, p.\`longitude\`,
    pi.\`image_url\` AS \`cover_image\`
  FROM \`properties\` p
  LEFT JOIN \`property_images\` pi
    ON pi.\`id\` = (
      SELECT \`id\` FROM \`property_images\`
      WHERE \`property_id\` = p.\`id\` AND \`moderation_status\` = 'approved'
      ORDER BY \`is_cover\` DESC, \`sort_order\` ASC, \`id\` ASC
      LIMIT 1
    )
`;

/**
 * Public catalogue: approved rows only, optional filters, pagination.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findApprovedProperties(filters, page, limit, sort) {
  const offset = (page - 1) * limit;
  const { whereSql, params } = buildApprovedFilterClause(filters);

  const [countResult] = await pool.execute(
    `SELECT COUNT(*) AS \`total\` FROM \`properties\` p WHERE ${whereSql}`,
    params,
  );
  const total = Number(countResult[0]?.total ?? 0);

  let orderSql = "p.`created_at` DESC";
  const s = String(sort ?? "").trim().toLowerCase();
  if (s === "price-low") orderSql = "p.`price` ASC, p.`created_at` DESC";
  else if (s === "price-high") orderSql = "p.`price` DESC, p.`created_at` DESC";

  const [rows] = await pool.execute(
    `${LIST_SELECT} WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { rows, total };
}

const DETAIL_SELECT = `
  SELECT
    \`id\`, \`title\`, \`description\`, \`price\`,
    \`city\`, \`locality\`, \`type\`, \`bhk\`, \`area\`, \`area_unit\`,
    \`floor_label\`, \`furnishing\`, \`amenities\`,
    \`bathrooms\`, \`balconies\`, \`parking\`, \`facing\`, \`property_age_years\`,
    \`floor_number\`, \`total_floors\`, \`latitude\`, \`longitude\`, \`landmark\`,
    \`society_name\`, \`project_name\`, \`rera_id\`,
    \`listing_type\`, \`slug\`, \`created_at\`, \`contact_name\`
  FROM \`properties\`
`;

/**
 * Public detail: approved, not deleted, by slug. Omits phone and internal columns at SQL level.
 * @returns {Promise<object | null>} row or null
 */
async function findApprovedPropertyBySlug(slug) {
  const s = String(slug ?? "").trim();
  if (!s) return null;
  const [rows] = await pool.execute(
    `${DETAIL_SELECT}
     WHERE \`slug\` = ? AND \`status\` = 'approved' AND \`is_deleted\` = 0
     LIMIT 1`,
    [s],
  );
  return rows[0] ?? null;
}

/**
 * @returns {Promise<object[]>} image rows for property_images
 */
async function findPropertyImagesByPropertyId(propertyId) {
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`image_url\`, \`sort_order\`, \`is_cover\`,
            \`moderation_status\`, \`moderation_reason\`, \`moderated_by\`, \`moderated_at\`,
            \`created_at\`, \`updated_at\`
     FROM \`property_images\`
     WHERE \`property_id\` = ?
     ORDER BY \`sort_order\` ASC, \`id\` ASC`,
    [propertyId],
  );
  return rows;
}

/**
 * Public images: only approved.
 * @returns {Promise<object[]>}
 */
async function findApprovedPropertyImagesByPropertyId(propertyId) {
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`image_url\`, \`sort_order\`, \`is_cover\`
     FROM \`property_images\`
     WHERE \`property_id\` = ? AND \`moderation_status\` = 'approved'
     ORDER BY \`sort_order\` ASC, \`id\` ASC`,
    [propertyId],
  );
  return rows;
}

/**
 * Listing owned by seller and not soft-deleted (for image upload authorization).
 * @returns {Promise<object | null>}
 */
async function findActivePropertyByOwner(propertyId, ownerUserId) {
  const [rows] = await pool.execute(
    `SELECT \`id\` FROM \`properties\`
     WHERE \`id\` = ? AND \`user_id\` = ? AND \`is_deleted\` = 0
     LIMIT 1`,
    [propertyId, ownerUserId],
  );
  return rows[0] ?? null;
}

/** Max rows in `property_images` per property (enforced before upload in controller). */
const MAX_PROPERTY_IMAGES = 20;

/**
 * @returns {Promise<number>}
 */
async function countPropertyImages(propertyId) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS \`c\` FROM \`property_images\` WHERE \`property_id\` = ?`,
    [propertyId],
  );
  return Number(rows[0]?.c ?? 0);
}

/**
 * Append image row. First image for the property (no existing cover) gets is_cover = 1; otherwise 0.
 * @returns {Promise<{ insertId: number, is_cover: number }>}
 */
async function insertPropertyImage(propertyId, imageUrl) {
  const [coverRows] = await pool.execute(
    `SELECT 1 FROM \`property_images\` WHERE \`property_id\` = ? AND \`is_cover\` = 1 LIMIT 1`,
    [propertyId],
  );
  const hasExistingCover = coverRows.length > 0;
  const isCover = hasExistingCover ? 0 : 1;

  const [maxRows] = await pool.execute(
    `SELECT COALESCE(MAX(\`sort_order\`), -1) AS \`m\` FROM \`property_images\` WHERE \`property_id\` = ?`,
    [propertyId],
  );
  const nextOrder = Number(maxRows[0].m) + 1;

  const [result] = await pool.execute(
    `INSERT INTO \`property_images\` (\`property_id\`, \`image_url\`, \`sort_order\`, \`is_cover\`, \`moderation_status\`)
     VALUES (?, ?, ?, ?, 'pending')`,
    [propertyId, imageUrl, nextOrder, isCover],
  );

  return { insertId: result.insertId, is_cover: isCover };
}

/**
 * Transactional cover image switch.
 * @returns {Promise<boolean>} true if cover set, false if image not found for property
 */
async function setCoverImage(propertyId, imageId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT \`id\` FROM \`property_images\` WHERE \`id\` = ? AND \`property_id\` = ? LIMIT 1`,
      [imageId, propertyId],
    );
    if (!rows[0]) {
      await conn.rollback();
      return false;
    }

    await conn.execute(
      `UPDATE \`property_images\` SET \`is_cover\` = 0 WHERE \`property_id\` = ?`,
      [propertyId],
    );
    await conn.execute(
      `UPDATE \`property_images\` SET \`is_cover\` = 1 WHERE \`id\` = ? AND \`property_id\` = ?`,
      [imageId, propertyId],
    );

    await conn.commit();
    return true;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Delete image row; if deleted image was cover, assign cover to first remaining image.
 * @returns {Promise<"deleted" | "not_found">}
 */
async function deletePropertyImage(propertyId, imageId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT \`id\`, \`is_cover\` FROM \`property_images\`
       WHERE \`id\` = ? AND \`property_id\` = ?
       LIMIT 1`,
      [imageId, propertyId],
    );
    const row = rows[0];
    if (!row) {
      await conn.rollback();
      return "not_found";
    }

    await conn.execute(
      `DELETE FROM \`property_images\` WHERE \`id\` = ? AND \`property_id\` = ?`,
      [imageId, propertyId],
    );

    const wasCover = Number(row.is_cover) === 1;
    if (wasCover) {
      const [remaining] = await conn.execute(
        `SELECT \`id\` FROM \`property_images\`
         WHERE \`property_id\` = ?
         ORDER BY \`sort_order\` ASC, \`id\` ASC
         LIMIT 1`,
        [propertyId],
      );
      const next = remaining[0];
      if (next) {
        await conn.execute(
          `UPDATE \`property_images\` SET \`is_cover\` = 1 WHERE \`id\` = ?`,
          [next.id],
        );
      }
    }

    await conn.commit();
    return "deleted";
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Move an image left/right by swapping order with neighbor.
 * Normalizes sort_order to 0..n-1 after move (safe for duplicates).
 * @param {number} propertyId
 * @param {number} imageId
 * @param {"left" | "right"} direction
 * @returns {Promise<"moved" | "noop" | "not_found">}
 */
async function movePropertyImage(propertyId, imageId, direction) {
  const dir = direction === "left" || direction === "right" ? direction : "";
  if (!dir) return "noop";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT \`id\`, \`sort_order\`
       FROM \`property_images\`
       WHERE \`property_id\` = ?
       ORDER BY \`sort_order\` ASC, \`id\` ASC`,
      [propertyId],
    );
    const list = Array.isArray(rows) ? rows : [];
    const idx = list.findIndex((r) => Number(r.id) === Number(imageId));
    if (idx === -1) {
      await conn.rollback();
      return "not_found";
    }

    const targetIdx = dir === "left" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) {
      await conn.rollback();
      return "noop";
    }

    // Swap in-memory order
    const next = list.slice();
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;

    // Normalize sort_order to avoid duplicates/drift
    for (let i = 0; i < next.length; i += 1) {
      await conn.execute(
        `UPDATE \`property_images\` SET \`sort_order\` = ? WHERE \`id\` = ? AND \`property_id\` = ?`,
        [i, next[i].id, propertyId],
      );
    }

    await conn.commit();
    return "moved";
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    throw err;
  } finally {
    conn.release();
  }
}

const SELLER_LIST_SELECT = `
  SELECT
    p.\`id\`, p.\`user_id\`, p.\`title\`, p.\`description\`, p.\`price\`,
    p.\`city\`, p.\`locality\`, p.\`latitude\`, p.\`longitude\`,
    p.\`type\`, p.\`bhk\`, p.\`area\`, p.\`area_unit\`,
    p.\`listing_type\`, p.\`status\`, p.\`slug\`, p.\`created_at\`, p.\`updated_at\`,
    p.\`contact_name\`, p.\`contact_phone\`,
    (
      SELECT COUNT(*) FROM \`property_images\` i
      WHERE i.\`property_id\` = p.\`id\`
    ) AS \`images_total\`,
    (
      SELECT COUNT(*) FROM \`property_images\` i
      WHERE i.\`property_id\` = p.\`id\` AND i.\`moderation_status\` = 'pending'
    ) AS \`images_pending\`,
    (
      SELECT COUNT(*) FROM \`property_images\` i
      WHERE i.\`property_id\` = p.\`id\` AND i.\`moderation_status\` = 'approved'
    ) AS \`images_approved\`,
    (
      SELECT COUNT(*) FROM \`property_images\` i
      WHERE i.\`property_id\` = p.\`id\` AND i.\`moderation_status\` = 'rejected'
    ) AS \`images_rejected\`,
    pi.\`image_url\` AS \`cover_image\`
  FROM \`properties\` p
  LEFT JOIN \`property_images\` pi
    ON pi.\`id\` = (
      SELECT \`id\` FROM \`property_images\`
      WHERE \`property_id\` = p.\`id\` AND \`is_cover\` = 1
      LIMIT 1
    )
`;

/**
 * Seller dashboard: all active listings for this user (any approval status).
 */
async function findPropertiesBySellerId(userId) {
  const [rows] = await pool.execute(
    `${SELLER_LIST_SELECT}
     WHERE p.\`user_id\` = ? AND p.\`is_deleted\` = 0
     ORDER BY p.\`created_at\` DESC`,
    [userId],
  );
  return rows;
}

/**
 * Seller dashboard: paginated active listings for this user (any approval status).
 * @returns {Promise<{ rows: object[], total: number }>}
 */
async function findPropertiesBySellerIdPaged(userId, page, limit) {
  const offset = (page - 1) * limit;
  const [countRows] = await pool.execute(
    "SELECT COUNT(*) AS `total` FROM `properties` WHERE `user_id` = ? AND `is_deleted` = 0",
    [userId],
  );
  const total = Number(countRows[0]?.total ?? 0);

  const [rows] = await pool.execute(
    `${SELLER_LIST_SELECT}
     WHERE p.\`user_id\` = ? AND p.\`is_deleted\` = 0
     ORDER BY p.\`created_at\` DESC
     LIMIT ? OFFSET ?`,
    [userId, limit, offset],
  );

  return { rows, total };
}

/**
 * Update allowed columns only if row belongs to owner and not soft-deleted.
 * @returns {Promise<number>} affectedRows
 */
async function updatePropertyByOwner(propertyId, ownerUserId, fields) {
  const parts = [];
  const vals = [];
  if (fields.title !== undefined) {
    parts.push("`title` = ?");
    vals.push(fields.title);
  }
  if (fields.price !== undefined) {
    parts.push("`price` = ?");
    vals.push(fields.price);
  }
  if (fields.city !== undefined) {
    parts.push("`city` = ?");
    vals.push(fields.city);
  }
  if (fields.locality !== undefined) {
    parts.push("`locality` = ?");
    vals.push(fields.locality);
  }
  if (fields.latitude !== undefined) {
    parts.push("`latitude` = ?");
    vals.push(fields.latitude);
  }
  if (fields.longitude !== undefined) {
    parts.push("`longitude` = ?");
    vals.push(fields.longitude);
  }
  if (parts.length === 0) {
    return 0;
  }
  parts.push("`status` = ?");
  vals.push("pending");
  parts.push("`approved_by` = NULL");
  parts.push("`approved_at` = NULL");
  parts.push("`rejection_reason` = NULL");
  vals.push(propertyId, ownerUserId);
  const [result] = await pool.execute(
    `UPDATE \`properties\` SET ${parts.join(", ")}
     WHERE \`id\` = ? AND \`user_id\` = ? AND \`is_deleted\` = 0`,
    vals,
  );
  return result.affectedRows;
}

/**
 * Soft delete if row belongs to owner.
 * @returns {Promise<number>} affectedRows
 */
async function softDeletePropertyByOwner(propertyId, ownerUserId) {
  const [result] = await pool.execute(
    `UPDATE \`properties\` SET \`is_deleted\` = 1
     WHERE \`id\` = ? AND \`user_id\` = ? AND \`is_deleted\` = 0`,
    [propertyId, ownerUserId],
  );
  return result.affectedRows;
}

const ADMIN_LIST_SELECT = `
  SELECT
    \`id\`, \`user_id\`, \`title\`, \`description\`, \`price\`,
    \`city\`, \`locality\`, \`type\`, \`bhk\`, \`area\`, \`area_unit\`,
    \`listing_type\`, \`status\`, \`slug\`, \`created_at\`, \`updated_at\`,
    \`contact_name\`, \`contact_phone\`, \`rejection_reason\`,
    \`approved_by\`, \`approved_at\`, \`is_deleted\`
  FROM \`properties\`
`;

/**
 * Admin list: all rows; optional status filter (pending | approved | rejected).
 */
async function findPropertiesForAdmin(statusFilter) {
  let sql = `${ADMIN_LIST_SELECT} WHERE \`is_deleted\` = 0`;
  const params = [];
  if (statusFilter != null && statusFilter !== "") {
    sql += " AND `status` = ?";
    params.push(statusFilter);
  }
  sql += " ORDER BY `created_at` DESC";
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * For error messaging when approve/reject affects 0 rows.
 * @returns {Promise<{ status: string, is_deleted: number } | null>}
 */
async function getPropertyModerationState(propertyId) {
  const [rows] = await pool.execute(
    `SELECT \`status\`, \`is_deleted\` FROM \`properties\` WHERE \`id\` = ? LIMIT 1`,
    [propertyId],
  );
  return rows[0] ?? null;
}

/**
 * @returns {Promise<number>} affectedRows (only when status is pending)
 */
async function approvePropertyByAdmin(propertyId, adminUserId) {
  const [result] = await pool.execute(
    `UPDATE \`properties\`
     SET \`status\` = 'approved',
         \`approved_by\` = ?,
         \`approved_at\` = NOW(6),
         \`rejection_reason\` = NULL
     WHERE \`id\` = ? AND \`is_deleted\` = 0 AND \`status\` = 'pending'`,
    [adminUserId, propertyId],
  );
  return result.affectedRows;
}

/**
 * @returns {Promise<number>} affectedRows (only when status is pending)
 */
async function rejectPropertyByAdmin(propertyId, rejectionReason) {
  const reason = String(rejectionReason).trim().slice(0, 500);
  const [result] = await pool.execute(
    `UPDATE \`properties\`
     SET \`status\` = 'rejected',
         \`rejection_reason\` = ?,
         \`approved_by\` = NULL,
         \`approved_at\` = NULL
     WHERE \`id\` = ? AND \`is_deleted\` = 0 AND \`status\` = 'pending'`,
    [reason, propertyId],
  );
  return result.affectedRows;
}

/**
 * Snapshot row for alert matching after moderation approve.
 * @returns {Promise<object | null>}
 */
async function findPropertySnapshotForAlerts(propertyId) {
  const pid = Number(propertyId);
  if (!Number.isFinite(pid) || pid < 1) return null;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`user_id\`, \`slug\`, \`title\`, \`price\`, \`city\`, \`locality\`, \`type\`, \`bhk\`, \`listing_type\`
     FROM \`properties\`
     WHERE \`id\` = ? AND \`is_deleted\` = 0
     LIMIT 1`,
    [pid],
  );
  return rows[0] ?? null;
}

/**
 * Lightweight recommendations: same cities as recently viewed, else newest approved.
 * @returns {Promise<object[]>}
 */
async function findRecommendedForUser(userId, limit) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid < 1) return [];

  const n = Number(limit);
  const safeLimit = Number.isFinite(n) && n >= 1 && n <= 24 ? Math.floor(n) : 8;

  const [viewedRows] = await pool.execute(
    `SELECT \`property_id\` FROM \`user_recently_viewed\` WHERE \`user_id\` = ? ORDER BY \`viewed_at\` DESC LIMIT 60`,
    [uid],
  );
  const excludeSet = new Set(
    viewedRows.map((v) => Number(v.property_id)).filter((x) => Number.isFinite(x) && x > 0),
  );

  const [cityRows] = await pool.execute(
    `SELECT LOWER(TRIM(p.\`city\`)) AS \`c\`, MAX(rv.\`viewed_at\`) AS \`mx\`
     FROM \`user_recently_viewed\` rv
     INNER JOIN \`properties\` p ON p.\`id\` = rv.\`property_id\`
     WHERE rv.\`user_id\` = ? AND TRIM(COALESCE(p.\`city\`, '')) <> ''
     GROUP BY LOWER(TRIM(p.\`city\`))
     ORDER BY mx DESC
     LIMIT 16`,
    [uid],
  );

  const cities = cityRows.map((r) => String(r.c || "").trim()).filter(Boolean);

  const picked = [];
  const pickedIds = new Set();

  for (const cityNorm of cities) {
    const { rows } = await findApprovedProperties({ city: cityNorm }, 1, safeLimit * 4, "newest");
    for (const row of rows) {
      const id = Number(row.id);
      if (excludeSet.has(id) || pickedIds.has(id)) continue;
      pickedIds.add(id);
      picked.push(row);
      if (picked.length >= safeLimit) return picked;
    }
  }

  const { rows: fallback } = await findApprovedProperties({}, 1, safeLimit * 6, "newest");
  for (const row of fallback) {
    const id = Number(row.id);
    if (excludeSet.has(id) || pickedIds.has(id)) continue;
    pickedIds.add(id);
    picked.push(row);
    if (picked.length >= safeLimit) break;
  }

  return picked;
}

/**
 * Distinct cities among approved listings (explore hubs / locality realism).
 * @returns {Promise<{ slug: string, name: string, listing_count: number }[]>}
 */
async function listApprovedDistinctCities(limit) {
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 100 ? Math.floor(n) : 50;
  const [rows] = await pool.execute(
    `SELECT
       LOWER(TRIM(\`city\`)) AS \`slug\`,
       TRIM(\`city\`) AS \`name\`,
       COUNT(*) AS \`listing_count\`
     FROM \`properties\`
     WHERE \`status\` = 'approved'
       AND \`is_deleted\` = 0
       AND TRIM(\`city\`) <> ''
     GROUP BY LOWER(TRIM(\`city\`)), TRIM(\`city\`)
     ORDER BY \`listing_count\` DESC
     LIMIT ?`,
    [safe],
  );
  return rows;
}

/**
 * Distinct localities among approved listings (optionally filtered by city).
 * @param {{ limit: number, city?: string }} args
 * @returns {Promise<{ slug: string, name: string, city: string, listing_count: number }[]>}
 */
async function listApprovedDistinctLocalities({ limit, city }) {
  const n = Number(limit);
  const safe = Number.isFinite(n) && n >= 1 && n <= 200 ? Math.floor(n) : 80;
  const cityVal = city != null ? String(city).trim() : "";

  const where = [
    "`status` = 'approved'",
    "`is_deleted` = 0",
    "TRIM(`locality`) <> ''",
    "TRIM(`city`) <> ''",
  ];
  const params = [];
  if (cityVal) {
    where.push("LOWER(TRIM(`city`)) = LOWER(?)");
    params.push(cityVal);
  }

  const [rows] = await pool.execute(
    `SELECT
       CONCAT(LOWER(TRIM(\`city\`)), '::', LOWER(TRIM(\`locality\`))) AS \`slug\`,
       TRIM(\`locality\`) AS \`name\`,
       TRIM(\`city\`) AS \`city\`,
       COUNT(*) AS \`listing_count\`
     FROM \`properties\`
     WHERE ${where.join(" AND ")}
     GROUP BY TRIM(\`city\`), LOWER(TRIM(\`city\`)), TRIM(\`locality\`), LOWER(TRIM(\`locality\`))
     ORDER BY \`listing_count\` DESC
     LIMIT ?`,
    [...params, safe],
  );
  return rows;
}

module.exports = {
  MAX_PROPERTY_IMAGES,
  insertProperty,
  findRecentDuplicateByOwner,
  findApprovedProperties,
  findApprovedPropertyBySlug,
  findPropertyImagesByPropertyId,
  findApprovedPropertyImagesByPropertyId,
  setCoverImage,
  deletePropertyImage,
  movePropertyImage,
  findActivePropertyByOwner,
  countPropertyImages,
  insertPropertyImage,
  findPropertiesBySellerId,
  findPropertiesBySellerIdPaged,
  updatePropertyByOwner,
  softDeletePropertyByOwner,
  findPropertiesForAdmin,
  getPropertyModerationState,
  approvePropertyByAdmin,
  rejectPropertyByAdmin,
  findPropertySnapshotForAlerts,
  findRecommendedForUser,
  listApprovedDistinctCities,
  listApprovedDistinctLocalities,
};
