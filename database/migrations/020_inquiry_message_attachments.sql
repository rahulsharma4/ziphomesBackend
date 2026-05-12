-- Attachments on inquiry messages (local upload)

CREATE TABLE IF NOT EXISTS `inquiry_message_attachments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `inquiry_id` INT NOT NULL,
  `message_id` INT NOT NULL,
  `uploader_user_id` INT NULL,
  `filename` VARCHAR(240) NOT NULL,
  `mime_type` VARCHAR(120) NULL,
  `size_bytes` INT NULL,
  `url` VARCHAR(600) NOT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_inq_attach_inquiry` (`inquiry_id`, `created_at`),
  KEY `idx_inq_attach_message` (`message_id`)
);

