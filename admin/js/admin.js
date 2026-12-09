/**
 * Logika Admin Panel Segoku Catering (100% terhubung ke API Node.js + PostgreSQL)
 */

const state = {
  activeTab: 'orders',
  orderStatusFilter: 'all',
  orderSearch: '',
  orders: [],
  customers: [],
  menus: [],
  categories: [],
  timeslots: [],
  settings: null,
  currentAddonMenuId: null,
};

const STATUS_META = {
  pending: { label: 'Menunggu Konfirmasi', cls: 'bg-amber-100 text-amber-950 border-amber-300' },
  confirmed: { label: 'DP Dibayar', cls: 'bg-sky-100 text-sky-950 border-sky-300' },
  processing: { label: 'Diproses Dapur', cls: 'bg-orange-100 text-orange-950 border-orange-300' },
  completed: { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-950 border-emerald-300' },
  cancelled: { label: 'Dibatalkan', cls: 'bg-stone-200 text-stone-800 border-stone-300' },
};

const TAB_LABELS = {
  orders: 'Pesanan Masuk',
  customers: 'Data Pelanggan',
  menus: 'Katalog Menu & Add-ons',
  categories: 'Kategori Menu',
  timeslots: 'Jam Pengantaran',
  settings: 'Pengaturan Web & Hero',
};

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rp(amount) {
  return 'Rp ' + Number(amount || 0).toLocaleString('id-ID');
}

function fmtDate(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function fmtDateTime(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

let toastTimer = null;
function showToast(message, type = 'success') {
  const el = document.getElementById('admin-toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.className =
    'fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold ' +
    (type === 'error'
      ? 'bg-rose-50 border-rose-300 text-rose-950'
      : 'bg-emerald-50 border-emerald-300 text-emerald-950');
  el.textContent = message;
  el.classList.remove('hidden');
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: options.body instanceof FormData
      ? { Accept: 'application/json' }
      : { 'Content-Type': 'application/json', Accept: 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401) {
    window.location.href = '/admin/login';
    throw new Error('Sesi berakhir.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status}).`);
  }
  return data;
}

// =============================================================================
// Navigation, Drawer, Focus Trap & Accessible Modals (R-32, R-31)
// =============================================================================

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusStack = [];
let activeOverlayEl = null;
let confirmResolver = null;

function getFocusableElements(container) {
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
    (el) => el.offsetParent !== null
  );
}

function activateOverlayFocus(overlayEl, preferredFocusEl = null) {
  focusStack.push(document.activeElement);
  activeOverlayEl = overlayEl;
  requestAnimationFrame(() => {
    const target = preferredFocusEl || getFocusableElements(overlayEl)[0];
    if (target && typeof target.focus === 'function') {
      target.focus();
    }
  });
}

function restoreOverlayFocus() {
  activeOverlayEl = null;
  const previous = focusStack.pop();
  if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
    previous.focus();
  }
}

function handleFocusTrapKeydown(e) {
  if (e.key !== 'Tab' || !activeOverlayEl) return;
  const focusables = getFocusableElements(activeOverlayEl);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function closeDrawer() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const btn = document.getElementById('btn-open-drawer');
  const wasOpen = !backdrop.classList.contains('hidden');
  sidebar.classList.add('-translate-x-full');
  backdrop.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  if (wasOpen && activeOverlayEl === sidebar) {
    restoreOverlayFocus();
  }
}

function openDrawer() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const btn = document.getElementById('btn-open-drawer');
  sidebar.classList.remove('-translate-x-full');
  backdrop.classList.remove('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  activateOverlayFocus(sidebar, document.getElementById('btn-close-drawer'));
}

function openModal(id, preferredFocusEl = null) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  activateOverlayFocus(el, preferredFocusEl);
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el || el.classList.contains('hidden')) return;
  el.classList.add('hidden');
  if (id === 'modal-confirm' && confirmResolver) {
    const resolve = confirmResolver;
    confirmResolver = null;
    resolve(false);
  }
  if (activeOverlayEl === el) {
    restoreOverlayFocus();
  }
}

function closeAllModals() {
  ['modal-confirm', 'modal-menu', 'modal-addons', 'modal-order'].forEach(closeModal);
  closeDrawer();
}

function askConfirm({ title = 'Konfirmasi Hapus', message = '', confirmLabel = 'Ya, Hapus' }) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    document.getElementById('modal-confirm-title').textContent = title;
    document.getElementById('modal-confirm-desc').textContent = message;
    const okBtn = document.getElementById('btn-confirm-ok');
    okBtn.textContent = confirmLabel;
    openModal('modal-confirm', document.getElementById('btn-confirm-cancel'));
  });
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.admin-tab-panel').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `tab-${tabName}`);
  });
  document.querySelectorAll('.admin-nav-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.className =
      'admin-nav-btn w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-bold text-left transition-colors touch-target ' +
      (active
        ? 'bg-brand-700 text-white'
        : 'text-culinary-dark hover:bg-stone-100');
  });
  const mobileLabel = document.getElementById('mobile-section-label');
  if (mobileLabel) mobileLabel.textContent = TAB_LABELS[tabName] || 'Admin';
  closeDrawer();

  if (tabName === 'orders') loadOrdersAndStats();
  if (tabName === 'customers') loadCustomers();
  if (tabName === 'menus') loadMenusAndCategories();
  if (tabName === 'categories') loadCategories();
  if (tabName === 'timeslots') loadTimeslots();
  if (tabName === 'settings') loadSettings();
}

// =============================================================================
// 1. Pesanan Masuk & Dashboard Stats
// =============================================================================

async function loadOrdersAndStats() {
  const container = document.getElementById('orders-list-container');
  container.innerHTML =
    '<div class="bg-white border border-culinary-border rounded-xl p-8 text-center text-sm text-culinary-muted">Memuat daftar pesanan masuk...</div>';

  try {
    const params = new URLSearchParams();
    if (state.orderStatusFilter !== 'all') params.set('status', state.orderStatusFilter);
    if (state.orderSearch.trim()) params.set('q', state.orderSearch.trim());

    const [dash, ordersRes] = await Promise.all([
      apiFetch('/api/admin/dashboard'),
      apiFetch(`/api/admin/orders?${params.toString()}`),
    ]);

    document.getElementById('stat-pending').textContent = dash.orders.pending;
    document.getElementById('stat-active').textContent = dash.orders.active;
    document.getElementById('stat-completed').textContent = dash.orders.completed;
    document.getElementById('stat-revenue').textContent = rp(dash.orders.confirmed_revenue);

    const badge = document.getElementById('nav-pending-badge');
    if (badge) {
      if (dash.orders.pending > 0) {
        badge.textContent = dash.orders.pending;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    state.orders = ordersRes.orders || [];
    renderOrdersList();
  } catch (err) {
    container.innerHTML = `<div class="bg-rose-50 border border-rose-200 rounded-xl p-6 text-sm text-rose-900">
      <p class="font-bold mb-1">Gagal memuat pesanan masuk</p>
      <p>${esc(err.message)}</p>
    </div>`;
  }
}

function renderOrdersList() {
  const container = document.getElementById('orders-list-container');
  if (state.orders.length === 0) {
    const isFiltered = state.orderStatusFilter !== 'all' || state.orderSearch.trim() !== '';
    container.innerHTML = `<div class="bg-white border border-culinary-border rounded-xl p-8 text-center space-y-2">
      <p class="text-sm font-bold text-culinary-dark">${
        isFiltered ? 'Tidak ada pesanan yang cocok dengan filter ini' : 'Belum ada pesanan masuk'
      }</p>
      <p class="text-xs text-culinary-muted">${
        isFiltered
          ? 'Coba ubah status filter atau hapus kata kunci pencarian.'
          : 'Pesanan yang dikirim pembeli melalui kalkulator WhatsApp di landing page akan muncul otomatis di sini.'
      }</p>
    </div>`;
    return;
  }

  container.innerHTML = state.orders
    .map((order) => {
      const st = STATUS_META[order.status] || STATUS_META.pending;
      const waText = encodeURIComponent(
        `Halo ${order.customer_name}, kami dari Segoku Catering mengonfirmasi pesanan ${order.order_code} (${order.menu_name}, ${order.pax} pax untuk ${fmtDate(order.event_date)}).`
      );
      const waLink = order.customer_phone
        ? `https://wa.me/${order.customer_phone}?text=${waText}`
        : '';

      return `
        <article class="bg-white border border-culinary-border rounded-xl p-4 sm:p-5 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-extrabold text-sm text-culinary-dark">${esc(order.order_code)}</span>
                <span class="px-2.5 py-0.5 rounded-md text-xs font-bold border ${st.cls}">${esc(st.label)}</span>
                <span class="text-xs text-culinary-muted">Masuk ${fmtDateTime(order.created_at)}</span>
              </div>
              <p class="text-sm font-bold text-culinary-dark">
                ${esc(order.customer_name)}
                ${order.customer_phone ? `<span class="text-xs font-medium text-culinary-muted ml-1">(${esc(order.customer_phone)})</span>` : ''}
              </p>
            </div>
            <div class="text-left sm:text-right">
              <span class="block text-base sm:text-lg font-extrabold text-brand-800">${rp(order.grand_total)}</span>
              <span class="block text-xs text-culinary-muted">${order.pax} pax • ${esc(order.menu_name)}</span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-culinary-muted bg-stone-50 rounded-lg p-3 border border-culinary-border/70">
            <div><strong class="text-culinary-dark">Acara:</strong> ${fmtDate(order.event_date)} • ${esc(order.delivery_time)}</div>
            <div class="truncate"><strong class="text-culinary-dark">Alamat:</strong> ${esc(order.delivery_address)}</div>
            ${
              order.addons && order.addons.length > 0
                ? `<div class="sm:col-span-2"><strong class="text-culinary-dark">Add-ons:</strong> ${order.addons.map((a) => esc(a.name)).join(', ')}</div>`
                : ''
            }
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex flex-wrap items-center gap-2">
              <label class="sr-only" for="status-select-${order.id}">Ubah status ${esc(order.order_code)}</label>
              <select
                id="status-select-${order.id}"
                data-order-status-id="${order.id}"
                class="order-status-select px-3 py-2 rounded-lg border border-culinary-control text-xs font-bold bg-white text-culinary-dark touch-target"
              >
                ${Object.entries(STATUS_META)
                  .map(
                    ([k, v]) =>
                      `<option value="${k}" ${order.status === k ? 'selected' : ''}>${v.label}</option>`
                  )
                  .join('')}
              </select>
              <button
                type="button"
                data-view-order-id="${order.id}"
                class="btn-view-order px-3.5 py-2 rounded-lg border border-culinary-control text-xs font-bold text-culinary-dark hover:bg-stone-50 touch-target"
              >
                Detail &amp; Catatan
              </button>
            </div>
            ${
              waLink
                ? `<a href="${waLink}" target="_blank" rel="noopener noreferrer"
                    class="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-wa hover:bg-wa-hover text-white text-xs font-bold touch-target">
                    Hubungi Pemesan via WA
                  </a>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('.order-status-select').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      const id = e.target.dataset.orderStatusId;
      const nextStatus = e.target.value;
      try {
        await apiFetch(`/api/admin/orders/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        showToast('Status pesanan berhasil diperbarui.');
        loadOrdersAndStats();
      } catch (err) {
        showToast(err.message, 'error');
        loadOrdersAndStats();
      }
    });
  });

  container.querySelectorAll('.btn-view-order').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.viewOrderId);
      const order = state.orders.find((o) => o.id === id);
      if (order) openOrderDetailModal(order);
    });
  });
}

function openOrderDetailModal(order) {
  document.getElementById('modal-order-title').textContent = `Detail Pesanan ${order.order_code}`;
  const body = document.getElementById('modal-order-body');
  body.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
      <div><span class="text-xs text-culinary-muted block">Pemesan</span><strong>${esc(order.customer_name)}</strong></div>
      <div><span class="text-xs text-culinary-muted block">No. WhatsApp</span><strong>${esc(order.customer_phone || '-')}</strong></div>
      <div><span class="text-xs text-culinary-muted block">Tanggal Acara</span><strong>${fmtDate(order.event_date)}</strong></div>
      <div><span class="text-xs text-culinary-muted block">Jam Tiba</span><strong>${esc(order.delivery_time)}</strong></div>
      <div class="sm:col-span-2"><span class="text-xs text-culinary-muted block">Alamat Pengiriman</span><p class="font-medium">${esc(order.delivery_address)}</p></div>
      <div class="sm:col-span-2"><span class="text-xs text-culinary-muted block">Catatan Pembeli</span><p class="font-medium">${esc(order.notes || 'Tidak ada catatan khusus')}</p></div>
    </div>

    <div class="p-4 rounded-xl bg-stone-50 border border-culinary-border text-sm space-y-2">
      <div class="flex justify-between">
        <span>${esc(order.menu_name)} (${order.pax} x ${rp(order.unit_price)})</span>
        <strong>${rp(order.menu_subtotal)}</strong>
      </div>
      ${(order.addons || [])
        .map(
          (a) => `<div class="flex justify-between text-xs text-culinary-muted">
            <span>+ ${esc(a.name)} (${a.qty_pax} x ${rp(a.price)})</span>
            <span>${rp(a.subtotal)}</span>
          </div>`
        )
        .join('')}
      <div class="pt-2 border-t border-culinary-border flex justify-between text-base font-extrabold text-brand-900">
        <span>Total Estimasi</span>
        <span>${rp(order.grand_total)}</span>
      </div>
    </div>

    <form id="order-notes-form" class="space-y-3 pt-2">
      <div>
        <label for="detail-admin-notes" class="block text-xs font-bold text-culinary-dark mb-1">
          Catatan Internal Dapur / Status DP
        </label>
        <textarea id="detail-admin-notes" rows="3" placeholder="Misal: DP 50% diterima via BCA, kurir Pak Hendra..." class="w-full px-3 py-2 rounded-lg border border-culinary-control text-sm">${esc(order.admin_notes || '')}</textarea>
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" data-close-modal="modal-order" class="px-4 py-2 rounded-lg border border-culinary-control text-xs font-bold touch-target">Tutup</button>
        <button type="submit" class="px-4 py-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold touch-target">Simpan Catatan</button>
      </div>
    </form>
  `;

  body.querySelectorAll('[data-close-modal]').forEach((btn) =>
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal))
  );

  document.getElementById('order-notes-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const adminNotes = document.getElementById('detail-admin-notes').value;
    try {
      await apiFetch(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ admin_notes: adminNotes }),
      });
      showToast('Catatan internal berhasil disimpan.');
      closeModal('modal-order');
      loadOrdersAndStats();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  openModal('modal-order');
}

// =============================================================================
// 2. Pelanggan (Zero-Login CRM)
// =============================================================================

async function loadCustomers() {
  const container = document.getElementById('customers-container');
  container.innerHTML =
    '<div class="p-8 text-center text-sm text-culinary-muted">Memuat data pelanggan...</div>';
  try {
    const data = await apiFetch('/api/admin/customers');
    state.customers = data.customers || [];

    if (state.customers.length === 0) {
      container.innerHTML = `<div class="p-8 text-center space-y-1">
        <p class="text-sm font-bold text-culinary-dark">Belum ada data pelanggan tercatat</p>
        <p class="text-xs text-culinary-muted">Data pelanggan otomatis terisi setiap kali pembeli mengirim pesanan melalui kalkulator web.</p>
      </div>`;
      return;
    }

    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-sm">
          <thead>
            <tr class="border-b border-culinary-border bg-stone-50 text-xs font-bold text-culinary-muted">
              <th class="py-3 px-4">Pemesan / Instansi</th>
              <th class="py-3 px-4">No. WhatsApp</th>
              <th class="py-3 px-4">Total Pesanan</th>
              <th class="py-3 px-4">Total Porsi</th>
              <th class="py-3 px-4">Akumulasi Nilai</th>
              <th class="py-3 px-4">Terakhir Pesan</th>
              <th class="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-culinary-border">
            ${state.customers
              .map((c) => {
                const followUp = encodeURIComponent(
                  `Halo ${c.customer_name}, terima kasih sudah mempercayakan kebutuhan katering ke Segoku Catering. Jika ada rencana acara lagi, kami siap bantu!`
                );
                return `
                  <tr class="hover:bg-stone-50/70">
                    <td class="py-3 px-4 font-bold text-culinary-dark">
                      ${esc(c.customer_name)}
                      ${c.total_orders >= 2 ? '<span class="ml-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-900">Langganan</span>' : ''}
                    </td>
                    <td class="py-3 px-4 text-culinary-muted">${esc(c.customer_phone)}</td>
                    <td class="py-3 px-4 font-semibold">${c.total_orders}x</td>
                    <td class="py-3 px-4">${c.total_pax} pax</td>
                    <td class="py-3 px-4 font-bold text-brand-800">${rp(c.total_spent)}</td>
                    <td class="py-3 px-4 text-xs text-culinary-muted">${fmtDate(c.last_order_at)}</td>
                    <td class="py-3 px-4 text-right">
                      <a href="https://wa.me/${esc(c.customer_phone)}?text=${followUp}" target="_blank" rel="noopener noreferrer"
                         class="inline-flex items-center px-3 py-1.5 rounded-lg bg-wa hover:bg-wa-hover text-white text-xs font-bold touch-target">
                        Follow Up WA
                      </a>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-sm text-rose-900 bg-rose-50">${esc(err.message)}</div>`;
  }
}

// =============================================================================
// 3. Katalog Menu & Add-ons CRUD
// =============================================================================

async function loadMenusAndCategories() {
  const container = document.getElementById('menus-list-container');
  container.innerHTML =
    '<div class="bg-white border border-culinary-border rounded-xl p-8 text-center text-sm text-culinary-muted">Memuat katalog menu...</div>';
  try {
    const [menusRes, catsRes] = await Promise.all([
      apiFetch('/api/admin/menus'),
      apiFetch('/api/admin/categories'),
    ]);
    state.menus = menusRes.menus || [];
    state.categories = catsRes.categories || [];
    populateMenuCategoryDropdown();
    renderMenusList();
  } catch (err) {
    container.innerHTML = `<div class="bg-rose-50 border border-rose-200 rounded-xl p-6 text-sm text-rose-900">${esc(err.message)}</div>`;
  }
}

function populateMenuCategoryDropdown() {
  const sel = document.getElementById('menu-category');
  if (!sel) return;
  sel.innerHTML = state.categories
    .map((c) => `<option value="${c.id}">${esc(c.name)}${c.is_active ? '' : ' (Nonaktif)'}</option>`)
    .join('');
}

function renderMenusList() {
  const container = document.getElementById('menus-list-container');
  if (state.menus.length === 0) {
    container.innerHTML = `<div class="bg-white border border-culinary-border rounded-xl p-8 text-center space-y-2">
      <p class="text-sm font-bold text-culinary-dark">Belum ada paket menu</p>
      <p class="text-xs text-culinary-muted">Klik tombol "+ Tambah Paket Menu" untuk menambahkan menu pertama.</p>
    </div>`;
    return;
  }

  container.innerHTML = state.menus
    .map((m) => `
      <article class="bg-white border border-culinary-border rounded-xl p-4 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between ${m.is_active ? '' : 'opacity-70'}">
        <div class="flex gap-4 items-start min-w-0 flex-1">
          <img
            src="${esc(m.image_url)}"
            alt="${esc(m.name)}"
            class="w-20 h-20 rounded-xl object-cover border border-culinary-border shrink-0 bg-stone-100"
            onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=70';"
          />
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-extrabold text-base text-culinary-dark">${esc(m.name)}</h3>
              <span class="px-2 py-0.5 rounded text-xs font-bold bg-stone-100 text-culinary-dark">${esc(m.category_name)}</span>
              <span class="px-2 py-0.5 rounded text-xs font-bold ${
                m.is_active ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-700'
              }">${m.is_active ? 'Aktif' : 'Nonaktif'}</span>
            </div>
            <p class="text-sm font-extrabold text-brand-800">
              ${rp(m.price)} <span class="text-xs font-medium text-culinary-muted">/ pax • Min. ${m.min_order} pax • ${m.addons.length} add-on</span>
            </p>
            <p class="text-xs text-culinary-muted line-clamp-2">${esc(m.description)}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
          <button type="button" data-action="addons" data-id="${m.id}" class="menu-action-btn px-3 py-2 rounded-lg border border-culinary-control text-xs font-bold text-culinary-dark hover:bg-stone-50 touch-target">
            Add-ons (${m.addons.length})
          </button>
          <button type="button" data-action="edit" data-id="${m.id}" class="menu-action-btn px-3 py-2 rounded-lg border border-culinary-control text-xs font-bold text-culinary-dark hover:bg-stone-50 touch-target">
            Ubah
          </button>
          <button type="button" data-action="toggle" data-id="${m.id}" class="menu-action-btn px-3 py-2 rounded-lg border border-culinary-control text-xs font-bold text-culinary-dark hover:bg-stone-50 touch-target">
            ${m.is_active ? 'Nonaktifkan' : 'Aktifkan'}
          </button>
          <button type="button" data-action="delete" data-id="${m.id}" class="menu-action-btn px-3 py-2 rounded-lg border border-rose-600 text-xs font-bold text-rose-800 hover:bg-rose-50 touch-target">
            Hapus
          </button>
        </div>
      </article>
    `)
    .join('');

  container.querySelectorAll('.menu-action-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.id);
      const action = btn.dataset.action;
      const menu = state.menus.find((x) => x.id === id);
      if (!menu) return;

      if (action === 'edit') {
        openMenuModal(menu);
      } else if (action === 'addons') {
        openAddonsModal(menu);
      } else if (action === 'toggle') {
        try {
          await apiFetch(`/api/admin/menus/${id}/toggle`, { method: 'PATCH' });
          showToast(`Status menu "${menu.name}" diperbarui.`);
          loadMenusAndCategories();
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'delete') {
        const ok = await askConfirm({
          title: 'Hapus Paket Menu',
          message: `Hapus permanen menu "${menu.name}"? Riwayat pesanan lama tetap tersimpan aman di database.`,
          confirmLabel: 'Hapus Menu',
        });
        if (!ok) return;
        try {
          await apiFetch(`/api/admin/menus/${id}`, { method: 'DELETE' });
          showToast('Menu berhasil dihapus.');
          loadMenusAndCategories();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });
  });
}

function openMenuModal(menu = null) {
  document.getElementById('modal-menu-title').textContent = menu
    ? `Ubah Menu: ${menu.name}`
    : 'Tambah Paket Menu Baru';
  document.getElementById('menu-id').value = menu ? menu.id : '';
  document.getElementById('menu-name').value = menu ? menu.name : '';
  document.getElementById('menu-category').value = menu
    ? menu.category_id
    : state.categories[0]?.id || '';
  document.getElementById('menu-price').value = menu ? menu.price : '';
  document.getElementById('menu-min-order').value = menu ? menu.min_order : 15;
  document.getElementById('menu-sort').value = menu ? menu.sort_order : state.menus.length + 1;
  document.getElementById('menu-description').value = menu ? menu.description : '';
  document.getElementById('menu-image-url').value = menu ? menu.image_url : '';
  document.getElementById('menu-image-file').value = '';
  document.getElementById('menu-active').checked = menu ? Boolean(menu.is_active) : true;

  const preview = document.getElementById('menu-image-preview');
  if (menu && menu.image_url) {
    preview.src = menu.image_url;
    preview.classList.remove('hidden');
  } else {
    preview.classList.add('hidden');
  }
  openModal('modal-menu');
}

function openAddonsModal(menu) {
  state.currentAddonMenuId = menu.id;
  document.getElementById('addon-menu-id').value = menu.id;
  document.getElementById('modal-addons-subtitle').textContent = menu.name;
  document.getElementById('addon-name').value = '';
  document.getElementById('addon-price').value = '';
  renderModalAddonsList(menu);
  openModal('modal-addons');
}

function renderModalAddonsList(menu) {
  const listEl = document.getElementById('modal-addons-list');
  const addons = menu.addons || [];
  if (addons.length === 0) {
    listEl.innerHTML =
      '<p class="text-xs text-culinary-muted text-center py-4">Belum ada add-on untuk paket menu ini.</p>';
    return;
  }

  listEl.innerHTML = addons
    .map(
      (a) => `
      <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-culinary-border bg-white">
        <div class="min-w-0">
          <span class="block text-sm font-bold text-culinary-dark truncate">${esc(a.name)}</span>
          <span class="block text-xs font-semibold text-brand-800">+${rp(a.price)} / pax</span>
        </div>
        <button
          type="button"
          data-delete-addon="${a.id}"
          class="btn-delete-addon px-3 py-1.5 rounded-lg border border-rose-600 text-xs font-bold text-rose-800 hover:bg-rose-50 touch-target"
        >
          Hapus
        </button>
      </div>
    `
    )
    .join('');

  listEl.querySelectorAll('.btn-delete-addon').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const addonId = btn.dataset.deleteAddon;
      const ok = await askConfirm({
        title: 'Hapus Opsi Add-on',
        message: 'Hapus opsi pelengkap ini dari paket menu terpilih?',
        confirmLabel: 'Hapus Add-on',
      });
      if (!ok) return;
      try {
        await apiFetch(`/api/admin/addons/${addonId}`, { method: 'DELETE' });
        showToast('Add-on dihapus.');
        await loadMenusAndCategories();
        const updatedMenu = state.menus.find((m) => m.id === state.currentAddonMenuId);
        if (updatedMenu) renderModalAddonsList(updatedMenu);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

// =============================================================================
// 4. Categories CRUD
// =============================================================================

async function loadCategories() {
  const container = document.getElementById('categories-list-container');
  container.innerHTML = '<div class="p-6 text-center text-sm text-culinary-muted">Memuat kategori...</div>';
  try {
    const data = await apiFetch('/api/admin/categories');
    state.categories = data.categories || [];
    populateMenuCategoryDropdown();
    if (state.categories.length === 0) {
      container.innerHTML = '<div class="p-6 text-center text-sm text-culinary-muted">Belum ada kategori.</div>';
      return;
    }
    container.innerHTML = `
      <div class="divide-y divide-culinary-border">
        ${state.categories
          .map(
            (c) => `
          <div class="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-bold text-sm text-culinary-dark">${esc(c.name)}</span>
                <span class="text-xs px-2 py-0.5 rounded bg-stone-100 text-culinary-muted">${esc(c.slug)}</span>
                <span class="text-xs font-bold ${c.is_active ? 'text-emerald-800' : 'text-stone-500'}">${
              c.is_active ? 'Aktif' : 'Nonaktif'
            }</span>
              </div>
              <span class="text-xs text-culinary-muted">${c.menu_count} menu • urutan ${c.sort_order}</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-edit-cat="${c.id}" class="btn-edit-cat px-3 py-1.5 rounded-lg border border-culinary-control text-xs font-bold hover:bg-stone-50 touch-target">Ubah</button>
              <button type="button" data-del-cat="${c.id}" class="btn-del-cat px-3 py-1.5 rounded-lg border border-rose-600 text-xs font-bold text-rose-800 hover:bg-rose-50 touch-target">Hapus</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    container.querySelectorAll('.btn-edit-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = state.categories.find((x) => x.id === Number(btn.dataset.editCat));
        if (!c) return;
        document.getElementById('category-form-title').textContent = `Ubah Kategori: ${c.name}`;
        document.getElementById('cat-id').value = c.id;
        document.getElementById('cat-name').value = c.name;
        document.getElementById('cat-slug').value = c.slug;
        document.getElementById('cat-sort').value = c.sort_order;
        document.getElementById('cat-active').checked = Boolean(c.is_active);
        document.getElementById('btn-cancel-cat').classList.remove('hidden');
      });
    });

    container.querySelectorAll('.btn-del-cat').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await askConfirm({
          title: 'Hapus Kategori',
          message: 'Hapus kategori menu ini? Kategori yang masih dipakai paket menu tidak dapat dihapus.',
          confirmLabel: 'Hapus Kategori',
        });
        if (!ok) return;
        try {
          await apiFetch(`/api/admin/categories/${btn.dataset.delCat}`, { method: 'DELETE' });
          showToast('Kategori berhasil dihapus.');
          loadCategories();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-sm text-rose-900 bg-rose-50">${esc(err.message)}</div>`;
  }
}

function resetCategoryForm() {
  document.getElementById('category-form-title').textContent = 'Tambah Kategori Baru';
  document.getElementById('cat-id').value = '';
  document.getElementById('cat-name').value = '';
  document.getElementById('cat-slug').value = '';
  document.getElementById('cat-sort').value = state.categories.length + 1;
  document.getElementById('cat-active').checked = true;
  document.getElementById('btn-cancel-cat').classList.add('hidden');
}

// =============================================================================
// 5. Delivery Timeslots CRUD
// =============================================================================

async function loadTimeslots() {
  const container = document.getElementById('timeslots-list-container');
  container.innerHTML = '<div class="p-6 text-center text-sm text-culinary-muted">Memuat jadwal...</div>';
  try {
    const data = await apiFetch('/api/admin/timeslots');
    state.timeslots = data.timeslots || [];
    if (state.timeslots.length === 0) {
      container.innerHTML = '<div class="p-6 text-center text-sm text-culinary-muted">Belum ada slot jam pengantaran.</div>';
      return;
    }

    container.innerHTML = `
      <div class="divide-y divide-culinary-border">
        ${state.timeslots
          .map(
            (s) => `
          <div class="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-sm text-culinary-dark">${esc(s.label)}</span>
                ${s.is_default ? '<span class="px-2 py-0.5 rounded text-xs font-bold bg-brand-100 text-brand-900">Default</span>' : ''}
                <span class="text-xs font-bold ${s.is_active ? 'text-emerald-800' : 'text-stone-500'}">${
              s.is_active ? 'Aktif' : 'Nonaktif'
            }</span>
              </div>
              <span class="text-xs text-culinary-muted">Urutan ${s.sort_order}${s.arrival_time ? ` • Jam ${s.arrival_time.slice(0, 5)}` : ''}</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-edit-slot="${s.id}" class="btn-edit-slot px-3 py-1.5 rounded-lg border border-culinary-control text-xs font-bold hover:bg-stone-50 touch-target">Ubah</button>
              <button type="button" data-del-slot="${s.id}" class="btn-del-slot px-3 py-1.5 rounded-lg border border-rose-600 text-xs font-bold text-rose-800 hover:bg-rose-50 touch-target">Hapus</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    container.querySelectorAll('.btn-edit-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = state.timeslots.find((x) => x.id === Number(btn.dataset.editSlot));
        if (!s) return;
        document.getElementById('timeslot-form-title').textContent = 'Ubah Slot Jam';
        document.getElementById('slot-id').value = s.id;
        document.getElementById('slot-label').value = s.label;
        document.getElementById('slot-time').value = s.arrival_time ? s.arrival_time.slice(0, 5) : '';
        document.getElementById('slot-sort').value = s.sort_order;
        document.getElementById('slot-default').checked = Boolean(s.is_default);
        document.getElementById('slot-active').checked = Boolean(s.is_active);
        document.getElementById('btn-cancel-slot').classList.remove('hidden');
      });
    });

    container.querySelectorAll('.btn-del-slot').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await askConfirm({
          title: 'Hapus Slot Jam Pengantaran',
          message: 'Hapus jadwal pengantaran ini dari pilihan kalkulator pembeli?',
          confirmLabel: 'Hapus Jadwal',
        });
        if (!ok) return;
        try {
          await apiFetch(`/api/admin/timeslots/${btn.dataset.delSlot}`, { method: 'DELETE' });
          showToast('Slot jam dihapus.');
          loadTimeslots();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-sm text-rose-900 bg-rose-50">${esc(err.message)}</div>`;
  }
}

function resetTimeslotForm() {
  document.getElementById('timeslot-form-title').textContent = 'Tambah Slot Jam';
  document.getElementById('slot-id').value = '';
  document.getElementById('slot-label').value = '';
  document.getElementById('slot-time').value = '';
  document.getElementById('slot-sort').value = state.timeslots.length + 1;
  document.getElementById('slot-default').checked = false;
  document.getElementById('slot-active').checked = true;
  document.getElementById('btn-cancel-slot').classList.add('hidden');
}

// =============================================================================
// 6. Site Settings & Hero
// =============================================================================

function addBadgeRow(label = '', tone = 'stone') {
  const editor = document.getElementById('trust-badges-editor');
  const row = document.createElement('div');
  row.className = 'badge-row flex flex-col sm:flex-row gap-2';
  row.innerHTML = `
    <input type="text" class="badge-label-input flex-1 px-3 py-2 rounded-lg border border-culinary-control text-sm touch-target" placeholder="Misal: 100% Halal" value="${esc(label)}" />
    <select class="badge-tone-select px-3 py-2 rounded-lg border border-culinary-control text-sm bg-white touch-target">
      <option value="emerald" ${tone === 'emerald' ? 'selected' : ''}>Hijau (Halal)</option>
      <option value="amber" ${tone === 'amber' ? 'selected' : ''}>Hangat (Dapur)</option>
      <option value="stone" ${tone === 'stone' ? 'selected' : ''}>Netral (Garansi)</option>
    </select>
    <button type="button" class="btn-remove-badge px-3 py-2 rounded-lg border border-rose-600 text-xs font-bold text-rose-800 hover:bg-rose-50 touch-target">Hapus</button>
  `;
  row.querySelector('.btn-remove-badge').addEventListener('click', () => row.remove());
  editor.appendChild(row);
}

async function loadSettings() {
  const banner = document.getElementById('settings-status-banner');
  const form = document.getElementById('settings-form');
  if (banner) {
    banner.className = 'p-4 rounded-xl border border-culinary-border bg-white text-sm text-culinary-muted';
    banner.textContent = 'Memuat pengaturan website dari database...';
    banner.classList.remove('hidden');
  }
  if (form) form.classList.add('opacity-60');

  try {
    const data = await apiFetch('/api/admin/site-settings');
    const s = data.settings;
    if (banner) banner.classList.add('hidden');
    if (form) form.classList.remove('opacity-60');
    if (!s) return;
    state.settings = s;

    document.getElementById('set-brand-name').value = s.brand_name || '';
    document.getElementById('set-brand-tagline').value = s.brand_tagline || '';
    document.getElementById('set-whatsapp').value = s.whatsapp_number || '';
    document.getElementById('set-hours').value = s.operational_hours || '';
    document.getElementById('set-address').value = s.address || '';
    document.getElementById('set-footer').value = s.footer_copyright || '';
    document.getElementById('set-headline').value = s.hero_headline || '';
    document.getElementById('set-subheadline').value = s.hero_subheadline || '';
    document.getElementById('set-start-price').value = s.hero_starting_price_text || '';
    document.getElementById('set-min-notice').value = s.hero_min_order_notice || '';
    document.getElementById('set-delivery-promo').value = s.hero_delivery_promo || '';

    const editor = document.getElementById('trust-badges-editor');
    editor.innerHTML = '';
    const badges = Array.isArray(s.trust_badges) ? s.trust_badges : [];
    if (badges.length === 0) addBadgeRow();
    else badges.forEach((b) => addBadgeRow(b.label, b.tone));
  } catch (err) {
    if (form) form.classList.remove('opacity-60');
    if (banner) {
      banner.className = 'p-4 rounded-xl border border-rose-300 bg-rose-50 text-sm text-rose-950 flex flex-wrap items-center justify-between gap-3';
      banner.innerHTML = `<span><strong>Gagal memuat pengaturan:</strong> ${esc(err.message)}</span>
        <button type="button" id="btn-retry-settings" class="px-3.5 py-2 rounded-lg bg-rose-800 hover:bg-rose-900 text-white text-xs font-bold touch-target">Muat Ulang</button>`;
      banner.classList.remove('hidden');
      document.getElementById('btn-retry-settings')?.addEventListener('click', loadSettings);
    }
    showToast(err.message, 'error');
  }
}

// =============================================================================
// Event Bindings & Bootstrap
// =============================================================================

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const me = await apiFetch('/api/admin/me');
    document.getElementById('admin-identity-email').textContent = me.admin.email;
  } catch {
    return;
  }

  // Sidebar & Drawer
  document.querySelectorAll('.admin-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('btn-open-drawer').addEventListener('click', openDrawer);
  document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeDrawer);

  // Close modal buttons, backdrop click, confirm dialog & keyboard handlers (Escape + Focus Trap)
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  ['modal-menu', 'modal-addons', 'modal-order', 'modal-confirm'].forEach((modalId) => {
    const el = document.getElementById(modalId);
    if (el) {
      el.addEventListener('click', (e) => {
        if (e.target === el) closeModal(modalId);
      });
    }
  });
  document.getElementById('btn-confirm-cancel').addEventListener('click', () => {
    closeModal('modal-confirm');
  });
  document.getElementById('btn-confirm-ok').addEventListener('click', () => {
    const resolve = confirmResolver;
    confirmResolver = null;
    const el = document.getElementById('modal-confirm');
    el.classList.add('hidden');
    if (activeOverlayEl === el) restoreOverlayFocus();
    if (resolve) resolve(true);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
    handleFocusTrapKeydown(e);
  });

  // Quick filter shortcut dari kartu fokus "Perlu Konfirmasi WA Segera"
  const btnFocusPending = document.getElementById('btn-focus-pending');
  if (btnFocusPending) {
    btnFocusPending.addEventListener('click', () => {
      const targetBtn = document.querySelector('.order-filter-btn[data-status="pending"]');
      if (targetBtn) targetBtn.click();
    });
  }

  // Logout
  document.getElementById('btn-logout').addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    window.location.href = '/admin/login';
  });

  // Orders filter & search
  document.querySelectorAll('.order-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.orderStatusFilter = btn.dataset.status;
      document.querySelectorAll('.order-filter-btn').forEach((b) => {
        const active = b.dataset.status === state.orderStatusFilter;
        b.className =
          'order-filter-btn px-3 py-2 rounded-lg text-xs font-bold touch-target ' +
          (active
            ? 'bg-brand-700 text-white'
            : 'bg-stone-100 text-culinary-dark hover:bg-stone-200');
      });
      loadOrdersAndStats();
    });
  });

  let searchDebounce = null;
  document.getElementById('order-search-input').addEventListener('input', (e) => {
    state.orderSearch = e.target.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(loadOrdersAndStats, 260);
  });
  document.getElementById('btn-refresh-orders').addEventListener('click', loadOrdersAndStats);
  document.getElementById('btn-refresh-customers').addEventListener('click', loadCustomers);

  // Menu form & image preview
  document.getElementById('btn-add-menu').addEventListener('click', () => openMenuModal(null));
  document.getElementById('menu-image-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    const preview = document.getElementById('menu-image-preview');
    if (file) {
      preview.src = URL.createObjectURL(file);
      preview.classList.remove('hidden');
    }
  });

  document.getElementById('menu-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('menu-id').value;
    const formData = new FormData();
    formData.append('name', document.getElementById('menu-name').value.trim());
    formData.append('category_id', document.getElementById('menu-category').value);
    formData.append('price', document.getElementById('menu-price').value);
    formData.append('min_order', document.getElementById('menu-min-order').value);
    formData.append('sort_order', document.getElementById('menu-sort').value);
    formData.append('description', document.getElementById('menu-description').value.trim());
    formData.append('image_url', document.getElementById('menu-image-url').value.trim());
    formData.append('is_active', document.getElementById('menu-active').checked ? 'true' : 'false');
    const fileInput = document.getElementById('menu-image-file');
    if (fileInput.files?.[0]) {
      formData.append('image_file', fileInput.files[0]);
    }

    try {
      await apiFetch(id ? `/api/admin/menus/${id}` : '/api/admin/menus', {
        method: id ? 'PUT' : 'POST',
        body: formData,
      });
      showToast(id ? 'Menu berhasil diperbarui.' : 'Menu baru berhasil ditambahkan.');
      closeModal('modal-menu');
      loadMenusAndCategories();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Addon form
  document.getElementById('addon-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const menuId = document.getElementById('addon-menu-id').value;
    const name = document.getElementById('addon-name').value.trim();
    const price = Number(document.getElementById('addon-price').value);
    try {
      await apiFetch(`/api/admin/menus/${menuId}/addons`, {
        method: 'POST',
        body: JSON.stringify({ name, price }),
      });
      showToast('Add-on berhasil ditambahkan.');
      document.getElementById('addon-name').value = '';
      document.getElementById('addon-price').value = '';
      await loadMenusAndCategories();
      const updatedMenu = state.menus.find((m) => m.id === Number(menuId));
      if (updatedMenu) renderModalAddonsList(updatedMenu);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Category form
  document.getElementById('btn-cancel-cat').addEventListener('click', resetCategoryForm);
  document.getElementById('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('cat-id').value;
    const payload = {
      name: document.getElementById('cat-name').value.trim(),
      slug: document.getElementById('cat-slug').value.trim(),
      sort_order: Number(document.getElementById('cat-sort').value) || 0,
      is_active: document.getElementById('cat-active').checked,
    };
    try {
      await apiFetch(id ? `/api/admin/categories/${id}` : '/api/admin/categories', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast(id ? 'Kategori diperbarui.' : 'Kategori baru ditambahkan.');
      resetCategoryForm();
      loadCategories();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Timeslot form
  document.getElementById('btn-cancel-slot').addEventListener('click', resetTimeslotForm);
  document.getElementById('timeslot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('slot-id').value;
    const payload = {
      label: document.getElementById('slot-label').value.trim(),
      arrival_time: document.getElementById('slot-time').value || null,
      sort_order: Number(document.getElementById('slot-sort').value) || 0,
      is_default: document.getElementById('slot-default').checked,
      is_active: document.getElementById('slot-active').checked,
    };
    try {
      await apiFetch(id ? `/api/admin/timeslots/${id}` : '/api/admin/timeslots', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      showToast(id ? 'Jadwal pengantaran diperbarui.' : 'Jadwal baru ditambahkan.');
      resetTimeslotForm();
      loadTimeslots();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Settings form
  document.getElementById('btn-add-badge-row').addEventListener('click', () => addBadgeRow());
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const trust_badges = [...document.querySelectorAll('#trust-badges-editor .badge-row')]
      .map((row) => ({
        label: row.querySelector('.badge-label-input').value.trim(),
        tone: row.querySelector('.badge-tone-select').value,
      }))
      .filter((b) => b.label.length > 0);

    const payload = {
      brand_name: document.getElementById('set-brand-name').value.trim(),
      brand_tagline: document.getElementById('set-brand-tagline').value.trim(),
      whatsapp_number: document.getElementById('set-whatsapp').value.trim(),
      operational_hours: document.getElementById('set-hours').value.trim(),
      address: document.getElementById('set-address').value.trim(),
      footer_copyright: document.getElementById('set-footer').value.trim(),
      hero_headline: document.getElementById('set-headline').value.trim(),
      hero_subheadline: document.getElementById('set-subheadline').value.trim(),
      hero_starting_price_text: document.getElementById('set-start-price').value.trim(),
      hero_min_order_notice: document.getElementById('set-min-notice').value.trim(),
      hero_delivery_promo: document.getElementById('set-delivery-promo').value.trim(),
      trust_badges,
    };

    try {
      await apiFetch('/api/admin/site-settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('Pengaturan website & Hero berhasil disimpan.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Password change form
  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const current_password = document.getElementById('pwd-current').value;
    const new_password = document.getElementById('pwd-new').value;
    try {
      await apiFetch('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({ current_password, new_password }),
      });
      showToast('Kata sandi admin berhasil diperbarui.');
      document.getElementById('pwd-current').value = '';
      document.getElementById('pwd-new').value = '';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Start on Pesanan Masuk
  switchTab('orders');
});
