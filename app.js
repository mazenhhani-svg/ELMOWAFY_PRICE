const STORAGE_KEYS = {
  RECENT: 'pph_recent_searches',
  CACHE: 'pph_search_cache',
  THEME: 'pph_theme',
  API_URL: 'pph_api_url',
  CURRENCY: 'pph_currency',
  CACHE_TTL: 'pph_cache_ttl_min'
};

const state = {
  currentProduct: null,
  historyLoadedFor: null,
  isBusy: false
};

const $ = (id) => document.getElementById(id);

function getCurrency() {
  return localStorage.getItem(STORAGE_KEYS.CURRENCY) || CONFIG.CURRENCY;
}

function getCacheTtlMs() {
  const saved = localStorage.getItem(STORAGE_KEYS.CACHE_TTL);
  if (saved === null) return CONFIG.CACHE_TTL_MS;
  return Math.max(0, Number(saved)) * 60 * 1000;
}

function formatPrice(value) {
  return `${Number(value).toFixed(2)} ${getCurrency()}`;
}

function formatDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('ar-EG');
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  $('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function setApiStatus(mode, text) {
  const pill = $('apiStatus');
  pill.className = `status-pill status-${mode}`;
  pill.lastElementChild.textContent = text;
}

// --- الكاش المحلي ---
function readCache(query) {
  const ttl = getCacheTtlMs();
  if (!ttl) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHE) || '{}');
    const entry = raw[query.toLowerCase()];
    if (!entry || Date.now() - entry.ts > ttl) return null;
    return entry.data;
  } catch {
    return null;
  }
}

function writeCache(query, data) {
  const ttl = getCacheTtlMs();
  if (!ttl) return;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHE) || '{}');
    raw[query.toLowerCase()] = { ts: Date.now(), data };
    localStorage.setItem(STORAGE_KEYS.CACHE, JSON.stringify(raw));
    updateCacheKpi();
  } catch {}
}

function clearCache() {
  localStorage.removeItem(STORAGE_KEYS.CACHE);
  updateCacheKpi();
  toast('تم تفريغ الكاش المحلي', 'success');
}

function updateCacheKpi() {
  const ttl = getCacheTtlMs();
  if (!ttl) {
    $('kpiCache').textContent = 'معطّل';
    return;
  }
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHE) || '{}');
  const count = Object.keys(raw).length;
  $('kpiCache').textContent = count ? `${count} عنصر` : 'فارغ';
}

// --- سجل البحث السريع ---
function pushRecentSearch(query) {
  const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECENT) || '[]');
  const next = [query, ...list.filter((x) => x !== query)].slice(0, 6);
  localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(next));
  renderRecentSearches();
}

function renderRecentSearches() {
  const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECENT) || '[]');
  $('recentSearches').innerHTML = list
    .map((q) => `<button type="button" class="chip" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
    .join('');
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// --- البحث وعرض الصنف ---
async function performSearch(query, { forceNetwork = false } = {}) {
  const q = query.trim();
  if (!q || state.isBusy) return;

  state.isBusy = true;
  $('resultsSection').classList.add('hidden');

  try {
    let items = !forceNetwork ? readCache(q) : null;
    if (!items) {
      setApiStatus('busy', 'جاري الاستعلام...');
      const res = await API.searchProducts(q);
      if (!res.success) throw new Error(res.message || 'فشل الاستعلام');
      items = res.data || [];
      writeCache(q, items);
      setApiStatus('online', 'متصل');
    }

    pushRecentSearch(q);

    if (!items.length) {
      $('productCard').classList.add('hidden');
      $('emptyState').classList.remove('hidden');
      toast('لم يتم العثور على صنف مطابق', 'error');
      return;
    }

    if (items.length === 1) {
      selectProduct(items[0]);
    } else {
      renderResults(items);
    }
  } catch (err) {
    setApiStatus('offline', 'خطأ اتصال');
    toast(err.message, 'error');
  } finally {
    state.isBusy = false;
  }
}

function renderResults(items) {
  $('resultsCount').textContent = items.length;
  $('resultsList').innerHTML = items
    .map(
      (item) => `
      <button type="button" class="result-row" data-barcode="${escapeHtml(item.barcode)}">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml(item.barcode)}</small>
        </div>
        <span class="result-price">${formatPrice(item.current_price)}</span>
      </button>
    `
    )
    .join('');

  $('resultsList').querySelectorAll('.result-row').forEach((btn, idx) => {
    btn.addEventListener('click', () => selectProduct(items[idx]));
  });
  $('resultsSection').classList.remove('hidden');
}

function selectProduct(product) {
  state.currentProduct = product;
  state.historyLoadedFor = null;

  $('emptyState').classList.add('hidden');
  $('productCard').classList.remove('hidden');

  $('productBarcode').textContent = product.barcode;
  $('productName').textContent = product.name;
  $('productPrice').textContent = formatPrice(product.current_price);
  $('productUpdated').textContent = formatDate(product.last_updated);
  $('kpiPrice').textContent = formatPrice(product.current_price);
  $('kpiHistoryCount').textContent = '—';

  $('historyBox').classList.add('hidden');
  $('historyList').innerHTML = '';
}

async function loadHistory(barcode) {
  $('historyList').innerHTML = '<p class="muted">جاري تحميل السجل...</p>';
  try {
    const res = await API.getHistory(barcode);
    if (!res.success) throw new Error(res.message);
    const rows = res.data || [];
    $('kpiHistoryCount').textContent = rows.length;

    if (!rows.length) {
      $('historyList').innerHTML = '<p class="muted">لا توجد تعديلات سابقة لهذا الصنف.</p>';
      return;
    }

    $('historyList').innerHTML = rows
      .map((r) => {
        const diff = Number(r.new_price) - Number(r.old_price);
        const cls = diff >= 0 ? 'up' : 'down';
        const sign = diff >= 0 ? '+' : '';
        return `
          <div class="history-item">
            <div>
              <strong>${formatPrice(r.old_price)} ← ${formatPrice(r.new_price)}</strong>
              <span class="delta ${cls}">${sign}${diff.toFixed(2)}</span>
              <p class="muted">${escapeHtml(r.note || 'بدون ملاحظة')}</p>
            </div>
            <span class="muted">${formatDate(r.changed_at)}</span>
          </div>
        `;
      })
      .join('');
    state.historyLoadedFor = barcode;
  } catch (err) {
    $('historyList').innerHTML = `<p class="error-text">${escapeHtml(err.message)}</p>`;
  }
}

// --- الماسح ---
const scanner = new BarcodeScanner('qr-reader', async (code) => {
  $('searchInput').value = code;
  await closeScanner();
  await performSearch(code, { forceNetwork: true });
});

async function openScanner() {
  $('scannerSection').classList.remove('hidden');
  try {
    await scanner.start();
  } catch (err) {
    $('scannerSection').classList.add('hidden');
    toast(`الكاميرا غير متاحة: ${err.message}`, 'error');
  }
}

async function closeScanner() {
  await scanner.stop();
  $('scannerSection').classList.add('hidden');
}

// --- نافذة التعديل ---
function updateDeltaPreview() {
  const p = state.currentProduct;
  if (!p) return;
  const oldVal = Number(p.current_price);
  const newVal = Number($('modalNewPrice').value);
  if (!oldVal || Number.isNaN(newVal)) {
    $('modalDelta').textContent = '0.0%';
    return;
  }
  const pct = ((newVal - oldVal) / oldVal) * 100;
  $('modalDelta').textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function openEditModal() {
  const p = state.currentProduct;
  if (!p) return;
  $('modalProductMeta').textContent = `${p.name} • ${p.barcode}`;
  $('modalOldPrice').value = formatPrice(p.current_price);
  $('modalNewPrice').value = p.current_price;
  $('modalNote').value = '';
  $('modalPin').value = '';
  updateDeltaPreview();
  $('editModal').classList.remove('hidden');
  $('modalNewPrice').focus();
}

// --- التبويبات والإعدادات ---
function initTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });
}

function loadSettingsForm() {
  $('settingApiUrl').value = API.getBaseUrl();
  $('settingCurrency').value = getCurrency();
  $('settingCacheTtl').value = Math.round(getCacheTtlMs() / 60000);
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  document.body.dataset.theme = saved;
  $('themeToggleBtn').addEventListener('click', () => {
    const next = document.body.dataset.theme === 'light' ? 'dark' : 'light';
    document.body.dataset.theme = next;
    localStorage.setItem(STORAGE_KEYS.THEME, next);
  });
}

// --- ربط الأحداث ---
$('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  performSearch($('searchInput').value);
});

$('clearSearchBtn').addEventListener('click', () => {
  $('searchInput').value = '';
  $('resultsSection').classList.add('hidden');
  $('searchInput').focus();
});

$('recentSearches').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  $('searchInput').value = chip.dataset.q;
  performSearch(chip.dataset.q);
});

$('copyBarcodeBtn').addEventListener('click', async () => {
  if (!state.currentProduct) return;
  await navigator.clipboard?.writeText(state.currentProduct.barcode);
  toast('تم نسخ كود الباركود', 'success');
});

$('refreshProductBtn').addEventListener('click', () => {
  if (state.currentProduct) performSearch(state.currentProduct.barcode, { forceNetwork: true });
});

$('toggleScannerBtn').addEventListener('click', openScanner);
$('closeScannerBtn').addEventListener('click', closeScanner);

$('toggleHistoryBtn').addEventListener('click', async () => {
  if (!state.currentProduct) return;
  const box = $('historyBox');
  const opening = box.classList.contains('hidden');
  box.classList.toggle('hidden', !opening);
  if (opening && state.historyLoadedFor !== state.currentProduct.barcode) {
    await loadHistory(state.currentProduct.barcode);
  }
});

$('openEditPriceBtn').addEventListener('click', openEditModal);
$('closeModalBtn').addEventListener('click', () => $('editModal').classList.add('hidden'));
$('cancelModalBtn').addEventListener('click', () => $('editModal').classList.add('hidden'));
$('modalNewPrice').addEventListener('input', updateDeltaPreview);

$('editPriceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = state.currentProduct;
  if (!p) return;

  try {
    setApiStatus('busy', 'جاري الحفظ...');
    const res = await API.updatePrice({
      barcode: p.barcode,
      newPrice: Number($('modalNewPrice').value),
      note: $('modalNote').value.trim(),
      pin: $('modalPin').value.trim()
    });
    if (!res.success) throw new Error(res.message);

    localStorage.removeItem(STORAGE_KEYS.CACHE);
    updateCacheKpi();
    selectProduct({
      ...p,
      current_price: res.data.current_price,
      last_updated: res.data.last_updated
    });
    $('editModal').classList.add('hidden');
    setApiStatus('online', 'متصل');
    toast('تم اعتماد السعر الجديد وحفظ السجل', 'success');
  } catch (err) {
    setApiStatus('offline', 'خطأ');
    toast(err.message, 'error');
  }
});

$('addProductForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await API.addProduct({
      barcode: $('newBarcode').value.trim(),
      name: $('newName').value.trim(),
      price: Number($('newPrice').value),
      pin: $('newPin').value.trim()
    });
    if (!res.success) throw new Error(res.message);
    localStorage.removeItem(STORAGE_KEYS.CACHE);
    updateCacheKpi();
    $('addProductForm').reset();
    toast('تم إضافة الصنف بنجاح', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('settingsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  localStorage.setItem(STORAGE_KEYS.API_URL, $('settingApiUrl').value.trim());
  localStorage.setItem(STORAGE_KEYS.CURRENCY, $('settingCurrency').value.trim() || 'ج.م');
  localStorage.setItem(STORAGE_KEYS.CACHE_TTL, String(Math.max(0, Number($('settingCacheTtl').value))));
  updateCacheKpi();
  toast('تم حفظ الإعدادات', 'success');
});

$('testApiBtn').addEventListener('click', async () => {
  try {
    setApiStatus('busy', 'اختبار...');
    const res = await API.ping();
    if (!res.success) throw new Error(res.message);
    setApiStatus('online', 'متصل');
    toast('الاتصال بـ Google Apps Script سليم', 'success');
  } catch (err) {
    setApiStatus('offline', 'غير متصل');
    toast(err.message, 'error');
  }
});

$('clearCacheBtn').addEventListener('click', clearCache);

// تهيئة أولية
initTabs();
initTheme();
loadSettingsForm();
renderRecentSearches();
updateCacheKpi();
API.ping()
  .then(() => setApiStatus('online', 'متصل'))
  .catch(() => setApiStatus('idle', 'تحقق من الربط'));