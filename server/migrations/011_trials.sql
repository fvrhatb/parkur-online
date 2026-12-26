-- Süre yarışı: üye ve harita başına en iyi süre ile o koşunun sıkıştırılmış hayaleti
CREATE TABLE IF NOT EXISTS trial_bests (
  map_id VARCHAR(16) CHARACTER SET ascii NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  time_ms INT UNSIGNED NOT NULL,
  ghost BLOB NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (map_id, user_id),
  KEY ix_time (map_id, time_ms),
  CONSTRAINT fk_tb_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
