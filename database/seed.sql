-- =============================================================================
-- Segoku Catering — Seed Data Awal (db_segoku)
-- Sumber data: diselaraskan dari index.html, js/data.js, dan HANDOFF.md
-- Idempotent : aman dijalankan ulang tanpa menduplikasi data master.
-- =============================================================================

BEGIN;

-- 1. Admin Default (Development Only — WAJIB ganti password sebelum production!)
--    Email    : admin@segoku.id
--    Password : segoku123 (format: scrypt$<salt_hex>$<hash_hex>, kompatibel Node crypto.scrypt)
INSERT INTO admins (name, email, password_hash)
VALUES (
  'Admin Segoku',
  'admin@segoku.id',
  'scrypt$86101f1df5a2f7513a5985a1b27e60dc$9a916cba66cc002248d029fef57e8bd3b624b1b7ac7396c343cf84516564662c47dd3568529fb28b5aad596738274f3189be32a2a70667d98f2c6193c298a92c'
)
ON CONFLICT (email) DO NOTHING;

-- 2. Pengaturan Situs & Hero Section (Singleton id = 1)
INSERT INTO site_settings (
  id,
  brand_name,
  brand_tagline,
  whatsapp_number,
  address,
  operational_hours,
  footer_copyright,
  hero_headline,
  hero_subheadline,
  hero_starting_price_text,
  hero_min_order_notice,
  hero_delivery_promo,
  trust_badges
)
VALUES (
  1,
  'Segoku Catering',
  'Katering Rumahan & Kantor',
  '6281298765432',
  'Jl. Tebet Raya No. 45, Tebet Timur, Jakarta Selatan 12820',
  'Setiap Hari: 06.00 - 20.00 WIB',
  'Segoku Catering © 2026. Melayani kebutuhan katering kantor & hajatan.',
  'Katering Lezat, Porsi Pas, Siap Antar untuk Rapat Kantor & Acara Keluarga',
  'Dari nasi box rapat mendadak, snack box arisan, hingga prasmanan syukuran. Dimasak langsung dari bahan segar di hari pengantaran tanpa kompromi rasa.',
  'Mulai Rp 15.000',
  'Pesan Minimal H-1',
  'Free Ongkir untuk pesanan > 50 pax',
  '[
    {"label": "100% Halal", "tone": "emerald"},
    {"label": "Dapur Higienis", "tone": "amber"},
    {"label": "Tepat Waktu Garansi Tiba", "tone": "stone"}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 3. Kategori Menu
INSERT INTO categories (slug, name, sort_order, is_active)
VALUES
  ('nasi_box',  'Nasi Box',  1, TRUE),
  ('prasmanan', 'Prasmanan', 2, TRUE),
  ('snack',     'Snack Box', 3, TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 4. Katalog Menu (7 paket dari js/data.js)
INSERT INTO menus (category_id, slug, name, price, min_order, description, image_url, sort_order, is_active)
VALUES
  (
    (SELECT id FROM categories WHERE slug = 'nasi_box'),
    'nasi-kuning-komplit-selera',
    'Nasi Kuning Komplit Selera',
    28000,
    15,
    'Nasi kuning bumbu rempah asli, ayam lengkuas empuk, orek tempe manis gurih, telur balado iris, perkedel kentang lembut, lalapan timun kemangi, dan sambal bajak.',
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
    1,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'nasi_box'),
    'nasi-liwet-gurih-solo',
    'Nasi Liwet Gurih Solo',
    32000,
    15,
    'Nasi liwet gurih santan wangi pandan, suwiran ayam opor lembut, sayur labu siam pedas manis, areh santan kental, telur pindang cokelat, dan sambal terasi matang.',
    'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80',
    2,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'nasi_box'),
    'bento-ayam-teriyaki-wijaya',
    'Bento Ayam Teriyaki Wijaya',
    35000,
    10,
    'Nasi putih pulen, ayam fillet saus teriyaki wijen gurih manis, egg roll goreng renyah, tumis buncis jagung manis, lengkap dengan saus sambal sachet.',
    'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=600&q=80',
    3,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'prasmanan'),
    'prasmanan-selera-nusantara',
    'Prasmanan Selera Nusantara',
    55000,
    30,
    'Paket lengkap meja prasmanan: Nasi putih pandan, rendang daging sapi empuk khas Minang, kakap fillet asam manis, sup kimlo ayam bakso, soun goreng kampung, acar kuning, dan kerupuk udang.',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80',
    4,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'prasmanan'),
    'prasmanan-tradisional-joglo',
    'Prasmanan Tradisional Joglo',
    65000,
    30,
    'Paket prasmanan pesta: Nasi putih wangi, empal daging serundeng gurih, gurame terbang saus mangga muda, sambal krecek kuah santan pedas, capcay kuah seafood, sup iga sayur bening, dan kerupuk emping.',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80',
    5,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'snack'),
    'snack-box-rapat-premium',
    'Snack Box Rapat Premium',
    18000,
    20,
    'Kombinasi 3 kue pilihan: Lemper bakar ayam suwir pulen, risoles smoked beef keju mayones, bolu kukus pandan keju, plus air mineral cup 220ml.',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
    6,
    TRUE
  ),
  (
    (SELECT id FROM categories WHERE slug = 'snack'),
    'snack-box-tradisional-manis-gurih',
    'Snack Box Tradisional Manis Gurih',
    15000,
    20,
    'Arem-arem ayam wortel gurih, pie buah segar vla vanila manis, kue lumpur kentang kismis lembut, plus air mineral cup 220ml.',
    'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
    7,
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;

-- 5. Opsi Menu Tambahan (Add-ons, 19 item dari js/data.js)
INSERT INTO menu_addons (menu_id, name, price, sort_order, is_active)
SELECT m.id, v.name, v.price, v.sort_order, TRUE
FROM (
  VALUES
    ('nasi-kuning-komplit-selera',       'Kerupuk Udang Renyah',         2000, 1),
    ('nasi-kuning-komplit-selera',       'Es Cincau Gula Jawa Segar',    4000, 2),
    ('nasi-kuning-komplit-selera',       'Buah Semangka Potong Dingin',  3000, 3),

    ('nasi-liwet-gurih-solo',            'Kerupuk Kulit Gurih',          2500, 1),
    ('nasi-liwet-gurih-solo',            'Es Teh Manis Jumbo',           3000, 2),
    ('nasi-liwet-gurih-solo',            'Tahu Bacem Goreng Gurih',      2500, 3),

    ('bento-ayam-teriyaki-wijaya',       'Puding Mangga Vla Susu',       4000, 1),
    ('bento-ayam-teriyaki-wijaya',       'Ocha Teh Hijau Dingin',        4000, 2),
    ('bento-ayam-teriyaki-wijaya',       'Pangsit Goreng Mini',          2000, 3),

    ('prasmanan-selera-nusantara',       'Es Buah Fiesta Segar',         6000, 1),
    ('prasmanan-selera-nusantara',       'Puding Cokelat Vla Vanila',    5000, 2),
    ('prasmanan-selera-nusantara',       'Siomay Kukus Bumbu Kacang',    7000, 3),

    ('prasmanan-tradisional-joglo',      'Es Kopyor Selasih Segar',      7000, 1),
    ('prasmanan-tradisional-joglo',      'Asinan Sayur Khas Betawi',     6000, 2),
    ('prasmanan-tradisional-joglo',      'Kerupuk Emping Ekstra',        3000, 3),

    ('snack-box-rapat-premium',          'Pastel Goreng Renyah',         3500, 1),
    ('snack-box-rapat-premium',          'Jus Jeruk Kotak Segar',        4500, 2),

    ('snack-box-tradisional-manis-gurih','Sosis Solo Ayam Lembut',       3500, 1),
    ('snack-box-tradisional-manis-gurih','Teh Kotak Melati Dingin',      4000, 2)
) AS v(menu_slug, name, price, sort_order)
JOIN menus m ON m.slug = v.menu_slug
WHERE NOT EXISTS (
  SELECT 1 FROM menu_addons ma WHERE ma.menu_id = m.id AND ma.name = v.name
);

-- 6. Slot Jam Pengantaran (Delivery Timeslots dari index.html)
INSERT INTO delivery_timeslots (label, arrival_time, is_default, sort_order, is_active)
VALUES
  ('07.00 WIB (Sarapan)',            '07:00', FALSE, 1, TRUE),
  ('09.30 WIB (Coffee Break Pagi)',  '09:30', FALSE, 2, TRUE),
  ('11.30 WIB (Makan Siang)',        '11:30', TRUE,  3, TRUE),
  ('15.00 WIB (Coffee Break Sore)',  '15:00', FALSE, 4, TRUE),
  ('18.00 WIB (Makan Malam)',        '18:00', FALSE, 5, TRUE)
ON CONFLICT (label) DO NOTHING;

COMMIT;
