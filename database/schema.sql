-- =============================================================================
-- Real estate marketplace — MySQL 8.x (InnoDB, utf8mb4)
-- Aligns with project roles: user / seller / admin. No application code here.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `inquiries`;
DROP TABLE IF EXISTS `favorites`;
DROP TABLE IF EXISTS `property_images`;
DROP TABLE IF EXISTS `properties`;
DROP TABLE IF EXISTS `users`;

-- -----------------------------------------------------------------------------
-- 1. USERS
-- -----------------------------------------------------------------------------
CREATE TABLE `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(20) NULL DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'never plain text — app stores bcrypt/argon2 hash',
  `role` ENUM('user', 'seller', 'admin') NOT NULL DEFAULT 'user',
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`),
  UNIQUE KEY `uk_users_phone` (`phone`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. PROPERTIES
-- -----------------------------------------------------------------------------
CREATE TABLE `properties` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT 'owner / lister (seller)',
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `price` DECIMAL(14, 2) NOT NULL,
  `city` VARCHAR(100) NOT NULL,
  `locality` VARCHAR(150) NOT NULL,
  `type` ENUM('flat', 'house', 'villa', 'plot', 'builder_floor', 'pg') NOT NULL,
  `bhk` TINYINT UNSIGNED NULL DEFAULT NULL,
  `area` DECIMAL(10, 2) NOT NULL,
  `area_unit` ENUM('sqft', 'sqm', 'sqyd') NOT NULL DEFAULT 'sqft',
  `floor_label` VARCHAR(30) NULL DEFAULT NULL COMMENT 'e.g. 7 of 14',
  `furnishing` ENUM('unfurnished', 'semi', 'furnished') NULL DEFAULT NULL,
  `amenities` JSON NULL DEFAULT NULL,
  `bathrooms` TINYINT UNSIGNED NULL DEFAULT NULL,
  `balconies` TINYINT UNSIGNED NULL DEFAULT NULL,
  `parking` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT 'number of parking slots',
  `facing` ENUM('north','south','east','west','north_east','north_west','south_east','south_west') NULL DEFAULT NULL,
  `property_age_years` SMALLINT UNSIGNED NULL DEFAULT NULL,
  `floor_number` SMALLINT UNSIGNED NULL DEFAULT NULL,
  `total_floors` SMALLINT UNSIGNED NULL DEFAULT NULL,
  `latitude` DECIMAL(9,6) NULL DEFAULT NULL,
  `longitude` DECIMAL(9,6) NULL DEFAULT NULL,
  `landmark` VARCHAR(180) NULL DEFAULT NULL,
  `society_name` VARCHAR(180) NULL DEFAULT NULL,
  `project_name` VARCHAR(180) NULL DEFAULT NULL,
  `rera_id` VARCHAR(60) NULL DEFAULT NULL,
  `listing_type` ENUM('sale', 'rent') NOT NULL DEFAULT 'sale',
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `rejection_reason` VARCHAR(500) NULL DEFAULT NULL,
  `approved_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `approved_at` DATETIME(6) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `contact_name` VARCHAR(120) NULL DEFAULT NULL,
  `contact_phone` VARCHAR(20) NULL DEFAULT NULL,
  `slug` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_properties_slug` (`slug`),
  KEY `idx_properties_user_id` (`user_id`),
  KEY `idx_properties_city_locality` (`city`, `locality`),
  KEY `idx_properties_status` (`status`),
  KEY `idx_properties_type_bhk` (`type`, `bhk`),
  KEY `idx_properties_price` (`price`),
  KEY `idx_properties_city_type_bhk_price_status` (`city`, `type`, `bhk`, `price`, `status`),
  CONSTRAINT `fk_properties_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_properties_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. PROPERTY_IMAGES
-- -----------------------------------------------------------------------------
CREATE TABLE `property_images` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `property_id` BIGINT UNSIGNED NOT NULL,
  `image_url` VARCHAR(2048) NOT NULL,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `is_cover` TINYINT(1) NOT NULL DEFAULT 0,
  `moderation_status` ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `moderation_reason` VARCHAR(280) NULL DEFAULT NULL,
  `moderated_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `moderated_at` DATETIME(6) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_property_images_property` (`property_id`, `sort_order`),
  KEY `idx_property_images_moderation` (`property_id`, `moderation_status`, `sort_order`),
  CONSTRAINT `fk_property_images_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_property_images_moderated_by` FOREIGN KEY (`moderated_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. FAVORITES
-- -----------------------------------------------------------------------------
CREATE TABLE `favorites` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `property_id` BIGINT UNSIGNED NOT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_favorites_user_property` (`user_id`, `property_id`),
  KEY `idx_favorites_property` (`property_id`),
  CONSTRAINT `fk_favorites_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_favorites_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. INQUIRIES
-- -----------------------------------------------------------------------------
CREATE TABLE `inquiries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `property_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT 'buyer who sent inquiry',
  `message` TEXT NOT NULL,
  `status` ENUM('pending', 'contacted', 'closed') NOT NULL DEFAULT 'pending',
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_inquiries_user_property` (`user_id`, `property_id`),
  KEY `idx_inquiries_property` (`property_id`),
  KEY `idx_inquiries_user` (`user_id`),
  KEY `idx_inquiries_status_created` (`status`, `created_at`),
  CONSTRAINT `fk_inquiries_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_inquiries_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
