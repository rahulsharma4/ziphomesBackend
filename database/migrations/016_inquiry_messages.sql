-- Conversation thread for inquiries (seller/admin messages).

CREATE TABLE IF NOT EXISTS `inquiry_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `inquiry_id` BIGINT UNSIGNED NOT NULL,
  `sender_role` ENUM('buyer','seller','admin') NOT NULL,
  `sender_user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `message` VARCHAR(2000) NOT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_im_inquiry_created` (`inquiry_id`, `created_at`),
  CONSTRAINT `fk_im_inquiry` FOREIGN KEY (`inquiry_id`) REFERENCES `inquiries` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_im_sender_user` FOREIGN KEY (`sender_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

