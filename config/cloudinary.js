/**
 * Cloudinary — configured via CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 */
const cloudinary = require("cloudinary").v2;

function isConfigured() {
  return !!(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

function applyConfig() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

/**
 * @param {Buffer} buffer
 * @param {string} mimetype
 * @returns {Promise<string>} secure_url
 */
async function uploadPropertyImageBuffer(buffer, mimetype) {
  if (!isConfigured()) {
    const err = new Error("Cloudinary is not configured");
    err.code = "CLOUDINARY_NOT_CONFIGURED";
    throw err;
  }
  applyConfig();
  const dataUri = `data:${mimetype};base64,${buffer.toString("base64")}`;
  const result = await cloudinary.uploader.upload(dataUri, {
    folder: "realestate/properties",
    resource_type: "image",
  });
  return result.secure_url;
}

module.exports = {
  isConfigured,
  uploadPropertyImageBuffer,
};
