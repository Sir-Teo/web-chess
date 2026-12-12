import { localOnly } from '../engine/enginePreferences'
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  LICHESS_OAUTH_CHANNEL, LichessLoginError, exchangeLichessCode, lichessAuthorizeUrl, lichessRedirectUri,
  isCancelledLogin, pkceChallenge, randomUrlSafe, readCallbackMessage, revokeLichessToken,
} from '../engine/lichessOAuth'

export type LichessLoginState = { status: 'idle' | 'waiting'; error: string | null }

/**
 * "Log in with Lichess" for the opening explorer: the popup, the wait for its
 * answer, the exchange and the log-out. See engine/lichessOAuth for the flow.
 *
 * It owns its state outright, reaches the rest of the app through two
 * callbacks, and its whole flow is covered by the `lichess-login` browser
 * check.
 *
 * The PKCE verifier stays in a ref and never leaves this page's memory; the
 * token goes to `onToken`, which is the explorer's session-only token field.
 *
 * Lichess issues a token for a year, and this page keeps it only in memory,
 * so every login would leave one more live token behind. A token this page
 * obtained is therefore revoked whenever the page lets go of it: Log out,
 * `forget` (Reset saved workspace) and leaving the page.
 */
export function useLichessLogin({ onToken, announce }: {
  onToken: Dispatch<SetStateAction<string>>
  announce: (text: string) => void
}) {
  const [login, setLogin] = useState<LichessLoginState>({ status: 'idle', error: null })
  const [oauthToken, setOauthToken] = useState<string | null>(null)
  const pendingRef = useRef<{ verifier: string; state: string; redirectUri: string } | null>(null)

  const start = useCallback(() => {
    if (localOnly()) {
      setLogin({ status: 'idle', error: 'Local-only mode is on. Allow online services in Settings to log in.' })
      return
    }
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

  /** Revoke the login's token and drop it, leaving any pasted token alone. */
  const forget = useCallback(() => {
    pendingRef.current = null
    setLogin({ status: 'idle', error: null })
    if (!oauthToken) return
    void revokeLichessToken(oauthToken)
    setOauthToken(null)
    onToken(current => current === oauthToken ? '' : current)
  }, [oauthToken, onToken])

  const logOut = useCallback(() => {
    forget()
    announce('Logged out of Lichess')
  }, [announce, forget])

  // Leaving the page revokes the token: nothing else would, for a year. If
  // the page comes back from the back/forward cache it holds a revoked
  // token, so it drops it and says why.
  useEffect(() => {
    if (!oauthToken) return
    let revoked = false
    const onPageHide = () => {
      revoked = true
      void revokeLichessToken(oauthToken, fetch, { keepalive: true })
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted || !revoked) return
      setOauthToken(null)
      onToken(current => current === oauthToken ? '' : current)
      setLogin({ status: 'idle', error: 'You were logged out of Lichess when you left this page. Log in again to use the explorer.' })
    }
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [oauthToken, onToken])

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
        setLogin({ status: 'idle', error: isCancelledLogin(message) ? 'Lichess login cancelled.' : 'The Lichess login did not complete. Try again, or paste an API token below.' })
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

  return { login, oauthToken, start, cancel, logOut, forget }
}
