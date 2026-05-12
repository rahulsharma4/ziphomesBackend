/**
 * Property routes — GET list/detail (public), POST create (seller only), POST images (seller owner)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const { singleImage } = require("../middleware/multerSingleImage");
const { multiImages } = require("../middleware/multerMultiImage");
const { rateLimitCreateProperty, rateLimitPropertyImages } = require("../middleware/rateLimitPosting");
const propertyController = require("../controllers/propertyController");

const router = express.Router();

router.get("/", propertyController.list);
router.put("/:id", authMiddleware, requireRoles("seller"), propertyController.updateById);
router.delete("/:id", authMiddleware, requireRoles("seller"), propertyController.softDeleteById);
router.get(
  "/:id/images",
  authMiddleware,
  requireRoles("seller"),
  propertyController.listImagesForOwner,
);
router.post(
  "/:id/images",
  authMiddleware,
  requireRoles("seller"),
  rateLimitPropertyImages,
  singleImage("image"),
  propertyController.uploadPropertyImage,
);
router.post(
  "/:id/images/batch",
  authMiddleware,
  requireRoles("seller"),
  rateLimitPropertyImages,
  multiImages("images", 10),
  propertyController.uploadPropertyImagesBatch,
);
router.put(
  "/:id/images/:imageId/cover",
  authMiddleware,
  requireRoles("seller"),
  propertyController.setCoverImage,
);
router.delete(
  "/:id/images/:imageId",
  authMiddleware,
  requireRoles("seller"),
  propertyController.deleteImage,
);
router.put(
  "/:id/images/:imageId/move",
  authMiddleware,
  requireRoles("seller"),
  propertyController.moveImage,
);
router.get("/:slug", propertyController.getBySlug);
router.post("/", authMiddleware, requireRoles("seller"), rateLimitCreateProperty, propertyController.create);

module.exports = router;
