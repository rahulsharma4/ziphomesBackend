/**
 * Profile — GET / PUT for authenticated user
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const profileController = require("../controllers/profileController");

const router = express.Router();

router.get("/", authMiddleware, profileController.get);
router.put("/", authMiddleware, profileController.update);

module.exports = router;
