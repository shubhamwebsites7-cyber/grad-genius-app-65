-- Live pricing catalog (edited from Admin Panel > Pricing). INR for India, USD elsewhere.
CREATE TABLE IF NOT EXISTS subscription_plans (
  id VARCHAR(50) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  duration VARCHAR(100) NOT NULL,
  price_inr INT NOT NULL DEFAULT 0,
  price_usd DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  free TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO subscription_plans (id, name, duration, price_inr, price_usd, featured, free, sort_order) VALUES
  ('free-month',    'Free month', '1 month',   0,   0.00,  0, 1, 1),
  ('six-months',    '6 months',   '6 months',  180, 2.99,  0, 0, 2),
  ('twelve-months', '12 months',  '12 months', 299, 4.99,  1, 0, 3),
  ('lifetime',      'Lifetime',   'One-time',  999, 14.99, 0, 0, 4)
ON DUPLICATE KEY UPDATE name = VALUES(name), duration = VALUES(duration);

-- User subscriptions. Pro = status active/trialing, plan_code <> 'free-month', ends_at NULL or in future.
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  plan_code VARCHAR(50) NOT NULL DEFAULT 'free-month',
  status ENUM('active','trialing','canceled','past_due','expired') NOT NULL DEFAULT 'active',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at DATETIME NULL,
  provider ENUM('play_billing','web','manual') NOT NULL DEFAULT 'manual',
  external_id VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_sub (user_id, status),
  UNIQUE KEY uq_external (provider, external_id),
  CONSTRAINT fk_usersub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin gets lifetime Pro
INSERT IGNORE INTO user_subscriptions (id, user_id, plan_code, status, ends_at)
SELECT UUID(), id, 'lifetime', 'active', NULL FROM users WHERE email = 'shubhamchoudhary7225@gmail.com';
