-- Posta kutusu, hediyeler ve promosyon kodları.
-- Herkese giden mektup tek satırdır (audience = 'all'); okuyan ya da alan üye mail_to tablosuna o an yazılır.
CREATE TABLE IF NOT EXISTS mails (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  audience ENUM('one','list','all') NOT NULL,
  title VARCHAR(60) NOT NULL,
  body VARCHAR(600) NOT NULL,
  coins INT UNSIGNED NOT NULL DEFAULT 0,
  item VARCHAR(24) CHARACTER SET ascii NULL,
  people INT UNSIGNED NOT NULL,
  by_id INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  KEY ix_all (audience, expires_at),
  CONSTRAINT fk_mail FOREIGN KEY (by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mail_to (
  mail_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  read_at DATETIME(3) NULL,
  claimed_at DATETIME(3) NULL,
  hidden_at DATETIME(3) NULL,
  PRIMARY KEY (user_id, mail_id),
  KEY ix_mail (mail_id, claimed_at),
  CONSTRAINT fk_mt1 FOREIGN KEY (mail_id) REFERENCES mails (id) ON DELETE CASCADE,
  CONSTRAINT fk_mt2 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS codes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  coins INT UNSIGNED NOT NULL DEFAULT 0,
  item VARCHAR(24) CHARACTER SET ascii NULL,
  max_uses INT UNSIGNED NOT NULL,
  used INT UNSIGNED NOT NULL DEFAULT 0,
  by_id INT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  closed_at DATETIME(3) NULL,
  UNIQUE KEY uq_code (code),
  CONSTRAINT fk_code FOREIGN KEY (by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS code_uses (
  code_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (code_id, user_id),
  KEY ix_user (user_id),
  CONSTRAINT fk_cu1 FOREIGN KEY (code_id) REFERENCES codes (id) ON DELETE CASCADE,
  CONSTRAINT fk_cu2 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
