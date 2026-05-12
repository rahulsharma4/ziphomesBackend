/**
 * MySQL connection pool (mysql2).
 * Pool reuses connections — suitable for Express under concurrent requests.
 */
const mysql = require("mysql2/promise");
require("dotenv").config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  // Trim so accidental spaces in .env do not break login; empty = no password
  password: String(process.env.DB_PASSWORD ?? "").trim(),
  database: process.env.DB_NAME || "realestate",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: false,
});

module.exports = { pool };
