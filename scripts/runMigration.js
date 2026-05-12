/**
 * Minimal SQL migration runner (mysql2/promise).
 *
 * Usage:
 *   node scripts/runMigration.js database/migrations/011_property_value_quotes.sql
 */
const fs = require("fs");
const path = require("path");
const { pool } = require("../config/db");

function splitSqlStatements(sql) {
  // Good enough for our migrations (no custom delimiter blocks).
  const cleaned = String(sql)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  return cleaned
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main() {
  const rel = process.argv[2];
  if (!rel) {
    console.error("Missing SQL file path.");
    process.exit(1);
  }
  const filePath = path.isAbsolute(rel) ? rel : path.join(process.cwd(), rel);
  const sql = fs.readFileSync(filePath, "utf8");
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    console.error("No SQL statements found.");
    process.exit(1);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const stmt of statements) {
      // Re-add semicolon for clearer MySQL errors/logging.
      await conn.query(`${stmt};`);
    }
    await conn.commit();
    console.log(`Applied migration: ${rel}`);
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    // Keep pool for server; but for script, close.
    try {
      await pool.end();
    } catch {}
  }
}

main();

