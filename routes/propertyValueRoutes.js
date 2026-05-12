/**
 * Property value tool routes
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const propertyValueController = require("../controllers/propertyValueController");

const router = express.Router();

// Public quote (no auth): does NOT store history.
router.post("/quote", propertyValueController.quote);

// Auth: save + history
router.post("/quotes", authMiddleware, requireRoles("user", "seller", "admin"), propertyValueController.saveQuote);
router.get("/quotes", authMiddleware, requireRoles("user", "seller", "admin"), propertyValueController.history);

module.exports = router;

