-- Property value tool: store user valuation quotes (history).

CREATE TABLE IF NOT EXISTS `property_value_quotes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `query` JSON NOT NULL,
  `estimated_min` DECIMAL(14,2) NOT NULL,
  `estimated_max` DECIMAL(14,2) NOT NULL,
  `confidence` TINYINT UNSIGNED NOT NULL DEFAULT 50,
  `comps_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `notes` VARCHAR(280) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_pvq_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_pvq_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

