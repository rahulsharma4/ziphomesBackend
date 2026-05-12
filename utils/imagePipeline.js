const sharp = require("sharp");

/**
 * Basic moderation/scanning + compression transform.
 * - Validates decodability (throws on corrupt files)
 * - Rejects tiny images
 * - Rejects extremely large pixel counts
 * - Strips metadata
 * - Resizes down to max dimension
 * - Encodes to JPEG (good compatibility)
 *
 * @param {Buffer} input
 * @returns {Promise<{ buffer: Buffer, mimetype: string, ext: string }>}
 */
async function processPropertyImageBuffer(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input || "");
  if (buf.length === 0) {
    const err = new Error("empty file");
    err.code = "IMAGE_EMPTY";
    throw err;
  }

  // Sharp will throw if file is corrupt/unsupported.
  const img = sharp(buf, { failOnError: true, limitInputPixels: 40_000_000 });
  const meta = await img.metadata();

  const w = Number(meta.width || 0);
  const h = Number(meta.height || 0);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    const err = new Error("invalid image");
    err.code = "IMAGE_INVALID";
    throw err;
  }

  // Basic quality gate (prevents 1x1 spam and super tiny files).
  if (w < 240 || h < 240) {
    const err = new Error("image too small");
    err.code = "IMAGE_TOO_SMALL";
    throw err;
  }

  const maxDim = 1920;

  const out = await sharp(buf, { failOnError: true, limitInputPixels: 40_000_000 })
    .rotate() // respects EXIF orientation
    .resize({
      width: maxDim,
      height: maxDim,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({
      quality: 82,
      mozjpeg: true,
    })
    .toBuffer();

  return { buffer: out, mimetype: "image/jpeg", ext: ".jpg" };
}

module.exports = { processPropertyImageBuffer };

