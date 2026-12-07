/* โฆษณา AdMob: ชั้นกลางที่หน้าจอเรียกใช้ ทำงานได้ทั้ง Android (window.AndroidAds จาก MainActivity)
   และ iOS (ปลั๊กอิน @capacitor-community/admob) ในเบราว์เซอร์ทั่วไปจะไม่มีโฆษณาและไม่มีผลอะไร
   รหัสโฆษณาอยู่ที่ monetization.config.json (แอปได้รับผ่าน money-config.js ที่ build/sync สร้างให้) */
window.Ads = (() => {
  'use strict';
  const android = window.AndroidAds;
  const cap = window.Capacitor;
  const iosPlugin = cap && cap.getPlatform && cap.getPlatform() === 'ios' && cap.Plugins && cap.Plugins.AdMob;
  const cfg = (window.MONEY_CONFIG && window.MONEY_CONFIG.ads) || {};
  const LAST = 'tiwphakko-last-interstitial';
  let bannerWanted = true, iosReady = false, iosBannerShown = false, iosInterstitialReady = false, iosPrivacyRequired = false;

  const minGapMs = () => 60000 * (android ? android.interstitialMinMinutes() : (cfg.interstitialMinMinutes || 3));
  const lastShown = () => +(localStorage.getItem(LAST) || 0);

  /* ---------- iOS: ความยินยอม UMP -> ขออนุญาตติดตาม (ATT) -> เริ่มโฆษณา ---------- */
  async function iosStart() {
    if (!iosPlugin || !cfg.enabled) return;
    const A = iosPlugin;
    try {
      let info = await A.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === 'REQUIRED') info = await A.showConsentForm();
      iosPrivacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
      const att = await A.trackingAuthorizationStatus();
      if (att.status === 'notDetermined') await A.requestTrackingAuthorization();
      if (!info.canRequestAds) return;
      await A.initialize();
      iosReady = true;
      A.addListener('bannerAdSizeChanged', s => setBottomSpace(s && s.height ? s.height : 0));
      A.addListener('interstitialAdDismissed', () => { iosInterstitialReady = false; iosPrepareInterstitial(); });
      A.addListener('interstitialAdFailedToShow', () => { iosInterstitialReady = false; iosPrepareInterstitial(); });
      iosPrepareInterstitial();
      applyBanner();
    } catch (e) { /* โฆษณาไม่พร้อมก็ใช้แอปได้ตามปกติ */ }
  }
  async function iosPrepareInterstitial() {
    try { await iosPlugin.prepareInterstitial({ adId: cfg.interstitial }); iosInterstitialReady = true; } catch (e) { iosInterstitialReady = false; }
  }
  function setBottomSpace(px) { document.documentElement.style.setProperty('--ad-space', px + 'px'); }

  async function applyBanner() {
    if (android) { android.setBannerVisible(bannerWanted); return; }
    if (!iosReady) return;
    try {
      if (bannerWanted && !iosBannerShown) {
        await iosPlugin.showBanner({ adId: cfg.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 });
        iosBannerShown = true;
      } else if (bannerWanted) {
        await iosPlugin.resumeBanner();
      } else if (iosBannerShown) {
        await iosPlugin.hideBanner(); setBottomSpace(0);
      }
    } catch (e) {}
  }

  return {
    start() { iosStart(); },
    /** แสดง/ซ่อนแบนเนอร์ท้ายจอ (ซ่อนระหว่างทำข้อสอบจับเวลา) */
    banner(visible) { if (bannerWanted === visible) return; bannerWanted = visible; applyBanner(); },
    /** โฆษณาเต็มจอหนึ่งครั้ง (เรียกหลังเปิดหน้าผลคะแนน) เว้นระยะอย่างน้อยตามที่ตั้งไว้ใน ads.config.json */
    interstitial() {
      if (Date.now() - lastShown() < minGapMs()) return;
      let shown = false;
      if (android) shown = android.showInterstitial();
      else if (iosReady && iosInterstitialReady) { shown = true; iosPlugin.showInterstitial().catch(() => {}); }
      if (shown) localStorage.setItem(LAST, String(Date.now()));
    },
    /** ต้องแสดงปุ่ม "ตั้งค่าความเป็นส่วนตัวของโฆษณา" หรือไม่ (ผู้ใช้ในยุโรป/สหราชอาณาจักร ฯลฯ) */
    privacyRequired() { return android ? android.privacyOptionsRequired() : iosPrivacyRequired; },
    showPrivacy() { if (android) android.showPrivacyOptions(); else if (iosPlugin) iosPlugin.showPrivacyOptionsForm().catch(() => {}); },
    available() { return !!(android || (iosPlugin && cfg.enabled)); }
  };
})();
