// Permet d'ouvrir l'application sans réseau. Les prix ne sont jamais mis en cache ici.
const CACHE = "carbu-du-peuple-v3";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/particulier", "/pro"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  const page = e.request.mode === "navigate";
  const fichierFixe = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
  if (!page && !fichierFixe) return;

  const reseau = () =>
    fetch(e.request).then((rep) => {
      if (rep.ok) {
        const copie = rep.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie)));
      }
      return rep;
    });

  e.respondWith(
    page
      ? reseau().catch(async () => (await caches.match(e.request)) ?? (await caches.match("/")) ?? Response.error())
      : caches.match(e.request).then((r) => r ?? reseau()),
  );
});
