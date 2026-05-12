-- Auto-captured browse URLs (sale/rent filters), distinct per normalized URL per user.

CREATE TABLE IF NOT EXISTS `user_recent_searches` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `url` VARCHAR(2048) NOT NULL COMMENT 'normalized path + query (page_num stripped)',
  `url_hash` CHAR(64) NOT NULL COMMENT 'sha256 hex of normalized url',
  `meta` JSON NULL DEFAULT NULL,
  `searched_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_recent_search_hash` (`user_id`, `url_hash`),
  KEY `idx_user_recent_search_time` (`user_id`, `searched_at`),
  CONSTRAINT `fk_recent_searches_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
