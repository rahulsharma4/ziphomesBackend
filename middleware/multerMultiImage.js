/**
 * Multiple files in memory for POST .../images/batch (field name: images[])
 */
const multer = require("multer");
const { sendError } = require("../utils/apiResponse");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 20 },
});

function multiImages(fieldName, maxCount) {
  const count = Number.isFinite(Number(maxCount)) ? Number(maxCount) : 10;
  const safeMax = count >= 1 && count <= 20 ? count : 10;
  return (req, res, next) => {
    upload.array(fieldName, safeMax)(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE") {
        return sendError(res, 400, "VALIDATION_ERROR", "one of the image files is too large");
      }
      if (err.code === "LIMIT_FILE_COUNT") {
        return sendError(res, 400, "VALIDATION_ERROR", "too many images");
      }
      return sendError(res, 400, "VALIDATION_ERROR", "invalid upload");
    });
  };
}

module.exports = { multiImages };

