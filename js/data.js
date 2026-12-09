/**
 * Master data katering: fallback lokal + pemuatan dinamis dari API Node.js + PostgreSQL
 */
const CATERING_DATA = {
  brand: {
    name: 'Segoku Catering',
    tagline: 'Katering Rumahan & Kantor',
    whatsapp: '6281298765432',
    address: 'Jl. Tebet Raya No. 45, Tebet Timur, Jakarta Selatan 12820',
    operational_hours: 'Setiap Hari: 06.00 - 20.00 WIB',
    footer_copyright: 'Segoku Catering © 2026. Melayani kebutuhan katering kantor & hajatan.',
  },
  hero: {
    headline: 'Katering Lezat, Porsi Pas, Siap Antar untuk Rapat Kantor & Acara Keluarga',
    subheadline:
      'Dari nasi box rapat mendadak, snack box arisan, hingga prasmanan syukuran. Dimasak langsung dari bahan segar di hari pengantaran tanpa kompromi rasa.',
    starting_price_text: 'Mulai Rp 15.000',
    min_order_notice: 'Pesan Minimal H-1',
    delivery_promo: 'Free Ongkir untuk pesanan > 50 pax',
    trust_badges: [
      { label: '100% Halal', tone: 'emerald' },
      { label: 'Dapur Higienis', tone: 'amber' },
      { label: 'Tepat Waktu Garansi Tiba', tone: 'stone' },
    ],
  },
  delivery_timeslots: [
    { id: 1, label: '07.00 WIB (Sarapan)', is_default: false },
    { id: 2, label: '09.30 WIB (Coffee Break Pagi)', is_default: false },
    { id: 3, label: '11.30 WIB (Makan Siang)', is_default: true },
    { id: 4, label: '15.00 WIB (Coffee Break Sore)', is_default: false },
    { id: 5, label: '18.00 WIB (Makan Malam)', is_default: false },
  ],
  categories: [
    { id: 'all', slug: 'all', name: 'Semua Menu' },
    { id: 1, slug: 'nasi_box', name: 'Nasi Box' },
    { id: 2, slug: 'prasmanan', name: 'Prasmanan' },
    { id: 3, slug: 'snack', name: 'Snack Box' },
  ],
  menus: [
    {
      id: 1,
      name: 'Nasi Kuning Komplit Selera',
      category: 'nasi_box',
      category_name: 'Nasi Box',
      price: 28000,
      min_order: 15,
      description:
        'Nasi kuning bumbu rempah asli, ayam lengkuas empuk, orek tempe manis gurih, telur balado iris, perkedel kentang lembut, lalapan timun kemangi, dan sambal bajak.',
      image_url:
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
      addons: [
        { id: 1, name: 'Kerupuk Udang Renyah', price: 2000 },
        { id: 2, name: 'Es Cincau Gula Jawa Segar', price: 4000 },
        { id: 3, name: 'Buah Semangka Potong Dingin', price: 3000 },
      ],
    },
  ],
  loadedFromApi: false,
};

/**
 * Ambil data terbaru dari backend Node.js (/api/site-settings & /api/menus).
 * Jika dibuka tanpa server (file://), tetap memakai fallback lokal.
 */
async function loadCateringDataFromApi() {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    return { fromApi: false };
  }

  const [settingsRes, menusRes] = await Promise.all([
    fetch('/api/site-settings', { headers: { Accept: 'application/json' } }),
    fetch('/api/menus', { headers: { Accept: 'application/json' } }),
  ]);

  if (!settingsRes.ok || !menusRes.ok) {
    throw new Error('Gagal memuat data terbaru dari server.');
  }

  const settingsData = await settingsRes.json();
  const menusData = await menusRes.json();

  if (settingsData.brand) {
    CATERING_DATA.brand = { ...CATERING_DATA.brand, ...settingsData.brand };
  }
  if (settingsData.hero) {
    CATERING_DATA.hero = { ...CATERING_DATA.hero, ...settingsData.hero };
  }
  if (Array.isArray(settingsData.delivery_timeslots) && settingsData.delivery_timeslots.length > 0) {
    CATERING_DATA.delivery_timeslots = settingsData.delivery_timeslots;
  }
  if (Array.isArray(menusData.categories)) {
    CATERING_DATA.categories = [
      { id: 'all', slug: 'all', name: 'Semua Menu' },
      ...menusData.categories,
    ];
  }
  if (Array.isArray(menusData.menus)) {
    CATERING_DATA.menus = menusData.menus;
  }

  CATERING_DATA.loadedFromApi = true;
  return { fromApi: true };
}

if (typeof window !== 'undefined') {
  window.CATERING_DATA = CATERING_DATA;
  window.loadCateringDataFromApi = loadCateringDataFromApi;
}
