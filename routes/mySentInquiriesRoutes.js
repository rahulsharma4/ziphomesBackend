/**
 * GET /api/my-sent-inquiries — buyer's sent inquiries (auth + role user/seller/admin)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const inquiryController = require("../controllers/inquiryController");
const inquiryBuyerMessageController = require("../controllers/inquiryBuyerMessageController");
const { inquiryAttachments } = require("../middleware/multerInquiryAttachments");

const router = express.Router();

router.get(
  "/",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  inquiryController.listForBuyer,
);

router.get(
  "/:id/messages",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  inquiryBuyerMessageController.listForBuyer,
);
router.post(
  "/:id/messages",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  inquiryAttachments("files"),
  inquiryBuyerMessageController.replyAsBuyer,
);

module.exports = router;

