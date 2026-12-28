class BarcodeScanner {
  constructor(elementId, onScanSuccess) {
    this.elementId = elementId;
    this.onScanSuccess = onScanSuccess;
    this.scanner = null;
    this.isRunning = false;
    this.lastCode = '';
    this.lastScanTime = 0;
  }

  getScanConfig() {
    const container = document.getElementById(this.elementId);
    const availableWidth = container?.clientWidth || window.innerWidth || 360;
    const isMobile = window.innerWidth <= 680;
    const boxWidth = Math.min(280, Math.max(190, availableWidth - 48));
    const boxHeight = Math.round(boxWidth * 0.52);

    return {
      fps: isMobile ? 10 : 12,
      qrbox: { width: boxWidth, height: boxHeight },
      aspectRatio: isMobile ? 1.33 : 1.77
    };
  }

  async start() {
    if (this.isRunning) return;
    if (typeof Html5Qrcode === 'undefined') {
      throw new Error('تعذر تحميل مكتبة المسح الضوئي');
    }

    this.scanner = new Html5Qrcode(this.elementId);
    const scanConfig = this.getScanConfig();

    await this.scanner.start(
      { facingMode: 'environment' },
      scanConfig,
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
      this.scanner = null;
      this.isRunning = false;
    }
  }
}