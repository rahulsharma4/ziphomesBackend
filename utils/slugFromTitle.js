/**
 * Simple URL-safe slug from title + uniqueness suffix (unique constraint on properties.slug).
 */
function slugFromTitle(title) {
  const raw = String(title).trim().toLowerCase();
  const base = raw
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
  const safeBase = base.length > 0 ? base : "property";
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${safeBase}-${suffix}`.slice(0, 255);
}

module.exports = { slugFromTitle };
