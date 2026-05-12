/**
 * Single file in memory for POST .../images (field name: image)
 */
const multer = require("multer");
const { sendError } = require("../utils/apiResponse");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

/**
 * Express middleware: multer.single("image") with safe error responses.
 */
function singleImage(fieldName) {
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err) => {
      if (!err) {
        return next();
      }
      if (err.code === "LIMIT_FILE_SIZE") {
        return sendError(res, 400, "VALIDATION_ERROR", "image file is too large");
      }
      return sendError(res, 400, "VALIDATION_ERROR", "invalid upload");
    });
  };
}

module.exports = { singleImage };
