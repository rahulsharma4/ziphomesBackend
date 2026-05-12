-- Saved search alert preferences (stub: no matcher/cron yet) + in-app notification inbox.

ALTER TABLE `user_saved_searches`
  ADD COLUMN `alert_enabled` TINYINT(1) NOT NULL DEFAULT 0 AFTER `meta`,
  ADD COLUMN `alert_email` TINYINT(1) NOT NULL DEFAULT 0 AFTER `alert_enabled`,
  ADD COLUMN `alert_in_app` TINYINT(1) NOT NULL DEFAULT 1 AFTER `alert_email`;

CREATE TABLE IF NOT EXISTS `user_in_app_notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `kind` VARCHAR(40) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NOT NULL,
  `meta` JSON NULL DEFAULT NULL,
  `read_at` DATETIME(6) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user_created` (`user_id`, `created_at`),
  KEY `idx_notifications_user_unread` (`user_id`, `read_at`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
