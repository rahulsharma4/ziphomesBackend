/**
 * Production would call SES/SendGrid/etc. Stub logs only.
 * @param {{ to: string, subject: string, text: string }} opts
 * @returns {Promise<{ ok: boolean }>}
 */
async function sendEmailStub(opts) {
  const to = String(opts?.to ?? "").trim();
  const subject = String(opts?.subject ?? "").trim();
  const text = String(opts?.text ?? "");
  const preview = text.length > 280 ? `${text.slice(0, 277)}…` : text;
  console.log("[email stub]", JSON.stringify({ to, subject, preview }));
  return { ok: true };
}

module.exports = { sendEmailStub };
