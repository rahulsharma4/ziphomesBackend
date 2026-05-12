const crypto = require("crypto");

/**
 * Optional second-stage moderation (NSFW / external vendor hook).
 * - By default: skipped (no keys/config).
 * - Set IMAGE_MODERATION_WEBHOOK_URL to POST JSON { sha256, size_bytes, property_id?, meta }.
 * - If response JSON includes `{ "block": true }`, upload is rejected (fail-closed when webhook responds).
 * - Network/errors: fail-open (log only) so uploads keep working without infra.
 *
 * @param {Buffer} buffer
 * @param {Record<string, unknown>} meta
 */
async function optionalExtraImageModeration(buffer, meta = {}) {
  const webhook = process.env.IMAGE_MODERATION_WEBHOOK_URL;
  if (!webhook || String(webhook).trim() === "") {
    return { skipped: true };
  }

  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || "");
  const payload = {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    size_bytes: buf.length,
    ...meta,
  };

  let headers = { "Content-Type": "application/json" };
  const rawHdr = process.env.IMAGE_MODERATION_WEBHOOK_HEADERS;
  if (rawHdr && String(rawHdr).trim() !== "") {
    try {
      headers = { ...headers, ...JSON.parse(String(rawHdr)) };
    } catch {
      // ignore bad JSON
    }
  }

  try {
    const ctrl =
      typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined;
    const res = await fetch(String(webhook).trim(), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: ctrl,
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = {};
    }
    if (!res.ok) {
      console.warn("[image moderation webhook]", res.status, text.slice(0, 200));
      return { skipped: false, warn: true };
    }
    if (json && json.block === true) {
      const err = new Error(String(json.reason || "Image rejected by moderation policy"));
      err.code = "IMAGE_MODERATION_BLOCKED";
      throw err;
    }
    return { skipped: false, ok: true };
  } catch (err) {
    if (err && err.code === "IMAGE_MODERATION_BLOCKED") throw err;
    console.warn("[image moderation webhook error]", err && err.message ? err.message : err);
    return { skipped: false, warn: true };
  }
}

module.exports = { optionalExtraImageModeration };
