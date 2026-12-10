/* สมาชิก (รายเดือน / รายปี + ทดลองฟรี): ชั้นกลางที่หน้าจอเรียกใช้
   Android: window.AndroidBilling (Billing.java, Google Play Billing) สินค้าเดียว แพ็กเกจเป็น base plan
   iOS:     ปลั๊กอิน @capgo/native-purchases (StoreKit 2) สินค้าแยกตามแพ็กเกจในกลุ่มเดียวกัน
   ตรวจสิทธิ์บนเครื่องกับร้านค้าโดยตรง ไม่มีเซิร์ฟเวอร์ และจำผลล่าสุดไว้ใช้ตอนออฟไลน์ */
window.Member = (() => {
  'use strict';
  const KEY = 'tiwphakko-member';
  const OFFLINE_GRACE_MS = 3 * 24 * 3600 * 1000;   // ออฟไลน์ได้ 3 วันโดยไม่เสียสิทธิ์
  const cfg = (window.MONEY_CONFIG && window.MONEY_CONFIG.subscription) || {};
  const PLANS = Array.isArray(cfg.plans) ? cfg.plans.map(p => Object.assign({}, p)) : [];
  let trialOverride = null;   // จากหลังบ้าน (manifest.access.plans) ถ้ามี
  const android = window.AndroidBilling;
  const cap = window.Capacitor;
  const ios = cap && cap.getPlatform && cap.getPlatform() === 'ios' && cap.Plugins && cap.Plugins.NativePurchases;
  const listeners = [];
  let st = { active: false, checked: false, plans: {}, available: false, pending: false, error: '', busy: false };

  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    if (c && c.active && Date.now() - c.at < OFFLINE_GRACE_MS) st.active = true;
  } catch (e) {}

  function set(patch) {
    const was = st.active;
    st = Object.assign({}, st, patch);
    if (st.checked && !st.error) localStorage.setItem(KEY, JSON.stringify({ active: st.active, at: Date.now() }));
    listeners.forEach(f => f(st, was !== st.active));
  }

  // ---------- Android ----------
  window.__billingUpdate = json => {
    try {
      const s = JSON.parse(json);
      const patch = { available: s.available, plans: s.plans || {}, pending: s.pending, error: s.error, busy: false };
      if (s.checked && s.error !== 'query_failed' && s.error !== 'store_unavailable') { patch.active = s.active; patch.checked = true; }
      set(patch);
    } catch (e) {}
  };

  // ---------- iOS ----------
  const IOS_IDS = PLANS.map(p => p.iosProductId).filter(Boolean);
  async function iosRefresh() {
    try {
      const { purchases } = await ios.getPurchases({ productType: 'subs', onlyCurrentEntitlements: true });
      const now = Date.now();
      const on = (purchases || []).some(t => IOS_IDS.includes(t.productIdentifier) && !t.revocationDate &&
        (t.isActive === true || t.subscriptionState === 'subscribed' || t.subscriptionState === 'inGracePeriod' ||
         (t.expirationDate && Date.parse(t.expirationDate) > now)));
      set({ active: on, checked: true, error: '', busy: false });
    } catch (e) { set({ error: 'query_failed', busy: false }); }
  }
  async function iosLoadProducts() {
    try {
      const { products } = await ios.getProducts({ productIdentifiers: IOS_IDS, productType: 'subs' });
      const plans = {};
      PLANS.forEach(pl => {
        const p = (products || []).find(x => x.identifier === pl.iosProductId);
        if (p) plans[pl.id] = { price: p.priceString, trial: !!(p.introductoryPrice && Number(p.introductoryPrice.price) === 0) };
      });
      set({ available: Object.keys(plans).length > 0, plans });
    } catch (e) { set({ available: false }); }
  }
  const planById = id => PLANS.find(p => p.id === id) || PLANS[0];
  const storeKey = p => android ? p.androidBasePlanId : p.id;

  return {
    enabled() { return !!(cfg.enabled && (android || ios)); },
    /** ซื้อสมาชิกไม่ได้ (Android ที่ติดตั้งจากไฟล์ .apk เอง หรือเวอร์ชันเว็บ) จึงแสดงว่า "เร็ว ๆ นี้" */
    comingSoon() {
      if (this.qrPay()) return false;
      if (!cfg.enabled || ios) return false;
      if (!android) return true;   // เวอร์ชันเว็บ: ยังไม่มีช่องทางชำระเงิน
      try { return !!(window.AndroidApp && !window.AndroidApp.fromPlay()); } catch (e) { return false; }
    },
    isActive() { return st.active || !!this.promo() || this.accountActive(); },
    /** สิทธิ์จากบัญชี (จ่ายผ่าน QR / ช่วงทดลอง) */
    accountActive() { try { return !!(window.Account && Account.active()); } catch (e) { return false; } },
    /** ชำระด้วย QR พร้อมเพย์ (I-Payment) ได้ไหม: เว็บ และ Android ที่ไม่ได้ติดตั้งจาก Play เท่านั้น
        (แอปจาก Google Play / App Store ต้องใช้ระบบชำระเงินของร้านค้าตามนโยบาย) */
    qrPay() {
      try {
        if (!window.Account || !Account.payOn() || ios) return false;
        if (cap && cap.getPlatform && cap.getPlatform() === 'ios') return false;
        if (android) return !!(window.AndroidApp && !window.AndroidApp.fromPlay());
        return true;
      } catch (e) { return false; }
    },
    /** ตั้งราคาและวันทดลองจากหลังบ้าน: {trialDays, monthly, yearly} (บาท) */
    configure(p) {
      if (!p || typeof p !== 'object') return;
      if (+p.trialDays >= 0 && p.trialDays !== '') trialOverride = +p.trialDays;
      PLANS.forEach(pl => { const v = pl.months === 12 ? p.yearly : pl.months === 1 ? p.monthly : null; if (+v > 0) pl.displayPrice = `${+v} บาท`; });
    },
    /** โค้ดโปรโมชันที่ใช้อยู่ (จากหลังบ้าน ใช้ฟรีไม่ต้องจ่ายเงิน) -> {exp} หรือ null */
    promo() { try { return (window.TPKContent && window.TPKContent.promoActive && window.TPKContent.promoActive()) || null; } catch (e) { return null; } },
    storeActive() { return st.active; },
    state() { return st; },
    onChange(f) { listeners.push(f); },
    trialDays() { return trialOverride !== null ? trialOverride : (+cfg.trialDays || 0); },
    /** แพ็กเกจพร้อมราคาจากร้านค้า (ถ้ายังไม่ได้ ใช้ราคาในไฟล์ตั้งค่า) */
    plans() {
      return PLANS.map(p => {
        const s = st.plans[storeKey(p)] || {};
        return { id: p.id, months: p.months || 1, unit: p.unit || 'เดือน', price: s.price || p.displayPrice || '', storePrice: !!s.price, trial: s.trial, baht: +(String(p.displayPrice || '').replace(/[^\d.]/g, '')) || 0 };
      });
    },
    priceText() { const p = this.plans()[0]; return p ? `${p.price} / ${p.unit}` : ''; },
    start() {
      if (!cfg.enabled) return;
      if (android) { try { window.__billingUpdate(android.status()); } catch (e) {} }
      else if (ios) {
        ios.addListener('transactionUpdated', () => iosRefresh());
        iosLoadProducts(); iosRefresh();
      }
    },
    async subscribe(planId) {
      const plan = planById(planId);
      set({ busy: true, error: '' });
      if (!plan) { set({ busy: false, error: 'product_unavailable' }); return; }
      if (android) { android.purchase(plan.androidBasePlanId); return; }
      if (!ios) { set({ busy: false, error: 'store_unavailable' }); return; }
      try {
        await ios.purchaseProduct({ productIdentifier: plan.iosProductId, productType: 'subs' });
        await iosRefresh();
      } catch (e) {
        const m = String(e && (e.message || e.code) || '');
        set({ busy: false, error: /cancel/i.test(m) ? 'cancelled' : 'purchase_failed' });
      }
    },
    async restore() {
      set({ busy: true, error: '' });
      if (android) { android.restore(); return; }
      if (!ios) { set({ busy: false, error: 'store_unavailable' }); return; }
      try { await ios.restorePurchases(); } catch (e) {}
      await iosRefresh();
    },
    manage() {
      if (android) android.manage();
      else if (ios) ios.manageSubscriptions().catch(() => {});
    }
  };
})();
