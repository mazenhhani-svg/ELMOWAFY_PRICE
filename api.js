const API = {
  getBaseUrl() {
    const saved = localStorage.getItem('pph_api_url');
    return (saved || CONFIG.API_URL || '').trim();
  },

  async ping() {
    const base = this.getBaseUrl();
    if (!base || base.includes('PASTE_YOUR_')) {
      throw new Error('لم يتم ضبط رابط API بعد');
    }
    const res = await fetch(base, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  async searchProducts(query) {
    const base = this.getBaseUrl();
    const url = `${base}?action=search&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  async getHistory(barcode) {
    const base = this.getBaseUrl();
    const url = `${base}?action=history&barcode=${encodeURIComponent(barcode)}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  async postAction(payload) {
    const base = this.getBaseUrl();
    const res = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  updatePrice(data) {
    return this.postAction({ action: 'updatePrice', ...data });
  },

  addProduct(data) {
    return this.postAction({ action: 'addProduct', ...data });
  }
};