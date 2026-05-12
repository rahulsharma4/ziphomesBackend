const express = require("express");
const newsController = require("../controllers/newsController");

const router = express.Router();

router.get("/", newsController.list);
router.get("/:slug", newsController.getBySlug);

module.exports = router;

