require('dotenv').config();

const path = require('path');
const express = require('express');
const { pool } = require('./db');
const { getSessionFromRequest, requireAdminPage } = require('./lib/auth');
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.join(__dirname, '..');

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', publicRoutes);
app.use('/api/admin', adminRoutes);

// Healthcheck
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: err.message });
  }
});

// Admin Pages (terpisah dari landing page, tanpa tombol login di landing page)
app.get('/admin/login', (req, res) => {
  if (getSessionFromRequest(req)) {
    return res.redirect('/admin');
  }
  return res.sendFile(path.join(ROOT_DIR, 'admin', 'login.html'));
});

app.get(['/admin', '/admin/'], requireAdminPage, (_req, res) => {
  return res.sendFile(path.join(ROOT_DIR, 'admin', 'index.html'));
});

// Aset statis Admin JS/CSS (terproteksi ringan atau hanya JS/CSS UI)
app.use('/admin/js', express.static(path.join(ROOT_DIR, 'admin', 'js')));

// Aset statis Landing Page & Uploads
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));
app.use('/css', express.static(path.join(ROOT_DIR, 'css')));
app.use('/js', express.static(path.join(ROOT_DIR, 'js')));
app.use('/uploads', express.static(path.join(ROOT_DIR, 'uploads')));

// Landing Page utama
app.get('/', (_req, res) => {
  return res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

// Error handler JSON untuk API
app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  if (req.path.startsWith('/api')) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Terjadi kesalahan pada server.',
    });
  }
  return res.status(500).send('Terjadi kesalahan pada server.');
});

app.listen(PORT, () => {
  console.log(`Segoku Catering server berjalan di http://localhost:${PORT}`);
  console.log(`  Landing Page : http://localhost:${PORT}/`);
  console.log(`  Admin Panel  : http://localhost:${PORT}/admin/login`);
});
