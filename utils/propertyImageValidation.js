/**
 * Property image upload — MIME + extension must match; allowed: jpg, jpeg, png, webp, gif
 */
const path = require("path");

/** Extension (lowercase) → acceptable Content-Types for that file */
const EXT_TO_MIMES = {
  ".jpg": new Set(["image/jpeg", "image/jpg"]),
  ".jpeg": new Set(["image/jpeg", "image/jpg"]),
  ".png": new Set(["image/png"]),
  ".webp": new Set(["image/webp"]),
  ".gif": new Set(["image/gif"]),
};

const ALLOWED_EXT = new Set(Object.keys(EXT_TO_MIMES));

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
function validatePropertyImageFile(originalname, mimetype) {
  const name = originalname == null ? "" : String(originalname);
  const ext = path.extname(name).toLowerCase();

  if (!ext || !ALLOWED_EXT.has(ext)) {
    return {
      ok: false,
      message: "file extension must be .jpg, .jpeg, .png, .webp, or .gif",
    };
  }

  const mime = String(mimetype ?? "")
    .trim()
    .toLowerCase();
  if (!mime) {
    return { ok: false, message: "could not determine file type" };
  }

  const allowedForExt = EXT_TO_MIMES[ext];
  if (!allowedForExt.has(mime)) {
    return {
      ok: false,
      message: "file type does not match file extension",
    };
  }

  return { ok: true };
}

module.exports = { validatePropertyImageFile };
