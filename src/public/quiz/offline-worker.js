// Build WWW dostarcza tylko publiczne, statyczne zasoby gry.
const files = self.gameFiles;
const cacheName = self.gameVersion;
const allowed = new Set(files.map(path => new URL(path, self.location.origin).pathname));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Nie aktywuj niekompletnej aktualizacji.
    for (let index = 0; index < files.length; index += 12) {
      await cache.addAll(files.slice(index, index + 12).map(path =>
        new Request(path, { cache: "no-cache", credentials: "omit" })));
    }
    // Na stronie testowej odświeżenie ma otwierać gotową wersję, nawet
    // gdy inna karta z grą jest nadal otwarta. Nie przeładowuj trwającej rundy.
    if (self.testSite) await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("ortolama-game-") && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// WebKit pobiera MP3 partiami, również z lokalnej kopii.
async function fromPackage(request, path) {
  const cache = await caches.open(cacheName);
  const response = await cache.match(path);
  if (!response) return fetch(request);
  const range = request.headers.get("Range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (!range) return response;
  const data = await response.arrayBuffer();
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : data.byteLength - 1, data.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + data.byteLength } });
  return new Response(data.slice(start, end + 1), { status: 206, headers: {
    "Content-Type": response.headers.get("Content-Type"),
    "Accept-Ranges": "bytes",
    "Content-Range": `bytes ${start}-${end}/${data.byteLength}`,
    "Content-Length": String(end - start + 1),
  } });
}

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  const path = url.pathname === "/index.html" ? "/" :
    /^\/lekcje\/?$/.test(url.pathname) && allowed.has("/lekcje.html") ? "/lekcje.html" : url.pathname;
  if (request.method === "GET" && url.origin === self.location.origin && allowed.has(path)) {
    event.respondWith(fromPackage(request, path));
  }
});
