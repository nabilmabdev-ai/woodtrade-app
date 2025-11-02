// public/sw.js

self.addEventListener('install', (_event) => {
  console.log('Service Worker: Installing...');
  // The service worker is installed.
});

self.addEventListener('activate', (_event) => {
  console.log('Service Worker: Activating...');
  // The service worker is activated.
});

self.addEventListener('fetch', (_event) => {
  // This is where offline caching logic would go.
  // For now, we will just let the browser handle the request normally.
  // The existence of this file is enough to solve the 404 error.
});