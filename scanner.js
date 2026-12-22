class BarcodeScanner {
  constructor(elementId, onScanSuccess) {
    this.elementId = elementId;
    this.onScanSuccess = onScanSuccess;
    this.scanner = null;
    this.isRunning = false;
    this.lastCode = '';
    this.lastScanTime = 0;
  }

  async start() {
    if (this.isRunning) return;
    if (typeof Html5Qrcode === 'undefined') {
      throw new Error('تعذر تحميل مكتبة المسح الضوئي');
    }

    this.scanner = new Html5Qrcode(this.elementId);
    await this.scanner.start(
      { facingMode: 'environment' },
      { fps: 12, qrbox: { width: 280, height: 140 }, aspectRatio: 1.77 },
      (decodedText) => {
        const code = decodedText.trim();
        const now = Date.now();
        if (code === this.lastCode && now - this.lastScanTime < 2200) return;
        this.lastCode = code;
        this.lastScanTime = now;
        this.onScanSuccess(code);
      },
      () => {}
    );
    this.isRunning = true;
  }

  async stop() {
    if (!this.scanner || !this.isRunning) return;
    try {
      await this.scanner.stop();
      await this.scanner.clear();
    } finally {
      this.isRunning = false;
    }
  }
}