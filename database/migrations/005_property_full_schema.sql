-- Full listing schema realism (P1): add more property attributes.
-- Run on existing DB (MySQL 8.x).

ALTER TABLE `properties`
  ADD COLUMN `bathrooms` TINYINT UNSIGNED NULL DEFAULT NULL AFTER `amenities`,
  ADD COLUMN `balconies` TINYINT UNSIGNED NULL DEFAULT NULL AFTER `bathrooms`,
  ADD COLUMN `parking` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT 'number of parking slots' AFTER `balconies`,
  ADD COLUMN `facing` ENUM('north','south','east','west','north_east','north_west','south_east','south_west') NULL DEFAULT NULL AFTER `parking`,
  ADD COLUMN `property_age_years` SMALLINT UNSIGNED NULL DEFAULT NULL AFTER `facing`,
  ADD COLUMN `floor_number` SMALLINT UNSIGNED NULL DEFAULT NULL AFTER `property_age_years`,
  ADD COLUMN `total_floors` SMALLINT UNSIGNED NULL DEFAULT NULL AFTER `floor_number`,
  ADD COLUMN `latitude` DECIMAL(9,6) NULL DEFAULT NULL AFTER `total_floors`,
  ADD COLUMN `longitude` DECIMAL(9,6) NULL DEFAULT NULL AFTER `latitude`,
  ADD COLUMN `landmark` VARCHAR(180) NULL DEFAULT NULL AFTER `longitude`,
  ADD COLUMN `society_name` VARCHAR(180) NULL DEFAULT NULL AFTER `landmark`,
  ADD COLUMN `project_name` VARCHAR(180) NULL DEFAULT NULL AFTER `society_name`,
  ADD COLUMN `rera_id` VARCHAR(60) NULL DEFAULT NULL AFTER `project_name`;

