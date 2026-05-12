const path = require("path");
const fs = require("fs/promises");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { validatePropertyImageFile } = require("../utils/propertyImageValidation");
const { processPropertyImageBuffer } = require("../utils/imagePipeline");

async function persistNewLaunchImageLocally(req, adminUserId, processed) {
  const dir = path.join(process.cwd(), "uploads", "new-launches", String(adminUserId));
  await fs.mkdir(dir, { recursive: true });
  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}${processed.ext}`;
  const full = path.join(dir, filename);
  await fs.writeFile(full, processed.buffer);
  const host = req.get("host");
  const proto = req.headers["x-forwarded-proto"] ? String(req.headers["x-forwarded-proto"]) : req.protocol;
  return `${proto}://${host}/uploads/new-launches/${encodeURIComponent(String(adminUserId))}/${encodeURIComponent(filename)}`;
}

/**
 * POST /api/admin/new-launches/upload-image (admin)
 * multipart/form-data: image=<file>
 */
async function upload(req, res) {
  const adminUserId = req.user && req.user.id;
  if (adminUserId == null) return sendError(res, 401, "UNAUTHORIZED", "authentication required");

  const file = req.file;
  if (!file) return sendError(res, 400, "VALIDATION_ERROR", "image is required");

  const v = validatePropertyImageFile(file.originalname, file.mimetype);
  if (!v.ok) {
    return sendError(res, 400, "VALIDATION_ERROR", v.message);
  }

  try {
    const processed = await processPropertyImageBuffer(file.buffer);
    const url = await persistNewLaunchImageLocally(req, adminUserId, processed);
    return sendSuccess(res, 201, { url });
  } catch (err) {
    const code = err && err.code;
    if (code === "IMAGE_TOO_SMALL") return sendError(res, 400, "VALIDATION_ERROR", "image too small (min 240x240)");
    if (code === "IMAGE_INVALID") return sendError(res, 400, "VALIDATION_ERROR", "invalid image");
    if (code === "IMAGE_EMPTY") return sendError(res, 400, "VALIDATION_ERROR", "empty image file");
    console.error("new launch image upload error", err);
    return sendError(res, 500, "INTERNAL_ERROR", "could not upload image");
  }
}

module.exports = { upload };

