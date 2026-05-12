/**
 * One-click DB setup for local dev (Windows friendly).
 *
 * - Creates DB if missing (DB_NAME from .env)
 * - Applies database/schema.sql
 * - Applies all database/migrations/*.sql in lexicographic order (001..., 021...)
 *
 * Usage:
 *   npm run db:setup
 */
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

function requireEnv(name, fallback) {
  const v = process.env[name];
  if (v == null || String(v).trim() === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing env: ${name}`);
  }
  return String(v).trim();
}

function splitSqlStatements(sql) {
  // This project migrations do not use DELIMITER blocks (procedures/triggers).
  // Keep it simple: strip line comments, split by semicolon.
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

async function execSqlFile(conn, filePath, label) {
  const sql = fs.readFileSync(filePath, "utf8");
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    throw new Error(`No SQL statements found in ${label}`);
  }

  for (const stmt of statements) {
    await conn.query(`${stmt};`);
  }
}

function isSafeToSkipMigrationError(err) {
  const code = err && err.code ? String(err.code) : "";
  const msg = err && err.message ? String(err.message) : "";

  // When schema.sql is already a newer baseline, some older migrations become no-ops.
  // Treat these as "already applied" and continue.
  const skippableCodes = new Set([
    "ER_DUP_FIELDNAME", // Duplicate column name
    "ER_DUP_KEYNAME", // Duplicate key name
    "ER_TABLE_EXISTS_ERROR", // Table already exists
    "ER_VIEW_ALREADY_EXISTS", // View already exists
    "ER_CANT_DROP_FIELD_OR_KEY", // Can't DROP 'x'; check that column/key exists
    "ER_CANT_DROP_TABLE", // Can't DROP TABLE
  ]);

  if (skippableCodes.has(code)) return true;

  // Some MySQL variants surface these as generic codes with message text.
  const skippableMsgFragments = [
    "Duplicate column name",
    "Duplicate key name",
    "already exists",
    "Can't DROP",
  ];
  return skippableMsgFragments.some((frag) => msg.includes(frag));
}

async function main() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT) || 3306;
  const user = process.env.DB_USER || "root";
  const password = String(process.env.DB_PASSWORD ?? "").trim();
  const dbName = requireEnv("DB_NAME", "realestate");

  const schemaPath = path.join(__dirname, "..", "database", "schema.sql");
  const migrationsDir = path.join(__dirname, "..", "database", "migrations");

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Missing schema file: ${schemaPath}`);
  }
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Missing migrations dir: ${migrationsDir}`);
  }

  // 1) Create DB if it doesn't exist (connect without selecting a database).
  const adminConn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
  });
  try {
    // Use utf8mb4 by default, consistent with schema.sql tables.
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    );
  } finally {
    await adminConn.end();
  }

  // 2) Apply schema + migrations using a single connection to the target DB.
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database: dbName,
    multipleStatements: true,
  });

  try {
    console.log(`DB: connected (${user}@${host}:${port}/${dbName})`);

    console.log("DB: applying schema.sql ...");
    await conn.beginTransaction();
    try {
      await execSqlFile(conn, schemaPath, "schema.sql");
      await conn.commit();
    } catch (e) {
      try {
        await conn.rollback();
      } catch {}
      throw e;
    }

    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.toLowerCase().endsWith(".sql"))
      .sort((a, b) => a.localeCompare(b, "en"));

    console.log(`DB: applying ${migrationFiles.length} migrations ...`);
    for (const file of migrationFiles) {
      const p = path.join(migrationsDir, file);
      await conn.beginTransaction();
      try {
        await execSqlFile(conn, p, file);
        await conn.commit();
        console.log(`  - ok ${file}`);
      } catch (e) {
        try {
          await conn.rollback();
        } catch {}
        if (isSafeToSkipMigrationError(e)) {
          const msg = e && e.message ? e.message : String(e);
          console.log(`  - skip ${file} (already applied)`);
          // Keep a short hint for debugging without being noisy.
          console.log(`    reason: ${msg}`);
          continue;
        }
        console.error(`  - failed ${file}`);
        throw e;
      }
    }

    const [rows] = await conn.query(
      "SELECT COUNT(*) AS tableCount FROM information_schema.tables WHERE table_schema = ?;",
      [dbName],
    );
    const tableCount = rows && rows[0] ? rows[0].tableCount : null;
    console.log(`DB: done. Tables in '${dbName}': ${tableCount}`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("DB setup failed:", err && err.message ? err.message : err);
  process.exitCode = 1;
});

