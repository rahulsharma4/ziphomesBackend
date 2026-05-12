-- Expand property `type` taxonomy to match UI categories.
-- Run on your existing DB (MySQL 8.x).
--
-- NOTE: this is safe if you only had flat/house/plot earlier.
-- If you already have other enum values, merge them accordingly.

ALTER TABLE `properties`
  MODIFY COLUMN `type`
    ENUM('flat', 'house', 'villa', 'plot', 'builder_floor', 'pg')
    NOT NULL;

