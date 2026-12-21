/**
 * One service worker, two jobs: cross-origin isolation and offline.
 *
 * It adds COOP/COEP to its responses so `SharedArrayBuffer`, and with it
 * multi-threaded Stockfish, works on hosts that cannot send those headers,
 * such as GitHub Pages. Both jobs share one fetch handler because a second
 * worker at this scope would replace this one and drop isolation. Cached
 * responses must carry the headers too, so the augmented response is cached.
 *
 * Every file of the deployed build is cached as soon as the worker learns of
 * it, so a dialog never opened online still opens offline.
 *
 *   - The app's own page opens from the cache at once, whatever the network is
 *     like, and the network is asked behind it. A new release takes its place
 *     when every file it needs is stored, so it shows at the next launch, and
 *     a download that broke off never leaves half a release behind. Reloading
 *     the page asks the network first, for a reader who wants it now.
 *   - Content-hashed scripts and styles, and engine files asked for by
 *     version, come from the cache when present.
 *   - Anything else goes to the network first and falls back to the cache. The
 *     fallback also fires on a timeout, because a hanging network never
 *     rejects: a cached request races the network against
 *     {@link NETWORK_TIMEOUT_MS}, and the fetch keeps running to refresh the
 *     cache for next time.
 */
const CACHE_VERSION = 'web-chess-v1';
const CACHE_NAME = `${CACHE_VERSION}:runtime`;
const CACHE_PREFIX = 'web-chess-';

/**
 * How long a network-first request with a cached copy waits. Safe to keep
 * short: a new deploy's hashed files are cache misses, which always wait, and
 * a stale unhashed file is refreshed on the way past.
 */
const NETWORK_TIMEOUT_MS = 2500;

/**
 * The timeout once the network has recently lost a race: one timeout says the
 * connection is bad, so the rest of the page load should not wait as long.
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

/** Where the app's own page is stored, and nothing else: see {@link isAppDocument}. */
const APP_SHELL_URL = './index.html';
/**
 * Every file under assets/ in the deployed build, written by vite.config.ts.
 * The cache keeps the current and previous builds' chunks, so a tab opened
 * before a deploy can still load its lazy dialogs, and drops older ones.
 */
const BUILD_FILES_URL = './build-files.json';
/**
 * Every lookup ignores `Vary`. This worker caches only same-origin files whose
 * content does not depend on request headers, and a host may still send
 * `Vary: Origin` (as `vite preview` does): the page asks for module scripts in
 * CORS mode, with an `Origin` header the worker's own fetches lack, so an
 * entry stored by one would never match a request from the other and an
 * offline load would find nothing.
 */
const MATCH_OPTIONS = { ignoreVary: true };
/**
 * A cache entry, not a real file: the chunk lists of the stored build and the
 * one before it, and the page of a build that could not be stored whole.
 */
const BUILDS_RECORD_URL = './__web-chess-sw-builds.json';

/**
 * Safari, and every browser on iPhone and iPad, is not made isolated: the
 * multi-threaded engine that isolation exists for crashes there, so the app
 * keeps them single-threaded on purpose. This is APPLE_WEBKIT_USER_AGENT in
 * src/engine/appleWebKit.ts, which says why; a test keeps the copies the same.
 * Headers a host sends itself pass through untouched either way.
 */
const ISOLATE = !/^(?!.*Chrom(?:e|ium)\/).*AppleWebKit\//.test(self.navigator.userAgent);

self.addEventListener('install', () => self.skipWaiting());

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
      // A phone can take longer to start this worker than to reach the
      // network. This lets the document's request leave while it starts.
      .then(() => self.registration.navigationPreload?.enable())
      .catch(() => undefined)
      .then(() => self.clients.claim())
      // After claiming, not before: the page takes control (and, without
      // server headers, reloads to become isolated) at once, while the rest of
      // the build downloads behind it. On a host that sends COOP/COEP itself
      // the page never reloads, so nothing it loaded passed through this
      // worker; without this the first visit would leave nothing to work
      // offline with.
      .then(() => updateApp())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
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
 * and so is every response in a browser this worker does not isolate.
 *
 * Always `require-corp`. Pages used to ask for `credentialless` by a browser
 * test copied from coi-serviceworker that had it backwards: it asked only in
 * Safari, the one browser without `credentialless`, which left Safari
 * isolated or not depending on whether this worker had been restarted.
 */
function withIsolationHeaders(response) {
  if (!ISOLATE || response.status === 0) return response;

  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Whether a response may go in the cache. Not `response.ok`: that is true for
 * 206 Partial Content (Range requests for the engine `.wasm`), and
 * `cache.put()` rejects those.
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

let updateInFlight = null;

/**
 * Bring the cache in line with the deployed build: its page, its files, and
 * nothing older than the build before it. `fetched` is the page's response when
 * a navigation has just had one.
 *
 * The order is what keeps a stored app whole. The page is replaced last, once
 * every file it names is stored, and only then are older files dropped. A
 * connection lost on the way leaves the stored release as it was, and the next
 * launch picks up where this one stopped. If a file still cannot be had then,
 * the files the page itself names are enough: one that is blocked or missing
 * for good must not hold a reader on an old release.
 */
function updateApp(fetched) {
  // Activation and the first navigation both ask; one pass serves both.
  if (!updateInFlight) {
    updateInFlight = updateAppOnce(fetched)
      // Offline or cut off; the stored release stands.
      .catch(() => undefined)
      .finally(() => { updateInFlight = null; });
  }
  return updateInFlight;
}

async function updateAppOnce(fetched) {
  // Both are revalidated rather than taken from the HTTP cache, where either
  // may be minutes older than the other. On GitHub Pages it is usually a 304.
  const [page, list] = await Promise.all([
    fetched ?? fetch(scopeUrl(APP_SHELL_URL), { cache: 'no-cache' }),
    fetch(scopeUrl(BUILD_FILES_URL), { cache: 'no-cache' }),
  ]);
  if (page.status !== 200 || list.status !== 200) return;
  const html = await page.text();
  const current = buildFileUrls(await list.json());
  // A host mid-deploy can answer with the page of one build and the list of
  // another. Neither is worth storing until they agree.
  const named = (html.match(/assets\/[\w.-]+\.(?:js|css)/g) ?? []).map(scopeUrl);
  if (named.length === 0 || !named.every((url) => current.includes(url))) return;

  const cache = await caches.open(CACHE_NAME);
  const recordUrl = scopeUrl(BUILDS_RECORD_URL);
  const stored = await cache.match(recordUrl);
  const record = stored ? await stored.json() : null;
  const known = record && Array.isArray(record.current) ? record : null;
  const sameBuild = known !== null && known.current.join('\n') === current.join('\n');

  const missing = await fillMissing(cache, current);
  if (missing.length > 0 && !sameBuild) {
    const secondTry = record?.unfinished === named.join('\n');
    if (!secondTry) await cache.put(recordUrl, Response.json({ ...known, unfinished: named.join('\n') }));
    if (!secondTry || missing.some((url) => named.includes(url))) return;
  }
  await cache.put(scopeUrl(APP_SHELL_URL), withIsolationHeaders(
    new Response(html, { status: 200, headers: page.headers }),
  ));
  if (sameBuild) return;

  // An open tab may still need the build before this one. It is null until a
  // deploy has been seen: the first record cannot tell the chunks such a tab
  // needs from dead ones, so eviction waits.
  const previous = known && known.current;
  await cache.put(recordUrl, Response.json({ current, previous }));
  if (!previous) return;

  const keep = new Set([...current, ...previous]);
  const assetsPrefix = scopeUrl('assets/');
  for (const request of await cache.keys()) {
    const url = request.url.split(/[?#]/)[0];
    if (url.startsWith(assetsPrefix) && !keep.has(url)) await cache.delete(request);
  }
}

/** How many files {@link fillMissing} asks for at once. */
const FILL_CONCURRENCY = 4;

/**
 * Fetch and store every listed file the cache does not hold yet, and return
 * those it still does not hold. A few at a time, since most are a few
 * kilobytes and one by one the wait is nearly all round trips; at low
 * priority, so the page's own requests go first.
 */
async function fillMissing(cache, urls) {
  const waiting = [...urls];
  const missing = [];
  const work = async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) {
      if (await cache.match(url, MATCH_OPTIONS)) continue;
      const response = await fetch(url, { priority: 'low' }).catch(() => null);
      if (!response || !isStorableResponse(response)) {
        missing.push(url);
        continue;
      }
      // No room for it. The page is served by the network until there is:
      // a stored one that can never be replaced would be the last release
      // this reader ever saw.
      await cache.put(url, withIsolationHeaders(response)).catch(async () => {
        missing.push(url);
        await cache.delete(scopeUrl(APP_SHELL_URL));
      });
    }
  };
  await Promise.all(Array.from({ length: FILL_CONCURRENCY }, work));
  return missing;
}

/**
 * Whether an address is the app's own page: the scope root or index.html,
 * whatever its query or hash (a FEN or a shared game rides in those). Other
 * pages in scope, such as the Lichess login callback, go to the network and
 * are never stored: one kept as the app's page opened the app offline on
 * "Login cancelled. You can close this window."
 */
function isAppDocument(request, url) {
  return isCacheable(request, url)
    && [new URL(self.registration.scope).pathname, new URL(scopeUrl(APP_SHELL_URL)).pathname].includes(url.pathname);
}

/**
 * A reload is a reader asking for what is on the server now. Where the browser
 * does not say so outright, it shows in the cache mode.
 */
function isReload(request) {
  return request.isReloadNavigation ?? ['no-cache', 'reload'].includes(request.cache);
}

/**
 * Engine binaries are named by Stockfish major version, not content hash, and
 * live outside assets/. Once one version is cached, drop every other version.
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

/**
 * An engine file asked for by its full version (`?v=19.0.2`, from
 * src/engine/profiles.ts). Tests hold the shipped bytes to the checksums in
 * localStockfishBuild.json, so one address is always the same file. Every
 * engine asks for its own, and a review starts up to four: from the network
 * first, each waited a round trip, and up to the timeout on a bad connection,
 * for 1.8 MB that was already here.
 */
function isVersionedEngineFile(request, url) {
  return isCacheable(request, url)
    && !request.headers.has('Range')
    && url.pathname.startsWith(new URL('engine/', self.registration.scope).pathname)
    && /\/stockfish-\d+-[^/]+\.(?:js|wasm)$/.test(url.pathname)
    && /^\d+\.\d+\.\d+$/.test(url.searchParams.get('v') ?? '');
}

/** The answer already on its way for a navigation, or a fetch of our own. */
async function fetchFromNetwork(event) {
  const preloaded = await event.preloadResponse;
  return preloaded ?? fetch(event.request);
}

async function respond(event) {
  const request = event.request;
  const url = new URL(request.url);

  const navigation = request.mode === 'navigate';
  const appDocument = isAppDocument(request, url);
  const cacheable = isCacheable(request, url) && (!navigation || appDocument);
  // The app's page has one entry, whatever FEN or game its address carries.
  const cachedResponse = cacheable
    ? caches.open(CACHE_NAME)
      .then((cache) => cache.match(appDocument ? scopeUrl(APP_SHELL_URL) : request, MATCH_OPTIONS))
      .catch(() => undefined)
    : Promise.resolve(undefined);

  // Only these addresses encode their content. A cached chunk stays available
  // to an open tab after a deploy removes it from the server.
  if (isImmutableBuildAsset(request, url) || isVersionedEngineFile(request, url)) {
    const cached = await cachedResponse;
    if (cached) return withIsolationHeaders(cached);
  }

  const fromNetwork = fetchFromNetwork(event).then((response) => {
    const isolated = withIsolationHeaders(response);

    if (cacheable && isStorableResponse(response)) {
      // clone() before the body is read by the page.
      const copy = isolated.clone();
      event.waitUntil(appDocument
        ? updateApp(copy)
        : caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(request, copy))
          .then(() => pruneOtherEngineVersions(request.url))
          // Quota is the realistic failure here, and a cache miss later is a
          // far better outcome than a rejected fetch event now.
          .catch(() => undefined));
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

  // The headers are applied as a response leaves, not trusted from storage: an
  // entry stored by an older version of this worker must not take isolation
  // away from the page.
  if (navigation && !isReload(request)) return withIsolationHeaders(cached);

  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), currentTimeoutMs());
  });

  const winner = await Promise.race([fromNetwork.catch(() => NETWORK_FAILED), deadline]);
  clearTimeout(timer);

  if (winner === TIMED_OUT) {
    lastNetworkTimeoutAt = Date.now();
    return withIsolationHeaders(cached);
  }
  if (winner === NETWORK_FAILED) return withIsolationHeaders(cached);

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
  // A worker cannot serve a cross-origin `only-if-cached` request; answering it throws.
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

  event.respondWith(respond(event));
});
