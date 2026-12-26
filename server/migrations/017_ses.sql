-- Sesli sohbet: bu ana kadar ses kullanamaz
ALTER TABLE users ADD COLUMN voice_until DATETIME(3) NULL;
ALTER TABLE reports MODIFY COLUMN reason ENUM('name','cheat','abuse','club','voice') NOT NULL;
