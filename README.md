# 🎵 Cadence — Smart Music Playlist Manager
**DBMS Project | IoBM | HTML + CSS + Node.js + MySQL**

---

## Project Structure

```
cadence/
├── schema.sql           ← Run this in MySQL first
├── package.json
├── server/
│   ├── index.js         ← Express API server
│   └── db.js            ← MySQL connection pool
├── public/
│   ├── index.html       ← Frontend shell
│   ├── css/style.css    ← All styles
│   └── js/app.js        ← Frontend logic (fetch API)
└── uploads/             ← MP3 files saved here (auto-created)
```

---

## Setup Instructions

### 1. Install MySQL
Make sure MySQL is running locally (XAMPP, MySQL Workbench, or standalone installer).

### 2. Create the database
Open MySQL Workbench or your terminal and run:
```bash
mysql -u root -p < schema.sql
```
This creates the `cadence_db` database with all 6 tables and seed data.

### 3. Configure your MySQL password
Open `server/db.js` and set your MySQL password:
```js
password: 'your_password_here',
```

### 4. Install Node.js dependencies
```bash
npm install
```

### 5. Start the server
```bash
npm start
```
The app will be available at → **http://localhost:3000**

For development with auto-restart:
```bash
npm run dev
```

---

## Features

| Feature | SQL Operation |
|---|---|
| Add song with MP3 upload | `INSERT INTO songs` |
| Edit song / replace MP3 | `UPDATE songs` |
| Delete song | `DELETE FROM songs` + file cleanup |
| Like / unlike song | `INSERT / DELETE FROM likes` |
| Create, edit, delete playlists | `INSERT / UPDATE / DELETE FROM playlists` |
| Add / remove songs from playlist | `INSERT / DELETE FROM playlist_songs` |
| Drag to reorder playlist | `UPDATE playlist_songs SET position=?` |
| Play song → log to history | `INSERT INTO history` + `UPDATE play_count` |
| Most Played view | `ORDER BY play_count DESC` |
| Search songs | `WHERE title LIKE ? OR artist LIKE ?` |
| Dashboard stats | Aggregate `COUNT(*)` queries |

---

## Database Schema (6 Tables)

```
users ──< playlists ──< playlist_songs >── songs
                                           │
users ──< likes >──────────────────────── songs
users ──< history >─────────────────────── songs
```

- **users** — user accounts
- **songs** — track metadata + MP3 file path
- **playlists** — user-created playlists
- **playlist_songs** — many-to-many junction (with position ordering)
- **likes** — many-to-many (user favourites)
- **history** — listening log with timestamps

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | MySQL 8+ |
| File Uploads | Multer (MP3 → `/uploads/`) |
| DB Driver | mysql2/promise |
