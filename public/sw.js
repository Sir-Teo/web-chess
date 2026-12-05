/**
 * One service worker doing two jobs: cross-origin isolation, and offline.
 *
 * This app used to register `coi-serviceworker`, whose whole purpose is to add
 * COOP/COEP to its own responses so the page becomes cross-origin isolated and
 * `SharedArrayBuffer` — and therefore multi-threaded Stockfish — is available
 * on a host that cannot send those headers. GitHub Pages is exactly that host.
 *
 * Offline support could not simply be added alongside it: a second worker
 * registered at the same scope replaces the first, so dropping web-katrain's
 * caching worker in would have silently taken isolation away and dropped every
 * threaded engine profile back to one thread, with no error anywhere. That is
 * why the cross-app plan had this item blocked. The two jobs have to live in
 * one fetch handler, and this is it.
 *
 * The half that is easy to get wrong: a response served from the cache has to
 * carry the isolation headers too. Cache the *augmented* response, never the
 * raw one, or the first offline load quietly loses isolation.
 *
 * Content-hashed Vite scripts and styles are served from cache when present:
 * a new build gets a new filename. Documents and the version-named engine files
 * still check the network first, falling back to the cache. This lets a new
 * release reach returning readers without revalidating every unchanged chunk.
 *
 * The fallback is on a timeout, not only on failure. A network that fails is
 * the easy case and was always handled -- measured at 37ms to a working board.
 * A network that *hangs* is the common one: hotel wifi, a captive portal, a
 * tunnel, one bar. `fetch` never rejects there, so a worker that waits for it
 * waits for ever. Measured before this: 45 seconds and still a blank page,
 * with a complete cache sitting unread.
 *
 * So a request that has something cached races the network against
 * {@link NETWORK_TIMEOUT_MS}, and the in-flight fetch is kept alive past the
 * response, so a reader served from the cache still refreshes it for next
 * time. A request with nothing cached waits, because waiting is the only
 * option it has.
 */
const CACHE_VERSION = 'web-chess-v1';
const CACHE_NAME = `${CACHE_VERSION}:runtime`;
const CACHE_PREFIX = 'web-chess-';

/**
 * How long a reader waits for the network before a cached copy beats a blank
 * page. Only ever reached when there is something cached to fall back to.
 *
 * Being eager is safe here, which is not obvious. A deploy changes the hash in
 * every asset filename, so a new bundle is a cache *miss* -- and a miss waits
 * for the network however slow it is. Only the handful of unhashed files can
 * be served stale at all, and each of them refreshes the cache on the way
 * past, so the staleness lasts exactly one load.
 */
const NETWORK_TIMEOUT_MS = 2500;

/**
 * The timeout once the network has already failed a race.
 *
 * A page load is a chain of requests, and paying the full timeout on each in
 * turn is most of the wait: with one flat timeout, lie-fi took 8s to show a
 * board it could have drawn from cache immediately. One timeout is evidence
 * about the connection, not about the request, so the ones behind it give up
 * quickly.
 */
const SLOW_NETWORK_TIMEOUT_MS = 400;

/** How long that evidence is worth acting on. */
const SLOW_NETWORK_MEMORY_MS = 20_000;

let lastNetworkTimeoutAt = 0;

function currentTimeoutMs() {
  const recent = Date.now() - lastNetworkTimeoutAt < SLOW_NETWORK_MEMORY_MS;
  return recent ? SLOW_NETWORK_TIMEOUT_MS : NETWORK_TIMEOUT_MS;
}

/** Distinct from any Response, so the race can say which branch won. */
const TIMED_OUT = Symbol('timed out');
const NETWORK_FAILED = Symbol('network failed');

/** The document to fall back to when a navigation cannot reach the network. */
const APP_SHELL_URL = './index.html';
/**
 * The list of every file under assets/ in the deployed build (the
 * build-file-list plugin in vite.config.ts writes it).
 *
 * Hashed chunks are cached for good -- an old tab must still be able to load
 * the lazy dialog it was built against after a deploy removes it from the
 * server -- so without pruning, every deploy added a full set of chunks to every
 * returning reader's cache and nothing ever left. The rule: keep the current
 * build's chunks and the previous build's, which covers a tab opened before the
 * latest deploy, and drop the rest.
 */
const BUILD_FILES_URL = './build-files.json';
/** A cache entry, not a real file: the chunk lists of the last two builds seen. */
const BUILDS_RECORD_URL = './__web-chess-sw-builds.json';

let coepCredentialless = false;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.add(APP_SHELL_URL))
      // A first install with no network must not fail the whole worker; the
      // shell is filled in by the first successful navigation instead.
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(
        // CacheStorage belongs to the origin, not this worker's /web-chess/
        // scope. Other GitHub Pages apps keep their offline data here too.
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'coepCredentialless') {
    coepCredentialless = Boolean(data.value);
  }
  if (data.type === 'deregister') {
    self.registration.unregister().then(() => self.clients.matchAll()).then((clients) => {
      clients.forEach((client) => client.navigate(client.url));
    });
  }
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/**
 * The headers that make the page cross-origin isolated, copied onto a response.
 * An opaque response (status 0) has no readable headers and is passed through,
 * which is what coi-serviceworker does.
 */
function withIsolationHeaders(response) {
  if (response.status === 0) return response;

  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Embedder-Policy', coepCredentialless ? 'credentialless' : 'require-corp');
  if (!coepCredentialless) headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Whether a response may go in the cache.
 *
 * `response.ok` is not the test: it is true for 206 Partial Content, and
 * `cache.put()` throws on those — "Partial response (status code 206) is
 * unsupported". A browser issues Range requests for exactly the assets this app
 * is largest in, the 7MB engine `.wasm`, so caching on `.ok` alone meant a
 * rejected promise inside `waitUntil` on a perfectly normal request. Checked in
 * a browser: `new Response('', { status: 206 }).ok` is `true`, and putting one
 * rejects.
 */
function isStorableResponse(response) {
  return response.status === 200;
}

function isCacheable(request, url) {
  return request.method === 'GET' && url.origin === self.location.origin;
}

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function buildFileUrls(list) {
  const files = list && Array.isArray(list.files) ? list.files : [];
  return files.filter((file) => typeof file === 'string').map(scopeUrl).sort();
}

/**
 * Drop cached chunks that belong to neither the deployed build nor the one
 * before it. Until the first deploy after this worker started recording, it
 * only records: it cannot know which of the older chunks an open tab still
 * needs. Any failure -- offline, no list on an older deploy, a
 * malformed file -- leaves the cache exactly as it was.
 */
async function pruneOldBuildAssets() {
  try {
    // Revalidated rather than taken from the HTTP cache: a list older than
    // the document just stored would name the previous build as current and
    // evict the chunks this page is about to load. It runs once per network
    // navigation, and on GitHub Pages it is usually a 304.
    const response = await fetch(scopeUrl(BUILD_FILES_URL), { cache: 'no-cache' });
    if (response.status !== 200) return;
    const current = buildFileUrls(await response.json());
    if (current.length === 0) return;

    const cache = await caches.open(CACHE_NAME);
    const stored = await cache.match(scopeUrl(BUILDS_RECORD_URL));
    const record = stored ? await stored.json() : null;
    const known = record && Array.isArray(record.current) ? record : null;
    const sameBuild = known !== null && known.current.join('\n') === current.join('\n');
    if (!sameBuild) {
      await cache.put(
        scopeUrl(BUILDS_RECORD_URL),
        Response.json({ current, previous: known ? known.current : null }),
      );
    }
    // previous is null until a deploy has been seen: the first record cannot
    // tell the chunks an open tab still needs from dead ones, so eviction waits.
    const previous = sameBuild ? known.previous : known && known.current;
    if (!Array.isArray(previous)) return;

    const keep = new Set([...current, ...previous]);
    const assetsPrefix = scopeUrl('assets/');
    for (const request of await cache.keys()) {
      const url = request.url.split(/[?#]/)[0];
      if (url.startsWith(assetsPrefix) && !keep.has(url)) await cache.delete(request);
    }
  } catch {
    // Pruning is housekeeping; it must never break a page load.
  }
}

/**
 * The engine binaries are named by Stockfish major version (stockfish-19-lite
 * .wasm), not by content hash, and live outside assets/, so the build list
 * does not cover them. When one
 * version is stored, the cached files of every other version are dead weight:
 * after the 18 -> 19 upgrade that was ~14 MB per returning reader.
 */
async function pruneOtherEngineVersions(storedUrl) {
  const match = /\/engine\/stockfish-(\d+)-[^/]*$/.exec(new URL(storedUrl).pathname);
  if (!match) return;
  const cache = await caches.open(CACHE_NAME);
  for (const request of await cache.keys()) {
    const other = /\/engine\/stockfish-(\d+)-[^/]*$/.exec(new URL(request.url).pathname);
    if (other && other[1] !== match[1]) await cache.delete(request);
  }
}

function isImmutableBuildAsset(request, url) {
  const assetsPath = new URL('assets/', self.registration.scope).pathname;
  return isCacheable(request, url)
    && !request.headers.has('Range')
    && url.pathname.startsWith(assetsPath)
    && /\/[^/]+-[\w-]{8}\.(?:js|css)$/.test(url.pathname);
}

async function respond(event) {
  const request = event.request;
  const url = new URL(request.url);

  const networkRequest = coepCredentialless && request.mode === 'no-cors'
    ? new Request(request, { credentials: 'omit' })
    : request;

  const cacheable = isCacheable(request, url);
  // Every navigation shares one cache entry: the URL carries a FEN or a game in
  // its hash and query, and caching each of those separately would fill the
  // cache with copies of one document.
  const cacheKey = request.mode === 'navigate' ? APP_SHELL_URL : request;
  const cachedResponse = cacheable
    ? caches.open(CACHE_NAME).then((cache) => cache.match(cacheKey)).catch(() => undefined)
    : Promise.resolve(undefined);

  // Only these filenames encode their content. Keep a previously loaded chunk
  // available to an old tab even after a deploy removes it from the server.
  if (isImmutableBuildAsset(request, url)) {
    const cached = await cachedResponse;
    if (cached) return withIsolationHeaders(cached);
  }

  const fromNetwork = fetch(networkRequest).then((response) => {
    const isolated = withIsolationHeaders(response);

    if (cacheable && isStorableResponse(response)) {
      // Store the response that already carries the headers, so an offline
      // load is isolated too. clone() before the body is read by the page.
      const copy = isolated.clone();
      event.waitUntil(
        caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(cacheKey, copy))
          .then(() => {
            if (request.mode === 'navigate') return pruneOldBuildAssets();
            return pruneOtherEngineVersions(request.url);
          })
          // Quota is the realistic failure here, and a cache miss later is a
          // far better outcome than a rejected fetch event now.
          .catch(() => undefined)
      );
    }

    return isolated;
  });

  // Nothing to fall back to: the network is the only answer there is, and a
  // rejection here is the network error the reader should see.
  if (!cacheable) return fromNetwork;

  const cached = await cachedResponse;
  if (!cached) return fromNetwork;

  // Keep the fetch running whichever branch wins, so a reader served from the
  // cache still leaves a fresh copy behind for the next load.
  event.waitUntil(fromNetwork.catch(() => undefined));

  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), currentTimeoutMs());
  });

  const winner = await Promise.race([fromNetwork.catch(() => NETWORK_FAILED), deadline]);
  clearTimeout(timer);

  if (winner === TIMED_OUT) {
    lastNetworkTimeoutAt = Date.now();
    return cached;
  }
  if (winner === NETWORK_FAILED) return cached;

  // fetch resolves normally for a 5xx response. A temporary host failure must
  // not replace a working cached app with its error page. Cache misses still
  // return the server's error above, and 4xx responses remain authoritative.
  if (winner.status >= 500) return withIsolationHeaders(cached);

  // The network answered in time, so whatever it was is over.
  lastNetworkTimeoutAt = 0;
  return winner;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  // coi-serviceworker's guard, kept: a cross-origin `only-if-cached` request
  // cannot be served by a worker, and answering it throws.
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

  event.respondWith(respond(event));
});
