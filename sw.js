/* Guarda la app para abrirla sin conexión, la actualiza sola cuando hay versión nueva
   y muestra los avisos de la mañana y de la noche. */
const CACHE = 'mis-rutinas-v3';
const AVISOS = 'mr-avisos';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== AVISOS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // La página: primero internet (para recibir cambios), si no hay, la copia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Lo demás (íconos, fuentes): la copia guardada y, si no está, internet.
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => hit))
  );
});

/* ===== Avisos ===== */
function hoyISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function avisoDe(slot) {
  if (slot === 'test') return Promise.resolve({ title: 'Avisos de Mis rutinas', body: 'Funcionan: así te van a llegar.' });
  return caches.open(AVISOS)
    .then(c => c.match('./avisos.json'))
    .then(r => (r ? r.json() : null))
    .catch(() => null)
    .then(all => {
      const day = all && all.days && all.days[hoyISO()];
      const a = day && day[slot === 'pm' ? 'pm' : 'am'];
      if (a && a.title) return a;
      return { title: 'Mis rutinas', body: slot === 'pm' ? 'Revisa lo que toca esta noche.' : 'Revisa lo que toca hoy.' };
    });
}

self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) { data = {}; }
  let slot = data.slot;
  if (slot !== 'am' && slot !== 'pm' && slot !== 'test') slot = new Date().getHours() < 15 ? 'am' : 'pm';
  e.waitUntil(
    avisoDe(slot).then(a => self.registration.showNotification(a.title, {
      body: a.body,
      icon: './icon-192.png',
      badge: './badge-96.png',
      tag: 'mr-' + slot,
      renotify: true,
      data: { url: './#hoy' }
    }))
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('./#hoy');
    })
  );
});
