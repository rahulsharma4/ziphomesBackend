const crypto = require("crypto");

/**
 * Normalize browse URL for dedupe: strip page_num, sort query keys, trim values.
 * Expects relative URLs starting with `/`.
 * @param {string} raw
 * @returns {string | null}
 */
function normalizeRecentSearchUrl(raw) {
  const s = String(raw ?? "").trim().slice(0, 2048);
  if (!s.startsWith("/")) return null;
  const qIndex = s.indexOf("?");
  const path = (qIndex >= 0 ? s.slice(0, qIndex) : s).split("#")[0];
  const qs = qIndex >= 0 ? s.slice(qIndex + 1).split("#")[0] : "";
  const params = new URLSearchParams(qs);
  params.delete("page_num");
  const keys = [...new Set([...params.keys()])].sort((a, b) => String(a).localeCompare(String(b)));
  const next = new URLSearchParams();
  for (const k of keys) {
    const v = params.get(k);
    if (v != null && String(v).trim() !== "") {
      next.set(String(k).trim(), String(v).trim());
    }
  }
  const query = next.toString();
  return query ? `${path}?${query}` : path;
}

function hashRecentSearchUrl(normalizedUrl) {
  return crypto.createHash("sha256").update(String(normalizedUrl), "utf8").digest("hex");
}

function isAllowedRecentSearchPath(normalizedUrl) {
  const path = String(normalizedUrl ?? "").split("?")[0];
  return path.startsWith("/india/sale") || path.startsWith("/india/rent");
}

module.exports = {
  normalizeRecentSearchUrl,
  hashRecentSearchUrl,
  isAllowedRecentSearchPath,
};
