/**
 * One-off helper to create (or update) an admin user in MySQL.
 *
 * Usage:
 *   node scripts/createAdmin.js
 *
 * Env (optional):
 *   ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME, ADMIN_PHONE
 */
require("dotenv").config();
const bcrypt = require("bcrypt");
const { pool } = require("../config/db");
const { normalizeEmail } = require("../utils/emailNormalize");

const SALT_ROUNDS = 10;

async function main() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL || "admin@ziphomz.local");
  const password = String(process.env.ADMIN_PASSWORD || "Admin@12345");
  const name = String(process.env.ADMIN_NAME || "Admin").trim() || "Admin";
  const phoneRaw = process.env.ADMIN_PHONE != null ? String(process.env.ADMIN_PHONE).trim() : "";
  const phone = phoneRaw ? phoneRaw : null;

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const [rows] = await pool.execute(
    "SELECT `id` FROM `users` WHERE `email` = ? LIMIT 1",
    [email],
  );
  const existing = rows[0] ?? null;

  if (existing) {
    await pool.execute(
      "UPDATE `users` SET `name` = ?, `phone` = ?, `password_hash` = ?, `role` = 'admin', `is_active` = 1 WHERE `id` = ?",
      [name, phone, passwordHash, existing.id],
    );
    process.stdout.write(`Updated admin user: ${email} (id=${existing.id})\n`);
  } else {
    const [result] = await pool.execute(
      "INSERT INTO `users` (`name`, `email`, `phone`, `password_hash`, `role`, `is_active`) VALUES (?, ?, ?, ?, 'admin', 1)",
      [name, email, phone, passwordHash],
    );
    process.stdout.write(`Created admin user: ${email} (id=${result.insertId})\n`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("createAdmin failed", err);
    process.exit(1);
  });

