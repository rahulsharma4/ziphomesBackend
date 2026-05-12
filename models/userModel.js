/**
 * User persistence — matches `users` table in database/schema.sql
 */
const { pool } = require("../config/db");
const { normalizeEmail } = require("../utils/emailNormalize");

async function findUserByEmail(email) {
  const normalized = normalizeEmail(email);
  const [rows] = await pool.execute(
    "SELECT `id`, `name`, `email`, `phone`, `password_hash`, `role`, `is_active` FROM `users` WHERE `email` = ? LIMIT 1",
    [normalized],
  );
  return rows[0] ?? null;
}

async function findUserByPhone(phone) {
  if (phone == null || String(phone).trim() === "") return null;
  const [rows] = await pool.execute(
    "SELECT `id` FROM `users` WHERE `phone` = ? LIMIT 1",
    [String(phone).trim()],
  );
  return rows[0] ?? null;
}

async function createUser({ name, email, phone, passwordHash, role }) {
  const emailNorm = normalizeEmail(email);
  const phoneVal =
    phone == null || String(phone).trim() === "" ? null : String(phone).trim();
  const roleStr = role != null ? String(role).trim().toLowerCase() : "user";

  const [result] = await pool.execute(
    "INSERT INTO `users` (`name`, `email`, `phone`, `password_hash`, `role`) VALUES (?, ?, ?, ?, ?)",
    [String(name).trim(), emailNorm, phoneVal, passwordHash, roleStr],
  );
  return result.insertId;
}

/**
 * Profile read — no password_hash.
 * @returns {Promise<object | null>}
 */
async function findUserProfileById(userId) {
  const [rows] = await pool.execute(
    "SELECT `id`, `name`, `email`, `phone`, `role`, `created_at` FROM `users` WHERE `id` = ? LIMIT 1",
    [userId],
  );
  return rows[0] ?? null;
}

/**
 * Updates name and phone only for the given user id.
 * @returns {Promise<number>} affectedRows
 */
async function updateUserProfile(userId, { name, phone }) {
  const [result] = await pool.execute(
    "UPDATE `users` SET `name` = ?, `phone` = ? WHERE `id` = ?",
    [String(name).trim(), phone, userId],
  );
  return result.affectedRows;
}

/**
 * Auth lookup for middleware: role + active.
 * @returns {Promise<{ id: number, role: string, is_active: number } | null>}
 */
async function findUserAuthById(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id) || id < 1) return null;
  const [rows] = await pool.execute(
    "SELECT `id`, `role`, `is_active` FROM `users` WHERE `id` = ? LIMIT 1",
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Admin: list users (no password hash).
 * @returns {Promise<object[]>}
 */
async function listUsersForAdmin() {
  const [rows] = await pool.execute(
    "SELECT `id`, `name`, `email`, `phone`, `role`, `is_active`, `created_at` FROM `users` ORDER BY `created_at` DESC, `id` DESC",
  );
  return rows;
}

/**
 * Admin: activate/suspend user.
 * @returns {Promise<number>} affectedRows
 */
async function setUserActiveByAdmin(userId, isActive) {
  const id = Number(userId);
  const active = Number(isActive) === 1 ? 1 : 0;
  if (!Number.isFinite(id) || id < 1) return 0;
  const [result] = await pool.execute("UPDATE `users` SET `is_active` = ? WHERE `id` = ?", [active, id]);
  return result.affectedRows;
}

module.exports = {
  findUserByEmail,
  findUserByPhone,
  createUser,
  findUserProfileById,
  updateUserProfile,
  findUserAuthById,
  listUsersForAdmin,
  setUserActiveByAdmin,
};
