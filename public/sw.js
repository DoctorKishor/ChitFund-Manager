// ══════════════════════════════════════════════════════════════════════════
// Finance — Strictly Online-Only PWA Service Worker
// Version: 2.0.0
// Precaches only offline fallback and manifest; never caches HTML documents,
// gate routes, or backend API traffic.
// ══════════════════════════════════════════════════════════════════════════

const CACHE_NAME = 'finance-pwa-v2';

const PRECACHE_ASSETS = [
  '/offline.html',
  '/manifest.json'
];

// 1. Install Phase — Precache minimal offline page and manifest only
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('PWA service worker precache warning:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// 2. Activate Phase — Purge all legacy caches & claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Fetch Phase — Strictly Online-Only
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle http/https GET requests
  if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // Strictly bypass gate endpoints, Supabase API/realtime, auth, and health checks
  if (
    url.pathname.startsWith('/__gate/') ||
    url.pathname === '/__gate' ||
    url.hostname.includes('supabase.co') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('/auth/') ||
    url.pathname.includes('api-health.json')
  ) {
    return;
  }

  // Page Navigations (HTML documents): Always hit network with no-store; never cache HTML.
  // On offline/network failure, serve only the neutral offline.html fallback.
  if (
    request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html')
  ) {
    event.respondWith(
      fetch(request.url, {
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: request.redirect,
      }).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Manifest / offline fallback: network-first with precache fallback
  if (url.pathname === '/offline.html' || url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(request).catch(() => caches.match(url.pathname))
    );
    return;
  }

  // All other requests go directly to the network (strictly online-only)
  event.respondWith(fetch(request));
});
