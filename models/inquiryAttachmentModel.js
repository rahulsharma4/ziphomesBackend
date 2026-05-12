const { pool } = require("../config/db");

async function listForInquiry(inquiryId, { sellerUserId, buyerUserId, adminUserId } = {}) {
  const iid = Number(inquiryId);
  if (!Number.isFinite(iid) || iid < 1) return [];

  // Seller can read only if inquiry belongs to their listing (approved + not deleted).
  if (sellerUserId) {
    const sid = Number(sellerUserId);
    const [rows] = await pool.execute(
      `SELECT a.\`id\`, a.\`message_id\`, a.\`filename\`, a.\`mime_type\`, a.\`size_bytes\`, a.\`url\`, a.\`created_at\`
       FROM \`inquiry_message_attachments\` a
       INNER JOIN \`inquiries\` i ON i.\`id\` = a.\`inquiry_id\`
       INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
       WHERE a.\`inquiry_id\` = ?
         AND p.\`user_id\` = ?
         AND p.\`is_deleted\` = 0
         AND p.\`status\` = 'approved'
       ORDER BY a.\`created_at\` ASC, a.\`id\` ASC`,
      [iid, sid],
    );
    return rows;
  }

  // Buyer can read only their inquiry.
  if (buyerUserId) {
    const uid = Number(buyerUserId);
    const [rows] = await pool.execute(
      `SELECT a.\`id\`, a.\`message_id\`, a.\`filename\`, a.\`mime_type\`, a.\`size_bytes\`, a.\`url\`, a.\`created_at\`
       FROM \`inquiry_message_attachments\` a
       INNER JOIN \`inquiries\` i ON i.\`id\` = a.\`inquiry_id\`
       WHERE a.\`inquiry_id\` = ?
         AND i.\`user_id\` = ?
       ORDER BY a.\`created_at\` ASC, a.\`id\` ASC`,
      [iid, uid],
    );
    return rows;
  }

  // Admin can read all.
  if (adminUserId) {
    const [rows] = await pool.execute(
      `SELECT a.\`id\`, a.\`message_id\`, a.\`filename\`, a.\`mime_type\`, a.\`size_bytes\`, a.\`url\`, a.\`created_at\`
       FROM \`inquiry_message_attachments\` a
       WHERE a.\`inquiry_id\` = ?
       ORDER BY a.\`created_at\` ASC, a.\`id\` ASC`,
      [iid],
    );
    return rows;
  }

  return [];
}

async function insertMany({ inquiryId, messageId, uploaderUserId, files, baseUrl = "" }) {
  const iid = Number(inquiryId);
  const mid = Number(messageId);
  if (!Number.isFinite(iid) || iid < 1) return [];
  if (!Number.isFinite(mid) || mid < 1) return [];
  const uid = uploaderUserId != null ? Number(uploaderUserId) : null;

  const safeBase = String(baseUrl ?? "").replace(/\/$/, "");
  const out = [];

  for (const f of Array.isArray(files) ? files : []) {
    if (!f) continue;
    const filename = String(f.originalname ?? "").slice(0, 240) || "file";
    const mime = String(f.mimetype ?? "").slice(0, 120) || null;
    const size = f.size != null ? Number(f.size) : null;
    const stored = String(f.filename ?? "");
    const url = `${safeBase}/uploads/inquiry-attachments/${encodeURIComponent(stored)}`;

    const [r] = await pool.execute(
      `INSERT INTO \`inquiry_message_attachments\`
        (\`inquiry_id\`, \`message_id\`, \`uploader_user_id\`, \`filename\`, \`mime_type\`, \`size_bytes\`, \`url\`)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [iid, mid, Number.isFinite(uid) ? uid : null, filename, mime, Number.isFinite(size) ? size : null, url],
    );
    out.push({ id: Number(r.insertId), message_id: mid, filename, mime_type: mime, size_bytes: size, url });
  }
  return out;
}

module.exports = { listForInquiry, insertMany };

