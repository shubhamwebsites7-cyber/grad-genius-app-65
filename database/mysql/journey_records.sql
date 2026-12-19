-- Dated personal journey entries for past work and current/future goals.
-- The frontend stores point-wise items as newline-separated text in description.
CREATE TABLE IF NOT EXISTS journey_records (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  start_year SMALLINT NOT NULL,
  start_month TINYINT NULL,
  end_year SMALLINT NULL,
  end_month TINYINT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'Personal Milestones',
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  status ENUM('completed', 'ongoing', 'planned') NOT NULL DEFAULT 'completed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_journey_records_user (user_id),
  INDEX idx_journey_records_timeline (user_id, start_year, start_month, end_year, end_month),
  CONSTRAINT fk_journey_records_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_journey_records_start_month CHECK (start_month IS NULL OR start_month BETWEEN 1 AND 12),
  CONSTRAINT chk_journey_records_end_month CHECK (end_month IS NULL OR end_month BETWEEN 1 AND 12)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;