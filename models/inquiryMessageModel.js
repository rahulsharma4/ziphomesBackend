const { pool } = require("../config/db");
const inquiryAttachmentModel = require("./inquiryAttachmentModel");

async function ensureThreadSeededFromInquiry(inquiryId) {
  const iid = Number(inquiryId);
  if (!Number.isFinite(iid) || iid < 1) return 0;

  // If thread has no messages yet, seed it from inquiries.message as a buyer message.
  const [r] = await pool.execute(
    `
    INSERT INTO \`inquiry_messages\`
      (\`inquiry_id\`, \`sender_role\`, \`sender_user_id\`, \`message\`, \`buyer_read_at\`, \`seller_read_at\`)
    SELECT
      i.\`id\`,
      'buyer',
      i.\`user_id\`,
      i.\`message\`,
      NOW(6),
      NULL
    FROM \`inquiries\` i
    WHERE i.\`id\` = ?
      AND i.\`user_id\` IS NOT NULL
      AND i.\`message\` IS NOT NULL
      AND TRIM(i.\`message\`) <> ''
      AND NOT EXISTS (SELECT 1 FROM \`inquiry_messages\` m WHERE m.\`inquiry_id\` = i.\`id\`)
    LIMIT 1
    `,
    [iid],
  );
  return r.affectedRows;
}

async function insertInitialBuyerMessage(inquiryId, buyerUserId, message) {
  const iid = Number(inquiryId);
  const uid = Number(buyerUserId);
  const msg = String(message ?? "").trim();
  if (!Number.isFinite(iid) || iid < 1) return 0;
  if (!Number.isFinite(uid) || uid < 1) return 0;
  if (!msg) return 0;

  const [r] = await pool.execute(
    `INSERT INTO \`inquiry_messages\`
      (\`inquiry_id\`, \`sender_role\`, \`sender_user_id\`, \`message\`, \`buyer_read_at\`, \`seller_read_at\`)
     VALUES (?, 'buyer', ?, ?, NOW(6), NULL)`,
    [iid, uid, msg],
  );
  return Number(r.insertId || 0);
}

async function listMessagesForInquiry(inquiryId, { sellerUserId, adminUserId } = {}) {
  const iid = Number(inquiryId);
  if (!Number.isFinite(iid) || iid < 1) return [];

  // Seller can read only if inquiry belongs to their listing (approved + not deleted).
  if (sellerUserId) {
    try {
      await ensureThreadSeededFromInquiry(iid);
    } catch {}
    const sid = Number(sellerUserId);
    const [rows] = await pool.execute(
      `SELECT
         m.\`id\`,
         m.\`sender_role\`,
         m.\`sender_user_id\`,
         m.\`message\`,
         m.\`created_at\`,
         m.\`seller_read_at\`,
         m.\`buyer_read_at\`
       FROM \`inquiry_messages\` m
       INNER JOIN \`inquiries\` i ON i.\`id\` = m.\`inquiry_id\`
       INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
       WHERE m.\`inquiry_id\` = ?
         AND p.\`user_id\` = ?
         AND p.\`is_deleted\` = 0
         AND p.\`status\` = 'approved'
       ORDER BY m.\`created_at\` ASC, m.\`id\` ASC`,
      [iid, sid],
    );
    const atts = await inquiryAttachmentModel.listForInquiry(iid, { sellerUserId: sid });
    const byMsg = new Map();
    for (const a of atts) {
      const k = Number(a.message_id);
      if (!byMsg.has(k)) byMsg.set(k, []);
      byMsg.get(k).push(a);
    }
    return rows.map((m) => ({ ...m, attachments: byMsg.get(Number(m.id)) || [] }));
  }

  // Admin can read all.
  if (adminUserId) {
    try {
      await ensureThreadSeededFromInquiry(iid);
    } catch {}
    const [rows] = await pool.execute(
      `SELECT
         m.\`id\`,
         m.\`sender_role\`,
         m.\`sender_user_id\`,
         m.\`message\`,
         m.\`created_at\`,
         m.\`seller_read_at\`,
         m.\`buyer_read_at\`
       FROM \`inquiry_messages\` m
       WHERE m.\`inquiry_id\` = ?
       ORDER BY m.\`created_at\` ASC, m.\`id\` ASC`,
      [iid],
    );
    const atts = await inquiryAttachmentModel.listForInquiry(iid, { adminUserId });
    const byMsg = new Map();
    for (const a of atts) {
      const k = Number(a.message_id);
      if (!byMsg.has(k)) byMsg.set(k, []);
      byMsg.get(k).push(a);
    }
    return rows.map((m) => ({ ...m, attachments: byMsg.get(Number(m.id)) || [] }));
  }

  return [];
}

async function listMessagesForBuyer(inquiryId, buyerUserId) {
  const iid = Number(inquiryId);
  const uid = Number(buyerUserId);
  if (!Number.isFinite(iid) || iid < 1) return [];
  if (!Number.isFinite(uid) || uid < 1) return [];

  try {
    await ensureThreadSeededFromInquiry(iid);
  } catch {}

  const [rows] = await pool.execute(
    `SELECT
       m.\`id\`,
       m.\`sender_role\`,
       m.\`sender_user_id\`,
       m.\`message\`,
       m.\`created_at\`,
       m.\`seller_read_at\`,
       m.\`buyer_read_at\`
     FROM \`inquiry_messages\` m
     INNER JOIN \`inquiries\` i ON i.\`id\` = m.\`inquiry_id\`
     WHERE m.\`inquiry_id\` = ?
       AND i.\`user_id\` = ?
     ORDER BY m.\`created_at\` ASC, m.\`id\` ASC`,
    [iid, uid],
  );
  const atts = await inquiryAttachmentModel.listForInquiry(iid, { buyerUserId: uid });
  const byMsg = new Map();
  for (const a of atts) {
    const k = Number(a.message_id);
    if (!byMsg.has(k)) byMsg.set(k, []);
    byMsg.get(k).push(a);
  }
  return rows.map((m) => ({ ...m, attachments: byMsg.get(Number(m.id)) || [] }));
}

async function insertMessageForSellerReply(inquiryId, sellerUserId, message) {
  const iid = Number(inquiryId);
  const sid = Number(sellerUserId);
  const msg = String(message ?? "").trim();
  if (!Number.isFinite(iid) || iid < 1) return { insertId: 0, forbidden: false };
  if (!Number.isFinite(sid) || sid < 1) return { insertId: 0, forbidden: false };
  if (!msg) return { insertId: 0, forbidden: false };

  // Verify seller owns this inquiry's listing (approved + not deleted).
  const [eligible] = await pool.execute(
    `SELECT 1
     FROM \`inquiries\` i
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     WHERE i.\`id\` = ?
       AND p.\`user_id\` = ?
       AND p.\`is_deleted\` = 0
       AND p.\`status\` = 'approved'
     LIMIT 1`,
    [iid, sid],
  );
  if (!eligible || eligible.length === 0) return { insertId: 0, forbidden: true };

  const [r] = await pool.execute(
    `INSERT INTO \`inquiry_messages\`
      (\`inquiry_id\`, \`sender_role\`, \`sender_user_id\`, \`message\`, \`seller_read_at\`, \`buyer_read_at\`)
     VALUES (?, 'seller', ?, ?, NOW(6), NULL)`,
    [iid, sid, msg],
  );
  return { insertId: Number(r.insertId || 0), forbidden: false };
}

async function insertMessageForBuyerReply(inquiryId, buyerUserId, message) {
  const iid = Number(inquiryId);
  const uid = Number(buyerUserId);
  const msg = String(message ?? "").trim();
  if (!Number.isFinite(iid) || iid < 1) return { insertId: 0, forbidden: false };
  if (!Number.isFinite(uid) || uid < 1) return { insertId: 0, forbidden: false };
  if (!msg) return { insertId: 0, forbidden: false };

  const [eligible] = await pool.execute(
    "SELECT 1 FROM `inquiries` WHERE `id` = ? AND `user_id` = ? LIMIT 1",
    [iid, uid],
  );
  if (!eligible || eligible.length === 0) return { insertId: 0, forbidden: true };

  const [r] = await pool.execute(
    `INSERT INTO \`inquiry_messages\`
      (\`inquiry_id\`, \`sender_role\`, \`sender_user_id\`, \`message\`, \`buyer_read_at\`, \`seller_read_at\`)
     VALUES (?, 'buyer', ?, ?, NOW(6), NULL)`,
    [iid, uid, msg],
  );
  return { insertId: Number(r.insertId || 0), forbidden: false };
}

async function markBuyerMessagesReadBySeller(inquiryId, sellerUserId) {
  const iid = Number(inquiryId);
  const sid = Number(sellerUserId);
  if (!Number.isFinite(iid) || iid < 1) return 0;
  if (!Number.isFinite(sid) || sid < 1) return 0;

  const [r] = await pool.execute(
    `UPDATE \`inquiry_messages\` m
     INNER JOIN \`inquiries\` i ON i.\`id\` = m.\`inquiry_id\`
     INNER JOIN \`properties\` p ON p.\`id\` = i.\`property_id\`
     SET m.\`seller_read_at\` = NOW(6)
     WHERE m.\`inquiry_id\` = ?
       AND m.\`sender_role\` = 'buyer'
       AND m.\`seller_read_at\` IS NULL
       AND p.\`user_id\` = ?
       AND p.\`is_deleted\` = 0
       AND p.\`status\` = 'approved'`,
    [iid, sid],
  );
  return r.affectedRows;
}

async function markSellerMessagesReadByBuyer(inquiryId, buyerUserId) {
  const iid = Number(inquiryId);
  const uid = Number(buyerUserId);
  if (!Number.isFinite(iid) || iid < 1) return 0;
  if (!Number.isFinite(uid) || uid < 1) return 0;

  const [r] = await pool.execute(
    `UPDATE \`inquiry_messages\` m
     INNER JOIN \`inquiries\` i ON i.\`id\` = m.\`inquiry_id\`
     SET m.\`buyer_read_at\` = NOW(6)
     WHERE m.\`inquiry_id\` = ?
       AND m.\`sender_role\` IN ('seller','admin')
       AND m.\`buyer_read_at\` IS NULL
       AND i.\`user_id\` = ?`,
    [iid, uid],
  );
  return r.affectedRows;
}

module.exports = {
  ensureThreadSeededFromInquiry,
  insertInitialBuyerMessage,
  listMessagesForInquiry,
  listMessagesForBuyer,
  insertMessageForSellerReply,
  insertMessageForBuyerReply,
  markBuyerMessagesReadBySeller,
  markSellerMessagesReadByBuyer,
};

