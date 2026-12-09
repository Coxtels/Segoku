const express = require('express');
const { query, withTransaction } = require('../db');
const {
  verifyPassword,
  hashPassword,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  requireAdminApi,
} = require('../lib/auth');
const { createRateLimiter } = require('../lib/rateLimit');
const { uploadMenuImage } = require('../lib/upload');

const router = express.Router();

const loginRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 menit
  maxRequests: 15,
  message: 'Terlalu banyak percobaan login gagal. Coba lagi dalam 5 menit.',
});

const VALID_ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'completed', 'cancelled'];

function slugify(str, separator = '-') {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_-]/g, '')
    .replace(/[\s_-]+/g, separator)
    .replace(new RegExp(`^${separator}|${separator}$`, 'g'), '');
}

// =============================================================================
// Auth Routes
// =============================================================================

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    }

    const result = await query(
      `SELECT id, name, email, password_hash, is_active
       FROM admins
       WHERE LOWER(email) = $1`,
      [email]
    );
    const admin = result.rows[0];

    if (!admin || !admin.is_active || !verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({ error: 'Email atau kata sandi salah.' });
    }

    await query('UPDATE admins SET last_login_at = NOW() WHERE id = $1', [admin.id]);
    setAdminSessionCookie(res, admin);

    return res.json({
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAdminSessionCookie(res);
  return res.json({ ok: true });
});

// Semua rute di bawah ini wajib login admin
router.use(requireAdminApi);

router.get('/me', (req, res) => {
  return res.json({
    admin: {
      id: req.admin.adminId,
      name: req.admin.name,
      email: req.admin.email,
    },
  });
});

router.put('/password', async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password || String(new_password).length < 8) {
      return res
        .status(400)
        .json({ error: 'Kata sandi baru minimal 8 karakter.' });
    }
    const result = await query('SELECT password_hash FROM admins WHERE id = $1', [
      req.admin.adminId,
    ]);
    const admin = result.rows[0];
    if (!admin || !verifyPassword(String(current_password), admin.password_hash)) {
      return res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
    }
    const nextHash = hashPassword(String(new_password));
    await query('UPDATE admins SET password_hash = $1 WHERE id = $2', [
      nextHash,
      req.admin.adminId,
    ]);
    return res.json({ ok: true, message: 'Kata sandi admin berhasil diperbarui.' });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Dashboard Summary (Real DB Metrics Only)
// =============================================================================

router.get('/dashboard', async (_req, res, next) => {
  try {
    const [orderStatsRes, menuStatsRes, topMenusRes] = await Promise.all([
      query(`
        SELECT
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_orders,
          COUNT(*) FILTER (WHERE status IN ('confirmed', 'processing'))::int AS active_orders,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_orders,
          COALESCE(SUM(grand_total) FILTER (WHERE status IN ('confirmed', 'processing', 'completed')), 0)::bigint AS confirmed_revenue,
          COALESCE(SUM(pax) FILTER (WHERE status IN ('confirmed', 'processing', 'completed')), 0)::int AS total_pax_confirmed,
          COUNT(DISTINCT customer_phone) FILTER (WHERE customer_phone IS NOT NULL AND customer_phone <> '')::int AS unique_customers
        FROM orders
      `),
      query(`
        SELECT
          COUNT(*)::int AS total_menus,
          COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_menus
        FROM menus
      `),
      query(`
        SELECT
          menu_name_snapshot AS menu_name,
          COUNT(*)::int AS order_count,
          COALESCE(SUM(pax), 0)::int AS total_pax,
          COALESCE(SUM(grand_total), 0)::bigint AS total_value
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY menu_name_snapshot
        ORDER BY order_count DESC, total_pax DESC
        LIMIT 5
      `),
    ]);

    const os = orderStatsRes.rows[0];
    const ms = menuStatsRes.rows[0];

    return res.json({
      orders: {
        total: os.total_orders,
        pending: os.pending_orders,
        active: os.active_orders,
        completed: os.completed_orders,
        confirmed_revenue: Number(os.confirmed_revenue),
        total_pax_confirmed: os.total_pax_confirmed,
        unique_customers: os.unique_customers,
      },
      menus: {
        total: ms.total_menus,
        active: ms.active_menus,
      },
      top_menus: topMenusRes.rows.map((r) => ({
        ...r,
        total_value: Number(r.total_value),
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Orders Management
// =============================================================================

router.get('/orders', async (req, res, next) => {
  try {
    const status = String(req.query.status || 'all').trim();
    const search = String(req.query.q || '').trim();

    const conditions = [];
    const params = [];

    if (status !== 'all' && VALID_ORDER_STATUSES.includes(status)) {
      params.push(status);
      conditions.push(`o.status = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(o.order_code ILIKE $${idx} OR COALESCE(o.customer_name, '') ILIKE $${idx} OR COALESCE(o.customer_phone, '') ILIKE $${idx} OR o.menu_name_snapshot ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const ordersRes = await query(
      `SELECT o.*
       FROM orders o
       ${whereClause}
       ORDER BY o.created_at DESC
       LIMIT 200`,
      params
    );

    const orderIds = ordersRes.rows.map((o) => o.id);
    const addonsByOrder = new Map();

    if (orderIds.length > 0) {
      const addonsRes = await query(
        `SELECT * FROM order_addons WHERE order_id = ANY($1::bigint[]) ORDER BY id ASC`,
        [orderIds]
      );
      for (const a of addonsRes.rows) {
        const key = String(a.order_id);
        if (!addonsByOrder.has(key)) addonsByOrder.set(key, []);
        addonsByOrder.get(key).push({
          id: Number(a.id),
          name: a.addon_name_snapshot,
          price: a.addon_price_snapshot,
          qty_pax: a.qty_pax,
          subtotal: Number(a.subtotal),
        });
      }
    }

    const orders = ordersRes.rows.map((o) => ({
      id: Number(o.id),
      order_code: o.order_code,
      customer_name: o.customer_name || '-',
      customer_phone: o.customer_phone || '',
      menu_id: o.menu_id,
      menu_name: o.menu_name_snapshot,
      category_name: o.category_name_snapshot,
      unit_price: o.unit_price_snapshot,
      pax: o.pax,
      event_date: o.event_date,
      delivery_time: o.delivery_time,
      delivery_address: o.delivery_address,
      notes: o.notes || '',
      menu_subtotal: Number(o.menu_subtotal),
      addons_subtotal: Number(o.addons_subtotal),
      grand_total: Number(o.grand_total),
      status: o.status,
      admin_notes: o.admin_notes || '',
      created_at: o.created_at,
      updated_at: o.updated_at,
      addons: addonsByOrder.get(String(o.id)) || [],
    }));

    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

router.patch('/orders/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID pesanan tidak valid.' });
    }

    const { status, admin_notes, customer_name, customer_phone } = req.body || {};
    if (status !== undefined && !VALID_ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Status pesanan tidak dikenali.' });
    }

    const updates = [];
    const params = [];

    if (status !== undefined) {
      params.push(status);
      updates.push(`status = $${params.length}`);
    }
    if (admin_notes !== undefined) {
      params.push(String(admin_notes || '').trim() || null);
      updates.push(`admin_notes = $${params.length}`);
    }
    if (customer_name !== undefined) {
      params.push(String(customer_name || '').trim() || null);
      updates.push(`customer_name = $${params.length}`);
    }
    if (customer_phone !== undefined) {
      const digits = String(customer_phone || '').replace(/[^0-9]/g, '');
      const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
      params.push(normalized || null);
      updates.push(`customer_phone = $${params.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Tidak ada data yang diperbarui.' });
    }

    params.push(id);
    const result = await query(
      `UPDATE orders SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    return res.json({ order: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Zero-Login CRM: Pelanggan (Agregasi otomatis dari orders berdasarkan No. WA)
// =============================================================================

router.get('/customers', async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT
        customer_phone,
        MAX(customer_name) AS customer_name,
        COUNT(*)::int AS total_orders,
        COUNT(*) FILTER (WHERE status IN ('confirmed', 'processing', 'completed'))::int AS completed_or_active_orders,
        COALESCE(SUM(pax) FILTER (WHERE status <> 'cancelled'), 0)::int AS total_pax,
        COALESCE(SUM(grand_total) FILTER (WHERE status <> 'cancelled'), 0)::bigint AS total_spent,
        MAX(created_at) AS last_order_at,
        MIN(created_at) AS first_order_at
      FROM orders
      WHERE customer_phone IS NOT NULL AND customer_phone <> ''
      GROUP BY customer_phone
      ORDER BY total_orders DESC, last_order_at DESC
    `);

    return res.json({
      customers: result.rows.map((c) => ({
        customer_phone: c.customer_phone,
        customer_name: c.customer_name || 'Tanpa Nama',
        total_orders: c.total_orders,
        completed_or_active_orders: c.completed_or_active_orders,
        total_pax: c.total_pax,
        total_spent: Number(c.total_spent),
        last_order_at: c.last_order_at,
        first_order_at: c.first_order_at,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Site Settings & Hero
// =============================================================================

router.get('/site-settings', async (_req, res, next) => {
  try {
    const result = await query('SELECT * FROM site_settings WHERE id = 1');
    return res.json({ settings: result.rows[0] || null });
  } catch (err) {
    return next(err);
  }
});

router.put('/site-settings', async (req, res, next) => {
  try {
    const b = req.body || {};
    const waDigits = String(b.whatsapp_number || '').replace(/[^0-9]/g, '');
    const normalizedWa = waDigits.startsWith('0') ? `62${waDigits.slice(1)}` : waDigits;

    if (!normalizedWa || normalizedWa.length < 10 || normalizedWa.length > 16) {
      return res
        .status(400)
        .json({ error: 'Nomor WhatsApp harus terdiri dari 10-16 digit angka (contoh: 6281298765432).' });
    }
    if (!String(b.brand_name || '').trim() || !String(b.hero_headline || '').trim()) {
      return res.status(400).json({ error: 'Nama brand dan headline hero wajib diisi.' });
    }

    let trustBadges = [];
    if (Array.isArray(b.trust_badges)) {
      trustBadges = b.trust_badges
        .map((item) => ({
          label: String(item.label || '').trim(),
          tone: ['emerald', 'amber', 'stone'].includes(item.tone) ? item.tone : 'stone',
        }))
        .filter((item) => item.label.length > 0)
        .slice(0, 6);
    }

    const result = await query(
      `UPDATE site_settings
       SET brand_name = $1,
           brand_tagline = $2,
           whatsapp_number = $3,
           address = $4,
           operational_hours = $5,
           footer_copyright = $6,
           hero_headline = $7,
           hero_subheadline = $8,
           hero_starting_price_text = $9,
           hero_min_order_notice = $10,
           hero_delivery_promo = $11,
           trust_badges = $12::jsonb
       WHERE id = 1
       RETURNING *`,
      [
        String(b.brand_name).trim(),
        String(b.brand_tagline || '').trim(),
        normalizedWa,
        String(b.address || '').trim(),
        String(b.operational_hours || '').trim(),
        String(b.footer_copyright || '').trim(),
        String(b.hero_headline).trim(),
        String(b.hero_subheadline || '').trim(),
        String(b.hero_starting_price_text || '').trim(),
        String(b.hero_min_order_notice || '').trim(),
        String(b.hero_delivery_promo || '').trim(),
        JSON.stringify(trustBadges),
      ]
    );

    return res.json({ settings: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Categories CRUD
// =============================================================================

router.get('/categories', async (_req, res, next) => {
  try {
    const result = await query(`
      SELECT c.*, COUNT(m.id)::int AS menu_count
      FROM categories c
      LEFT JOIN menus m ON m.category_id = c.id
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.id ASC
    `);
    return res.json({ categories: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const slug = slugify(req.body?.slug || name, '_');
    const sortOrder = Number.parseInt(req.body?.sort_order ?? 0, 10) || 0;
    const isActive = req.body?.is_active !== false;

    if (!name || !slug) {
      return res.status(400).json({ error: 'Nama kategori wajib diisi.' });
    }

    const result = await query(
      `INSERT INTO categories (slug, name, sort_order, is_active)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [slug, name, sortOrder, isActive]
    );
    return res.status(201).json({ category: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Slug kategori sudah digunakan.' });
    }
    return next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const name = String(req.body?.name || '').trim();
    const slug = slugify(req.body?.slug || name, '_');
    const sortOrder = Number.parseInt(req.body?.sort_order ?? 0, 10) || 0;
    const isActive = Boolean(req.body?.is_active);

    if (!name || !slug) {
      return res.status(400).json({ error: 'Nama dan slug kategori wajib diisi.' });
    }

    const result = await query(
      `UPDATE categories
       SET name = $1, slug = $2, sort_order = $3, is_active = $4
       WHERE id = $5
       RETURNING *`,
      [name, slug, sortOrder, isActive, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    }
    return res.json({ category: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Slug kategori sudah digunakan.' });
    }
    return next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const result = await query('DELETE FROM categories WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        error: 'Kategori tidak bisa dihapus karena masih dipakai oleh paket menu. Pindahkan atau nonaktifkan menu terlebih dahulu.',
      });
    }
    return next(err);
  }
});

// =============================================================================
// Menus & Add-ons CRUD (termasuk upload foto menu)
// =============================================================================

router.get('/menus', async (_req, res, next) => {
  try {
    const [menuRes, addonRes] = await Promise.all([
      query(`
        SELECT m.*, c.name AS category_name, c.slug AS category_slug
        FROM menus m
        JOIN categories c ON c.id = m.category_id
        ORDER BY m.sort_order ASC, m.id ASC
      `),
      query(`SELECT * FROM menu_addons ORDER BY sort_order ASC, id ASC`),
    ]);

    const addonsByMenu = new Map();
    for (const a of addonRes.rows) {
      if (!addonsByMenu.has(a.menu_id)) addonsByMenu.set(a.menu_id, []);
      addonsByMenu.get(a.menu_id).push(a);
    }

    const menus = menuRes.rows.map((m) => ({
      ...m,
      addons: addonsByMenu.get(m.id) || [],
    }));

    return res.json({ menus });
  } catch (err) {
    return next(err);
  }
});

function handleSingleImageUpload(req, res, next) {
  uploadMenuImage.single('image_file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Gagal mengunggah gambar.' });
    }
    return next();
  });
}

router.post('/menus', handleSingleImageUpload, async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const categoryId = Number.parseInt(b.category_id, 10);
    const price = Number.parseInt(b.price, 10);
    const minOrder = Number.parseInt(b.min_order, 10);
    const description = String(b.description || '').trim();
    const sortOrder = Number.parseInt(b.sort_order ?? 0, 10) || 0;
    const isActive = b.is_active === 'false' || b.is_active === false ? false : true;
    const imageUrl = req.file
      ? `/uploads/menus/${req.file.filename}`
      : String(b.image_url || '').trim();

    if (!name || !Number.isInteger(categoryId) || !Number.isInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Nama menu, kategori, dan harga valid wajib diisi.' });
    }
    if (!Number.isInteger(minOrder) || minOrder < 1) {
      return res.status(400).json({ error: 'Minimal order harus minimal 1 pax.' });
    }
    if (!description) {
      return res.status(400).json({ error: 'Deskripsi menu wajib diisi.' });
    }
    if (!imageUrl) {
      return res.status(400).json({ error: 'Silakan unggah foto menu atau masukkan URL gambar.' });
    }

    let slug = slugify(b.slug || name, '-');
    const existingSlug = await query('SELECT id FROM menus WHERE slug = $1', [slug]);
    if (existingSlug.rows.length > 0) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const result = await query(
      `INSERT INTO menus (category_id, slug, name, price, min_order, description, image_url, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [categoryId, slug, name, price, minOrder, description, imageUrl, sortOrder, isActive]
    );

    return res.status(201).json({ menu: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/menus/:id', handleSingleImageUpload, async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const b = req.body || {};

    const currentRes = await query('SELECT * FROM menus WHERE id = $1', [id]);
    const current = currentRes.rows[0];
    if (!current) {
      return res.status(404).json({ error: 'Menu tidak ditemukan.' });
    }

    const name = String(b.name || '').trim();
    const categoryId = Number.parseInt(b.category_id, 10);
    const price = Number.parseInt(b.price, 10);
    const minOrder = Number.parseInt(b.min_order, 10);
    const description = String(b.description || '').trim();
    const sortOrder = Number.parseInt(b.sort_order ?? current.sort_order, 10) || 0;
    const isActive =
      b.is_active === undefined
        ? current.is_active
        : !(b.is_active === 'false' || b.is_active === false);
    const imageUrl = req.file
      ? `/uploads/menus/${req.file.filename}`
      : String(b.image_url || current.image_url).trim();

    if (!name || !Number.isInteger(categoryId) || !Number.isInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Nama menu, kategori, dan harga valid wajib diisi.' });
    }
    if (!Number.isInteger(minOrder) || minOrder < 1) {
      return res.status(400).json({ error: 'Minimal order harus minimal 1 pax.' });
    }
    if (!description) {
      return res.status(400).json({ error: 'Deskripsi menu wajib diisi.' });
    }

    const result = await query(
      `UPDATE menus
       SET category_id = $1, name = $2, price = $3, min_order = $4,
           description = $5, image_url = $6, sort_order = $7, is_active = $8
       WHERE id = $9
       RETURNING *`,
      [categoryId, name, price, minOrder, description, imageUrl, sortOrder, isActive, id]
    );

    return res.json({ menu: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.patch('/menus/:id/toggle', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const result = await query(
      `UPDATE menus SET is_active = NOT is_active WHERE id = $1 RETURNING *`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Menu tidak ditemukan.' });
    }
    return res.json({ menu: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/menus/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const result = await query('DELETE FROM menus WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Menu tidak ditemukan.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Add-ons CRUD
router.post('/menus/:menuId/addons', async (req, res, next) => {
  try {
    const menuId = Number.parseInt(req.params.menuId, 10);
    const name = String(req.body?.name || '').trim();
    const price = Number.parseInt(req.body?.price, 10);
    const sortOrder = Number.parseInt(req.body?.sort_order ?? 0, 10) || 0;

    if (!name || !Number.isInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Nama add-on dan harga valid wajib diisi.' });
    }

    const result = await query(
      `INSERT INTO menu_addons (menu_id, name, price, sort_order, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING *`,
      [menuId, name, price, sortOrder]
    );
    return res.status(201).json({ addon: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/addons/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const name = String(req.body?.name || '').trim();
    const price = Number.parseInt(req.body?.price, 10);
    const isActive = req.body?.is_active !== false;

    if (!name || !Number.isInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Nama add-on dan harga valid wajib diisi.' });
    }

    const result = await query(
      `UPDATE menu_addons SET name = $1, price = $2, is_active = $3 WHERE id = $4 RETURNING *`,
      [name, price, isActive, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Add-on tidak ditemukan.' });
    }
    return res.json({ addon: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/addons/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const result = await query('DELETE FROM menu_addons WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Add-on tidak ditemukan.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// Delivery Timeslots CRUD
// =============================================================================

router.get('/timeslots', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT * FROM delivery_timeslots ORDER BY sort_order ASC, id ASC`
    );
    return res.json({ timeslots: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/timeslots', async (req, res, next) => {
  try {
    const label = String(req.body?.label || '').trim();
    const arrivalTime = String(req.body?.arrival_time || '').trim() || null;
    const isDefault = Boolean(req.body?.is_default);
    const sortOrder = Number.parseInt(req.body?.sort_order ?? 0, 10) || 0;
    const isActive = req.body?.is_active !== false;

    if (!label) {
      return res.status(400).json({ error: 'Label jadwal pengantaran wajib diisi.' });
    }

    const created = await withTransaction(async (client) => {
      if (isDefault) {
        await client.query('UPDATE delivery_timeslots SET is_default = FALSE WHERE is_default = TRUE');
      }
      const resInsert = await client.query(
        `INSERT INTO delivery_timeslots (label, arrival_time, is_default, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [label, arrivalTime, isDefault, sortOrder, isActive]
      );
      return resInsert.rows[0];
    });

    return res.status(201).json({ timeslot: created });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Label jadwal pengantaran tersebut sudah ada.' });
    }
    return next(err);
  }
});

router.put('/timeslots/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const label = String(req.body?.label || '').trim();
    const arrivalTime = String(req.body?.arrival_time || '').trim() || null;
    const isDefault = Boolean(req.body?.is_default);
    const sortOrder = Number.parseInt(req.body?.sort_order ?? 0, 10) || 0;
    const isActive = Boolean(req.body?.is_active);

    if (!label) {
      return res.status(400).json({ error: 'Label jadwal pengantaran wajib diisi.' });
    }

    const updated = await withTransaction(async (client) => {
      if (isDefault) {
        await client.query(
          'UPDATE delivery_timeslots SET is_default = FALSE WHERE is_default = TRUE AND id <> $1',
          [id]
        );
      }
      const resUpdate = await client.query(
        `UPDATE delivery_timeslots
         SET label = $1, arrival_time = $2, is_default = $3, sort_order = $4, is_active = $5
         WHERE id = $6
         RETURNING *`,
        [label, arrivalTime, isDefault, sortOrder, isActive, id]
      );
      return resUpdate.rows[0];
    });

    if (!updated) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    }
    return res.json({ timeslot: updated });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Label jadwal pengantaran tersebut sudah ada.' });
    }
    return next(err);
  }
});

router.delete('/timeslots/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const result = await query('DELETE FROM delivery_timeslots WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
