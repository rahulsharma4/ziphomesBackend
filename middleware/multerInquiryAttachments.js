/**
 * Multi file upload to disk for inquiry message attachments.
 * Field name: "files"
 */
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { sendError } = require("../utils/apiResponse");

const uploadDir = path.join(__dirname, "..", "uploads", "inquiry-attachments");
try {
  fs.mkdirSync(uploadDir, { recursive: true });
} catch {}

function safeName(originalname) {
  const base = String(originalname ?? "").replace(/[^\w.\- ()]+/g, "_").slice(0, 160);
  const stamp = Date.now();
  const rand = Math.random().toString(16).slice(2, 8);
  return `${stamp}-${rand}-${base || "file"}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, safeName(file.originalname)),
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
});

function inquiryAttachments(fieldName = "files") {
  return (req, res, next) => {
    upload.array(fieldName, 5)(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE") return sendError(res, 400, "VALIDATION_ERROR", "file is too large");
      if (err.code === "LIMIT_FILE_COUNT") return sendError(res, 400, "VALIDATION_ERROR", "too many files");
      return sendError(res, 400, "VALIDATION_ERROR", "invalid upload");
    });
  };
}

module.exports = { inquiryAttachments, uploadDir };

