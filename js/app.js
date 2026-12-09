/**
 * UI Rendering & DOM Lifecycle Segoku Catering (Landing Page)
 */

function formatPhoneDisplay(waNumber) {
  const digits = String(waNumber || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('62')) {
    const local = '0' + digits.slice(2);
    return local.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');
  }
  return digits;
}

/**
 * Terapkan pengaturan situs dinamis (Brand, Hero, Trust Badges, Kontak, Footer)
 */
function applySiteSettings() {
  const { brand, hero } = CATERING_DATA;

  if (brand) {
    document.title = `${brand.name} - Katering Nasi Box, Prasmanan, & Snack Box`;
    const elName = document.getElementById('brand-name-header');
    const elTagline = document.getElementById('brand-tagline-header');
    const elAddress = document.getElementById('contact-address');
    const elHours = document.getElementById('contact-operational-hours');
    const elWaLink = document.getElementById('contact-wa-link');
    const elWaLabel = document.getElementById('contact-wa-label');
    const elFooter = document.getElementById('footer-copyright');

    if (elName) elName.textContent = brand.name;
    if (elTagline && brand.tagline) elTagline.textContent = brand.tagline;
    if (elAddress && brand.address) elAddress.textContent = brand.address;
    if (elHours && brand.operational_hours) elHours.textContent = brand.operational_hours;
    if (elWaLink && brand.whatsapp) {
      const greeting = encodeURIComponent(
        `Halo ${brand.name}, saya ingin tanya info paket katering`
      );
      elWaLink.href = `https://wa.me/${brand.whatsapp}?text=${greeting}`;
    }
    if (elWaLabel && brand.whatsapp) {
      elWaLabel.textContent = `Chat WhatsApp: ${formatPhoneDisplay(brand.whatsapp)}`;
    }
    if (elFooter && brand.footer_copyright) {
      elFooter.textContent = brand.footer_copyright;
    }
  }

  if (hero) {
    const elHeadline = document.getElementById('hero-headline');
    const elSub = document.getElementById('hero-subheadline');
    const elStart = document.getElementById('hero-starting-price');
    const elMin = document.getElementById('hero-min-order');
    const elPromo = document.getElementById('hero-delivery-promo');
    const elBadges = document.getElementById('hero-trust-badges');

    if (elHeadline && hero.headline) elHeadline.textContent = hero.headline;
    if (elSub && hero.subheadline) elSub.textContent = hero.subheadline;
    if (elStart && hero.starting_price_text) elStart.textContent = hero.starting_price_text;
    if (elMin && hero.min_order_notice) elMin.textContent = hero.min_order_notice;
    if (elPromo && hero.delivery_promo) elPromo.textContent = hero.delivery_promo;

    if (elBadges && Array.isArray(hero.trust_badges) && hero.trust_badges.length > 0) {
      const toneMap = {
        emerald: {
          cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          icon: '<svg class="w-3.5 h-3.5 text-emerald-800 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>',
        },
        amber: {
          cls: 'bg-amber-100 text-amber-950 border-amber-300',
          icon: '<svg class="w-3.5 h-3.5 text-amber-900 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>',
        },
        stone: {
          cls: 'bg-stone-100 text-stone-900 border-stone-300',
          icon: '<svg class="w-3.5 h-3.5 text-stone-800 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>',
        },
      };
      elBadges.innerHTML = hero.trust_badges
        .map((badge) => {
          const t = toneMap[badge.tone] || toneMap.stone;
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${t.cls}">${t.icon}${escapeHtml(badge.label)}</span>`;
        })
        .join('');
    }
  }
}

/**
 * Render tab filter kategori dinamis dari DB
 */
function renderCategoryTabs() {
  const container = document.getElementById('category-tabs-container');
  if (!container) return;

  const categories = CATERING_DATA.categories || [{ slug: 'all', name: 'Semua Menu' }];
  container.innerHTML = categories
    .map((cat) => {
      const isActive = cat.slug === window.currentSelectedCategory;
      return `
        <button
          type="button"
          role="tab"
          aria-selected="${isActive ? 'true' : 'false'}"
          data-category="${escapeHtml(cat.slug)}"
          onclick="filterMenu('${escapeHtml(cat.slug)}')"
          class="category-filter-btn whitespace-nowrap px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all touch-target ${
            isActive
              ? 'bg-brand-700 text-white'
              : 'text-culinary-muted hover:text-culinary-dark'
          }"
        >
          ${escapeHtml(cat.name)}
        </button>
      `;
    })
    .join('');
}

/**
 * Isi dropdown slot jam pengantaran dinamis dari DB
 */
function populateDeliveryTimeslots() {
  const select = document.getElementById('input-time');
  if (!select) return;
  const slots = CATERING_DATA.delivery_timeslots || [];
  if (slots.length === 0) return;

  select.innerHTML = slots
    .map(
      (slot) =>
        `<option value="${escapeHtml(slot.label)}" ${slot.is_default ? 'selected' : ''}>${escapeHtml(slot.label)}</option>`
    )
    .join('');
}

/**
 * Render katalog menu dinamis berdasarkan kategori
 */
function renderMenuCatalogue(category = 'all') {
  const container = document.getElementById('menu-grid');
  const emptyState = document.getElementById('menu-empty-state');
  if (!container) return;

  const filteredMenus =
    category === 'all'
      ? CATERING_DATA.menus
      : CATERING_DATA.menus.filter((m) => m.category === category);

  if (!filteredMenus || filteredMenus.length === 0) {
    container.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }

  if (emptyState) emptyState.classList.add('hidden');

  container.innerHTML = filteredMenus
    .map((menu) => {
      const isSelected = String(menu.id) === String(window.currentSelectedMenuId);
      const categoryLabel = getCategoryLabel(menu);

      return `
      <article class="bg-white rounded-2xl border ${
        isSelected ? 'border-brand-700 ring-2 ring-brand-700/20' : 'border-culinary-border'
      } hover:border-culinary-control transition-all flex flex-col overflow-hidden group">
        <div class="relative h-48 w-full bg-stone-100 overflow-hidden">
          <img
            src="${escapeHtml(menu.image_url)}"
            alt="${escapeHtml(menu.name)}"
            loading="lazy"
            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';"
          />
          <span class="absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-bold bg-white/95 text-culinary-dark">
            ${escapeHtml(categoryLabel)}
          </span>
          <span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-md text-xs font-semibold bg-stone-900/85 text-white">
            Min. ${menu.min_order} pax
          </span>
        </div>

        <div class="p-5 sm:p-6 flex-1 flex flex-col justify-between">
          <div>
            <div class="flex items-baseline justify-between gap-2 mb-2">
              <h3 class="font-extrabold text-base sm:text-lg text-culinary-dark leading-snug">
                ${escapeHtml(menu.name)}
              </h3>
            </div>
            <div class="text-brand-800 font-extrabold text-lg sm:text-xl mb-3">
              ${formatRupiah(menu.price)}
              <span class="text-xs font-medium text-culinary-muted">/ pax</span>
            </div>
            <p class="text-xs sm:text-sm text-culinary-muted leading-relaxed line-clamp-3 mb-4">
              ${escapeHtml(menu.description)}
            </p>
          </div>

          <div class="pt-4 border-t border-culinary-border/70 flex items-center justify-between gap-3">
            <span class="text-[11px] text-culinary-muted font-medium">
              ${
                menu.addons && menu.addons.length > 0
                  ? `+${menu.addons.length} opsi add-on`
                  : 'Menu komplit'
              }
            </span>
            <button
              type="button"
              onclick="selectMenuAndScroll('${escapeHtml(menu.id)}')"
              class="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors touch-target ${
                isSelected
                  ? 'bg-emerald-700 text-white'
                  : 'bg-brand-700 hover:bg-brand-800 text-white'
              }">
              ${isSelected ? 'Menu Terpilih' : 'Pilih Menu & Hitung'}
            </button>
          </div>
        </div>
      </article>
    `;
    })
    .join('');
}

function populateMenuDropdown() {
  const select = document.getElementById('select-menu');
  if (!select) return;

  select.innerHTML = CATERING_DATA.menus
    .map(
      (menu) =>
        `<option value="${escapeHtml(menu.id)}">${escapeHtml(menu.name)} - ${formatRupiah(
          menu.price
        )} / pax (Min. ${menu.min_order} pax)</option>`
    )
    .join('');

  if (CATERING_DATA.menus.length > 0) {
    const exists = CATERING_DATA.menus.some(
      (m) => String(m.id) === String(window.currentSelectedMenuId)
    );
    if (!exists) {
      window.currentSelectedMenuId = String(CATERING_DATA.menus[0].id);
    }
    select.value = window.currentSelectedMenuId;
  }
}

function selectMenuAndScroll(menuId) {
  window.currentSelectedMenuId = String(menuId);
  const currentMenu = CATERING_DATA.menus.find((m) => String(m.id) === String(menuId));
  const paxInput = document.getElementById('input-pax');

  if (currentMenu && window.currentPax < currentMenu.min_order) {
    window.currentPax = currentMenu.min_order;
    if (paxInput) paxInput.value = window.currentPax;
  }

  window.selectedAddonIds.clear();
  populateMenuDropdown();
  renderAddons();
  recalculate();
  renderMenuCatalogue(window.currentSelectedCategory);

  const calcEl = document.getElementById('kalkulator');
  if (calcEl) {
    calcEl.scrollIntoView({ behavior: 'smooth' });
  }
}

function filterMenu(category) {
  window.currentSelectedCategory = category;
  renderCategoryTabs();
  renderMenuCatalogue(category);
}

async function initLandingPage() {
  const errBanner = document.getElementById('catalog-error-banner');
  if (errBanner) errBanner.classList.add('hidden');

  try {
    await loadCateringDataFromApi();
  } catch (err) {
    console.warn('[Segoku] Menggunakan data fallback lokal:', err.message);
    if (errBanner && window.location.protocol !== 'file:') {
      errBanner.classList.remove('hidden');
    }
  }

  applySiteSettings();
  renderCategoryTabs();
  populateDeliveryTimeslots();
  populateMenuDropdown();
  renderMenuCatalogue('all');
  renderAddons();
  recalculate();
}

document.addEventListener('DOMContentLoaded', () => {
  const dateInput = document.getElementById('input-date');
  if (dateInput) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    dateInput.min = `${yyyy}-${mm}-${dd}`;
    dateInput.value = `${yyyy}-${mm}-${dd}`;
  }

  const selectMenu = document.getElementById('select-menu');
  if (selectMenu) {
    selectMenu.addEventListener('change', (e) => {
      window.currentSelectedMenuId = String(e.target.value);
      window.selectedAddonIds.clear();
      const selected = CATERING_DATA.menus.find(
        (m) => String(m.id) === String(window.currentSelectedMenuId)
      );
      const paxInput = document.getElementById('input-pax');
      if (selected && paxInput && parseInt(paxInput.value, 10) < selected.min_order) {
        paxInput.value = selected.min_order;
      }
      renderAddons();
      recalculate();
      renderMenuCatalogue(window.currentSelectedCategory);
    });
  }

  const paxInput = document.getElementById('input-pax');
  if (paxInput) {
    paxInput.addEventListener('input', () => recalculate());
  }

  const btnMinusOne = document.getElementById('btn-minus-one');
  if (btnMinusOne) {
    btnMinusOne.addEventListener('click', () => {
      const currentMenu = CATERING_DATA.menus.find(
        (m) => String(m.id) === String(window.currentSelectedMenuId)
      );
      const min = currentMenu ? currentMenu.min_order : 1;
      if (paxInput && parseInt(paxInput.value, 10) > min) {
        paxInput.value = parseInt(paxInput.value, 10) - 1;
        recalculate();
      }
    });
  }

  const btnPlusOne = document.getElementById('btn-plus-one');
  if (btnPlusOne) {
    btnPlusOne.addEventListener('click', () => {
      if (paxInput) {
        paxInput.value = (parseInt(paxInput.value, 10) || 0) + 1;
        recalculate();
      }
    });
  }

  const btnDecreasePax = document.getElementById('btn-decrease-pax');
  if (btnDecreasePax) {
    btnDecreasePax.addEventListener('click', () => {
      const currentMenu = CATERING_DATA.menus.find(
        (m) => String(m.id) === String(window.currentSelectedMenuId)
      );
      const min = currentMenu ? currentMenu.min_order : 1;
      if (paxInput) {
        const currentVal = parseInt(paxInput.value, 10) || min;
        paxInput.value = Math.max(min, currentVal - 5);
        recalculate();
      }
    });
  }

  const btnIncreasePax = document.getElementById('btn-increase-pax');
  if (btnIncreasePax) {
    btnIncreasePax.addEventListener('click', () => {
      if (paxInput) {
        paxInput.value = (parseInt(paxInput.value, 10) || 0) + 5;
        recalculate();
      }
    });
  }

  const btnWhatsApp = document.getElementById('btn-whatsapp-order');
  if (btnWhatsApp) {
    btnWhatsApp.addEventListener('click', handleWhatsAppOrder);
  }

  const btnRetryCatalog = document.getElementById('btn-retry-catalog');
  if (btnRetryCatalog) {
    btnRetryCatalog.addEventListener('click', () => {
      const grid = document.getElementById('menu-grid');
      if (grid) {
        grid.innerHTML =
          '<div class="col-span-full py-12 text-center text-culinary-muted"><div class="inline-block w-8 h-8 border-4 border-brand-700 border-t-transparent rounded-full animate-spin mb-3" aria-hidden="true"></div><p class="text-sm font-medium">Memuat ulang katalog menu...</p></div>';
      }
      initLandingPage();
    });
  }

  initLandingPage();
});

window.renderMenuCatalogue = renderMenuCatalogue;
window.populateMenuDropdown = populateMenuDropdown;
window.selectMenuAndScroll = selectMenuAndScroll;
window.filterMenu = filterMenu;
