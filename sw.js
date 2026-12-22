// Permite usar la app sin conexión y que se actualice sola.
// IMPORTANTE: cada vez que se publique una versión nueva, sube el número de VERSION.
const VERSION = 'v11';
const CACHE = 'macrito-' + VERSION;
const ARCHIVOS = [
  './', './index.html', './manifest.webmanifest',
  './css/theme.css', './css/app.css',
  './js/app.js', './js/db.js', './js/catalogo.js', './js/formulas.js', './js/iconos.js', './js/dibujos.js', './js/creador.js',
  './iconos/icono-180.png', './iconos/icono-192.png', './iconos/icono-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Al tocar una notificación, abre la app (o la trae al frente).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ventanas => {
      for (const v of ventanas) if ('focus' in v) return v.focus();
      return self.clients.openWindow('./#/inicio');
    })
  );
});

// Primero intenta internet (para recibir actualizaciones); si no hay conexión, usa la copia guardada.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(resp => {
        const copia = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
