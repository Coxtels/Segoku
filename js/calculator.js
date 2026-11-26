/**
 * State & Logika Kalkulator Pesanan Katering Segoku
 */

window.currentSelectedCategory = 'all';
window.currentSelectedMenuId = CATERING_DATA.menus[0] ? String(CATERING_DATA.menus[0].id) : '';
window.currentPax = 25;
window.selectedAddonIds = new Set();

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRupiah(amount) {
  return 'Rp ' + Number(amount || 0).toLocaleString('id-ID');
}

function getCurrentMenu() {
  if (!CATERING_DATA.menus || CATERING_DATA.menus.length === 0) return null;
  return (
    CATERING_DATA.menus.find((m) => String(m.id) === String(window.currentSelectedMenuId)) ||
    CATERING_DATA.menus[0]
  );
}

function getCategoryLabel(menu) {
  if (!menu) return '';
  if (menu.category_name) return menu.category_name;
  const found = (CATERING_DATA.categories || []).find((c) => c.slug === menu.category);
  return found ? found.name : menu.category;
}

function showOrderFeedback(type, htmlContent) {
  const box = document.getElementById('order-feedback-box');
  if (!box) return;
  box.classList.remove(
    'hidden',
    'bg-rose-50',
    'border-rose-200',
    'text-rose-900',
    'bg-emerald-50',
    'border-emerald-200',
    'text-emerald-950',
    'border'
  );
  if (type === 'error') {
    box.classList.add('border', 'bg-rose-50', 'border-rose-200', 'text-rose-900');
  } else {
    box.classList.add('border', 'bg-emerald-50', 'border-emerald-200', 'text-emerald-950');
  }
  box.innerHTML = htmlContent;
}

function clearOrderFeedback() {
  const box = document.getElementById('order-feedback-box');
  if (!box) return;
  box.classList.add('hidden');
  box.innerHTML = '';
}

function renderAddons() {
  const container = document.getElementById('addons-container');
  if (!container) return;

  const currentMenu = getCurrentMenu();
  if (!currentMenu || !currentMenu.addons || currentMenu.addons.length === 0) {
    container.innerHTML =
      '<p class="text-xs text-culinary-muted italic">Paket ini sudah lengkap, tidak memerlukan add-ons khusus.</p>';
    return;
  }

  container.innerHTML = currentMenu.addons
    .map((addon) => {
      const addonKey = String(addon.id);
      const isChecked = window.selectedAddonIds.has(addonKey);
      return `
      <label class="flex items-center justify-between p-3 rounded-xl border ${
        isChecked ? 'border-brand-700 bg-brand-50/50' : 'border-culinary-control/75 bg-white'
      } hover:bg-stone-50 cursor-pointer transition-colors touch-target">
        <div class="flex items-center gap-3">
          <input
            type="checkbox"
            value="${escapeHtml(addonKey)}"
            ${isChecked ? 'checked' : ''}
            onchange="toggleAddon('${escapeHtml(addonKey)}')"
            class="w-4 h-4 rounded text-brand-700 focus:ring-brand-700 border-culinary-control"
          />
          <span class="text-sm font-medium text-culinary-dark">${escapeHtml(addon.name)}</span>
        </div>
        <span class="text-xs font-bold text-brand-800">+${formatRupiah(addon.price)} / pax</span>
      </label>
    `;
    })
    .join('');
}

function toggleAddon(addonId) {
  const key = String(addonId);
  if (window.selectedAddonIds.has(key)) {
    window.selectedAddonIds.delete(key);
  } else {
    window.selectedAddonIds.add(key);
  }
  renderAddons();
  recalculate();
}

function recalculate() {
  const currentMenu = getCurrentMenu();
  if (!currentMenu) return;

  window.currentSelectedMenuId = String(currentMenu.id);
  const paxInput = document.getElementById('input-pax');
  const errorMsg = document.getElementById('pax-error-msg');
  const badgeMinOrder = document.getElementById('badge-min-order');
  const hintText = document.getElementById('menu-hint-text');

  if (paxInput) paxInput.min = currentMenu.min_order;
  if (badgeMinOrder) badgeMinOrder.textContent = `Minimal ${currentMenu.min_order} pax`;
  if (hintText) hintText.textContent = currentMenu.description;

  let pax = parseInt(paxInput ? paxInput.value : window.currentPax, 10);
  if (isNaN(pax) || pax <= 0) {
    pax = currentMenu.min_order;
  }

  if (pax < currentMenu.min_order) {
    if (errorMsg) {
      errorMsg.classList.remove('hidden');
      errorMsg.querySelector('span').textContent = `Minimum pemesanan untuk paket ini adalah ${currentMenu.min_order} pax.`;
    }
  } else if (errorMsg) {
    errorMsg.classList.add('hidden');
  }

  window.currentPax = pax;

  const menuSubtotal = currentMenu.price * pax;
  let totalAddonsPerPax = 0;
  const addonsBreakdownEl = document.getElementById('summary-addons-list');
  let addonsHtml = '';

  if (currentMenu.addons && currentMenu.addons.length > 0) {
    currentMenu.addons.forEach((addon) => {
      if (window.selectedAddonIds.has(String(addon.id))) {
        totalAddonsPerPax += addon.price;
        const addonSubtotal = addon.price * pax;
        addonsHtml += `
          <div class="flex items-center justify-between text-culinary-muted">
            <span>+ ${escapeHtml(addon.name)} (${pax} x ${formatRupiah(addon.price)})</span>
            <span class="font-medium text-culinary-dark">${formatRupiah(addonSubtotal)}</span>
          </div>
        `;
      }
    });
  }

  if (addonsBreakdownEl) {
    addonsBreakdownEl.innerHTML =
      addonsHtml || '<div class="text-culinary-muted italic">Tidak ada add-ons dipilih</div>';
  }

  const totalAddonsSubtotal = totalAddonsPerPax * pax;
  const perPaxTotal = currentMenu.price + totalAddonsPerPax;
  const grandTotal = menuSubtotal + totalAddonsSubtotal;

  const summaryPaxBadge = document.getElementById('summary-pax-badge');
  const summaryMenuName = document.getElementById('summary-menu-name');
  const summaryMenuUnitPrice = document.getElementById('summary-menu-unit-price');
  const summaryMenuSubtotal = document.getElementById('summary-menu-subtotal');
  const summaryPerPaxTotal = document.getElementById('summary-per-pax-total');
  const summaryGrandTotal = document.getElementById('summary-grand-total');

  if (summaryPaxBadge) summaryPaxBadge.textContent = `${pax} Pax`;
  if (summaryMenuName) summaryMenuName.textContent = currentMenu.name;
  if (summaryMenuUnitPrice)
    summaryMenuUnitPrice.textContent = `${pax} x ${formatRupiah(currentMenu.price)}`;
  if (summaryMenuSubtotal) summaryMenuSubtotal.textContent = formatRupiah(menuSubtotal);
  if (summaryPerPaxTotal) summaryPerPaxTotal.textContent = `${formatRupiah(perPaxTotal)} / pax`;
  if (summaryGrandTotal) summaryGrandTotal.textContent = formatRupiah(grandTotal);

  const mobileTotalPrice = document.getElementById('mobile-total-price');
  const mobilePaxInfo = document.getElementById('mobile-pax-info');
  if (mobileTotalPrice) mobileTotalPrice.textContent = formatRupiah(grandTotal);
  if (mobilePaxInfo)
    mobilePaxInfo.textContent = `${pax} Pax - ${currentMenu.name.split(' ')[0]}...`;
}

/**
 * Simpan pesanan ke PostgreSQL (POST /api/orders) lalu arahkan langsung ke WhatsApp
 * dengan menyertakan kode pesanan (order_code).
 */
async function handleWhatsAppOrder() {
  clearOrderFeedback();

  const currentMenu = getCurrentMenu();
  if (!currentMenu) {
    showOrderFeedback('error', '<strong>Menu belum tersedia.</strong> Silakan muat ulang halaman.');
    return;
  }

  const nameInput = document.getElementById('input-customer-name');
  const phoneInput = document.getElementById('input-customer-phone');
  const paxInput = document.getElementById('input-pax');
  const dateInput = document.getElementById('input-date');
  const timeInput = document.getElementById('input-time');
  const addressInput = document.getElementById('input-address');
  const notesInput = document.getElementById('input-notes');
  const btnWhatsApp = document.getElementById('btn-whatsapp-order');

  const pax = parseInt(paxInput ? paxInput.value : window.currentPax, 10);
  if (isNaN(pax) || pax < currentMenu.min_order) {
    showOrderFeedback(
      'error',
      `Jumlah porsi minimal untuk paket ini adalah <strong>${currentMenu.min_order} pax</strong>.`
    );
    if (paxInput) {
      paxInput.value = currentMenu.min_order;
      paxInput.focus();
      recalculate();
    }
    return;
  }

  const customerName = nameInput ? nameInput.value.trim() : '';
  if (customerName.length < 2) {
    showOrderFeedback('error', 'Mohon isi <strong>Nama Pemesan atau Instansi</strong> Anda.');
    if (nameInput) nameInput.focus();
    return;
  }

  const customerPhoneRaw = phoneInput ? phoneInput.value.trim() : '';
  const phoneDigits = customerPhoneRaw.replace(/[^0-9]/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 16) {
    showOrderFeedback(
      'error',
      'Mohon isi <strong>Nomor WhatsApp Aktif</strong> yang valid (10-16 digit angka).'
    );
    if (phoneInput) phoneInput.focus();
    return;
  }

  const dateVal = dateInput ? dateInput.value.trim() : '';
  if (!dateVal) {
    showOrderFeedback('error', 'Mohon pilih <strong>Tanggal Acara</strong> Anda terlebih dahulu.');
    if (dateInput) dateInput.focus();
    return;
  }

  const addressVal = addressInput ? addressInput.value.trim() : '';
  if (addressVal.length < 8) {
    showOrderFeedback(
      'error',
      'Mohon lengkapi <strong>Alamat Pengiriman</strong> (minimal nama gedung/jalan & patokan).'
    );
    if (addressInput) addressInput.focus();
    return;
  }

  const timeVal = timeInput ? timeInput.value : '11.30 WIB (Makan Siang)';
  const notesVal = notesInput ? notesInput.value.trim() : '';
  const selectedAddons = (currentMenu.addons || []).filter((addon) =>
    window.selectedAddonIds.has(String(addon.id))
  );

  // Simpan pesanan ke backend terlebih dahulu agar tercatat di db_segoku
  const originalBtnHtml = btnWhatsApp ? btnWhatsApp.innerHTML : '';
  if (btnWhatsApp) {
    btnWhatsApp.disabled = true;
    btnWhatsApp.classList.add('opacity-75', 'cursor-wait');
    btnWhatsApp.innerHTML = '<span>Menyimpan pesanan...</span>';
  }

  let orderCode = '';
  let finalMenuSubtotal = currentMenu.price * pax;
  let finalAddonsSubtotal = selectedAddons.reduce((sum, a) => sum + a.price * pax, 0);
  let finalGrandTotal = finalMenuSubtotal + finalAddonsSubtotal;

  try {
    if (window.location.protocol !== 'file:') {
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          menu_id: Number(currentMenu.id),
          pax,
          addon_ids: selectedAddons.map((a) => Number(a.id)),
          event_date: dateVal,
          delivery_time: timeVal,
          delivery_address: addressVal,
          notes: notesVal,
          customer_name: customerName,
          customer_phone: customerPhoneRaw,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Gagal menyimpan pesanan. Silakan periksa kembali isian Anda.');
      }

      orderCode = data.order_code || '';
      finalMenuSubtotal = data.menu_subtotal ?? finalMenuSubtotal;
      finalAddonsSubtotal = data.addons_subtotal ?? finalAddonsSubtotal;
      finalGrandTotal = data.grand_total ?? finalGrandTotal;
    }
  } catch (err) {
    showOrderFeedback('error', `<strong>Gagal memproses pesanan:</strong> ${escapeHtml(err.message)}`);
    if (btnWhatsApp) {
      btnWhatsApp.disabled = false;
      btnWhatsApp.classList.remove('opacity-75', 'cursor-wait');
      btnWhatsApp.innerHTML = originalBtnHtml;
    }
    return;
  }

  let formattedDate = dateVal;
  try {
    const d = new Date(`${dateVal}T00:00:00`);
    formattedDate = d.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    formattedDate = dateVal;
  }

  let addonsListText = '';
  selectedAddons.forEach((addon) => {
    const sub = addon.price * pax;
    addonsListText += `  • ${addon.name} (${pax} x ${formatRupiah(addon.price)} = ${formatRupiah(sub)})\n`;
  });

  let message = `Halo ${CATERING_DATA.brand.name}, saya ingin memesan katering dengan rincian berikut:\n\n`;
  if (orderCode) {
    message += `*KODE PESANAN: ${orderCode}*\n\n`;
  }
  message += `*DATA PEMESAN:*\n`;
  message += `• Nama / Instansi: ${customerName}\n`;
  message += `• No. WhatsApp: ${customerPhoneRaw}\n\n`;

  message += `*RINCIAN PESANAN:*\n`;
  message += `• Paket Menu: ${currentMenu.name}\n`;
  message += `• Kategori: ${getCategoryLabel(currentMenu)}\n`;
  message += `• Jumlah Porsi: ${pax} Pax (${formatRupiah(currentMenu.price)} / pax)\n`;
  if (addonsListText) {
    message += `• Menu Tambahan (Add-ons):\n${addonsListText}`;
  } else {
    message += `• Menu Tambahan (Add-ons): Tidak ada\n`;
  }

  message += `\n*JADWAL & PENGIRIMAN:*\n`;
  message += `• Tanggal Acara: ${formattedDate}\n`;
  message += `• Waktu Tiba: ${timeVal}\n`;
  message += `• Alamat Pengiriman: ${addressVal}\n`;
  message += `• Catatan Khusus: ${notesVal || '-'}\n\n`;

  message += `*RINGKASAN BIAYA:*\n`;
  message += `• Subtotal Menu: ${formatRupiah(finalMenuSubtotal)}\n`;
  if (finalAddonsSubtotal > 0) {
    message += `• Subtotal Add-ons: ${formatRupiah(finalAddonsSubtotal)}\n`;
  }
  message += `• *Estimasi Total: ${formatRupiah(finalGrandTotal)}*\n\n`;
  message += `Mohon konfirmasi ketersediaan slot dapur dan info invoice pemesanan. Terima kasih!`;

  const encodedMessage = encodeURIComponent(message);
  const whatsappUrl = `https://wa.me/${CATERING_DATA.brand.whatsapp}?text=${encodedMessage}`;

  showOrderFeedback(
    'success',
    `<div class="space-y-2">
      <p class="font-bold">Pesanan tercatat${orderCode ? ` dengan kode <span class="underline">${escapeHtml(orderCode)}</span>` : ''}.</p>
      <p>Jika jendela WhatsApp tidak terbuka otomatis, klik tombol di bawah:</p>
      <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer"
         class="inline-flex items-center justify-center px-3.5 py-2 rounded-lg font-bold bg-wa hover:bg-wa-hover text-white transition-colors touch-target">
        Buka Chat WhatsApp Sekarang
      </a>
    </div>`
  );

  if (btnWhatsApp) {
    btnWhatsApp.disabled = false;
    btnWhatsApp.classList.remove('opacity-75', 'cursor-wait');
    btnWhatsApp.innerHTML = originalBtnHtml;
  }

  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
}

window.escapeHtml = escapeHtml;
window.formatRupiah = formatRupiah;
window.getCategoryLabel = getCategoryLabel;
window.renderAddons = renderAddons;
window.toggleAddon = toggleAddon;
window.recalculate = recalculate;
window.handleWhatsAppOrder = handleWhatsAppOrder;
