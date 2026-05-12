/**
 * Agent directory routes — public listing + applications
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const { singleImage } = require("../middleware/multerSingleImage");
const agentController = require("../controllers/agentController");
const agentUploadController = require("../controllers/agentUploadController");

const router = express.Router();

router.get("/", agentController.list);
router.post("/apply", authMiddleware, requireRoles("user", "seller", "admin"), agentController.apply);
router.post(
  "/upload-image",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  singleImage("image"),
  agentUploadController.upload,
);

module.exports = router;

