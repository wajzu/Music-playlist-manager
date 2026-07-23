// server/index.js
const express  = require('express');
const cors     = require('cors');
const path     = require('path');
const fs       = require('fs');
const multer   = require('multer');
const pool     = require('./db');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Uploads folder ────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ── Multer (MP3 uploads) ───────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safe = Date.now() + '_' + file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, safe);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'audio/mpeg' || file.originalname.endsWith('.mp3')) cb(null, true);
    else cb(new Error('Only MP3 files are allowed'));
  },
});

// ── Middleware ─────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));   // serve MP3 files

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ ok: true }));

// ═══════════════════════════════════════════════════════════════
//  SONGS
// ═══════════════════════════════════════════════════════════════

// GET /api/songs  — all songs with liked flag
app.get('/api/songs', async (req, res) => {
  try {
    const { search } = req.query;
    let sql = `
      SELECT s.*,
             EXISTS(SELECT 1 FROM likes WHERE song_id = s.song_id AND user_id = 1) AS liked
      FROM songs s`;
    const params = [];
    if (search) {
      sql += ' WHERE s.title LIKE ? OR s.artist LIKE ? OR s.genre LIKE ?';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    sql += ' ORDER BY s.added_at DESC';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/songs/most-played
app.get('/api/songs/most-played', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*,
             EXISTS(SELECT 1 FROM likes WHERE song_id = s.song_id AND user_id = 1) AS liked
      FROM songs s
      WHERE play_count > 0
      ORDER BY play_count DESC LIMIT 20`);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/songs  — add a new song (with optional MP3)
app.post('/api/songs', upload.single('mp3'), async (req, res) => {
  try {
    const { title, artist, genre, mood, duration } = req.body;
    if (!title || !artist) return res.status(400).json({ error: 'Title and artist are required' });
    const filePath = req.file ? req.file.filename : null;
    const [result] = await pool.query(
      `INSERT INTO songs (title, artist, genre, mood, duration, file_path) VALUES (?,?,?,?,?,?)`,
      [title, artist, genre || null, mood || null, duration || null, filePath]
    );
    const [rows] = await pool.query('SELECT * FROM songs WHERE song_id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/songs/:id  — edit a song (optional new MP3)
app.put('/api/songs/:id', upload.single('mp3'), async (req, res) => {
  try {
    const { id } = req.params;
    const { title, artist, genre, mood, duration } = req.body;
    if (!title || !artist) return res.status(400).json({ error: 'Title and artist are required' });

    // If a new file was uploaded, delete the old one
    if (req.file) {
      const [[old]] = await pool.query('SELECT file_path FROM songs WHERE song_id=?', [id]);
      if (old?.file_path) {
        const oldPath = path.join(UPLOADS_DIR, old.file_path);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      await pool.query(
        `UPDATE songs SET title=?, artist=?, genre=?, mood=?, duration=?, file_path=? WHERE song_id=?`,
        [title, artist, genre||null, mood||null, duration||null, req.file.filename, id]
      );
    } else {
      await pool.query(
        `UPDATE songs SET title=?, artist=?, genre=?, mood=?, duration=? WHERE song_id=?`,
        [title, artist, genre||null, mood||null, duration||null, id]
      );
    }
    const [rows] = await pool.query('SELECT * FROM songs WHERE song_id=?', [id]);
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/songs/:id
app.delete('/api/songs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [[song]] = await pool.query('SELECT file_path FROM songs WHERE song_id=?', [id]);
    if (song?.file_path) {
      const fp = path.join(UPLOADS_DIR, song.file_path);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await pool.query('DELETE FROM songs WHERE song_id=?', [id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/songs/:id/play  — increment play count + log history
app.post('/api/songs/:id/play', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('UPDATE songs SET play_count = play_count + 1 WHERE song_id=?', [id]);
    await pool.query('INSERT INTO history (user_id, song_id) VALUES (1,?)', [id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ═══════════════════════════════════════════════════════════════
//  LIKES
// ═══════════════════════════════════════════════════════════════

app.get('/api/songs/liked', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*, 1 AS liked
      FROM songs s
      JOIN likes l ON s.song_id = l.song_id AND l.user_id = 1
      ORDER BY l.liked_at DESC`);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/songs/:id/like', async (req, res) => {
  try {
    await pool.query('INSERT IGNORE INTO likes (user_id, song_id) VALUES (1,?)', [req.params.id]);
    res.json({ liked: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/songs/:id/like', async (req, res) => {
  try {
    await pool.query('DELETE FROM likes WHERE user_id=1 AND song_id=?', [req.params.id]);
    res.json({ liked: false });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ═══════════════════════════════════════════════════════════════
//  HISTORY
// ═══════════════════════════════════════════════════════════════

app.get('/api/history', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*,
             h.played_at,
             EXISTS(SELECT 1 FROM likes WHERE song_id = s.song_id AND user_id = 1) AS liked
      FROM history h
      JOIN songs s ON h.song_id = s.song_id
      WHERE h.user_id = 1
      ORDER BY h.played_at DESC LIMIT 50`);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ═══════════════════════════════════════════════════════════════
//  PLAYLISTS
// ═══════════════════════════════════════════════════════════════

app.get('/api/playlists', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, COUNT(ps.id) AS song_count
      FROM playlists p
      LEFT JOIN playlist_songs ps ON p.playlist_id = ps.playlist_id
      WHERE p.user_id = 1
      GROUP BY p.playlist_id
      ORDER BY p.created_at DESC`);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/playlists', async (req, res) => {
  try {
    const { name, description, emoji, color_idx } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const [result] = await pool.query(
      `INSERT INTO playlists (user_id, name, description, emoji, color_idx) VALUES (1,?,?,?,?)`,
      [name, description||null, emoji||'🎵', color_idx||0]
    );
    const [[pl]] = await pool.query('SELECT * FROM playlists WHERE playlist_id=?', [result.insertId]);
    res.status(201).json({ ...pl, song_count: 0 });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/playlists/:id', async (req, res) => {
  try {
    const { name, description, emoji, color_idx } = req.body;
    await pool.query(
      `UPDATE playlists SET name=?, description=?, emoji=?, color_idx=? WHERE playlist_id=?`,
      [name, description||null, emoji||'🎵', color_idx||0, req.params.id]
    );
    const [[pl]] = await pool.query(`
      SELECT p.*, COUNT(ps.id) AS song_count
      FROM playlists p LEFT JOIN playlist_songs ps ON p.playlist_id=ps.playlist_id
      WHERE p.playlist_id=? GROUP BY p.playlist_id`, [req.params.id]);
    res.json(pl);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/playlists/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM playlists WHERE playlist_id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/playlists/:id/songs
app.get('/api/playlists/:id/songs', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*, ps.position, ps.id AS ps_id,
             EXISTS(SELECT 1 FROM likes WHERE song_id=s.song_id AND user_id=1) AS liked
      FROM playlist_songs ps
      JOIN songs s ON ps.song_id = s.song_id
      WHERE ps.playlist_id = ?
      ORDER BY ps.position`, [req.params.id]);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/playlists/:id/songs  — replace entire song list
app.put('/api/playlists/:id/songs', async (req, res) => {
  try {
    const { song_ids } = req.body;   // ordered array
    const plId = req.params.id;
    const conn = await pool.getConnection();
    await conn.beginTransaction();
    await conn.query('DELETE FROM playlist_songs WHERE playlist_id=?', [plId]);
    if (song_ids?.length) {
      const values = song_ids.map((sid, i) => [plId, sid, i]);
      await conn.query('INSERT INTO playlist_songs (playlist_id, song_id, position) VALUES ?', [values]);
    }
    await conn.commit();
    conn.release();
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/playlists/:id/reorder  — update positions after drag
app.patch('/api/playlists/:id/reorder', async (req, res) => {
  try {
    const { order } = req.body;  // [{ ps_id, position }]
    const conn = await pool.getConnection();
    await conn.beginTransaction();
    for (const { ps_id, position } of order) {
      await conn.query('UPDATE playlist_songs SET position=? WHERE id=?', [position, ps_id]);
    }
    await conn.commit();
    conn.release();
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ═══════════════════════════════════════════════════════════════
//  STATS  (dashboard summary)
// ═══════════════════════════════════════════════════════════════

app.get('/api/stats', async (req, res) => {
  try {
    const [[{ total_songs }]]     = await pool.query('SELECT COUNT(*) AS total_songs FROM songs');
    const [[{ total_playlists }]] = await pool.query('SELECT COUNT(*) AS total_playlists FROM playlists WHERE user_id=1');
    const [[{ total_liked }]]     = await pool.query('SELECT COUNT(*) AS total_liked FROM likes WHERE user_id=1');
    const [[top]]                 = await pool.query('SELECT artist, COUNT(*) AS c FROM songs GROUP BY artist ORDER BY c DESC LIMIT 1');
    res.json({ total_songs, total_playlists, total_liked, top_artist: top?.artist, top_artist_count: top?.c });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Catch-all → serve index.html ──────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎵  Cadence running at http://localhost:${PORT}`);
  console.log(`    MySQL: ${process.env.DB_USER||'root'}@${process.env.DB_HOST||'localhost'}/${process.env.DB_NAME||'cadence_db'}\n`);
});
