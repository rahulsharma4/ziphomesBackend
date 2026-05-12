const express = require("express");
const newLaunchController = require("../controllers/newLaunchController");
const newLaunchInquiryController = require("../controllers/newLaunchInquiryController");

const router = express.Router();

router.get("/", newLaunchController.list);
router.get("/:slug", newLaunchController.getBySlug);
router.post("/:slug/enquire", newLaunchInquiryController.enquire);

module.exports = router;

