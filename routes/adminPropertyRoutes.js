/**
 * Admin — properties moderation + inquiries (requires admin role)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const adminPropertyController = require("../controllers/adminPropertyController");
const adminInquiryController = require("../controllers/adminInquiryController");
const adminUserController = require("../controllers/adminUserController");
const adminImageController = require("../controllers/adminImageController");
const adminAuditLogController = require("../controllers/adminAuditLogController");
const adminAgentController = require("../controllers/adminAgentController");
const { singleImage } = require("../middleware/multerSingleImage");
const adminNewLaunchController = require("../controllers/adminNewLaunchController");
const newLaunchUploadController = require("../controllers/newLaunchUploadController");
const adminNewLaunchInquiryController = require("../controllers/adminNewLaunchInquiryController");
const adminNewsController = require("../controllers/adminNewsController");
const newsUploadController = require("../controllers/newsUploadController");

const router = express.Router();

router.get(
  "/properties",
  authMiddleware,
  requireRoles("admin"),
  adminPropertyController.list,
);
router.get(
  "/inquiries",
  authMiddleware,
  requireRoles("admin"),
  adminInquiryController.list,
);
router.put(
  "/inquiries/:id",
  authMiddleware,
  requireRoles("admin"),
  adminInquiryController.updateStatus,
);
router.put(
  "/inquiries/:id/assign",
  authMiddleware,
  requireRoles("admin"),
  adminInquiryController.assign,
);
router.put(
  "/properties/:id/approve",
  authMiddleware,
  requireRoles("admin"),
  adminPropertyController.approve,
);
router.put(
  "/properties/:id/reject",
  authMiddleware,
  requireRoles("admin"),
  adminPropertyController.reject,
);

router.get(
  "/users",
  authMiddleware,
  requireRoles("admin"),
  adminUserController.list,
);
router.put(
  "/users/:id/status",
  authMiddleware,
  requireRoles("admin"),
  adminUserController.updateStatus,
);

router.get(
  "/property-images",
  authMiddleware,
  requireRoles("admin"),
  adminImageController.list,
);
router.put(
  "/property-images/:id/moderate",
  authMiddleware,
  requireRoles("admin"),
  adminImageController.moderate,
);

router.get("/audit-logs", authMiddleware, requireRoles("admin"), adminAuditLogController.list);

router.get("/agents", authMiddleware, requireRoles("admin"), adminAgentController.list);
router.put("/agents/:id/status", authMiddleware, requireRoles("admin"), adminAgentController.updateStatus);

router.get("/new-launches", authMiddleware, requireRoles("admin"), adminNewLaunchController.list);
router.post("/new-launches", authMiddleware, requireRoles("admin"), adminNewLaunchController.create);
router.put("/new-launches/:id/status", authMiddleware, requireRoles("admin"), adminNewLaunchController.updateStatus);
router.post(
  "/new-launches/upload-image",
  authMiddleware,
  requireRoles("admin"),
  singleImage("image"),
  newLaunchUploadController.upload,
);

router.get(
  "/new-launch-inquiries",
  authMiddleware,
  requireRoles("admin"),
  adminNewLaunchInquiryController.list,
);
router.put(
  "/new-launch-inquiries/:id/status",
  authMiddleware,
  requireRoles("admin"),
  adminNewLaunchInquiryController.updateStatus,
);

router.get("/news", authMiddleware, requireRoles("admin"), adminNewsController.list);
router.get("/news/:id", authMiddleware, requireRoles("admin"), adminNewsController.getById);
router.post("/news", authMiddleware, requireRoles("admin"), adminNewsController.create);
router.put("/news/:id", authMiddleware, requireRoles("admin"), adminNewsController.update);
router.put("/news/:id/status", authMiddleware, requireRoles("admin"), adminNewsController.updateStatus);
router.post(
  "/news/upload-image",
  authMiddleware,
  requireRoles("admin"),
  singleImage("image"),
  newsUploadController.upload,
);

module.exports = router;
