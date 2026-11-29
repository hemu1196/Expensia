/**
 * Expensia - Service Worker for Offline PWA Support
 * Designed & Developed by Hemchandra.
 */

const CACHE_NAME = 'expensia-shell-v2.0.0';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/css/layout.css',
  './assets/css/dashboard.css',
  './assets/css/expenses.css',
  './assets/css/invoices.css',
  './assets/css/analytics.css',
  './assets/css/responsive.css',
  './assets/js/utils.js',
  './assets/js/database.js',
  './assets/js/storage.js',
  './assets/js/migration.js',
  './assets/js/validation.js',
  './assets/js/expenses.js',
  './assets/js/charts.js',
  './assets/js/dashboard.js',
  './assets/js/invoices.js',
  './assets/js/budgets.js',
  './assets/js/analytics.js',
  './assets/js/calendar.js',
  './assets/js/reports.js',
  './assets/js/backup.js',
  './assets/js/settings.js',
  './assets/js/app.js',
  './assets/images/icon-192.png',
  './assets/images/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cache hit, update cache in background
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
          }
        }).catch(() => {});
        return cachedResponse;
      }

      // Not in cache, fetch from network
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return response;
      });
    })
  );
});
