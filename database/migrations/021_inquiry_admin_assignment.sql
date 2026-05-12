-- Admin assignment for inquiries (optional workflow)

ALTER TABLE `inquiries`
  ADD COLUMN `assigned_admin_user_id` INT NULL,
  ADD COLUMN `assigned_at` DATETIME(6) NULL;

