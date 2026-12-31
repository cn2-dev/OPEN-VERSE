/**
 * google-sign-in.ts
 *
 * The mandatory first-launch Google sign-in: the user's DEFAULT BROWSER, an
 * OAuth 2.0 authorization code with PKCE, and a one-shot loopback listener
 * that receives the redirect.
 *
 * Why the browser and not an embedded view: the account chooser the user needs
 * IS the browser's. `prompt=select_account` makes Google show every account
 * already signed into that browser, plus "Use another account" — the one
 * screen that can answer "which of my accounts is this?" correctly. An
 * embedded webview has neither the user's session nor that chooser.
 *
 * Security posture (RFC 8252 §7.3, native apps):
 *   - the listener binds 127.0.0.1 on an EPHEMERAL port and closes the
 *     instant the redirect lands (or the flow is cancelled/timed out);
 *   - PKCE S256: the verifier never leaves this process, so a leaked
 *     authorization code cannot be redeemed anywhere else;
 *   - Google's token endpoint still requires the installed-app client secret
 *     alongside PKCE, so by default the code is redeemed through the
 *     OPEN-VERSE serverless exchange (`BAKED_GOOGLE_TOKEN_EXCHANGE_URL`),
 *     which appends the secret server-side and keeps it out of this binary;
 *     an install that configured its own secret may exchange directly;
 *   - the `state` is checked before anything is redeemed, so a foreign page
 *     cannot drive the flow;
 *   - the browser sees only "you can close this tab" — never a token;
 *   - what is persisted is the PROFILE (sub / name / email / picture), never
 *     the access or refresh token.
 *
 * All I/O is injected, so the whole flow unit-tests without a browser.
 */

import http from 'node:http'
import type { AddressInfo } from 'node:net'

import {
  buildGoogleAuthorizeUrl,
  type GoogleAccount,
  decodeGoogleIdToken,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_CLIENT_ID_ENV,
  GOOGLE_TOKEN_ENDPOINT,
  GOOGLE_TOKEN_EXCHANGE_URL_ENV,
  GOOGLE_USERINFO_ENDPOINT,
  googleClientIdInstruction,
  mergeGoogleUserInfo
} from './google-account'
import { generatePkcePair, generateState, loopbackStateMatches, parseLoopbackCallback } from './native-oauth'

/** How long the browser round trip may take before the flow gives up. */
const DEFAULT_SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000
/** The token exchange is a single small request; it never needs longer. */
const TOKEN_REQUEST_TIMEOUT_MS = 15_000

/** The browser's landing pages. No token, no profile, nothing but a close hint. */
const closePage = (heading: string) =>
  '<!doctype html><meta charset="utf-8"><title>OPEN-VERSE</title>' +
  '<body style="font:15px system-ui;margin:3rem;text-align:center;background:#060a14;color:#e8ecf6">' +
  `<h2>${heading}</h2>` +
  '<p>You can close this window and return to OPEN-VERSE.</p>' +
  '<script>setTimeout(()=>window.close(),800)</script>'

const DONE_HTML = closePage('&#10003; Signed in to OPEN-VERSE')
const CANCELLED_HTML = closePage('Sign-in cancelled')
const INCOMPLETE_HTML = closePage('Sign-in did not complete')

/** The OAuth Desktop Client ID is not configured on this install. */
export class GoogleClientIdMissingError extends Error {
  readonly code = 'client_id_missing'

  constructor() {
    super(
      `Google sign-in is not configured on this install. Set ${googleClientIdInstruction()} and restart OPEN-VERSE.`
    )
    this.name = 'GoogleClientIdMissingError'
  }
}

/** The user backed out of the sign-in (Deny in the browser, or a cancel). */
export class GoogleSignInCancelledError extends Error {
  readonly cancelled = true

  constructor(detail = 'cancelled') {
    super(`Google sign-in was cancelled (${detail}).`)
    this.name = 'GoogleSignInCancelledError'
  }
}

export interface GoogleSignInStatus {
  /** Whether this install has a signed-in person. */
  signedIn: boolean
  account: GoogleAccount | null
  /**
   * Whether this install chose to run WITHOUT an account (the local-mode
   * escape hatch). The gate opens for either flag; only a real identity
   * clears this one.
   */
  localMode: boolean
  /** Whether an OAuth Desktop Client ID is configured at all. */
  clientIdConfigured: boolean
  /** Whether a browser round trip is in flight. */
  pending: boolean
  /** The authorize URL of the pending flow ("browser didn't open?" fallback). */
  authorizeUrl: string | null
  /** The last failure of the pending (or last) flow, if any. */
  lastError: string | null
}

export interface GoogleSignInDeps {
  /** shell.openExternal — the user's default browser. */
  openExternal: (url: string) => Promise<void>
  /** The configured OAuth Desktop Client ID, or null. */
  clientId: () => string | null
  /**
   * The configured OAuth Desktop Client SECRET, or null.
   *
   * OPTIONAL. Sent only on a direct exchange to Google (when
   * `tokenExchangeUrl` is null) as the fallback for an install that manages
   * its own Google client. The default exchange goes through the serverless
   * proxy, which adds the secret server-side.
   */
  clientSecret?: () => string | null
  /** The token exchange endpoint URL, or null.
   *
   * OPTIONAL. When set, the authorization code is POSTED HERE instead of
   * directly to Google's token endpoint. This endpoint (a lightweight
   * serverless function) adds `client_secret` server-side before forwarding
   * to Google — so the secret never ships inside the desktop binary. Main
   * resolves this through `resolveGoogleTokenExchangeUrl`, whose last rung is
   * the compiled-in OPEN-VERSE exchange URL.
   */
  tokenExchangeUrl?: () => string | null
  /** Persist the signed-in person. */
  storeAccount: (account: GoogleAccount) => void
  /** Forget the signed-in person. */
  clearAccount: () => void
  /** The currently signed-in person, or null. */
  readAccount: () => GoogleAccount | null
  /** Whether this install chose to run without an account (local mode). */
  localMode?: () => boolean
  /** Record the choice to run without an account. */
  enterLocalMode?: () => void
  /** POST an `application/x-www-form-urlencoded` body; resolves the JSON body. */
  postForm?: (url: string, form: Record<string, string>, opts?: { timeoutMs?: number }) => Promise<any>
  /** GET Google's userinfo endpoint with the access token. */
  fetchUserInfo?: (accessToken: string) => Promise<any>
  /** http.createServer, injectable for tests. */
  createServer?: typeof http.createServer
  timeoutMs?: number
  rememberLog?: (line: string) => void
  /**
   * Called whenever the account's truth changed (signed in, signed out, the
   * pending flow ended). Main uses it to broadcast the status to every window,
   * so a window that was closed and reopened mid-flow still sees the truth.
   */
  onChanged?: () => void
}

/** POST a form body to Google's token endpoint (injectable for tests). */
async function defaultPostForm(
  url: string,
  form: Record<string, string>,
  opts: { timeoutMs?: number } = {}
): Promise<any> {
  const body = new URLSearchParams(form).toString()
  const parsed = new URL(url)
  const { request } = await import('node:https')

  return new Promise((resolve, reject) => {
    const req = request(
      parsed,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': String(Buffer.byteLength(body))
        }
      },
      res => {
        const chunks: Buffer[] = []

        res.on('error', reject)
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')

          try {
            const parsedBody = JSON.parse(text)

            if ((res.statusCode ?? 0) >= 400) {
              reject(new Error(`Google token endpoint refused the request (${res.statusCode}): ${text.slice(0, 300)}`))

              return
            }

            resolve(parsedBody)
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)))
          }
        })
      }
    )

    req.setTimeout(opts.timeoutMs ?? TOKEN_REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error('Google token request timed out'))
    })
    req.on('error', reject)
    req.end(body)
  })
}

/** GET Google's userinfo endpoint with the access token (injectable for tests). */
async function defaultFetchUserInfo(accessToken: string): Promise<any> {
  const { request } = await import('node:https')

  return new Promise((resolve, reject) => {
    const req = request(
      GOOGLE_USERINFO_ENDPOINT,
      { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
      res => {
        const chunks: Buffer[] = []

        res.on('error', reject)
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')

          try {
            const parsed = JSON.parse(text)

            if ((res.statusCode ?? 0) >= 400) {
              reject(new Error(`Google userinfo refused the request (${res.statusCode})`))

              return
            }

            resolve(parsed)
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)))
          }
        })
      }
    )

    req.setTimeout(TOKEN_REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error('Google userinfo request timed out'))
    })
    req.on('error', reject)
    req.end()
  })
}

/**
 * The Google sign-in gate for this install.
 *
 * `signIn()` starts a browser round trip and RESOLVES as soon as the browser
 * has been opened — the sign-in itself completes later, when Google's redirect
 * lands. The renderer learns about that through the `onChanged` broadcast, so
 * a window that is closed and reopened mid-flow still sees the truth.
 */
export function createGoogleSignIn(deps: GoogleSignInDeps) {
  const createServer = deps.createServer || http.createServer
  const postForm = deps.postForm || defaultPostForm
  const fetchUserInfo = deps.fetchUserInfo || defaultFetchUserInfo
  const log = deps.rememberLog || (() => undefined)

  let pending: null | { controller: AbortController; authorizeUrl: string | null } = null
  let lastError: string | null = null

  function status(): GoogleSignInStatus {
    const account = deps.readAccount()

    return {
      signedIn: Boolean(account),
      account: account ?? null,
      localMode: deps.localMode?.() === true,
      clientIdConfigured: Boolean(deps.clientId()),
      pending: Boolean(pending),
      authorizeUrl: pending?.authorizeUrl ?? null,
      lastError
    }
  }

  /** Abort the pending browser flow; it resolves as a clean cancel. */
  function cancel(): boolean {
    if (!pending) {
      return false
    }

    pending.controller.abort()

    return true
  }

  /** Re-open the browser at the pending flow's URL (the "re-open browser" retry). */
  async function reopen(): Promise<boolean> {
    const url = pending?.authorizeUrl

    if (!url) {
      return false
    }

    await deps.openExternal(url)

    return true
  }

  /** Forget the signed-in person: the gate returns on the next launch. */
  function signOut(): GoogleSignInStatus {
    deps.clearAccount()
    lastError = null
    deps.onChanged?.()

    return status()
  }

  /**
   * Start the browser round trip.
   *
   * It resolves as soon as the browser has been OPENED — the sign-in itself
   * completes later, when Google's redirect lands. The renderer learns about
   * that through the `onChanged` broadcast, so a window that is closed and
   * reopened mid-flow still sees the truth instead of waiting for an event it
   * missed.
   */
  async function signIn(): Promise<{ started: boolean; error?: string; cancelled?: boolean }> {
    const clientId = deps.clientId()

    if (!clientId) {
      return { started: false, error: new GoogleClientIdMissingError().message }
    }

    // Optional. Read once, at the start of the flow, so the exchange sends
    // exactly what this install was configured with.
    const clientSecret = deps.clientSecret?.()?.trim() || null
    const tokenExchangeUrl = deps.tokenExchangeUrl?.() ?? null

    // Google's token endpoint rejects a pure PKCE exchange with
    // "client_secret is missing". Never send a request that is guaranteed to
    // fail: require either the server-side exchange or a local secret.
    if (!tokenExchangeUrl && !clientSecret) {
      return {
        started: false,
        error:
          'Google sign-in is not configured for a direct exchange. Remove the OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL=direct override or configure a Google OAuth client secret with OPENVERSE_GOOGLE_CLIENT_SECRET.'
      }
    }

    // A newer attempt supersedes the pending one: close its listener now
    // instead of leaving it open until its timeout with no way left to cancel.
    pending?.controller.abort()

    const flow = { controller: new AbortController(), authorizeUrl: null as string | null }

    pending = flow
    lastError = null

    // The browser-open outcome is the only thing the caller waits for; the
    // rest of the flow (the redirect, the code redemption, the profile) lands
    // in the background.
    let settleBrowser: (outcome: { error?: Error }) => void = () => undefined
    const browserOpened = new Promise<{ error?: Error }>(resolve => {
      settleBrowser = resolve
    })

    void runLoopbackSignIn(
      {
        openExternal: deps.openExternal,
        createServer,
        timeoutMs: deps.timeoutMs ?? DEFAULT_SIGN_IN_TIMEOUT_MS,
        rememberLog: deps.rememberLog,
        signal: flow.controller.signal,
        onAuthorizeUrl: url => {
          flow.authorizeUrl = url
        },
        onBrowserOpened: error => settleBrowser(error ? { error } : {})
      },
      {
        clientId,
        buildAuthorizeUrl: params => buildGoogleAuthorizeUrl({ ...params, clientId }),
        redeem: async ({ code, verifier, redirectUri }) => {
          const form: Record<string, string> = {
            code,
            client_id: clientId,
            code_verifier: verifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri
          }

          // Through the proxy: the serverless endpoint appends the secret.
          // Direct: include the locally configured secret when there is one;
          // pure PKCE alone is rejected by Google with "client_secret is
          // missing", so an install with neither cannot complete.
          const directForm = (): Record<string, string> => {
            const body: Record<string, string> = { ...form }

            if (clientSecret) {
              body.client_secret = clientSecret
            }

            return body
          }

          let token: any

          if (tokenExchangeUrl) {
            try {
              token = await postForm(tokenExchangeUrl, form, { timeoutMs: TOKEN_REQUEST_TIMEOUT_MS })
            } catch (error) {
              // A proxy outage must not strand an install that already has
              // its own client secret configured.
              if (!clientSecret) {
                throw error
              }

              token = await postForm(GOOGLE_TOKEN_ENDPOINT, directForm(), { timeoutMs: TOKEN_REQUEST_TIMEOUT_MS })
            }
          } else {
            token = await postForm(GOOGLE_TOKEN_ENDPOINT, directForm(), { timeoutMs: TOKEN_REQUEST_TIMEOUT_MS })
          }

          const accessToken = String(token?.access_token || '')
          const idToken = String(token?.id_token || '')
          const claims = decodeGoogleIdToken(idToken, { clientId })

          if (!claims && !accessToken) {
            throw new Error('Google did not return an identity for this sign-in')
          }

          // The profile comes from Google's userinfo endpoint when an access
          // token came back (TLS straight from Google); the validated ID
          // token claims are the fallback.
          if (accessToken) {
            try {
              const info = await fetchUserInfo(accessToken)

              if (claims) {
                return mergeGoogleUserInfo(claims, info)
              }

              return mergeGoogleUserInfo(
                { sub: '', email: '', name: '', picture: '' },
                info
              )
            } catch (error) {
              if (!claims) {
                throw error instanceof Error ? error : new Error(String(error))
              }

              log('[google] userinfo unavailable; using the ID token claims')
            }
          }

          return claims as GoogleAccount
        }
      }
    )
      .then(account => {
        deps.storeAccount(account)
        lastError = null
      })
      .catch((error: unknown) => {
        if (error instanceof GoogleSignInCancelledError) {
          lastError = null

          return
        }

        lastError = error instanceof Error ? error.message : String(error)
        log(`[google] sign-in failed: ${lastError}`)
      })
      .finally(() => {
        if (pending === flow) {
          pending = null
        }

        deps.onChanged?.()
      })

    const outcome = await browserOpened

    if (outcome.error) {
      return { started: true, error: outcome.error.message }
    }

    return { started: true }
  }

  /**
   * Choose LOCAL MODE: this install runs without a Google account.
   *
   * The escape hatch behind the "$0 local-first" promise — an offline or
   * unconfigured install must never be locked out of its own workspace by a
   * sign-in it cannot complete. A pending browser flow is abandoned first, so
   * one gesture means one thing. The choice is machine state: main writes it,
   * every later launch reads it, and storing a real identity clears it.
   */
  function continueLocally(): GoogleSignInStatus {
    cancel()
    deps.enterLocalMode?.()
    lastError = null
    deps.onChanged?.()

    return status()
  }

  return { status, signIn, cancel, reopen, signOut, continueLocally }
}

export type GoogleSignIn = ReturnType<typeof createGoogleSignIn>

/**
 * The loopback round trip: bind 127.0.0.1 on an ephemeral port → open the
 * browser at Google's authorize URL → await the redirect → verify the state →
 * redeem the code.
 *
 * The listener answers only its own path; anything else gets a 404 and the
 * flow keeps waiting. A request carrying a foreign state is answered and
 * IGNORED — a stray page must never be able to complete or abort a sign-in.
 */
async function runLoopbackSignIn(
  deps: {
    openExternal: (url: string) => Promise<void>
    createServer: typeof http.createServer
    timeoutMs: number
    rememberLog?: (line: string) => void
    signal?: AbortSignal
    onAuthorizeUrl?: (url: string) => void
    /**
     * Called exactly once: when the browser has been opened, or with the error
     * that stopped the flow before it could open. The caller waits on this and
     * nothing else.
     */
    onBrowserOpened?: (error?: Error) => void
  },
  flow: {
    clientId: string
    buildAuthorizeUrl: (params: { challenge: string; redirectUri: string; state: string }) => string
    redeem: (params: { code: string; verifier: string; redirectUri: string }) => Promise<GoogleAccount>
  }
): Promise<GoogleAccount> {
  const log = deps.rememberLog || (() => undefined)
  const { verifier, challenge } = generatePkcePair()
  const state = generateState()

  return new Promise<GoogleAccount>((resolve, reject) => {
    let settled = false
    let browserOutcomeSent = false
    let timer: NodeJS.Timeout | null = null
    let redirectUri = ''

    const reply = (res: http.ServerResponse, status: number, body: string) => {
      res.writeHead(status, {
        'content-type': status === 200 ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8'
      })
      res.end(body)
    }

    const server = deps.createServer((req, res) => {
      const url = req.url || ''
      let parsed: URL

      try {
        parsed = new URL(url, 'http://127.0.0.1')
      } catch {
        reply(res, 400, 'Bad request')

        return
      }

      if (parsed.pathname !== GOOGLE_CALLBACK_PATH) {
        reply(res, 404, 'Not found')

        return
      }

      if (settled || !loopbackStateMatches(url, state)) {
        reply(res, 400, 'This sign-in link is no longer valid.')

        return
      }

      let code: string

      try {
        ;({ code } = parseLoopbackCallback(url, state))
      } catch (error) {
        reply(res, 200, parsed.searchParams.get('error') === 'access_denied' ? CANCELLED_HTML : INCOMPLETE_HTML)
        fail(
          error instanceof Error && (error as { name?: string }).name === 'NativeLoginCancelledError'
            ? new GoogleSignInCancelledError('access_denied')
            : error instanceof Error
              ? error
              : new Error(String(error))
        )

        return
      }

      reply(res, 200, DONE_HTML)
      finishWith(() => flow.redeem({ code, verifier, redirectUri }))
    })

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer)
      }

      deps.signal?.removeEventListener('abort', onAbort)

      try {
        server.close()
      } catch {
        // Already closed.
      }
    }

    const onAbort = () => fail(new GoogleSignInCancelledError('cancelled'))

    const fail = (error: Error) => {
      if (settled) {
        return
      }

      settled = true

      // The caller is waiting on the browser-open outcome; a flow that dies
      // before the browser opened must answer it too, or the caller's promise
      // would never settle.
      if (!browserOutcomeSent) {
        browserOutcomeSent = true
        deps.onBrowserOpened?.(error)
      }

      cleanup()
      reject(error)
    }

    const finishWith = (produce: () => Promise<GoogleAccount>) => {
      if (settled) {
        return
      }

      settled = true
      produce()
        .then(account => {
          cleanup()
          resolve(account)
        })
        .catch(error => {
          cleanup()
          reject(error instanceof Error ? error : new Error(String(error)))
        })
    }

    server.on('error', error => fail(error instanceof Error ? error : new Error(String(error))))

    if (deps.signal?.aborted) {
      settled = true

      if (!browserOutcomeSent) {
        browserOutcomeSent = true
        deps.onBrowserOpened?.(new GoogleSignInCancelledError('cancelled'))
      }

      reject(new GoogleSignInCancelledError('cancelled'))

      return
    }

    deps.signal?.addEventListener('abort', onAbort, { once: true })

    server.listen(0, '127.0.0.1', () => {
      if (settled) {
        cleanup()

        return
      }

      const address = server.address() as AddressInfo | null

      if (!address || typeof address === 'string') {
        fail(new Error('Failed to bind the loopback listener for Google sign-in'))

        return
      }

      redirectUri = `http://127.0.0.1:${address.port}${GOOGLE_CALLBACK_PATH}`

      let authorizeUrl: string

      try {
        authorizeUrl = flow.buildAuthorizeUrl({ challenge, redirectUri, state })
      } catch (error) {
        fail(error instanceof Error ? error : new Error(String(error)))

        return
      }

      timer = setTimeout(() => {
        fail(new Error('Google sign-in timed out before the browser came back.'))
      }, deps.timeoutMs)

      log(`[google] loopback listening on 127.0.0.1:${address.port}; opening the system browser`)
      deps.onAuthorizeUrl?.(authorizeUrl)

      deps.openExternal(authorizeUrl)
        .then(() => {
          if (browserOutcomeSent) {
            return
          }

          browserOutcomeSent = true
          deps.onBrowserOpened?.()
        })
        .catch(error => {
          fail(
            new Error(
              `Could not open the system browser for Google sign-in: ${
                error instanceof Error ? error.message : String(error)
              }`
            )
          )
        })
    })
  })
}

export { GOOGLE_CLIENT_ID_ENV }
