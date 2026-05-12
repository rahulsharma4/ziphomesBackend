const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const calculatorResultsController = require("../controllers/calculatorResultsController");

const router = express.Router();

router.get("/", authMiddleware, calculatorResultsController.listForMe);
router.post("/", authMiddleware, calculatorResultsController.createForMe);
router.delete("/:id", authMiddleware, calculatorResultsController.deleteForMe);

module.exports = router;

