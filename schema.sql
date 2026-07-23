-- ============================================================
--  Cadence Music Playlist Manager — Database Schema
--  Run this file once in MySQL Workbench or the CLI:
--    mysql -u root -p < schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS cadence_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cadence_db;

-- ------------------------------------------------------------
-- Users
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id    INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120)  NOT NULL,
  email      VARCHAR(255)  NOT NULL UNIQUE,
  created_at DATETIME      DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO users (user_id, name, email)
VALUES (1, 'Demo User', 'demo@cadence.app');

-- ------------------------------------------------------------
-- Songs
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS songs (
  song_id    INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(255)  NOT NULL,
  artist     VARCHAR(255)  NOT NULL,
  genre      VARCHAR(80),
  mood       VARCHAR(60),
  duration   VARCHAR(10),
  play_count INT           DEFAULT 0,
  file_path  VARCHAR(500),          -- relative path under /uploads
  added_at   DATETIME      DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- Playlists
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS playlists (
  playlist_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          NOT NULL DEFAULT 1,
  name        VARCHAR(255) NOT NULL,
  description TEXT,
  emoji       VARCHAR(8)   DEFAULT '🎵',
  color_idx   TINYINT      DEFAULT 0,
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- Playlist ↔ Song  (many-to-many)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS playlist_songs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  playlist_id INT NOT NULL,
  song_id     INT NOT NULL,
  position    INT DEFAULT 0,
  added_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (playlist_id) REFERENCES playlists(playlist_id) ON DELETE CASCADE,
  FOREIGN KEY (song_id)     REFERENCES songs(song_id)         ON DELETE CASCADE,
  UNIQUE KEY uq_pl_song (playlist_id, song_id)
);

-- ------------------------------------------------------------
-- Likes
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS likes (
  like_id  INT AUTO_INCREMENT PRIMARY KEY,
  user_id  INT NOT NULL DEFAULT 1,
  song_id  INT NOT NULL,
  liked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (song_id) REFERENCES songs(song_id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_song (user_id, song_id)
);

-- ------------------------------------------------------------
-- Listening History
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS history (
  history_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL DEFAULT 1,
  song_id    INT NOT NULL,
  played_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (song_id) REFERENCES songs(song_id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- Seed Data
-- ------------------------------------------------------------
INSERT IGNORE INTO songs (title, artist, genre, mood, duration, play_count) VALUES
  ('Blinding Lights',      'The Weeknd',             'Pop',       'Energetic', '3:20', 72),
  ('Levitating',           'Dua Lipa',               'Pop',       'Happy',     '3:23', 58),
  ('Heat Waves',           'Glass Animals',           'Indie',     'Chill',     '3:59', 45),
  ('Good 4 U',             'Olivia Rodrigo',          'Pop',       'Energetic', '2:58', 61),
  ('Golden Hour',          'JVKE',                   'Pop',       'Romantic',  '3:29', 39),
  ('As It Was',            'Harry Styles',            'Indie',     'Chill',     '2:37', 83),
  ('Happier Than Ever',    'Billie Eilish',           'Indie',     'Sad',       '4:58', 34),
  ('Stay',                 'The Kid Laroi',           'Pop',       'Sad',       '2:21', 55),
  ('Industry Baby',        'Lil Nas X',               'Hip-Hop',   'Energetic', '3:32', 48),
  ('Kiss Me More',         'Doja Cat',               'R&B',       'Romantic',  '3:36', 29),
  ('Watermelon Sugar',     'Harry Styles',            'Pop',       'Happy',     '2:54', 67),
  ('Save Your Tears',      'The Weeknd',              'Pop',       'Sad',       '3:35', 52),
  ('Peaches',              'Justin Bieber',           'R&B',       'Chill',     '3:18', 41),
  ('Bad Habits',           'Ed Sheeran',              'Pop',       'Energetic', '3:51', 60),
  ('Cold Heart',           'Elton John & Dua Lipa',  'Pop',       'Chill',     '3:21', 33);

INSERT IGNORE INTO playlists (playlist_id, name, description, emoji, color_idx) VALUES
  (1, 'Chill Vibes',      'Easy listening for any time',  '🌙', 1),
  (2, 'Workout Mix',      'High energy bangers',          '🔥', 3),
  (3, 'Late Night Drive', 'Dark moody tracks',            '🚗', 4);

INSERT IGNORE INTO playlist_songs (playlist_id, song_id, position) VALUES
  (1, 3, 1),(1, 6, 2),(1, 7, 3),(1, 10, 4),(1, 13, 5),
  (2, 1, 1),(2, 4, 2),(2, 9, 3),(2, 14, 4),
  (3, 8, 1),(3, 12, 2),(3, 7, 3);

INSERT IGNORE INTO likes (user_id, song_id) VALUES
  (1,1),(1,3),(1,6),(1,8),(1,11);

INSERT IGNORE INTO history (user_id, song_id) VALUES
  (1,1),(1,3),(1,6),(1,4),(1,11),(1,2),(1,8);
