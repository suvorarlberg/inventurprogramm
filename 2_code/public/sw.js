const CACHE_NAME = 'vereinskeller-cache-v8';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './datenschutz.html',
  './icon.svg',
  './manifest.webmanifest',
];
/** So lange wartet der Start bei schwachem Empfang auf die neue Seite, dann kommt die gespeicherte */
const NETWORK_TIMEOUT_MS = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.apk')) return;

  // Dateien in assets/ tragen eine Prüfsumme im Namen und ändern sich nie: gleich aus dem Speicher
  if (url.pathname.includes('/assets/')) {
    event.respondWith(caches.match(request).then((cached) => cached || fetchAndStore(event)));
    return;
  }

  const fromNetwork = fetchAndStore(event);
  // Auch wenn schon die gespeicherte Fassung angezeigt wird, die neue für den nächsten Start holen
  event.waitUntil(fromNetwork.catch(() => {}));
  event.respondWith(networkOrCache(request, fromNetwork));
});

/** Holt eine Datei und merkt sie sich, aber nur, wenn die Antwort in Ordnung ist */
async function fetchAndStore(event) {
  const { request } = event;
  const response = await (request.mode === 'navigate'
    ? // Immer beim Server nachfragen, ob es eine neue Fassung gibt
      fetch(request.url, { cache: 'no-cache', redirect: 'manual' })
    : fetch(request));
  if (response.ok) {
    const clone = response.clone();
    // Nicht darauf warten, sonst käme die Datei erst nach dem vollständigen Laden an
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {})
    );
  }
  return response;
}

async function networkOrCache(request, fromNetwork) {
  const isPage = request.mode === 'navigate';
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  const response = await Promise.race([fromNetwork.catch(() => undefined), timeout]);
  if (response) return response;
  const cached =
    (await caches.match(request, { ignoreSearch: isPage })) ||
    (isPage ? await caches.match('./index.html') : undefined);
  return cached || fromNetwork;
}
