-- Add realistic extra fields to `properties` for seller form parity.
-- Run on existing DB (MySQL 8.x).

ALTER TABLE `properties`
  ADD COLUMN `floor_label` VARCHAR(30) NULL DEFAULT NULL AFTER `area_unit`,
  ADD COLUMN `furnishing` ENUM('unfurnished', 'semi', 'furnished') NULL DEFAULT NULL AFTER `floor_label`,
  ADD COLUMN `amenities` JSON NULL DEFAULT NULL AFTER `furnishing`;

