-- Indexes to support advanced filters (P1).
-- Run on existing DB (MySQL 8.x).

ALTER TABLE `properties`
  ADD KEY `idx_properties_bathrooms` (`bathrooms`),
  ADD KEY `idx_properties_parking` (`parking`),
  ADD KEY `idx_properties_facing` (`facing`),
  ADD KEY `idx_properties_age` (`property_age_years`),
  ADD KEY `idx_properties_area` (`area`);

