/**
 * Inquiry routes — POST create (authenticated buyer or seller)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const { rateLimitInquiries } = require("../middleware/rateLimitInquiries");
const inquiryController = require("../controllers/inquiryController");

const router = express.Router();

router.post(
  "/",
  authMiddleware,
  requireRoles("user", "seller"),
  rateLimitInquiries,
  inquiryController.create,
);

module.exports = router;
