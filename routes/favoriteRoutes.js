/**
 * Favorites — saved properties (authenticated users)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const favoriteController = require("../controllers/favoriteController");

const router = express.Router();

router.post("/", authMiddleware, favoriteController.create);
router.get("/", authMiddleware, favoriteController.list);
router.delete("/:property_id", authMiddleware, favoriteController.remove);

module.exports = router;
