// Serialised into dice/sw.js by the build. No page, library, tracking or network API.
export function diceWorker({ revision, files }) {
  const scope = self.registration.scope;
  const root = new URL("../", scope);
  const namespace = "tavern-dice:" + encodeURIComponent(scope) + ":";
  const cacheName = namespace + revision;
  const urls = files.map((file) => new URL(file, root).href);
  const allowed = new Set(urls);
  const entry = new URL("index.html", scope).href;

  const usable = (response, url) =>
    response.ok &&
    !response.redirected &&
    response.type !== "opaque" &&
    (url === entry ||
      !/text\/html/i.test(response.headers.get("content-type") || ""));

  self.addEventListener("install", (event) => {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(cacheName);
        // Wait for ALL writes to finish before deleting a partial install.
        const writes = await Promise.allSettled(
          urls.map(async (url) => {
            const response = await fetch(
              new Request(url, {
                cache: "reload",
                credentials: "same-origin",
                redirect: "error",
              }),
            );
            if (!usable(response, url)) throw Error("Invalid dice resource");
            await cache.put(url, response);
          }),
        );
        if (writes.some((result) => result.status === "rejected")) {
          await caches.delete(cacheName);
          throw Error("Incomplete dice offline pack");
        }
        // Never skipWaiting: an open game keeps a coherent set of scripts and styles.
      })(),
    );
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        for (const key of await caches.keys()) {
          if (key !== cacheName && key.startsWith(namespace))
            await caches.delete(key);
        }
        await self.clients.claim(); // The browser limits this to this exact dice scope.
      })(),
    );
  });

  self.addEventListener("message", (event) => {
    if (event.data !== "DICE_OFFLINE_CHECK" || !event.ports[0]) return;
    const port = event.ports[0];
    event.waitUntil(
      (async () => {
        try {
          // Read only: never reopen (and accidentally recreate) an expired revision.
          const present = await Promise.all(
            urls.map(async (url) => !!(await caches.match(url, { cacheName }))),
          );
          port.postMessage(urls.length > 0 && present.every(Boolean));
        } catch {
          port.postMessage(false);
        }
      })(),
    );
  });

  self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== root.origin) return;
    let key = req.url;
    if (req.mode === "navigate") {
      // Only our two actual document URLs; queries can encode a one-time gift entry.
      const path = url.origin + url.pathname;
      if (path !== scope && path !== entry) return;
      key = entry;
    } else if (!allowed.has(key) || key === entry || req.headers.has("range")) {
      return; // Do not handle the card or unrelated pages, APIs, art or navigation.
    }
    event.respondWith(
      (async () => {
        const cached = await caches.match(key, { cacheName });
        return cached || fetch(req);
      })(),
    );
  });
}
