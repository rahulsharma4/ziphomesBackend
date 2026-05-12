-- Inquiries realism: snapshot buyer contact + status audit fields.

ALTER TABLE `inquiries`
  ADD COLUMN `buyer_name` VARCHAR(120) NULL DEFAULT NULL AFTER `user_id`,
  ADD COLUMN `buyer_email` VARCHAR(255) NULL DEFAULT NULL AFTER `buyer_name`,
  ADD COLUMN `buyer_phone` VARCHAR(20) NULL DEFAULT NULL AFTER `buyer_email`,
  ADD COLUMN `channel` ENUM('web','whatsapp','call') NOT NULL DEFAULT 'web' AFTER `message`,
  ADD COLUMN `contacted_at` DATETIME(6) NULL DEFAULT NULL AFTER `updated_at`,
  ADD COLUMN `closed_at` DATETIME(6) NULL DEFAULT NULL AFTER `contacted_at`,
  ADD COLUMN `status_updated_by` BIGINT UNSIGNED NULL DEFAULT NULL AFTER `closed_at`,
  ADD COLUMN `status_updated_at` DATETIME(6) NULL DEFAULT NULL AFTER `status_updated_by`,
  ADD KEY `idx_inquiries_property_status` (`property_id`, `status`, `created_at`),
  ADD CONSTRAINT `fk_inquiries_status_updated_by` FOREIGN KEY (`status_updated_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL;

