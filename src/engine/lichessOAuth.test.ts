import { describe, expect, it, vi } from 'vitest'
import {
  LichessLoginError, exchangeLichessCode, isCancelledLogin, lichessAuthorizeUrl, lichessRedirectUri, pkceChallenge,
  randomUrlSafe, readCallbackMessage, revokeLichessToken,
} from './lichessOAuth'

describe('PKCE', () => {
  it('derives the RFC 7636 appendix B challenge', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('makes verifiers of 43 URL-safe characters, different each time', () => {
    const a = randomUrlSafe(), b = randomUrlSafe()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
  })
})

describe('authorize URL', () => {
  it('asks for a code with an S256 challenge, no scopes, back to the callback page', () => {
    const redirectUri = lichessRedirectUri('https://teozeng.dev', '/web-chess/')
    expect(redirectUri).toBe('https://teozeng.dev/web-chess/lichess-callback.html')
    expect(lichessRedirectUri('http://localhost:5173', '/web-chess')).toBe('http://localhost:5173/web-chess/lichess-callback.html')
    const url = new URL(lichessAuthorizeUrl({ redirectUri, challenge: 'abc', state: 'xyz' }))
    expect(url.origin + url.pathname).toBe('https://lichess.org/oauth')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code', client_id: 'web-chess', redirect_uri: redirectUri,
      code_challenge_method: 'S256', code_challenge: 'abc', state: 'xyz',
    })
  })
})

describe('readCallbackMessage', () => {
  it('reads a code or an error and ignores anything else', () => {
    expect(readCallbackMessage({ type: 'lichess-oauth', code: 'c', state: 's' })).toEqual({ type: 'lichess-oauth', code: 'c', state: 's' })
    expect(readCallbackMessage({ type: 'lichess-oauth', error: 'access_denied', description: 'user cancelled authorization', state: 's' }))
      .toEqual({ type: 'lichess-oauth', error: 'access_denied', description: 'user cancelled authorization', state: 's' })
    expect(readCallbackMessage({ type: 'lichess-oauth', error: 'access_denied', state: 's' }))
      .toEqual({ type: 'lichess-oauth', error: 'access_denied', description: '', state: 's' })
    expect(readCallbackMessage({ type: 'lichess-oauth', code: 'c' })).toBeNull()
    expect(readCallbackMessage({ type: 'other', code: 'c', state: 's' })).toBeNull()
    expect(readCallbackMessage('lichess-oauth')).toBeNull()
  })
})

describe('isCancelledLogin', () => {
  it('reads Cancel on the consent page from the error code, not from the wording', () => {
    expect(isCancelledLogin({ error: 'access_denied', description: 'user cancelled authorization' })).toBe(true)
    expect(isCancelledLogin({ error: 'access_denied', description: 'Der Nutzer hat abgebrochen' })).toBe(true)
    expect(isCancelledLogin({ error: 'access_denied' })).toBe(true)
    // The callback page's own fallback when Lichess sends nothing.
    expect(isCancelledLogin({ error: 'cancelled', description: '' })).toBe(true)
  })

  it('still reads a cancel relayed by an older callback page, which sent the description as the error', () => {
    expect(isCancelledLogin({ error: 'user cancelled authorization' })).toBe(true)
  })

  it('treats any other failure as a failure', () => {
    expect(isCancelledLogin({ error: 'invalid_request', description: 'redirect_uri mismatch' })).toBe(false)
    expect(isCancelledLogin({ error: 'server_error', description: '' })).toBe(false)
  })
})

describe('exchangeLichessCode', () => {
  const options = { code: 'the-code', verifier: 'the-verifier', redirectUri: 'https://teozeng.dev/web-chess/lichess-callback.html' }

  it('posts the code, verifier and redirect as a form and returns the token', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ token_type: 'Bearer', access_token: 'lio_abc', expires_in: 31536000 }), { status: 200 }))
    await expect(exchangeLichessCode(options, fetcher)).resolves.toBe('lio_abc')
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://lichess.org/api/token')
    expect(init.method).toBe('POST')
    expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
      grant_type: 'authorization_code', code: 'the-code', code_verifier: 'the-verifier',
      redirect_uri: options.redirectUri, client_id: 'web-chess',
    })
  })

  it('says what went wrong without leaking the response', async () => {
    const refused = vi.fn(async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }))
    await expect(exchangeLichessCode(options, refused)).rejects.toThrow(/did not accept the login/)
    const offline = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    await expect(exchangeLichessCode(options, offline)).rejects.toBeInstanceOf(LichessLoginError)
    const garbled = vi.fn(async () => new Response('<html>', { status: 200 }))
    await expect(exchangeLichessCode(options, garbled)).rejects.toThrow(/did not accept/)
  })
})

describe('revokeLichessToken', () => {
  it('deletes the token and swallows a failure', async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }))
    await revokeLichessToken('lio_abc', fetcher)
    expect(fetcher).toHaveBeenCalledWith('https://lichess.org/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer lio_abc' } })
    await expect(revokeLichessToken('lio_abc', vi.fn(async () => { throw new Error('offline') }))).resolves.toBeUndefined()
  })

  it('asks for keepalive when the revoke has to outlive the page', async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }))
    await revokeLichessToken('lio_abc', fetcher, { keepalive: true })
    expect(fetcher).toHaveBeenCalledWith('https://lichess.org/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer lio_abc' }, keepalive: true })
  })
})
