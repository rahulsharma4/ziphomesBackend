-- New launch enquiries: buyer leads for new-launch projects (admin-reviewed).

CREATE TABLE IF NOT EXISTS `new_launch_inquiries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `buyer_name` VARCHAR(120) NULL DEFAULT NULL,
  `buyer_email` VARCHAR(255) NULL DEFAULT NULL,
  `buyer_phone` VARCHAR(20) NULL DEFAULT NULL,
  `message` VARCHAR(1200) NULL DEFAULT NULL,
  `channel` ENUM('web','whatsapp','call') NOT NULL DEFAULT 'web',
  `status` ENUM('open','contacted','closed') NOT NULL DEFAULT 'open',
  `contacted_at` DATETIME(6) NULL DEFAULT NULL,
  `closed_at` DATETIME(6) NULL DEFAULT NULL,
  `status_updated_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `status_updated_at` DATETIME(6) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_nli_project_status` (`project_id`, `status`, `created_at`),
  KEY `idx_nli_created` (`created_at`),
  CONSTRAINT `fk_nli_project` FOREIGN KEY (`project_id`) REFERENCES `new_launch_projects` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_nli_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_nli_status_updated_by` FOREIGN KEY (`status_updated_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

