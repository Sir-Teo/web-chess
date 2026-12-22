import { localOnly } from './enginePreferences'
import { engineFiles, NETWORK_SOURCE, NETWORK_URL, publishedFiles, type EngineFiles } from './engineFiles'
import { networkFromWasm } from './engineNetwork'
import { assetFor, engineCache } from './installedEngine'
import build from './localStockfishBuild.json'
import {
  nativeRuntime,
  type EngineProfile,
} from './profiles'

export type StockfishWorkerHandle = {
  worker: Worker
  blobUrl?: string
}

/**
 * A Full worker reads its files from the verified installation when there is
 * one, and hashes whatever it reads before running any of it. Early UCI
 * messages are held until the loader installs its own listener. The worker's
 * lifetime owns the object URLs.
 *
 * Our own Full build is tried first where the browser can run it. It needs the
 * network, which comes from the installation, from a published Full engine
 * installed before the two were stored apart, or from the package. The
 * published engine itself stands in only when it is installed whole: that
 * keeps an older installation working offline.
 */
function verifiedBootstrap(files: EngineFiles, published: EngineFiles, proxy: string) {
  const describe = ({ script, wasm }: EngineFiles) => [script, wasm].map(url => ({ url, ...assetFor(url) }))
  const network = { url: NETWORK_URL, source: NETWORK_SOURCE, ...build.fullNetwork }
  return `
const pending = [];
const hold = event => pending.push(event.data);
self.addEventListener('message', hold);
const networkFromWasm = ${networkFromWasm.toString()};
(async () => {
  const cache = await self.caches?.open(${JSON.stringify(engineCache)}).catch(() => null);
  const published = ${JSON.stringify(describe(published))};
  const own = ${files.network ? JSON.stringify(describe(files)) : 'null'};
  const network = ${JSON.stringify(network)};
  const saved = url => cache?.match(url);
  const read = async (url, local) => {
    let response = await saved(url);
    if (!response) {
      if (!local && ${localOnly()}) throw new Error('Full is not installed. Local-only mode prevents downloading it.');
      response = await fetch(url, {credentials:'omit',referrerPolicy:'no-referrer'});
    }
    if (!response.ok) throw new Error('Stockfish download failed.');
    return response.arrayBuffer();
  };
  const verify = async (bytes, expected) => {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('');
    if (digest !== expected.sha256 || bytes.byteLength !== expected.size) throw new Error('Stockfish checksum mismatch.');
    return bytes;
  };
  const load = async files => Promise.all(files.map(async file => verify(await read(file.url, own === files), file)));
  const older = own && (await Promise.all(published.map(file => saved(file.url)))).every(Boolean);
  let code, weights = null;
  try {
    code = await load(own ?? published);
    if (own) {
      weights = await saved(network.url) ? await read(network.url)
        : networkFromWasm(new Uint8Array(await read(network.source)), network.address, network.size);
      await verify(weights, network);
    }
  } catch (error) {
    if (!older) throw error;
    weights = null;
    code = await load(published);
  }
  if (older && weights) {
    // Move an installation made before the network was stored by itself.
    const keep = (url, bytes, type) => cache.put(url, new Response(bytes, {headers: {'Content-Type': type}}));
    await keep(network.url, weights, 'application/octet-stream')
      .then(() => keep(own[0].url, code[0], 'text/javascript'))
      .then(() => keep(own[1].url, code[1], 'application/wasm'))
      .then(() => Promise.all(published.map(file => cache.delete(file.url))))
      .catch(() => {});
  }
  self.stockfishNetwork = weights;
  weights = null;
  const verifiedLoader = URL.createObjectURL(new Blob([code[0]], {type: 'text/javascript'}));
  const wasm = [new Blob([code[1]], {type: 'application/wasm'})];
  code = null;
  ${proxy}
  // Release the extra copy after Emscripten requests the module.
  self.fetch = async () => {
    if (!wasm.length) throw new Error('Unexpected additional engine fetch.');
    return new Response(wasm.pop(), {headers: {'Content-Type':'application/wasm'}});
  };
  self.removeEventListener('message', hold);
  importScripts(verifiedLoader);
  for (const data of pending) self.dispatchEvent(new MessageEvent('message', { data }));
  pending.length = 0;
})().catch(error => postMessage('__BOOT_ERROR__:' + error.message));
`
}

function createBootstrapSource(profile: EngineProfile, files: EngineFiles): string {
  const { script: scriptUrl, wasm: wasmUrl } = files
  const threaded = profile.requiresIsolation
  const remote = profile.source === 'cdn'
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
  ${remote ? verifiedBootstrap(files, publishedFiles(profile), pthreadProxy) : `importScripts(${JSON.stringify(scriptUrl)});`}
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
export function engineWorkerBootstrapSource(profile: EngineProfile, files = engineFiles(profile)): string {
  return createBootstrapSource(profile, files)
}

export function createStockfishWorker(profile: EngineProfile): StockfishWorkerHandle {
  if (profile.source === 'native') return { worker: new Worker(profile.workerPath + '#' + nativeRuntime?.nonce) }
  const files = engineFiles(profile)
  const blobUrl = URL.createObjectURL(
    new Blob([engineWorkerBootstrapSource(profile, files)], { type: 'application/javascript' }),
  )

  try {
    return {
      worker: new Worker(`${blobUrl}#${encodeURIComponent(files.wasm)}`),
      blobUrl,
    }
  } catch (error) {
    URL.revokeObjectURL(blobUrl)
    throw error
  }
}
