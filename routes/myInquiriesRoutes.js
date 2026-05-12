/**
 * GET /api/my-inquiries — seller's leads (auth + seller role)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const inquiryController = require("../controllers/inquiryController");
const inquiryMessageController = require("../controllers/inquiryMessageController");
const { inquiryAttachments } = require("../middleware/multerInquiryAttachments");

const router = express.Router();

router.get("/", authMiddleware, requireRoles("seller"), inquiryController.listForSeller);
router.put("/:id", authMiddleware, requireRoles("seller"), inquiryController.updateStatusForSeller);
router.get("/:id/messages", authMiddleware, requireRoles("seller"), inquiryMessageController.listForSeller);
router.post(
  "/:id/messages",
  authMiddleware,
  requireRoles("seller"),
  inquiryAttachments("files"),
  inquiryMessageController.replyAsSeller,
);

module.exports = router;
