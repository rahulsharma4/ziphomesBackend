/**
 * /api/activity — user activity APIs (auth required)
 */
const express = require("express");
const { authMiddleware } = require("../middleware/auth");
const { requireRoles } = require("../middleware/roles");
const activityController = require("../controllers/activityController");

const router = express.Router();

router.post(
  "/recently-viewed",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.addRecentlyViewed,
);
router.get(
  "/recently-viewed",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.listRecentlyViewed,
);

router.get(
  "/recommendations",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.listRecommendations,
);

router.post(
  "/saved-searches",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.createSavedSearch,
);
router.get(
  "/saved-searches",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.listSavedSearches,
);
router.put(
  "/saved-searches/:id/alerts",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.updateSavedSearchAlerts,
);
router.delete(
  "/saved-searches/:id",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.deleteSavedSearch,
);

router.get(
  "/notifications/unread-count",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.unreadNotificationsCount,
);
router.get(
  "/notifications",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.listNotifications,
);
router.put(
  "/notifications/:id/read",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.markNotificationRead,
);

router.post(
  "/recent-searches",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.recordRecentSearch,
);
router.get(
  "/recent-searches",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.listRecentSearches,
);
router.delete(
  "/recent-searches/:id",
  authMiddleware,
  requireRoles("user", "seller", "admin"),
  activityController.deleteRecentSearch,
);

module.exports = router;

