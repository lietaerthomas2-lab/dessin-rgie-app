// Service worker : l'application fonctionne hors ligne après la première visite.
// Stratégie « réseau d'abord » (4 s maximum) : on prend toujours la dernière version publiée quand
// le réseau répond, et la copie en cache sinon (chantier sans réseau). Le cache HTTP du serveur est
// contourné (cache: 'no-cache'), sinon GitHub Pages ressert l'ancienne version pendant 10 minutes.
const CACHE = 'dessin-rgie-__BUILD__';
const COQUILLE = ['./', './index.html', './app.js', './app.css', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];
const DELAI_RESEAU_MS = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(COQUILLE.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => (r.ok ? c.put(u, r) : undefined)))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'passer') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const depuisCache = () => cache.match(req, { ignoreSearch: true });
      try {
        const rep = await Promise.race([
          fetch(req, { cache: 'no-cache' }),
          new Promise((_, rejeter) => setTimeout(() => rejeter(new Error('délai')), DELAI_RESEAU_MS)),
        ]);
        if (rep.ok) cache.put(req, rep.clone());
        return rep;
      } catch {
        return (await depuisCache()) ?? Response.error();
      }
    }),
  );
});
