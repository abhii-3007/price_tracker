CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) NOT NULL PRIMARY KEY,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id CHAR(36) NOT NULL PRIMARY KEY,
  marketplace ENUM('amazon_in', 'flipkart') NOT NULL,
  external_id VARCHAR(64) NOT NULL,
  canonical_url VARCHAR(512) NOT NULL,
  title VARCHAR(512) NOT NULL,
  image_url VARCHAR(512) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  current_price_paise BIGINT UNSIGNED NULL,
  mrp_paise BIGINT UNSIGNED NULL,
  availability ENUM('in_stock', 'out_of_stock', 'unknown') NOT NULL DEFAULT 'unknown',
  last_status ENUM('pending', 'live', 'blocked', 'rate_limited', 'unavailable', 'error') NOT NULL DEFAULT 'pending',
  last_status_reason VARCHAR(255) NULL,
  check_interval_seconds INT UNSIGNED NOT NULL DEFAULT 900,
  next_check_at DATETIME(3) NOT NULL,
  last_checked_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_products_marketplace_external (marketplace, external_id),
  INDEX idx_products_next_check (next_check_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS price_snapshots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  price_paise BIGINT UNSIGNED NULL,
  mrp_paise BIGINT UNSIGNED NULL,
  availability ENUM('in_stock', 'out_of_stock', 'unknown') NOT NULL DEFAULT 'unknown',
  status ENUM('live', 'blocked', 'rate_limited', 'unavailable', 'error') NOT NULL,
  extraction_method ENUM('cheerio', 'playwright', 'none') NOT NULL,
  http_status SMALLINT UNSIGNED NULL,
  captured_at DATETIME(3) NOT NULL,
  INDEX idx_snapshots_product_captured (product_id, captured_at),
  CONSTRAINT fk_snapshots_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS alerts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  rule_type ENUM('below_price', 'percent_drop', 'back_in_stock') NOT NULL,
  target_price_paise BIGINT UNSIGNED NULL,
  drop_bps INT UNSIGNED NULL,
  channel ENUM('telegram', 'email') NOT NULL,
  destination VARCHAR(320) NOT NULL,
  cooldown_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_alerts_product_active (product_id, is_active),
  CONSTRAINT fk_alerts_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS processed_events (
  event_id CHAR(36) NOT NULL,
  consumer_group VARCHAR(64) NOT NULL,
  topic VARCHAR(128) NOT NULL,
  processed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (event_id, consumer_group)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS outbox_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  topic VARCHAR(128) NOT NULL,
  partition_key VARCHAR(128) NOT NULL,
  event_type VARCHAR(128) NOT NULL,
  payload_json JSON NOT NULL,
  status ENUM('pending', 'published', 'failed') NOT NULL DEFAULT 'pending',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  last_error VARCHAR(512) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  published_at DATETIME(3) NULL,
  INDEX idx_outbox_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id CHAR(36) NOT NULL PRIMARY KEY,
  alert_id CHAR(36) NOT NULL,
  event_id CHAR(36) NOT NULL,
  snapshot_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('telegram', 'email') NOT NULL,
  status ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
  provider_message_id VARCHAR(255) NULL,
  error_message VARCHAR(512) NULL,
  attempt_count INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at DATETIME(3) NULL,
  UNIQUE KEY uq_deliveries_alert_event (alert_id, event_id),
  CONSTRAINT fk_deliveries_alert FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
