-- Yönetim paneli: kişiye özel izinler, uyarılar, yetkili notları, şikâyet sonucu
CREATE TABLE IF NOT EXISTS warnings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  text VARCHAR(200) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  read_at DATETIME(3) NULL,
  KEY ix_user (user_id, read_at),
  CONSTRAINT fk_warn FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  by_id INT UNSIGNED NULL,
  text VARCHAR(400) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY ix_user (user_id, id),
  CONSTRAINT fk_note1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_note2 FOREIGN KEY (by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users
  ADD COLUMN perms VARCHAR(600) CHARACTER SET ascii NULL,
  ADD COLUMN coin_limit INT UNSIGNED NULL;

ALTER TABLE reports ADD COLUMN result ENUM('right','wrong','weak') NULL;

ALTER TABLE race_results ADD COLUMN fixes SMALLINT UNSIGNED NOT NULL DEFAULT 0;
