import { useCallback, useEffect, useRef, useState } from 'react'
import {
  LICHESS_OAUTH_CHANNEL, LichessLoginError, exchangeLichessCode, lichessAuthorizeUrl, lichessRedirectUri,
  pkceChallenge, randomUrlSafe, readCallbackMessage, revokeLichessToken,
} from '../engine/lichessOAuth'

export type LichessLoginState = { status: 'idle' | 'waiting'; error: string | null }

/**
 * "Log in with Lichess" for the opening explorer: the popup, the wait for its
 * answer, the exchange and the log-out. See engine/lichessOAuth for the flow.
 *
 * The first piece of App.tsx moved into a hook of its own, as the December
 * 2026 review proposed: it owns its state outright, reaches the rest of the
 * app through two callbacks, and its whole flow is covered by the
 * `lichess-login` browser check.
 *
 * The PKCE verifier stays in a ref and never leaves this page's memory; the
 * token goes to `onToken`, which is the explorer's session-only token field.
 */
export function useLichessLogin({ onToken, announce }: {
  onToken: (token: string) => void
  announce: (text: string) => void
}) {
  const [login, setLogin] = useState<LichessLoginState>({ status: 'idle', error: null })
  const [oauthToken, setOauthToken] = useState<string | null>(null)
  const pendingRef = useRef<{ verifier: string; state: string; redirectUri: string } | null>(null)

  const start = useCallback(() => {
    // Opened inside the click, or the browser treats it as an unasked popup;
    // the address follows once the challenge is hashed.
    const popup = window.open('', 'webchess-lichess-login', 'popup,width=520,height=720')
    if (!popup) {
      setLogin({ status: 'idle', error: 'The browser blocked the Lichess window. Allow pop-ups for this site, or paste an API token below.' })
      return
    }
    const verifier = randomUrlSafe()
    const state = randomUrlSafe(16)
    const redirectUri = lichessRedirectUri(location.origin, import.meta.env.BASE_URL)
    pendingRef.current = { verifier, state, redirectUri }
    setLogin({ status: 'waiting', error: null })
    pkceChallenge(verifier)
      .then(challenge => { popup.location.href = lichessAuthorizeUrl({ redirectUri, challenge, state }) })
      .catch(() => {
        popup.close()
        pendingRef.current = null
        // crypto.subtle exists only on HTTPS and localhost.
        setLogin({ status: 'idle', error: 'Logging in needs the secure (https://) address of this page. Paste an API token below instead.' })
      })
  }, [])

  const cancel = useCallback(() => {
    pendingRef.current = null
    setLogin({ status: 'idle', error: null })
  }, [])

  const logOut = useCallback(() => {
    if (oauthToken) void revokeLichessToken(oauthToken)
    setOauthToken(null)
    onToken('')
    setLogin({ status: 'idle', error: null })
    announce('Logged out of Lichess')
  }, [announce, oauthToken, onToken])

  useEffect(() => {
    if (login.status !== 'waiting' || typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(LICHESS_OAUTH_CHANNEL)
    channel.onmessage = event => {
      const message = readCallbackMessage(event.data)
      const pending = pendingRef.current
      // Only the answer to this login: a stale or forged state is ignored.
      if (!message || !pending || message.state !== pending.state) return
      pendingRef.current = null
      if ('error' in message) {
        setLogin({ status: 'idle', error: message.error === 'access_denied' ? 'Lichess login cancelled.' : 'The Lichess login did not complete. Try again, or paste an API token below.' })
        return
      }
      exchangeLichessCode({ code: message.code, verifier: pending.verifier, redirectUri: pending.redirectUri })
        .then(token => {
          setOauthToken(token)
          onToken(token)
          setLogin({ status: 'idle', error: null })
          announce('Logged in with Lichess')
        })
        .catch(error => setLogin({
          status: 'idle',
          error: error instanceof LichessLoginError ? error.message : 'The Lichess login did not complete.',
        }))
    }
    return () => channel.close()
  }, [announce, login.status, onToken])

  return { login, oauthToken, start, cancel, logOut }
}
