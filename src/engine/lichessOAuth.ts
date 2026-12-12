import { requireNetwork } from './enginePreferences'
/**
 * "Log in with Lichess" for the opening explorer, by OAuth 2 with PKCE.
 *
 * Since 2025 the explorer answers only signed-in requests, and the only way
 * to sign a request here was to create a personal API token on Lichess and
 * paste it in. Lichess accepts PKCE from any public client without
 * registering it, so a static page can do the whole exchange itself:
 *
 *  1. This page makes a one-off verifier and keeps it in memory, and opens
 *     Lichess's consent page in a popup, with the verifier's hash.
 *  2. Lichess sends the popup back to `lichess-callback.html` on this site,
 *     which passes the code and the state on over a BroadcastChannel and
 *     closes. It never sees the verifier, so the code alone is useless to it.
 *  3. This page checks the state and trades the code and verifier for a
 *     token. The token lives in memory, like a pasted one: never saved.
 *
 * A popup rather than a redirect, because a redirect would unload the game
 * being studied. No scopes: the explorer needs a signed request, nothing more.
 */
export const LICHESS_HOST = 'https://lichess.org'
export const LICHESS_OAUTH_CHANNEL = 'webchess-lichess-oauth'
export const LICHESS_CLIENT_ID = 'web-chess'

export type OAuthCallbackMessage =
  | { type: 'lichess-oauth'; code: string; state: string }
  | { type: 'lichess-oauth'; error: string; description: string; state: string | null }

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A random string from the RFC 7636 alphabet: 32 bytes, 43 characters. */
export function randomUrlSafe(bytes = 32): string {
  const buffer = new Uint8Array(bytes)
  crypto.getRandomValues(buffer)
  return base64Url(buffer)
}

/** The S256 challenge for a verifier (RFC 7636 §4.2). */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

/** Where Lichess sends the popup back: a static page beside the app. */
export function lichessRedirectUri(origin: string, basePath: string): string {
  return `${origin}${basePath.endsWith('/') ? basePath : `${basePath}/`}lichess-callback.html`
}

export function lichessAuthorizeUrl(options: { redirectUri: string; challenge: string; state: string }): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: LICHESS_CLIENT_ID,
    redirect_uri: options.redirectUri,
    code_challenge_method: 'S256',
    code_challenge: options.challenge,
    state: options.state,
  })
  return `${LICHESS_HOST}/oauth?${params.toString()}`
}

/** Read what the callback page relayed; anything else on the channel is ignored. */
export function readCallbackMessage(data: unknown): OAuthCallbackMessage | null {
  if (!data || typeof data !== 'object') return null
  const message = data as Record<string, unknown>
  if (message.type !== 'lichess-oauth') return null
  const state = typeof message.state === 'string' ? message.state : null
  if (typeof message.code === 'string' && message.code && state) return { type: 'lichess-oauth', code: message.code, state }
  if (typeof message.error === 'string') {
    const description = typeof message.description === 'string' ? message.description : ''
    return { type: 'lichess-oauth', error: message.error, description, state }
  }
  return null
}

/**
 * Whether a login that came back without a code was the user's own choice.
 * Cancel on Lichess's consent page answers `access_denied`; a callback page
 * from before the code and description were sent apart relayed only the
 * description, which says "cancelled", and the page itself falls back to
 * "cancelled" when Lichess sends nothing.
 */
export function isCancelledLogin(message: { error: string; description?: string }): boolean {
  if (message.error === 'access_denied') return true
  return /\bcancel/i.test(message.error) || /\bcancel/i.test(message.description ?? '')
}

export class LichessLoginError extends Error {}

/** Trade the code and verifier for a token. Throws a LichessLoginError with a readable message. */
export async function exchangeLichessCode(
  options: { code: string; verifier: string; redirectUri: string },
  fetcher: typeof fetch = fetch,
): Promise<string> {
  let response: Response
  try {
    requireNetwork()
    response = await fetcher(`${LICHESS_HOST}/api/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: options.code,
        code_verifier: options.verifier,
        redirect_uri: options.redirectUri,
        client_id: LICHESS_CLIENT_ID,
      }).toString(),
    })
  } catch {
    throw new LichessLoginError('Could not reach Lichess to finish logging in. Check the connection and try again.')
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  const token = payload && typeof payload === 'object' ? (payload as { access_token?: unknown }).access_token : undefined
  if (!response.ok || typeof token !== 'string' || !token) {
    throw new LichessLoginError('Lichess did not accept the login. Try again, or paste an API token instead.')
  }
  return token
}

/**
 * Ask Lichess to forget a token this page obtained. Best effort: forgetting
 * it here is what matters. `keepalive` lets the request outlive the page, for
 * the revoke sent as the page is left.
 */
export async function revokeLichessToken(
  token: string,
  fetcher: typeof fetch = fetch,
  options: { keepalive?: boolean } = {},
): Promise<void> {
  try {
    requireNetwork()
    await fetcher(`${LICHESS_HOST}/api/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      ...(options.keepalive ? { keepalive: true } : {}),
    })
  } catch {
    // Offline or blocked: the token is dropped from memory either way.
  }
}
