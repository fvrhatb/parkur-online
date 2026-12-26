CREATE TABLE IF NOT EXISTS admin_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id INT UNSIGNED NOT NULL,
  actor_name VARCHAR(24) NULL,
  target_id INT UNSIGNED NULL,
  target_name VARCHAR(24) NULL,
  action VARCHAR(16) CHARACTER SET ascii NOT NULL,
  old_value TEXT NULL,
  new_value TEXT NULL,
  reason VARCHAR(200) NULL,
  coins INT NOT NULL DEFAULT 0,
  req_key CHAR(36) CHARACTER SET ascii NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_req (actor_id, req_key),
  KEY ix_target (target_id, id),
  KEY ix_actor (actor_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(24) CHARACTER SET ascii NOT NULL PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users
  ADD COLUMN role ENUM('mod','admin','owner') NULL,
  ADD COLUMN wins INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN banned_until DATETIME(3) NULL,
  ADD COLUMN ban_reason VARCHAR(200) NULL,
  ADD COLUMN banned_by INT UNSIGNED NULL;

UPDATE users SET wins = crowns;
