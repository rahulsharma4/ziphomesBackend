-- Saved calculator results (per user)

CREATE TABLE IF NOT EXISTS `user_saved_calculator_results` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `tool_slug` VARCHAR(80) NOT NULL,
  `title` VARCHAR(240) NOT NULL,
  `inputs_json` JSON NOT NULL,
  `result_json` JSON NOT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_user_saved_calc_user_created` (`user_id`, `created_at`),
  KEY `idx_user_saved_calc_tool` (`tool_slug`)
);

