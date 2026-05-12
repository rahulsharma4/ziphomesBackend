/**
 * Email normalization for storage and lookup — lowercase only (no provider-specific rules).
 */
function normalizeEmail(email) {
  if (email == null) return "";
  return String(email).trim().toLowerCase();
}

module.exports = { normalizeEmail };
