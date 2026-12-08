// Service Worker: оболочка приложения кэшируется, поэтому SABAK+ открывается без интернета.
const CACHE = 'sabak-shell-v36';
const SHELL = [
  '/', '/index.html', '/404.html', '/js/redirect404.js', '/js/connect.js', '/app.html', '/css/landing.css', '/css/landing-zhd.css', '/css/pages.css', '/js/landing.js', '/js/site.js', '/js/site-pages.js', '/css/app.css', '/css/zhd.css', '/css/a11y.css', '/css/paper.jpg',
  '/js/app.js', '/js/ui-icons.js', '/js/install.js', '/js/monitor.js', '/js/welcome.js', '/js/glyphs.js', '/css/icons.css', '/css/altyn.css', '/css/pwa.css', '/css/mobile.css', '/css/home.css', '/js/store.js', '/js/calc.js', '/js/ai.js', '/js/i18n.js', '/js/ky.js', '/js/ky2.js', '/js/privacy.js', '/js/a11y.js', '/js/achv.js', '/js/sched.js', '/js/schedui.js', '/js/archive.js', '/js/super.js', '/js/v8data.js', '/js/coins.js', '/js/news.js', '/js/termcal.js', '/js/quarter.js', '/js/v9data.js', '/js/cal.js', '/js/reports.js', '/js/editor.js', '/js/rcache.js', '/vendor/jszip.min.js', '/js/idcard.js', '/js/seal.js', '/js/sealfx.js', '/css/seal.css', '/js/qr.js', '/js/v2data.js', '/js/verify.js', '/js/kids.js', '/js/access.js', '/js/dir.js', '/js/devices.js', '/js/kgmap.js', '/css/v2.css', '/vendor/qrcode-generator.js', '/vendor/jsqr.js', '/js/backup.js', '/js/profile.js', '/css/chron.css', '/js/chron.js', '/js/chron/chapters.js', '/js/un.js', '/css/v8.css', '/css/v11.css', '/img/altyn.svg', '/css/un.css', '/js/superdata.js', '/js/tour.js', '/js/common.js', '/js/auth.js', '/js/people.js', '/js/admin.js', '/js/analytics.js', '/js/export.js', '/js/face.js', '/js/docs.js', '/js/api.js', '/js/net.js', '/js/config.js',
  '/fonts/oswald-700.woff2', '/fonts/inter-400.woff2', '/fonts/inter-700.woff2',
  '/icons/icon.svg', '/img/logo-mark-96.png', '/img/logo-full-900.png', '/icons/icon-192.png', '/icons/icon-512.png', '/manifest.webmanifest',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/hb') return; // API — всегда в сеть
  // Навигация: сеть → кэш (чтобы обновления приходили), офлайн → закэшированная страница
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); if (r.ok && !url.pathname.startsWith('/v/')) caches.open(CACHE).then(x => x.put(req, c)); return r; }).catch(() => caches.match(req).then(h => h || caches.match(url.pathname === '/' ? '/index.html' : '/app.html'))));
    return;
  }
  // Остальное: кэш, затем сеть (и обновляем кэш в фоне)
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
