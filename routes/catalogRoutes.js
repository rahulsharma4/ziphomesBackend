const express = require("express");
const catalogController = require("../controllers/catalogController");
const catalogLocalityController = require("../controllers/catalogLocalityController");

const router = express.Router();

router.get("/cities", catalogController.listCities);
router.get("/localities", catalogLocalityController.listLocalities);

module.exports = router;
