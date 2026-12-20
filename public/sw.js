/**
 * Service Worker da Escala FC.
 * Precache atômico versionado, funcionamento offline e atualização controlada pelo usuário.
 */

const CACHE_NAME = "escala-fc-v1.8.0-r1";

const PRECACHE_ASSETS = [
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/tema-init.js",
  "./js/ui.js",
  "./js/app.js",
  "./js/motor.js",
  "./js/storage.js",
  "./js/ics.js",
  "./js/views/inicio.js",
  "./js/views/calendario.js",
  "./js/views/excecoes.js",
  "./js/views/config.js",
  "./data/grupos.json",
  "./data/feriados.json",
  "./icons/icon-64.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon-180.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(
          chaves
            .filter((chave) => chave !== CACHE_NAME)
            .map((chave) => caches.delete(chave)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (evento) => {
  if (evento.data && evento.data.tipo === "ATIVAR_ATUALIZACAO") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  const ehNavegacao = request.mode === "navigate";

  evento.respondWith(
    caches.match(request, ehNavegacao ? { ignoreSearch: true } : undefined).then((respostaEmCache) => {
      if (respostaEmCache) {
        return respostaEmCache;
      }

      if (ehNavegacao) {
        return caches.match("./index.html").then((indexEmCache) => {
          if (indexEmCache) {
            return indexEmCache;
          }
          return fetch(request).catch(
            () =>
              new Response("Offline", {
                status: 503,
                statusText: "Offline",
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              }),
          );
        });
      }

      return fetch(request).catch(
        () =>
          new Response("Offline", {
            status: 503,
            statusText: "Offline",
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          }),
      );
    }),
  );
});
