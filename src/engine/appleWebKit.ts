/**
 * Safari's engine, which every browser on iPhone and iPad uses as well, and
 * which never runs the multi-threaded Stockfish build here, on purpose.
 *
 * That build crashes on iOS (stockfish.js #93) and in Safari 26.2 (lichess
 * #18894), and Lichess keeps Safari single-threaded for the same reason. An
 * iPad also reports itself as a Mac, so a test for "mobile" misses it. The
 * service worker therefore gives these browsers no cross-origin isolation
 * (and the page no reload to get it), and if a host isolates the page
 * anyway, no profile runs threaded.
 *
 * By user agent, because the decision has to be made in the service worker
 * too, which has no `navigator.vendor`. Safari and every iOS browser say
 * AppleWebKit and never Chrome/ or Chromium/; Chromium-based browsers,
 * Android WebViews and headless Chrome all say Chrome/; Firefox says neither.
 * `index.html` and `public/sw.js` carry this same expression, and
 * tests/engine/appleWebKitCopies.test.ts checks that they still do. This
 * module imports nothing, so that Node test can read it.
 */
export const APPLE_WEBKIT_USER_AGENT = /^(?!.*Chrom(?:e|ium)\/).*AppleWebKit\//
