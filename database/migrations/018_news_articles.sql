-- News CMS: articles

CREATE TABLE IF NOT EXISTS `news_articles` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(220) NOT NULL,
  `title` VARCHAR(240) NOT NULL,
  `excerpt` VARCHAR(600) NULL,
  `category` VARCHAR(80) NULL,
  `tags_csv` VARCHAR(600) NULL,
  `cover_image_url` VARCHAR(600) NULL,
  `content_html` LONGTEXT NOT NULL,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  `published_at` DATETIME(6) NULL,
  `author_user_id` INT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_news_articles_slug` (`slug`),
  KEY `idx_news_articles_status_published_at` (`status`, `published_at`),
  KEY `idx_news_articles_category` (`category`),
  KEY `idx_news_articles_author_user_id` (`author_user_id`)
);

