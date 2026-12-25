const CACHE = 'tiwphakko-web-27-2254345e34-noads';
const FILES = ["./","account.js","ads.js","app.js","content-config.js","content-seed.js","content-sync.js","data-premium-1.js","data-pretest.js","fonts/OFL.txt","fonts/prompt-latin-600-normal.woff2","fonts/prompt-latin-700-normal.woff2","fonts/prompt-thai-600-normal.woff2","fonts/prompt-thai-700-normal.woff2","fonts/sarabun-latin-400-normal.woff2","fonts/sarabun-latin-600-normal.woff2","fonts/sarabun-latin-800-normal.woff2","fonts/sarabun-thai-400-normal.woff2","fonts/sarabun-thai-600-normal.woff2","fonts/sarabun-thai-800-normal.woff2","hints.js","icon-96.png","member.js","news.js","qrcode.js","reminders.js","stt.js","style.css","tts.js","version.js","money-config.js","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon.png","manifest.webmanifest","pwa.js","webads.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tiwphakko-web-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put('./', c)); return res; }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(m => m || fetch(r)));
});
