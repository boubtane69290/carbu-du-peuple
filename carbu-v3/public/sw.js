// Permet d'ouvrir l'application sans réseau. Les prix ne sont jamais mis en cache ici.
const CACHE = "fullx-v15";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/particulier", "/pro", "/rapide"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE && k !== "fullx-alerte").map((k) => caches.delete(k))))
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

// Alerte prix : le navigateur nous réveille de temps en temps, quand l'application est installée sur Android.
self.addEventListener("periodicsync", (e) => {
  if (e.tag === "alerte-prix") e.waitUntil(verifierAlerte());
});

async function verifierAlerte() {
  const cache = await caches.open("fullx-alerte");
  const a = await (await cache.match("/alerte.json"))?.json();
  if (!a) return;
  const rep = await fetch(`/api/stations?ids=${a.ids}`);
  if (!rep.ok) return;
  const { stations } = await rep.json();
  const s = stations
    .filter((x) => x.prix[a.carburant]?.valeur <= a.seuil)
    .sort((x, y) => x.prix[a.carburant].valeur - y.prix[a.carburant].valeur)[0];
  const prix = s?.prix[a.carburant].valeur ?? null;
  if (a.dernier === prix) return; // déjà annoncé
  await cache.put("/alerte.json", Response.json({ ...a, dernier: prix }));
  if (prix === null) return;
  const texte = prix.toFixed(3).replace(".", a.langue === "en" || a.langue === "ar" ? "." : ",");
  await self.registration.showNotification(a.titre, { body: `${texte} ${a.devise}/L, ${s.enseigne || s.adresse}`, icon: "/icons/icon-192.png", tag: "alerte-prix" });
}

// Espace Pro : un message est arrivé. Son texte n'est jamais dans la notification, il se lit dans l'application.
self.addEventListener("push", (e) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(d.titre ?? "FULLX", { body: d.texte ?? "", icon: "/icons/icon-192.png", tag: "message-pro", renotify: true, vibrate: [200, 100, 200], data: { url: d.url === "/pro" ? "/pro" : "/" } }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url ?? "/particulier";
  e.waitUntil(
    self.clients.matchAll({ type: "window" }).then((l) => {
      const deja = l.find((c) => new URL(c.url).pathname === url);
      return deja ? deja.focus() : self.clients.openWindow(url);
    }),
  );
});
