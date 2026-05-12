-- Image moderation queue (P1/P2): pending/approved/rejected for property images.
-- Run on existing DB (MySQL 8.x).

ALTER TABLE `property_images`
  ADD COLUMN `moderation_status` ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending' AFTER `is_cover`,
  ADD COLUMN `moderation_reason` VARCHAR(280) NULL DEFAULT NULL AFTER `moderation_status`,
  ADD COLUMN `moderated_by` BIGINT UNSIGNED NULL DEFAULT NULL AFTER `moderation_reason`,
  ADD COLUMN `moderated_at` DATETIME(6) NULL DEFAULT NULL AFTER `moderated_by`,
  ADD COLUMN `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) AFTER `moderated_at`,
  ADD COLUMN `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) AFTER `created_at`,
  ADD KEY `idx_property_images_moderation` (`property_id`, `moderation_status`, `sort_order`),
  ADD CONSTRAINT `fk_property_images_moderated_by` FOREIGN KEY (`moderated_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL;

-- Rows existing before this migration receive DEFAULT `pending`. Grandfather them so public thumbnails stay visible.
-- New uploads after migration remain `pending` until approved via Admin Images.
UPDATE `property_images`
SET `moderation_status` = 'approved',
    `moderated_at` = CURRENT_TIMESTAMP(6)
WHERE `moderation_status` = 'pending';
