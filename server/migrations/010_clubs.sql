-- Kulüpler: üyelik, davet ve istekler, haftalık katkı ve haftanın hedefi
CREATE TABLE IF NOT EXISTS clubs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(18) NOT NULL,
  tag VARCHAR(4) NOT NULL,
  icon VARCHAR(8) CHARACTER SET ascii NOT NULL,
  color TINYINT UNSIGNED NOT NULL,
  mode ENUM('open','ask','invite') NOT NULL DEFAULT 'open',
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_name (name),
  UNIQUE KEY uq_tag (tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_members (
  user_id INT UNSIGNED NOT NULL PRIMARY KEY,
  club_id INT UNSIGNED NOT NULL,
  role ENUM('member','vice','lead') NOT NULL DEFAULT 'member',
  joined_at DATETIME(3) NOT NULL,
  KEY ix_club (club_id),
  CONSTRAINT fk_cm_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_cm_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS club_invites (
  club_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  kind ENUM('ask','invite') NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (club_id, user_id),
  KEY ix_user (user_id),
  CONSTRAINT fk_ci_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS club_weeks (
  week CHAR(10) CHARACTER SET ascii NOT NULL,
  club_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  rounds SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (week, club_id, user_id),
  KEY ix_user (user_id),
  CONSTRAINT fk_cw_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS club_goals (
  week CHAR(10) CHARACTER SET ascii NOT NULL,
  club_id INT UNSIGNED NOT NULL,
  peak TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (week, club_id),
  CONSTRAINT fk_cg_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE reports
  MODIFY COLUMN reason ENUM('name','cheat','abuse','club') NOT NULL,
  MODIFY COLUMN target_name VARCHAR(40) NOT NULL,
  ADD COLUMN club_id INT UNSIGNED NULL,
  ADD CONSTRAINT fk_rep3 FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE;
