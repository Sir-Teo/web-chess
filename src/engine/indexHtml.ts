/**
 * The app's stylesheet, loaded without holding up the first paint.
 *
 * The boot skeleton in `index.html` exists to put a board-shaped placeholder on
 * screen before the JavaScript arrives, and a render-blocking stylesheet holds
 * that paint until the whole sheet has landed. Deferring it does not make the
 * app flash unstyled: the app's JavaScript is several times the size of its
 * stylesheet and arrives well after it.
 *
 * The `<noscript>` copy keeps the page styled where the `onload` cannot fire.
 */
const BLOCKING_STYLESHEET = /<link rel="stylesheet"((?:(?!>)[\s\S])*)>/g

export function deferStylesheets(html: string): string {
  return html.replace(BLOCKING_STYLESHEET, (_match, attributes: string) =>
    `<link rel="stylesheet"${attributes} media="print" onload="this.media='all'">`
    + `<noscript><link rel="stylesheet"${attributes}></noscript>`)
}
