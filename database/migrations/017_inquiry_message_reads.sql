-- Read/unread tracking for inquiry messages.

ALTER TABLE `inquiry_messages`
  ADD COLUMN `seller_read_at` DATETIME(6) NULL DEFAULT NULL AFTER `created_at`,
  ADD COLUMN `buyer_read_at` DATETIME(6) NULL DEFAULT NULL AFTER `seller_read_at`,
  ADD KEY `idx_im_unread_seller` (`inquiry_id`, `sender_role`, `seller_read_at`),
  ADD KEY `idx_im_unread_buyer` (`inquiry_id`, `sender_role`, `buyer_read_at`);

