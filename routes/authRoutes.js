/**
 * Auth-only routes — mounted under /api/auth
 */
const express = require("express");
const authController = require("../controllers/authController");
const { rateLimitLogin } = require("../middleware/rateLimitLogin");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", rateLimitLogin, authController.login);

module.exports = router;
