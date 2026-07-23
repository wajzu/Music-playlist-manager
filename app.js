// public/js/app.js  — Cadence frontend, talks to Express/MySQL backend

const API = '';   // same origin — empty string means relative URLs

// ── Palette helpers ───────────────────────────────────────────
const PALETTES = [
  { bg:'rgba(124,106,247,0.2)', color:'#a89fff' },
  { bg:'rgba(63,207,142,0.2)',  color:'#3fcf8e' },
  { bg:'rgba(240,180,41,0.2)',  color:'#f0b429' },
  { bg:'rgba(224,82,96,0.2)',   color:'#f07080' },
  { bg:'rgba(94,138,255,0.2)',  color:'#7da8ff' },
  { bg:'rgba(200,100,200,0.2)', color:'#d096d0' },
];
const EMOJIS  = ['🎵','🎶','🎸','🎹','🥁','🎺','🎻','🎤','🎧','🎼','🪗','🎷'];
const MOODS   = ['Happy','Chill','Focus','Sad','Energetic','Romantic'];
const GENRES  = ['Pop','Rock','Hip-Hop','R&B','Jazz','Classical','Electronic','Indie','Folk','Metal','Country','Latin'];

const pal  = id => PALETTES[id % PALETTES.length];
const emoji = id => EMOJIS[id % EMOJIS.length];
const esc  = s => s ? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;') : '';

// ── State ─────────────────────────────────────────────────────
let currentView = 'all-songs';
let currentPlaylistId = null;
let playlists = [];

// ── HTTP helpers ──────────────────────────────────────────────
async function api(method, path, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}
const GET    = path        => api('GET',    path);
const POST   = (path, b)  => api('POST',   path, b);
const PUT    = (path, b)  => api('PUT',    path, b);
const PATCH  = (path, b)  => api('PATCH',  path, b);
const DELETE = path        => api('DELETE', path);

// ── Toast ─────────────────────────────────────────────────────
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}

// ── Nav / routing ─────────────────────────────────────────────
document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
document.getElementById('btn-new-playlist').addEventListener('click', () => openModal('playlist'));
document.getElementById('btn-add-song').addEventListener('click',     () => openModal('song'));

document.getElementById('search-input').addEventListener('input', debounce(handleSearch, 280));

function showView(view, plId = null) {
  currentView      = view;
  currentPlaylistId = plId;
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (view === 'all-songs')   document.getElementById('nav-all').classList.add('active');
  if (view === 'liked')       document.getElementById('nav-liked').classList.add('active');
  if (view === 'history')     document.getElementById('nav-history').classList.add('active');
  if (view === 'most-played') document.getElementById('nav-most-played').classList.add('active');
  if (view === 'playlist') {
    document.querySelectorAll('.pl-nav-item').forEach(n =>
      n.classList.toggle('active', n.dataset.id == plId));
  }
  document.getElementById('search-input').value = '';
  renderView();
}

async function renderView() {
  setLoading();
  try {
    if (currentView === 'all-songs') {
      const [songs, stats] = await Promise.all([GET('/api/songs'), GET('/api/stats')]);
      setHeader('All Songs', `${songs.length} tracks in your library`);
      render(renderStats(stats) + renderTable(songs));
    } else if (currentView === 'liked') {
      const songs = await GET('/api/songs/liked');
      setHeader('Liked Songs', `${songs.length} songs you love`);
      render(renderTable(songs));
    } else if (currentView === 'history') {
      const songs = await GET('/api/history');
      setHeader('Listening History', 'Recently played tracks');
      render(renderHistoryView(songs));
    } else if (currentView === 'most-played') {
      const songs = await GET('/api/songs/most-played');
      setHeader('Most Played', 'Your top tracks by play count');
      render(renderTable(songs, false, true));
    } else if (currentView === 'playlist') {
      const pl = playlists.find(p => p.playlist_id == currentPlaylistId);
      if (!pl) { showView('all-songs'); return; }
      const songs = await GET(`/api/playlists/${currentPlaylistId}/songs`);
      setHeader(pl.name, pl.description || `${songs.length} songs`);
      render(renderPlaylistView(pl, songs));
      initDragDrop(songs);
    }
    await loadSidebarCounts();
  } catch (err) {
    render(`<div class="empty-state"><div class="empty-title">Error loading data</div><div class="empty-sub">${esc(err.message)}</div></div>`);
  }
}

async function handleSearch() {
  const q = document.getElementById('search-input').value.trim();
  if (!q) { renderView(); return; }
  setLoading();
  const songs = await GET(`/api/songs?search=${encodeURIComponent(q)}`);
  setHeader('Search Results', `${songs.length} result${songs.length !== 1 ? 's' : ''} for "${q}"`);
  render(renderTable(songs));
}

// ── Sidebar ───────────────────────────────────────────────────
async function loadPlaylists() {
  playlists = await GET('/api/playlists');
  renderSidebarPlaylists();
}

function renderSidebarPlaylists() {
  const container = document.getElementById('sidebar-playlists-list');
  container.innerHTML = playlists.map(pl => {
    const p = pal(pl.color_idx);
    return `<div class="playlist-item pl-nav-item ${currentView==='playlist'&&currentPlaylistId==pl.playlist_id?'active':''}"
        data-id="${pl.playlist_id}" onclick="showView('playlist',${pl.playlist_id})">
      <div class="pl-thumb" style="background:${p.bg};color:${p.color}">${pl.emoji}</div>
      <div class="pl-info">
        <div class="pl-name">${esc(pl.name)}</div>
        <div class="pl-meta">${pl.song_count} songs</div>
      </div>
    </div>`;
  }).join('');
}

async function loadSidebarCounts() {
  const stats = await GET('/api/stats').catch(() => null);
  if (!stats) return;
  document.getElementById('nav-count-all').textContent   = stats.total_songs;
  document.getElementById('nav-count-liked').textContent = stats.total_liked;
  await loadPlaylists();
}

// ── Render helpers ────────────────────────────────────────────
function setLoading() {
  document.getElementById('main-content').innerHTML =
    `<div class="empty-state"><div class="spinner"></div></div>`;
}
function setHeader(title, sub) {
  document.getElementById('view-title').textContent    = title;
  document.getElementById('view-subtitle').textContent = sub;
}
function render(html) {
  document.getElementById('main-content').innerHTML = html;
}

function renderStats(s) {
  return `<div class="stats-row">
    <div class="stat-card"><div class="stat-label">TOTAL SONGS</div><div class="stat-value">${s.total_songs}</div><div class="stat-sub">in library</div></div>
    <div class="stat-card"><div class="stat-label">PLAYLISTS</div><div class="stat-value">${s.total_playlists}</div><div class="stat-sub">created</div></div>
    <div class="stat-card"><div class="stat-label">LIKED</div><div class="stat-value">${s.total_liked}</div><div class="stat-sub">favourites</div></div>
    <div class="stat-card"><div class="stat-label">TOP ARTIST</div><div class="stat-value" style="font-size:15px;margin-top:4px">${esc(s.top_artist||'—')}</div><div class="stat-sub">${s.top_artist_count||0} tracks</div></div>
  </div>`;
}

function renderTable(songs, forPlaylist = false, showPlays = false) {
  if (!songs.length) return `<div class="empty-state"><div class="empty-icon">🎵</div><div class="empty-title">No songs found</div><div class="empty-sub">Add some music to get started</div></div>`;
  const queueIds = songs.map(s => s.song_id);
  const rows = songs.map((s, i) => {
    const p  = pal(s.song_id);
    const mc = s.mood ? 'mood-' + s.mood.toLowerCase() : '';
    const hasAudio = !!s.file_path;
    return `<tr>
      <td class="td-num">${showPlays ? i+1 : s.song_id}</td>
      <td>
        <div class="song-title-cell">
          <div class="song-thumb" style="background:${p.bg};color:${p.color}">${emoji(s.song_id)}</div>
          <div>
            <div class="song-title">${esc(s.title)}${hasAudio?'<span class="mp3-badge">MP3</span>':''}</div>
            <div class="song-artist">${esc(s.artist)}</div>
          </div>
        </div>
      </td>
      <td><span class="genre-tag">${esc(s.genre||'—')}</span></td>
      <td>${s.mood?`<span class="mood-tag ${mc}">${s.mood}</span>`:'—'}</td>
      ${showPlays?`<td style="font-family:var(--mono);font-size:12px;color:var(--green)">${s.play_count}</td>`:''}
      <td style="font-family:var(--mono);font-size:12px;color:var(--muted)">${esc(s.duration||'—')}</td>
      <td>
        <div style="display:flex;align-items:center;gap:4px;">
          <button class="like-btn ${s.liked?'liked':''}" onclick="toggleLike(${s.song_id},${s.liked})">${s.liked?'♥':'♡'}</button>
          <div class="row-actions">
            <button class="btn btn-ghost btn-sm" onclick='playSong(${s.song_id},[${queueIds}])' ${!hasAudio?'style="opacity:.45"':''} title="${hasAudio?'Play':'No MP3 attached'}">▶</button>
            <button class="btn btn-ghost btn-sm" onclick="openEditSong(${s.song_id})">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteSong(${s.song_id})">Delete</button>
          </div>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `<div class="section-header"><span class="section-title">Tracks</span></div>
  <div class="table-wrap"><table>
    <thead><tr>
      <th>#</th><th>Song</th><th>Genre</th><th>Mood</th>
      ${showPlays?'<th>Plays</th>':''}
      <th>Duration</th><th></th>
    </tr></thead>
    <tbody id="song-table-body">${rows}</tbody>
  </table></div>`;
}

function renderPlaylistView(pl, songs) {
  const p = pal(pl.color_idx);
  const hero = `<div class="playlist-hero">
    <div class="pl-hero-thumb" style="background:${p.bg};color:${p.color}">${pl.emoji}</div>
    <div>
      <div class="pl-hero-name">${esc(pl.name)}</div>
      <div class="pl-hero-meta">${songs.length} songs${pl.description?' · '+esc(pl.description):''}</div>
    </div>
    <div class="pl-hero-actions">
      <button class="btn btn-ghost btn-sm" onclick="openEditPlaylist(${pl.playlist_id})">Edit</button>
      <button class="btn btn-ghost btn-sm" onclick="openAddSongsToPlaylist(${pl.playlist_id})">+ Add Songs</button>
      <button class="btn btn-danger btn-sm" onclick="deletePlaylist(${pl.playlist_id})">Delete</button>
    </div>
  </div>`;

  if (!songs.length) return hero + `<div class="empty-state"><div class="empty-icon">🎶</div><div class="empty-title">Empty playlist</div><div class="empty-sub">Add songs to get started</div></div>`;

  const queueIds = songs.map(s => s.song_id);
  const rows = songs.map((s, i) => {
    const p2 = pal(s.song_id);
    const mc = s.mood ? 'mood-' + s.mood.toLowerCase() : '';
    const hasAudio = !!s.file_path;
    return `<tr data-ps-id="${s.ps_id}" data-pos="${i}">
      <td class="td-num"><span class="drag-handle">⣿</span>${i+1}</td>
      <td>
        <div class="song-title-cell">
          <div class="song-thumb" style="background:${p2.bg};color:${p2.color}">${emoji(s.song_id)}</div>
          <div>
            <div class="song-title">${esc(s.title)}${hasAudio?'<span class="mp3-badge">MP3</span>':''}</div>
            <div class="song-artist">${esc(s.artist)}</div>
          </div>
        </div>
      </td>
      <td><span class="genre-tag">${esc(s.genre||'—')}</span></td>
      <td>${s.mood?`<span class="mood-tag ${mc}">${s.mood}</span>`:'—'}</td>
      <td style="font-family:var(--mono);font-size:12px;color:var(--muted)">${esc(s.duration||'—')}</td>
      <td>
        <div style="display:flex;align-items:center;gap:4px;">
          <button class="like-btn ${s.liked?'liked':''}" onclick="toggleLike(${s.song_id},${s.liked})">${s.liked?'♥':'♡'}</button>
          <div class="row-actions">
            <button class="btn btn-ghost btn-sm" onclick='playSong(${s.song_id},[${queueIds}])' ${!hasAudio?'style="opacity:.45"':''}>▶</button>
            <button class="btn btn-danger btn-sm" onclick="removeFromPlaylist(${s.ps_id})">Remove</button>
          </div>
        </div>
      </td>
    </tr>`;
  }).join('');

  return hero + `
  <div class="section-header">
    <span class="section-title">Songs</span>
    <span style="font-size:12px;color:var(--muted);font-family:var(--mono)">Drag rows to reorder</span>
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th>#</th><th>Song</th><th>Genre</th><th>Mood</th><th>Duration</th><th></th></tr></thead>
    <tbody id="playlist-table-body">${rows}</tbody>
  </table></div>`;
}

function renderHistoryView(songs) {
  const chips = songs.slice(0, 8).map(s => {
    const p = pal(s.song_id);
    return `<div class="history-chip">
      <span style="color:${p.color}">${emoji(s.song_id)}</span>
      <div><div class="chip-title">${esc(s.title)}</div><div class="chip-time">${esc(s.artist)}</div></div>
    </div>`;
  }).join('');
  return `<div style="margin-bottom:20px"><div class="nav-label" style="margin-bottom:12px">Recently Played</div>
  <div class="history-chips">${chips}</div></div>` + renderTable(songs);
}

// ── Actions ───────────────────────────────────────────────────
async function toggleLike(songId, currentlyLiked) {
  try {
    if (currentlyLiked) {
      await DELETE(`/api/songs/${songId}/like`);
      toast('Removed from liked songs');
    } else {
      await POST(`/api/songs/${songId}/like`);
      toast('♥ Added to liked songs');
    }
    renderView();
  } catch(e) { toast('Error: ' + e.message); }
}

async function deleteSong(songId) {
  if (!confirm('Delete this song from your library?')) return;
  try {
    await DELETE(`/api/songs/${songId}`);
    toast('Song deleted');
    renderView();
  } catch(e) { toast('Error: ' + e.message); }
}

async function removeFromPlaylist(psId) {
  // We'll rebuild the list excluding this ps_id
  try {
    const songs = await GET(`/api/playlists/${currentPlaylistId}/songs`);
    const remaining = songs.filter(s => s.ps_id != psId).map(s => s.song_id);
    await PUT(`/api/playlists/${currentPlaylistId}/songs`, { song_ids: remaining });
    toast('Removed from playlist');
    renderView();
  } catch(e) { toast('Error: ' + e.message); }
}

async function deletePlaylist(plId) {
  if (!confirm('Delete this playlist?')) return;
  try {
    await DELETE(`/api/playlists/${plId}`);
    toast('Playlist deleted');
    showView('all-songs');
    await loadPlaylists();
  } catch(e) { toast('Error: ' + e.message); }
}

// ── Drag to reorder (playlist) ────────────────────────────────
function initDragDrop(songs) {
  let dragSrc = null;
  const tbody = document.getElementById('playlist-table-body');
  if (!tbody) return;

  tbody.addEventListener('dragstart', e => {
    dragSrc = e.target.closest('tr[data-ps-id]');
    if (dragSrc) { dragSrc.style.opacity = '0.4'; e.dataTransfer.effectAllowed = 'move'; }
  });
  tbody.addEventListener('dragover', e => {
    const row = e.target.closest('tr[data-ps-id]');
    if (!row || row === dragSrc) return;
    e.preventDefault();
    const rows = [...tbody.querySelectorAll('tr')];
    if (rows.indexOf(dragSrc) < rows.indexOf(row)) tbody.insertBefore(dragSrc, row.nextSibling);
    else tbody.insertBefore(dragSrc, row);
  });
  tbody.addEventListener('dragend', async () => {
    if (!dragSrc) return;
    dragSrc.style.opacity = '';
    dragSrc = null;
    const rows = [...tbody.querySelectorAll('tr[data-ps-id]')];
    const order = rows.map((r, i) => ({ ps_id: r.dataset.psId, position: i }));
    rows.forEach((r, i) => { r.querySelector('.td-num').childNodes[1].textContent = i+1; });
    try {
      await PATCH(`/api/playlists/${currentPlaylistId}/reorder`, { order });
      toast('Order saved');
      await loadPlaylists();
    } catch(e) { toast('Error saving order'); }
  });
  tbody.querySelectorAll('.drag-handle').forEach(h => {
    h.addEventListener('mousedown', () => { h.closest('tr').draggable = true; });
  });
  document.addEventListener('mouseup', () => {
    tbody.querySelectorAll('tr[draggable]').forEach(r => r.removeAttribute('draggable'));
  }, { once: false });
}

// ── Audio Player ──────────────────────────────────────────────
let playerQueue = [];
let playerIdx   = 0;
let playerSongId = null;
let shuffleOn   = false;
let repeatOn    = false;
const audioEl   = document.getElementById('audio-el');
audioEl.volume  = 0.8;

audioEl.addEventListener('timeupdate', () => {
  if (!audioEl.duration) return;
  const pct = (audioEl.currentTime / audioEl.duration) * 100;
  document.getElementById('progress-fill').style.width = pct + '%';
  document.getElementById('time-current').textContent  = fmtTime(audioEl.currentTime);
});
audioEl.addEventListener('loadedmetadata', () => {
  document.getElementById('time-total').textContent = fmtTime(audioEl.duration);
});
audioEl.addEventListener('ended', () => {
  if (repeatOn) { audioEl.currentTime = 0; audioEl.play(); return; }
  playNext();
});
audioEl.addEventListener('play',  () => setPlayIcon(true));
audioEl.addEventListener('pause', () => setPlayIcon(false));

document.getElementById('btn-play-pause').addEventListener('click', () => {
  if (!audioEl.src) { toast('Select a song to play'); return; }
  audioEl.paused ? audioEl.play() : audioEl.pause();
});
document.getElementById('btn-next').addEventListener('click', playNext);
document.getElementById('btn-prev').addEventListener('click', playPrev);
document.getElementById('btn-shuffle').addEventListener('click', () => {
  shuffleOn = !shuffleOn;
  document.getElementById('btn-shuffle').classList.toggle('active', shuffleOn);
  toast(shuffleOn ? 'Shuffle on' : 'Shuffle off');
});
document.getElementById('btn-repeat').addEventListener('click', () => {
  repeatOn = !repeatOn;
  document.getElementById('btn-repeat').classList.toggle('active', repeatOn);
  toast(repeatOn ? 'Repeat on' : 'Repeat off');
});
document.getElementById('player-like-btn').addEventListener('click', playerToggleLike);
document.getElementById('progress-track').addEventListener('click', e => {
  if (!audioEl.duration) return;
  const rect = document.getElementById('progress-track').getBoundingClientRect();
  audioEl.currentTime = ((e.clientX - rect.left) / rect.width) * audioEl.duration;
});
document.getElementById('vol-slider').addEventListener('input', e => { audioEl.volume = e.target.value; });

function fmtTime(s) {
  if (isNaN(s)) return '0:00';
  return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
}
function setPlayIcon(playing) {
  document.getElementById('play-icon').innerHTML = playing
    ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
    : '<polygon points="5 3 19 12 5 21 5 3"/>';
}

async function playSong(songId, queue = null) {
  // Fetch fresh song data
  const songs = await GET('/api/songs').catch(() => []);
  const song  = songs.find(s => s.song_id == songId);
  if (!song) return;

  if (!song.file_path) {
    // Log play even without audio file
    await POST(`/api/songs/${songId}/play`).catch(() => {});
    toast('⚠ No MP3 attached — edit song to upload one');
    renderView();
    return;
  }

  if (queue) {
    playerQueue = queue;
    playerIdx   = queue.indexOf(songId);
    if (playerIdx < 0) { playerQueue = [songId]; playerIdx = 0; }
  } else {
    playerQueue = [songId]; playerIdx = 0;
  }

  playerSongId   = songId;
  audioEl.src    = `/uploads/${song.file_path}`;
  audioEl.play();

  await POST(`/api/songs/${songId}/play`).catch(() => {});

  // Update player UI
  const p = pal(song.song_id);
  document.getElementById('player-thumb').textContent         = emoji(song.song_id);
  document.getElementById('player-thumb').style.background    = p.bg;
  document.getElementById('player-thumb').style.color         = p.color;
  document.getElementById('player-title').textContent         = song.title;
  document.getElementById('player-artist').textContent        = song.artist;

  const likedSongs = await GET('/api/songs/liked').catch(() => []);
  const isLiked    = likedSongs.some(s => s.song_id == songId);
  const likeBtn    = document.getElementById('player-like-btn');
  likeBtn.textContent = isLiked ? '♥' : '♡';
  likeBtn.className   = 'player-like' + (isLiked ? ' liked' : '');

  document.getElementById('player-bar').classList.add('visible');
  document.getElementById('player-spacer').classList.add('visible');

  renderView();
}

async function playNext() {
  if (!playerQueue.length) return;
  playerIdx = shuffleOn
    ? Math.floor(Math.random() * playerQueue.length)
    : (playerIdx + 1) % playerQueue.length;
  await playSong(playerQueue[playerIdx], playerQueue);
}
async function playPrev() {
  if (!playerQueue.length) return;
  if (audioEl.currentTime > 3) { audioEl.currentTime = 0; return; }
  playerIdx = (playerIdx - 1 + playerQueue.length) % playerQueue.length;
  await playSong(playerQueue[playerIdx], playerQueue);
}

async function playerToggleLike() {
  if (!playerSongId) return;
  const likedSongs = await GET('/api/songs/liked').catch(() => []);
  const isLiked    = likedSongs.some(s => s.song_id == playerSongId);
  await toggleLike(playerSongId, isLiked ? 1 : 0);
  const newLiked  = !isLiked;
  const likeBtn   = document.getElementById('player-like-btn');
  likeBtn.textContent = newLiked ? '♥' : '♡';
  likeBtn.className   = 'player-like' + (newLiked ? ' liked' : '');
}

// ── Modals ────────────────────────────────────────────────────
const overlay  = document.getElementById('modal-overlay');
let modalMode  = null;
let editingId  = null;

overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

function openModal(mode, data = {}) {
  modalMode = mode; editingId = data.id || null;
  const title  = document.getElementById('modal-title');
  const body   = document.getElementById('modal-body');
  const footer = document.getElementById('modal-footer');

  if (mode === 'song') {
    const s = data.song || {};
    title.textContent = editingId ? 'Edit Song' : 'Add Song';
    body.innerHTML = `
      <div class="form-group"><label class="form-label">Song Title</label>
        <input class="form-input" id="f-title" placeholder="e.g. Blinding Lights" value="${esc(s.title||'')}"></div>
      <div class="form-group"><label class="form-label">Artist</label>
        <input class="form-input" id="f-artist" placeholder="e.g. The Weeknd" value="${esc(s.artist||'')}"></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Genre</label>
          <select class="form-select" id="f-genre">
            <option value="">Select genre</option>
            ${GENRES.map(g => `<option value="${g}" ${s.genre===g?'selected':''}>${g}</option>`).join('')}
          </select></div>
        <div class="form-group"><label class="form-label">Mood</label>
          <select class="form-select" id="f-mood">
            <option value="">Select mood</option>
            ${MOODS.map(m => `<option value="${m}" ${s.mood===m?'selected':''}>${m}</option>`).join('')}
          </select></div>
      </div>
      <div class="form-group"><label class="form-label">Duration (auto-filled from MP3)</label>
        <input class="form-input" id="f-duration" placeholder="3:45" value="${esc(s.duration||'')}"></div>
      <div class="form-group">
        <label class="form-label">MP3 File ${s.file_path?'(already uploaded — drop new file to replace)':''}</label>
        <div class="upload-zone" id="upload-zone">
          <div class="upload-zone-label">📁 Click or drag & drop an MP3 file</div>
          <div class="upload-zone-sub">Saved to server · Plays in the browser</div>
          <div class="upload-filename" id="upload-filename">${s.file_path?'✓ File already uploaded':''}  </div>
        </div>
        <input type="file" id="f-mp3" accept="audio/mp3,audio/mpeg,.mp3" style="display:none">
      </div>`;
    footer.innerHTML = `
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveSong()">Save Song</button>`;
    // bind upload zone events after render
    setTimeout(() => {
      const zone = document.getElementById('upload-zone');
      const inp  = document.getElementById('f-mp3');
      zone.addEventListener('click',     () => inp.click());
      zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('dragover'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
      zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dragover'); handleMP3File(e.dataTransfer.files[0]); });
      inp.addEventListener('change', e => handleMP3File(e.target.files[0]));
    }, 0);

  } else if (mode === 'playlist') {
    const pl = data.pl || {};
    title.textContent = editingId ? 'Edit Playlist' : 'New Playlist';
    body.innerHTML = `
      <div class="form-group"><label class="form-label">Name</label>
        <input class="form-input" id="f-pl-name" placeholder="My Playlist" value="${esc(pl.name||'')}"></div>
      <div class="form-group"><label class="form-label">Description</label>
        <input class="form-input" id="f-pl-desc" placeholder="Optional description" value="${esc(pl.description||'')}"></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Emoji</label>
          <select class="form-select" id="f-pl-emoji">
            ${EMOJIS.map(e => `<option value="${e}" ${pl.emoji===e?'selected':''}>${e}</option>`).join('')}
          </select></div>
        <div class="form-group"><label class="form-label">Color</label>
          <select class="form-select" id="f-pl-color">
            ${PALETTES.map((p,i) => `<option value="${i}" ${pl.color_idx==i?'selected':''}>Color ${i+1}</option>`).join('')}
          </select></div>
      </div>`;
    footer.innerHTML = `
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="savePlaylist()">Save Playlist</button>`;

  } else if (mode === 'add-songs') {
    const plId = data.plId;
    editingId  = plId;
    title.textContent = 'Add Songs to Playlist';
    Promise.all([GET('/api/songs'), GET(`/api/playlists/${plId}/songs`)]).then(([all, current]) => {
      const existingIds = current.map(s => s.song_id);
      body.innerHTML = `<div style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">` +
        all.map(s => `<label style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:8px;background:var(--surface2);cursor:pointer;">
          <input type="checkbox" value="${s.song_id}" ${existingIds.includes(s.song_id)?'checked':''} style="accent-color:var(--accent)">
          <span style="font-size:13px;">${esc(s.title)}</span>
          <span style="font-size:12px;color:var(--muted);margin-left:auto">${esc(s.artist)}</span>
        </label>`).join('') + '</div>';
    });
    footer.innerHTML = `
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="savePlaylistSongs(${plId})">Save</button>`;
  }

  overlay.classList.add('open');
}

function closeModal() {
  overlay.classList.remove('open');
  window._pendingMP3 = null;
}

async function openEditSong(songId) {
  const songs = await GET('/api/songs');
  const song  = songs.find(s => s.song_id == songId);
  openModal('song', { id: songId, song });
}
function openEditPlaylist(plId) {
  const pl = playlists.find(p => p.playlist_id == plId);
  openModal('playlist', { id: plId, pl });
}
function openAddSongsToPlaylist(plId) { openModal('add-songs', { plId }); }

// ── MP3 file handling ─────────────────────────────────────────
function handleMP3File(file) {
  if (!file) return;
  if (!file.type.includes('audio') && !file.name.endsWith('.mp3')) {
    toast('⚠ Please select an MP3 file'); return;
  }
  window._pendingMP3 = file;
  document.getElementById('upload-filename').textContent =
    `✓ ${file.name}  (${(file.size/1024/1024).toFixed(1)} MB)`;
  // Auto-detect duration
  const url = URL.createObjectURL(file);
  const tmp = new Audio(url);
  tmp.addEventListener('loadedmetadata', () => {
    const m = Math.floor(tmp.duration / 60);
    const s = String(Math.floor(tmp.duration % 60)).padStart(2,'0');
    const el = document.getElementById('f-duration');
    if (el) el.value = `${m}:${s}`;
    URL.revokeObjectURL(url);
  });
}

// ── Save actions ──────────────────────────────────────────────
async function saveSong() {
  const title    = document.getElementById('f-title').value.trim();
  const artist   = document.getElementById('f-artist').value.trim();
  const genre    = document.getElementById('f-genre').value;
  const mood     = document.getElementById('f-mood').value;
  const duration = document.getElementById('f-duration').value.trim();
  if (!title || !artist) { toast('⚠ Title and artist are required'); return; }

  const fd = new FormData();
  fd.append('title',    title);
  fd.append('artist',   artist);
  fd.append('genre',    genre);
  fd.append('mood',     mood);
  fd.append('duration', duration);
  if (window._pendingMP3) fd.append('mp3', window._pendingMP3);

  try {
    if (editingId) {
      await api('PUT', `/api/songs/${editingId}`, fd);
      toast('Song updated');
    } else {
      await api('POST', '/api/songs', fd);
      toast('Song added');
    }
    window._pendingMP3 = null;
    closeModal();
    renderView();
    loadSidebarCounts();
  } catch(e) { toast('Error: ' + e.message); }
}

async function savePlaylist() {
  const name      = document.getElementById('f-pl-name').value.trim();
  const description = document.getElementById('f-pl-desc').value.trim();
  const emoji_val = document.getElementById('f-pl-emoji').value;
  const color_idx = parseInt(document.getElementById('f-pl-color').value);
  if (!name) { toast('⚠ Playlist name is required'); return; }
  try {
    if (editingId) {
      await PUT(`/api/playlists/${editingId}`, { name, description, emoji: emoji_val, color_idx });
      toast('Playlist updated');
    } else {
      await POST('/api/playlists', { name, description, emoji: emoji_val, color_idx });
      toast('Playlist created');
    }
    closeModal();
    await loadPlaylists();
    renderView();
  } catch(e) { toast('Error: ' + e.message); }
}

async function savePlaylistSongs(plId) {
  const checked = [...document.querySelectorAll('#modal-body input[type=checkbox]:checked')]
    .map(c => parseInt(c.value));
  try {
    await PUT(`/api/playlists/${plId}/songs`, { song_ids: checked });
    toast('Playlist updated');
    closeModal();
    renderView();
    loadPlaylists();
  } catch(e) { toast('Error: ' + e.message); }
}

// ── Utility ───────────────────────────────────────────────────
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ── Boot ──────────────────────────────────────────────────────
(async () => {
  await loadPlaylists();
  showView('all-songs');
})();
