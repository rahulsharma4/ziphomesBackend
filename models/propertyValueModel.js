const { pool } = require("../config/db");

function buildWhereAndParams(query) {
  const parts = [
    "p.`status` = 'approved'",
    "p.`is_deleted` = 0",
    "p.`listing_type` = 'sale'",
    "p.`area` > 0",
    "p.`price` > 0",
  ];
  const params = [];

  if (query.city) {
    parts.push("p.`city` = ?");
    params.push(query.city);
  }
  if (query.locality) {
    parts.push("p.`locality` = ?");
    params.push(query.locality);
  }
  if (query.type) {
    parts.push("p.`type` = ?");
    params.push(query.type);
  }
  if (query.bhk != null) {
    parts.push("p.`bhk` = ?");
    params.push(query.bhk);
  }

  return { whereSql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

async function getComparableStats(query) {
  const { whereSql, params } = buildWhereAndParams(query);
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS comps,
       AVG(p.\`price\` / NULLIF(p.\`area\`, 0)) AS avg_ppu,
       STDDEV_POP(p.\`price\` / NULLIF(p.\`area\`, 0)) AS std_ppu
     FROM \`properties\` p
     ${whereSql}`,
    params,
  );
  const r = rows[0] || {};
  return {
    comps: Number(r.comps ?? 0) || 0,
    avgPpu: r.avg_ppu != null ? Number(r.avg_ppu) : null,
    stdPpu: r.std_ppu != null ? Number(r.std_ppu) : null,
  };
}

async function insertQuoteForUser(userId, payload) {
  const [result] = await pool.execute(
    `INSERT INTO \`property_value_quotes\`
      (\`user_id\`, \`query\`, \`estimated_min\`, \`estimated_max\`, \`confidence\`, \`comps_count\`, \`notes\`)
     VALUES (?, CAST(? AS JSON), ?, ?, ?, ?, ?)`,
    [
      userId,
      JSON.stringify(payload.query ?? {}),
      payload.estimated_min,
      payload.estimated_max,
      payload.confidence,
      payload.comps_count,
      payload.notes ?? null,
    ],
  );
  return result.insertId;
}

async function listQuotesForUser(userId, limit) {
  let lim = parseInt(String(limit ?? ""), 10);
  if (!Number.isFinite(lim) || lim < 1) lim = 20;
  if (lim > 50) lim = 50;
  const [rows] = await pool.execute(
    `SELECT \`id\`, \`query\`, \`estimated_min\`, \`estimated_max\`, \`confidence\`, \`comps_count\`, \`notes\`, \`created_at\`
     FROM \`property_value_quotes\`
     WHERE \`user_id\` = ?
     ORDER BY \`created_at\` DESC, \`id\` DESC
     LIMIT ?`,
    [userId, lim],
  );
  return rows;
}

module.exports = {
  getComparableStats,
  insertQuoteForUser,
  listQuotesForUser,
};

