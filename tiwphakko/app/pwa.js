/* เวอร์ชันเว็บ: ติดตั้งลงหน้าจอโฮม + service worker (สร้างโดย scripts/build-web.mjs) */
window.PWA = (() => {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const K = 'tiwphakko-pwa-hint';
  let ev = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); ev = e;
    if (!location.hash || location.hash === '#home') dispatchEvent(new HashChangeEvent('hashchange'));
  });
  return {
    ios, android, standalone,
    canPrompt: () => !!ev,
    showHint: () => !standalone && (ios || android || !!ev) && Date.now() - (+localStorage.getItem(K) || 0) > 7 * 864e5,
    hide() { localStorage.setItem(K, String(Date.now())); },
    prompt() { if (!ev) return Promise.resolve(); const e = ev; ev = null; e.prompt(); return e.userChoice.then(() => {}, () => {}); }
  };
})();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
