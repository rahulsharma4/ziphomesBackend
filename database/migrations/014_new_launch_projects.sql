-- New launch projects: DB-backed new launch directory (like portals).

CREATE TABLE IF NOT EXISTS `new_launch_projects` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(220) NOT NULL,
  `developer` VARCHAR(220) NULL DEFAULT NULL,
  `city` VARCHAR(100) NOT NULL,
  `locality` VARCHAR(150) NULL DEFAULT NULL,
  `district` VARCHAR(220) NULL DEFAULT NULL,
  `price_min` DECIMAL(14,2) NULL DEFAULT NULL,
  `price_max` DECIMAL(14,2) NULL DEFAULT NULL,
  `price_label` VARCHAR(80) NULL DEFAULT NULL,
  `tenure` VARCHAR(80) NULL DEFAULT NULL,
  `tag` VARCHAR(30) NULL DEFAULT NULL,
  `possession_year` SMALLINT UNSIGNED NULL DEFAULT NULL,
  `latitude` DECIMAL(9,6) NULL DEFAULT NULL,
  `longitude` DECIMAL(9,6) NULL DEFAULT NULL,
  `cover_image_url` VARCHAR(2048) NULL DEFAULT NULL,
  `brochure_url` VARCHAR(2048) NULL DEFAULT NULL,
  `status` ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `rejection_reason` VARCHAR(280) NULL DEFAULT NULL,
  `approved_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `approved_at` DATETIME(6) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `slug` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_new_launch_slug` (`slug`),
  KEY `idx_new_launch_city_status` (`city`, `status`, `created_at`),
  KEY `idx_new_launch_possession` (`possession_year`, `status`, `created_at`),
  CONSTRAINT `fk_new_launch_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

