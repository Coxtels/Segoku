const express = require('express');
const { query, withTransaction } = require('../db');
const { createRateLimiter } = require('../lib/rateLimit');

const router = express.Router();

const orderRateLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 menit
  maxRequests: 10,
  message: 'Terlalu banyak percobaan pemesanan. Tunggu 1 menit lalu coba lagi.',
});

function normalizePhoneForStorage(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * GET /api/site-settings
 * Mengembalikan profil brand, konten Hero, trust badges, dan slot jam tiba aktif.
 */
router.get('/site-settings', async (_req, res, next) => {
  try {
    const [settingsRes, slotsRes] = await Promise.all([
      query('SELECT * FROM site_settings WHERE id = 1'),
      query(
        `SELECT id, label, arrival_time, is_default, sort_order
         FROM delivery_timeslots
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, id ASC`
      ),
    ]);

    const s = settingsRes.rows[0];
    if (!s) {
      return res.status(404).json({ error: 'Pengaturan situs belum tersedia.' });
    }

    return res.json({
      brand: {
        name: s.brand_name,
        tagline: s.brand_tagline,
        whatsapp: s.whatsapp_number,
        address: s.address,
        operational_hours: s.operational_hours,
        footer_copyright: s.footer_copyright,
      },
      hero: {
        headline: s.hero_headline,
        subheadline: s.hero_subheadline,
        starting_price_text: s.hero_starting_price_text,
        min_order_notice: s.hero_min_order_notice,
        delivery_promo: s.hero_delivery_promo,
        trust_badges: Array.isArray(s.trust_badges) ? s.trust_badges : [],
      },
      delivery_timeslots: slotsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/menus
 * Mengembalikan daftar kategori aktif dan paket menu aktif beserta add-ons aktif.
 */
router.get('/menus', async (_req, res, next) => {
  try {
    const [catRes, menuRes, addonRes] = await Promise.all([
      query(
        `SELECT id, slug, name, sort_order
         FROM categories
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, id ASC`
      ),
      query(
        `SELECT m.id, m.category_id, c.slug AS category, c.name AS category_name,
                m.slug, m.name, m.price, m.min_order, m.description, m.image_url, m.sort_order
         FROM menus m
         JOIN categories c ON c.id = m.category_id
         WHERE m.is_active = TRUE AND c.is_active = TRUE
         ORDER BY m.sort_order ASC, m.id ASC`
      ),
      query(
        `SELECT id, menu_id, name, price, sort_order
         FROM menu_addons
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, id ASC`
      ),
    ]);

    const addonsByMenu = new Map();
    for (const addon of addonRes.rows) {
      if (!addonsByMenu.has(addon.menu_id)) {
        addonsByMenu.set(addon.menu_id, []);
      }
      addonsByMenu.get(addon.menu_id).push({
        id: addon.id,
        name: addon.name,
        price: addon.price,
      });
    }

    const menus = menuRes.rows.map((m) => ({
      id: m.id,
      slug: m.slug,
      name: m.name,
      category: m.category,
      category_name: m.category_name,
      price: m.price,
      min_order: m.min_order,
      description: m.description,
      image_url: m.image_url,
      addons: addonsByMenu.get(m.id) || [],
    }));

    return res.json({
      categories: catRes.rows,
      menus,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/orders
 * Menyimpan pesanan dari kalkulator publik (tanpa login).
 * Harga dihitung ulang dari DB agar tidak bisa dimanipulasi dari browser.
 */
router.post('/orders', orderRateLimiter, async (req, res, next) => {
  try {
    const {
      menu_id,
      pax,
      addon_ids = [],
      event_date,
      delivery_time,
      delivery_address,
      notes = '',
      customer_name = '',
      customer_phone = '',
    } = req.body || {};

    const menuIdNum = Number.parseInt(menu_id, 10);
    const paxNum = Number.parseInt(pax, 10);

    if (!Number.isInteger(menuIdNum) || menuIdNum <= 0) {
      return res.status(400).json({ error: 'Paket menu yang dipilih tidak valid.' });
    }
    if (!Number.isInteger(paxNum) || paxNum <= 0 || paxNum > 10000) {
      return res.status(400).json({ error: 'Jumlah porsi (pax) tidak valid.' });
    }

    const cleanName = String(customer_name || '').trim();
    const cleanPhone = normalizePhoneForStorage(customer_phone);
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Mohon isi nama pemesan atau instansi Anda.' });
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 16) {
      return res.status(400).json({ error: 'Mohon isi nomor WhatsApp aktif yang valid (10-16 digit).' });
    }

    const cleanDate = String(event_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ error: 'Tanggal acara tidak valid.' });
    }

    const cleanTime = String(delivery_time || '').trim();
    if (!cleanTime) {
      return res.status(400).json({ error: 'Jam santap / tiba wajib dipilih.' });
    }

    const cleanAddress = String(delivery_address || '').trim();
    if (cleanAddress.length < 8) {
      return res.status(400).json({ error: 'Mohon lengkapi alamat pengiriman minimal 8 karakter.' });
    }

    const cleanNotes = String(notes || '').trim().slice(0, 500) || null;
    const uniqueAddonIds = Array.isArray(addon_ids)
      ? [...new Set(addon_ids.map((id) => Number.parseInt(id, 10)).filter((n) => Number.isInteger(n) && n > 0))]
      : [];

    const created = await withTransaction(async (client) => {
      const menuRes = await client.query(
        `SELECT m.id, m.name, m.price, m.min_order, c.name AS category_name
         FROM menus m
         JOIN categories c ON c.id = m.category_id
         WHERE m.id = $1 AND m.is_active = TRUE`,
        [menuIdNum]
      );

      const menu = menuRes.rows[0];
      if (!menu) {
        const err = new Error('Paket menu tidak ditemukan atau sedang tidak aktif.');
        err.statusCode = 404;
        throw err;
      }

      if (paxNum < menu.min_order) {
        const err = new Error(
          `Minimum pemesanan untuk ${menu.name} adalah ${menu.min_order} pax.`
        );
        err.statusCode = 400;
        throw err;
      }

      let selectedAddons = [];
      if (uniqueAddonIds.length > 0) {
        const addonRes = await client.query(
          `SELECT id, name, price
           FROM menu_addons
           WHERE menu_id = $1 AND is_active = TRUE AND id = ANY($2::int[])
           ORDER BY sort_order ASC, id ASC`,
          [menu.id, uniqueAddonIds]
        );
        selectedAddons = addonRes.rows;
      }

      const menuSubtotal = menu.price * paxNum;
      const addonsSubtotal = selectedAddons.reduce(
        (sum, addon) => sum + addon.price * paxNum,
        0
      );
      const grandTotal = menuSubtotal + addonsSubtotal;

      const tempCode = `TMP-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      const insertOrderRes = await client.query(
        `INSERT INTO orders (
          order_code, customer_name, customer_phone,
          menu_id, menu_name_snapshot, category_name_snapshot, unit_price_snapshot,
          pax, event_date, delivery_time, delivery_address, notes,
          menu_subtotal, addons_subtotal, grand_total, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pending')
        RETURNING id, created_at`,
        [
          tempCode,
          cleanName,
          cleanPhone,
          menu.id,
          menu.name,
          menu.category_name,
          menu.price,
          paxNum,
          cleanDate,
          cleanTime,
          cleanAddress,
          cleanNotes,
          menuSubtotal,
          addonsSubtotal,
          grandTotal,
        ]
      );

      const orderId = insertOrderRes.rows[0].id;
      const now = new Date();
      const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const orderCode = `SGK-${ymd}-${String(orderId).padStart(4, '0')}`;

      await client.query('UPDATE orders SET order_code = $1 WHERE id = $2', [
        orderCode,
        orderId,
      ]);

      for (const addon of selectedAddons) {
        await client.query(
          `INSERT INTO order_addons (
            order_id, addon_id, addon_name_snapshot, addon_price_snapshot, qty_pax, subtotal
          )
          VALUES ($1, $2, $3, $4, $5, $6)`,
          [orderId, addon.id, addon.name, addon.price, paxNum, addon.price * paxNum]
        );
      }

      return {
        id: orderId,
        order_code: orderCode,
        status: 'pending',
        menu_name: menu.name,
        category_name: menu.category_name,
        unit_price: menu.price,
        pax: paxNum,
        addons: selectedAddons.map((a) => ({
          id: a.id,
          name: a.name,
          price: a.price,
          subtotal: a.price * paxNum,
        })),
        menu_subtotal: menuSubtotal,
        addons_subtotal: addonsSubtotal,
        grand_total: grandTotal,
      };
    });

    return res.status(201).json(created);
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

module.exports = router;
