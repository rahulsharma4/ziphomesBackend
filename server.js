/**
 * Express entry — mounts /api/auth, /api/profile, /api/my-properties, /api/my-inquiries, /api/admin, /api/properties, /api/inquiries, /api/favorites
 */
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { pool } = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const profileRoutes = require("./routes/profileRoutes");
const propertyRoutes = require("./routes/propertyRoutes");
const myPropertiesRoutes = require("./routes/myPropertiesRoutes");
const myInquiriesRoutes = require("./routes/myInquiriesRoutes");
const mySentInquiriesRoutes = require("./routes/mySentInquiriesRoutes");
const adminPropertyRoutes = require("./routes/adminPropertyRoutes");
const inquiryRoutes = require("./routes/inquiryRoutes");
const favoriteRoutes = require("./routes/favoriteRoutes");
const activityRoutes = require("./routes/activityRoutes");
const catalogRoutes = require("./routes/catalogRoutes");
const agentRoutes = require("./routes/agentRoutes");
const propertyValueRoutes = require("./routes/propertyValueRoutes");
const newLaunchRoutes = require("./routes/newLaunchRoutes");
const newsRoutes = require("./routes/newsRoutes");
const myCalculatorResultsRoutes = require("./routes/myCalculatorResultsRoutes");
const geocodeRoutes = require("./routes/geocodeRoutes");

const app = express();
const PORT = Number(process.env.PORT) || 4000;

// So req.ip matches client when behind a reverse proxy (for rate limiting)
app.set("trust proxy", 1);

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow non-browser clients (curl/postman) that don't send Origin.
      if (!origin) return cb(null, true);
      const allowed = new Set([
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
      ]);
      if (allowed.has(origin)) return cb(null, true);
      return cb(new Error(`CORS: origin not allowed (${origin})`));
    },
    credentials: true,
    allowedHeaders: ["Authorization", "Content-Type"],
  }),
);

app.use(
  express.json({
    verify: (req, _res, buf) => {
      // Useful for debugging JSON parse failures (do not rely on this in production).
      req.rawBody = buf ? buf.toString("utf8") : "";
    },
  }),
);

// Return JSON (not HTML) for invalid JSON bodies (prevents "Failed to fetch" confusion in UIs).
app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    try {
      const ct = req && req.headers ? req.headers["content-type"] : "";
      const raw = req && typeof req.rawBody === "string" ? req.rawBody : "";
      console.error("Invalid JSON body:", { contentType: ct, sample: raw.slice(0, 200) });
    } catch {}
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_JSON", message: "Invalid JSON body" },
    });
  }
  return next(err);
});

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/my-properties", myPropertiesRoutes);
app.use("/api/my-inquiries", myInquiriesRoutes);
app.use("/api/my-sent-inquiries", mySentInquiriesRoutes);
app.use("/api/admin", adminPropertyRoutes);
app.use("/api/properties", propertyRoutes);
app.use("/api/inquiries", inquiryRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/activity", activityRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/geocode", geocodeRoutes);
app.use("/api/agents", agentRoutes);
app.use("/api/property-value", propertyValueRoutes);
app.use("/api/new-launches", newLaunchRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/my-calculator-results", myCalculatorResultsRoutes);

// Local uploads (dev fallback when Cloudinary is unavailable).
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "the requested resource was not found" },
  });
});

const server = app.listen(PORT, async () => {
  console.log(`API listening on port ${PORT}`);
  try {
    const conn = await pool.getConnection();
    conn.release();
    console.log("MySQL: connected OK");
  } catch (err) {
    const code = err && err.code;
    if (code === "ER_ACCESS_DENIED_ERROR") {
      console.error(
        "MySQL: Access denied — .env me DB_USER / DB_PASSWORD MySQL ke hisaab se sahi karo (placeholder mat chhodo).",
      );
    } else {
      console.error("MySQL: connection failed —", err.message);
    }
  }
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} already in use. Kisi purane backend process ko stop karo, phir dobara \`npm run dev\` chalao.`,
    );
    console.error(`Windows: taskkill /PID <PID> /F  (PID dekhne ke liye: netstat -ano | findstr :${PORT})`);
    process.exit(1);
  }
  console.error("Server error:", err);
  process.exit(1);
});
