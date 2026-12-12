import { localOnly } from './enginePreferences'
import { assetFor, engineCache } from './installedEngine'
import {
  nativeRuntime,
  deriveWasmPath,
  toAbsoluteAssetUrl,
  type EngineProfile,
} from './profiles'

export type StockfishWorkerHandle = {
  worker: Worker
  blobUrl?: string
}

// A Full worker reads both files from the verified installation when available.
// Hash before running any downloaded JS. Hold early UCI messages until the
// loader installs its own listener. The worker lifetime owns the object URLs.
function verifiedBootstrap(script: string, wasm: string, proxy: string) {
  const files = [script, wasm].map(url => ({ url, ...assetFor(url) }))
  return `
const pending = [];
const hold = event => pending.push(event.data);
self.addEventListener('message', hold);
(async () => {
  const cache = await self.caches?.open(${JSON.stringify(engineCache)}).catch(() => null);
  const files = ${JSON.stringify(files)};
  const blobs = [];
  for (const file of files) {
    let response = await cache?.match(file.url);
    if (!response) {
      if (${localOnly()}) throw new Error('Full is not installed. Local-only mode prevents downloading it.');
      response = await fetch(file.url, {credentials:'omit',referrerPolicy:'no-referrer'});
    }
    if (!response.ok) throw new Error('Stockfish download failed.');
    const bytes = await response.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('');
    if (digest !== file.sha256 || bytes.byteLength !== file.size) throw new Error('Stockfish checksum mismatch.');
    blobs.push(new Blob([bytes], {type: blobs.length ? 'application/wasm' : 'text/javascript'}));
  }
  const verifiedLoader = URL.createObjectURL(blobs[0]);
  ${proxy}
  // Release the extra 99 MB copy after Emscripten requests the module.
  self.fetch = async () => {
    if (!blobs[1]) throw new Error('Unexpected additional engine fetch.');
    const response = new Response(blobs[1], {headers: {'Content-Type':'application/wasm'}});
    blobs.length = 0;
    return response;
  };
  self.removeEventListener('message', hold);
  importScripts(verifiedLoader);
  for (const data of pending) self.dispatchEvent(new MessageEvent('message', { data }));
  pending.length = 0;
})().catch(error => postMessage('__BOOT_ERROR__:' + error.message));
`
}

function createBootstrapSource(workerPath: string, threaded: boolean): string {
  const scriptUrl = toAbsoluteAssetUrl(workerPath)
  const wasmUrl = toAbsoluteAssetUrl(deriveWasmPath(workerPath))
  const remote = workerPath.startsWith('https://')
  // Emscripten 19 starts named workers with the parent's script URL. Send
  // them straight to the verified loader, or every pthread hashes another
  // copy of the WASM. Older loaders mark the URL with a worker suffix.
  const pthreadProxy = threaded
    ? `
var StockfishNativeWorker = self.Worker;
var StockfishPthreadWorkerUrl = URL.createObjectURL(new Blob([\`
self.window = self;
self.addEventListener('error', function (event) {
  try {
    self.postMessage('__BOOT_ERROR__:' + (event && event.message ? event.message : 'Unknown pthread bootstrap error'));
  } catch (_) {}
  event.preventDefault();
});
try {
  importScripts(${remote ? '${JSON.stringify(verifiedLoader)}' : JSON.stringify(scriptUrl)});
} catch (error) {
  self.postMessage('__BOOT_ERROR__:' + (error && error.message ? error.message : String(error)));
}
\`], { type: 'application/javascript' }));
self.Worker = function (url, options) {
  if (options?.name === 'em-pthread' || String(url).includes(',worker')) {
    return new StockfishNativeWorker(StockfishPthreadWorkerUrl + '#' + ${JSON.stringify(encodeURIComponent(wasmUrl))} + ',worker', options);
  }
  return new StockfishNativeWorker(url, options);
};
`
    : ''

  return `
self.window = self;
${remote ? '' : pthreadProxy}
self.addEventListener('error', function (event) {
  try {
    self.postMessage('__BOOT_ERROR__:' + (event && event.message ? event.message : 'Unknown worker bootstrap error'));
  } catch (_) {}
  event.preventDefault();
});
self.addEventListener('unhandledrejection', function (event) {
  try {
    var reason = event && event.reason;
    self.postMessage('__BOOT_ERROR__:' + (reason && reason.message ? reason.message : String(reason)));
  } catch (_) {}
  event.preventDefault();
});
try {
  ${remote ? verifiedBootstrap(scriptUrl, wasmUrl, pthreadProxy) : `importScripts(${JSON.stringify(scriptUrl)});`}
} catch (error) {
  self.postMessage('__BOOT_ERROR__:' + (error && error.message ? error.message : String(error)));
}
`
}

/**
 * Boot a profile's worker through the bootstrap above.
 *
 * Every profile goes through it, `lite-multi-local` included: it spawns
 * pthread workers, which need the `self.Worker` proxy the bootstrap installs.
 * Without it the first pthread has no `self.window` and no wasm URL, the
 * parent reports `worker sent an error!` and dies, and the app quietly falls
 * back to one thread.
 */
/**
 * The bootstrap a profile's worker is booted with. Exported so the rule above
 * -- every profile is wrapped, and a profile that spawns pthreads gets the
 * `self.Worker` proxy -- is checked rather than described.
 */
export function engineWorkerBootstrapSource(profile: EngineProfile): string {
  return createBootstrapSource(profile.workerPath, profile.requiresIsolation)
}

export function createStockfishWorker(profile: EngineProfile): StockfishWorkerHandle {
  if (profile.source === 'native') return { worker: new Worker(profile.workerPath + '#' + nativeRuntime?.nonce) }
  const wasmPath = toAbsoluteAssetUrl(deriveWasmPath(profile.workerPath))
  const blobUrl = URL.createObjectURL(
    new Blob([engineWorkerBootstrapSource(profile)], { type: 'application/javascript' }),
  )

  try {
    return {
      worker: new Worker(`${blobUrl}#${encodeURIComponent(wasmPath)}`),
      blobUrl,
    }
  } catch (error) {
    URL.revokeObjectURL(blobUrl)
    throw error
  }
}
