/**
 * Maps MySQL / network errors to HTTP status + stable error code + safe client message.
 * Never forwards err.message or SQL details.
 */
function mapAuthDbError(err, context) {
  if (!err) {
    return {
      status: 500,
      code: "INTERNAL_ERROR",
      message:
        context === "register"
          ? "registration could not be completed"
          : "login could not be completed",
    };
  }

  const dbCode = err.code;

  if (dbCode === "ER_ACCESS_DENIED_ERROR") {
    return {
      status: 503,
      code: "DATABASE_UNAVAILABLE",
      message: "service temporarily unavailable",
    };
  }

  if (dbCode === "ECONNREFUSED" || dbCode === "ETIMEDOUT") {
    return {
      status: 503,
      code: "DATABASE_UNAVAILABLE",
      message: "service temporarily unavailable",
    };
  }

  if (dbCode === "ER_DUP_ENTRY") {
    return {
      status: 409,
      code: "DUPLICATE_ENTRY",
      message: "this email or phone is already registered",
    };
  }

  if (dbCode === "ER_NO_SUCH_TABLE") {
    return {
      status: 503,
      code: "DATABASE_UNAVAILABLE",
      message: "service temporarily unavailable",
    };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message:
      context === "register"
        ? "registration could not be completed"
        : "login could not be completed",
  };
}

module.exports = { mapAuthDbError };
