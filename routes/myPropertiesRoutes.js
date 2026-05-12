/**
 * GET /api/my-properties — seller's listings (auth + role)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const propertyController = require("../controllers/propertyController");

const router = express.Router();

router.get("/", authMiddleware, requireRoles("seller"), propertyController.listMine);

module.exports = router;
