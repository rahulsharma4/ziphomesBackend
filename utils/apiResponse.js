/**
 * Consistent JSON shape for auth API — never expose raw Error details to clients.
 *
 * Success: { success: true, data: object }
 * Error:   { success: false, error: { code: string, message: string } }
 */

function sendSuccess(res, httpStatus, data) {
  return res.status(httpStatus).json({ success: true, data });
}

function sendError(res, httpStatus, code, message) {
  return res.status(httpStatus).json({
    success: false,
    error: { code, message },
  });
}

module.exports = { sendSuccess, sendError };
